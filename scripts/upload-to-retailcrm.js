/**
 * Шаг 2: Загрузка mock_orders.json в RetailCRM через API v5
 * 
 * Использование: node scripts/upload-to-retailcrm.js
 */

const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const RETAILCRM_URL = process.env.RETAILCRM_URL;
const API_KEY = process.env.RETAILCRM_API_KEY;

async function createOrder(order, index) {
  const url = `${RETAILCRM_URL}/api/v5/orders/create`;

  const orderData = {
    externalId: `mock-${index + 1}-${Date.now()}`,
    firstName: order.firstName,
    lastName: order.lastName,
    phone: order.phone,
    email: order.email,
    orderType: 'main',
    orderMethod: order.orderMethod || 'shopping-cart',
    status: order.status || 'new',
    items: order.items.map((item, i) => ({
      initialPrice: item.initialPrice,
      quantity: item.quantity,
      offer: {
        name: item.productName,
        externalId: `product-${index + 1}-${i + 1}`
      }
    })),
    delivery: {
      address: {
        text: `${order.delivery.address.city}, ${order.delivery.address.text}`
      }
    },
    customFields: order.customFields || {}
  };

  const params = new URLSearchParams();
  params.append('apiKey', API_KEY);
  params.append('order', JSON.stringify(orderData));

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString()
  });

  const result = await response.json();
  return result;
}

async function main() {
  console.log('=== Загрузка заказов в RetailCRM ===\n');
  console.log(`URL: ${RETAILCRM_URL}`);
  
  // Проверяем доступ к API
  const checkUrl = `${RETAILCRM_URL}/api/v5/orders?apiKey=${API_KEY}&limit=20`;
  const checkResp = await fetch(checkUrl);
  const checkData = await checkResp.json();
  
  if (!checkData.success) {
    console.error('❌ Ошибка авторизации. Проверьте API-ключ.');
    console.error(checkData);
    process.exit(1);
  }
  
  console.log('✅ API доступен\n');
  
  // Загружаем mock-заказы
  const ordersPath = path.join(__dirname, '..', 'mock_orders.json');
  const orders = JSON.parse(fs.readFileSync(ordersPath, 'utf8'));
  console.log(`Найдено ${orders.length} заказов для загрузки\n`);

  let success = 0;
  let errors = 0;

  for (let i = 0; i < orders.length; i++) {
    try {
      // RetailCRM rate limit: 10 req/sec
      if (i > 0 && i % 8 === 0) {
        console.log('⏳ Пауза (rate limit)...');
        await new Promise(r => setTimeout(r, 1500));
      }

      const result = await createOrder(orders[i], i);
      
      if (result.success) {
        const total = orders[i].items.reduce((sum, item) => sum + item.initialPrice * item.quantity, 0);
        console.log(`✅ [${i + 1}/${orders.length}] ${orders[i].firstName} ${orders[i].lastName} — ${total.toLocaleString()} ₸ (ID: ${result.id})`);
        success++;
      } else {
        console.log(`❌ [${i + 1}/${orders.length}] ${orders[i].firstName} ${orders[i].lastName} — ${result.errorMsg}`);
        console.log('   Детали:', JSON.stringify(result.errors || result));
        errors++;
      }
    } catch (err) {
      console.error(`❌ [${i + 1}/${orders.length}] Сетевая ошибка: ${err.message}`);
      errors++;
    }
  }

  console.log(`\n=== Результат ===`);
  console.log(`✅ Успешно: ${success}`);
  console.log(`❌ Ошибки: ${errors}`);
  console.log(`Всего: ${orders.length}`);
}

main().catch(console.error);