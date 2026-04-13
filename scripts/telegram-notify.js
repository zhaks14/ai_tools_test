/**
 * Шаг 5: Telegram-бот — уведомления о заказах > 50,000 ₸
 * 
 * Два режима:
 *  1. node scripts/telegram-notify.js --check   — разовая проверка и отправка
 *  2. node scripts/telegram-notify.js --poll     — polling каждые 60 сек
 * 
 * Также можно использовать как Vercel Cron или отдельный endpoint.
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const RETAILCRM_URL = process.env.RETAILCRM_URL;
const API_KEY = process.env.RETAILCRM_API_KEY;

const THRESHOLD = 50000; // Порог уведомления в ₸
let CHAT_ID = process.env.TELEGRAM_CHAT_ID || null;

// ---------- Telegram API ----------

async function tgRequest(method, body = {}) {
  const resp = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return resp.json();
}

async function sendMessage(chatId, text) {
  return tgRequest('sendMessage', {
    chat_id: chatId,
    text: text,
    parse_mode: 'HTML'
  });
}

async function getChatId() {
  if (CHAT_ID) return CHAT_ID;
  
  console.log('🔍 Определяем chat_id...');
  console.log(`   Отправьте боту любое сообщение: https://t.me/bot (найдите бота по токену)`);
  
  const result = await tgRequest('getUpdates', { limit: 1, offset: -1 });
  
  if (result.ok && result.result.length > 0) {
    CHAT_ID = result.result[0].message?.chat?.id;
    console.log(`   ✅ Chat ID: ${CHAT_ID}`);
    return CHAT_ID;
  }
  
  console.log('   ⚠️ Не найдено сообщений. Напишите боту /start и перезапустите скрипт.');
  return null;
}

// ---------- RetailCRM: получение новых заказов ----------

async function getRecentOrders(sinceMinutes = 60) {
  const since = new Date(Date.now() - sinceMinutes * 60 * 1000);
  const sinceStr = since.toISOString().replace('T', ' ').substring(0, 19);
  
  const url = `${RETAILCRM_URL}/api/v5/orders?apiKey=${API_KEY}&limit=100&filter[createdAtFrom]=${encodeURIComponent(sinceStr)}`;
  const resp = await fetch(url);
  const data = await resp.json();
  
  if (!data.success) {
    console.error('❌ RetailCRM error:', data.errorMsg);
    return [];
  }
  
  return data.orders || [];
}

function calculateTotal(order) {
  return (order.items || []).reduce((sum, item) => {
    return sum + (item.initialPrice || 0) * (item.quantity || 1);
  }, 0) || order.totalSumm || 0;
}

// ---------- Уведомление ----------

function formatOrderMessage(order) {
  const total = calculateTotal(order);
  const items = (order.items || []).map(item => {
    const name = item.offer?.displayName || item.offer?.name || 'Товар';
    return `  • ${name} × ${item.quantity} = ${(item.initialPrice * item.quantity).toLocaleString()} ₸`;
  }).join('\n');

  const city = order.delivery?.address?.city || order.delivery?.address?.text || '—';

  return `🔔 <b>Крупный заказ!</b>

💰 Сумма: <b>${total.toLocaleString()} ₸</b>
👤 Клиент: ${order.firstName || ''} ${order.lastName || ''}
📱 Тел: ${order.phone || '—'}
📧 Email: ${order.email || '—'}
🏙 Город: ${city}
📋 Заказ #${order.id}

<b>Товары:</b>
${items}

⏰ ${new Date(order.createdAt).toLocaleString('ru-RU')}`;
}

// ---------- Main ----------

async function checkAndNotify() {
  const chatId = await getChatId();
  if (!chatId) return;

  console.log('\n📦 Проверяем заказы...');
  
  // Берём все заказы (для демо — все, не только за последний час)
  const url = `${RETAILCRM_URL}/api/v5/orders?apiKey=${API_KEY}&limit=100`;
  const resp = await fetch(url);
  const data = await resp.json();
  
  if (!data.success) {
    console.error('❌ Ошибка:', data.errorMsg);
    return;
  }

  const orders = data.orders || [];
  const bigOrders = orders.filter(o => calculateTotal(o) > THRESHOLD);
  
  console.log(`  Всего заказов: ${orders.length}`);
  console.log(`  Заказов > ${THRESHOLD.toLocaleString()} ₸: ${bigOrders.length}`);

  if (bigOrders.length === 0) {
    console.log('  Нет крупных заказов.');
    await sendMessage(chatId, '✅ Проверка завершена. Крупных заказов нет.');
    return;
  }

  // Отправляем уведомление о первых 5 крупных заказах (чтобы не спамить)
  const toNotify = bigOrders.slice(0, 5);
  
  // Сначала — сводка
  const summaryText = `📊 <b>Сводка крупных заказов</b>\n\nНайдено <b>${bigOrders.length}</b> заказов на сумму более ${THRESHOLD.toLocaleString()} ₸\nОтправляю детали по первым ${toNotify.length}...`;
  await sendMessage(chatId, summaryText);
  
  for (const order of toNotify) {
    const msg = formatOrderMessage(order);
    const result = await sendMessage(chatId, msg);
    
    if (result.ok) {
      console.log(`  ✅ Уведомление отправлено: заказ #${order.id} — ${calculateTotal(order).toLocaleString()} ₸`);
    } else {
      console.error(`  ❌ Ошибка отправки: ${result.description}`);
    }
    
    await new Promise(r => setTimeout(r, 500)); // Telegram rate limit
  }

  console.log('\n✅ Уведомления отправлены!');
}

async function pollMode() {
  console.log('🔄 Режим polling — проверка каждые 60 секунд...');
  console.log('   (Ctrl+C для остановки)\n');
  
  const notified = new Set();
  const chatId = await getChatId();
  if (!chatId) return;

  while (true) {
    try {
      const orders = await getRecentOrders(5); // за последние 5 минут
      const bigOrders = orders.filter(o => calculateTotal(o) > THRESHOLD && !notified.has(o.id));
      
      for (const order of bigOrders) {
        await sendMessage(chatId, formatOrderMessage(order));
        notified.add(order.id);
        console.log(`🔔 Уведомление: заказ #${order.id} — ${calculateTotal(order).toLocaleString()} ₸`);
      }
    } catch (err) {
      console.error('⚠️ Ошибка:', err.message);
    }
    
    await new Promise(r => setTimeout(r, 60000));
  }
}

// ---------- CLI ----------

const mode = process.argv[2] || '--check';

if (mode === '--poll') {
  pollMode().catch(console.error);
} else {
  checkAndNotify().catch(console.error);
}
