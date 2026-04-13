/**
 * Шаг 3: Синхронизация заказов RetailCRM → Supabase
 * 
 * 1. Забирает все заказы из RetailCRM API
 * 2. Трансформирует данные
 * 3. Записывает в таблицу orders в Supabase
 * 
 * Использование: node scripts/sync-to-supabase.js
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const RETAILCRM_URL = process.env.RETAILCRM_URL;
const API_KEY = process.env.RETAILCRM_API_KEY;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY;

// ---------- RetailCRM: получение заказов ----------

async function fetchOrdersFromRetailCRM() {
  let allOrders = [];
  let page = 1;
  let totalPages = 1;

  console.log('📦 Загружаем заказы из RetailCRM...');

  while (page <= totalPages) {
    const url = `${RETAILCRM_URL}/api/v5/orders?apiKey=${API_KEY}&limit=100&page=${page}`;
    const resp = await fetch(url);
    const data = await resp.json();

    if (!data.success) {
      console.error('❌ Ошибка RetailCRM:', data.errorMsg);
      break;
    }

    allOrders = allOrders.concat(data.orders);
    totalPages = data.pagination.totalPageCount;
    console.log(`  Страница ${page}/${totalPages} — получено ${data.orders.length} заказов`);
    page++;

    if (page <= totalPages) {
      await new Promise(r => setTimeout(r, 200));
    }
  }

  console.log(`✅ Всего загружено: ${allOrders.length} заказов\n`);
  return allOrders;
}

// ---------- Трансформация данных ----------

function transformOrder(order) {
  const totalSum = (order.items || []).reduce((sum, item) => {
    return sum + (item.initialPrice || 0) * (item.quantity || 1);
  }, 0);

  const items = (order.items || []).map(item => ({
    name: item.offer?.displayName || item.offer?.name || 'Неизвестный товар',
    price: item.initialPrice || 0,
    quantity: item.quantity || 1
  }));

  return {
    retailcrm_id: order.id,
    external_id: order.externalId || null,
    first_name: order.firstName || '',
    last_name: order.lastName || '',
    email: order.email || null,
    phone: order.phone || null,
    status: order.status || 'new',
    total_sum: totalSum || order.totalSumm || 0,
    items: JSON.stringify(items),
    city: order.delivery?.address?.city || order.delivery?.address?.text?.split(',')[0] || '',
    address: order.delivery?.address?.text || '',
    utm_source: order.customFields?.utm_source || null,
    created_at: order.createdAt || new Date().toISOString(),
    updated_at: new Date().toISOString()
  };
}

// ---------- Supabase: создание таблицы и запись ----------

async function supabaseRequest(endpoint, method = 'GET', body = null) {
  const options = {
    method,
    headers: {
      'apikey': SUPABASE_KEY,
      'Authorization': `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
      'Prefer': method === 'POST' ? 'resolution=merge-duplicates' : undefined
    }
  };
  if (body) options.body = JSON.stringify(body);
  
  // Remove undefined headers
  Object.keys(options.headers).forEach(k => {
    if (options.headers[k] === undefined) delete options.headers[k];
  });

  const resp = await fetch(`${SUPABASE_URL}${endpoint}`, options);
  const text = await resp.text();
  
  if (!resp.ok) {
    throw new Error(`Supabase error ${resp.status}: ${text}`);
  }
  
  return text ? JSON.parse(text) : null;
}

async function upsertOrders(orders) {
  console.log('💾 Записываем заказы в Supabase...');
  
  // Upsert пакетами по 50
  const batchSize = 50;
  let total = 0;

  for (let i = 0; i < orders.length; i += batchSize) {
    const batch = orders.slice(i, i + batchSize);
    
    try {
      await supabaseRequest(
        '/rest/v1/orders',
        'POST',
        batch
      );
      total += batch.length;
      console.log(`  ✅ Записано ${total}/${orders.length}`);
    } catch (err) {
      console.error(`  ❌ Ошибка записи пакета: ${err.message}`);
      
      // Пробуем по одному
      for (const order of batch) {
        try {
          await supabaseRequest('/rest/v1/orders', 'POST', [order]);
          total++;
        } catch (e) {
          console.error(`  ❌ Заказ ${order.retailcrm_id}: ${e.message}`);
        }
      }
    }
  }

  console.log(`\n✅ Записано в Supabase: ${total} заказов`);
}

// ---------- Main ----------

async function main() {
  console.log('=== Синхронизация RetailCRM → Supabase ===\n');

  // 1. Получаем заказы из RetailCRM
  const crmOrders = await fetchOrdersFromRetailCRM();
  
  if (crmOrders.length === 0) {
    console.log('⚠️ Заказов не найдено. Сначала запустите upload-to-retailcrm.js');
    return;
  }

  // 2. Трансформируем
  console.log('🔄 Трансформируем данные...');
  const transformed = crmOrders.map(transformOrder);
  console.log(`  Обработано: ${transformed.length} заказов`);
  
  // Статистика
  const totalRevenue = transformed.reduce((s, o) => s + o.total_sum, 0);
  const bigOrders = transformed.filter(o => o.total_sum > 50000).length;
  console.log(`  Общая сумма: ${totalRevenue.toLocaleString()} ₸`);
  console.log(`  Заказов > 50,000 ₸: ${bigOrders}\n`);

  // 3. Записываем в Supabase
  await upsertOrders(transformed);
  
  console.log('\n=== Синхронизация завершена ===');
}

main().catch(console.error);
