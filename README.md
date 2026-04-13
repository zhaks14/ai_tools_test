# Orders Dashboard — Mini CRM

Мини-дашборд заказов: RetailCRM → Supabase → Next.js → Vercel + Telegram-уведомления.

## Архитектура

```
mock_orders.json → RetailCRM API → Supabase (PostgreSQL) → Next.js Dashboard (Vercel)
                                          ↓
                                   Telegram Bot (уведомления > 50K ₸)
```

## Быстрый старт

### 1. Установка зависимостей

```bash
npm install
```

### 2. Настройка переменных окружения

Скопируйте `.env.example` → `.env` и заполните:

```
RETAILCRM_URL=https://your-shop.retailcrm.ru
RETAILCRM_API_KEY=your-api-key
SUPABASE_URL=https://xxx.supabase.co
SUPABASE_ANON_KEY=eyJ...
TELEGRAM_BOT_TOKEN=123456:ABC...
TELEGRAM_CHAT_ID=your-chat-id
```

### 3. Создание таблицы в Supabase

Зайдите в Supabase Dashboard → SQL Editor → выполните содержимое `scripts/supabase-schema.sql`

### 4. Загрузка заказов в RetailCRM

```bash
npm run upload
```

### 5. Синхронизация RetailCRM → Supabase

```bash
npm run sync
```

### 6. Запуск дашборда

```bash
npm run dev
# Открыть http://localhost:3000
```

### 7. Telegram-уведомления

```bash
# Сначала напишите боту /start в Telegram
npm run notify        # разовая проверка
npm run notify:poll   # постоянный мониторинг
```

### 8. Деплой на Vercel

```bash
vercel
# или через GitHub: подключите репо в Vercel Dashboard
# Не забудьте добавить Environment Variables:
# NEXT_PUBLIC_SUPABASE_URL и NEXT_PUBLIC_SUPABASE_ANON_KEY
```

## Структура проекта

```
├── pages/
│   ├── _app.js           # Next.js обёртка
│   └── index.js          # Дашборд с графиками
├── lib/
│   └── supabase.js       # Supabase клиент
├── scripts/
│   ├── supabase-schema.sql    # SQL для создания таблицы
│   ├── upload-to-retailcrm.js # Загрузка заказов в CRM
│   ├── sync-to-supabase.js    # Синхронизация CRM → Supabase
│   └── telegram-notify.js     # Telegram-бот уведомлений
├── styles/
│   └── globals.css       # Стили Tailwind + кастомная тема
├── mock_orders.json      # 50 тестовых заказов
└── README.md
```

## Промпты для Claude Code

### Промпт 1: Создание скрипта загрузки в RetailCRM
> «Напиши Node.js скрипт который читает mock_orders.json и загружает все 50 заказов в RetailCRM через API v5 POST /api/v5/orders/create. Учти rate limit 10 req/sec. Формат данных: application/x-www-form-urlencoded, параметр order — JSON-строка.»

### Промпт 2: Синхронизация в Supabase
> «Напиши скрипт который забирает заказы из RetailCRM GET /api/v5/orders с пагинацией и записывает в Supabase REST API. Трансформируй данные: вычисли total_sum из items, извлеки город и UTM.»

### Промпт 3: Дашборд
> «Создай Next.js страницу-дашборд. Тёмная тема. Данные из Supabase через @supabase/supabase-js. 4 KPI карточки (заказы, выручка, средний чек, крупные заказы). Графики: выручка по городам (BarChart), UTM источники (PieChart), распределение сумм, топ товаров. Таблица последних заказов. Используй Recharts.»

### Промпт 4: Telegram-бот
> «Напиши скрипт Telegram-бота. При запуске проверяет заказы из RetailCRM на сумму > 50,000 ₸ и отправляет уведомление с деталями заказа. Два режима: --check (разово) и --poll (каждые 60 сек).»

## Где застрял и как решил

1. **RetailCRM формат POST-запросов** — API принимает только `application/x-www-form-urlencoded`, вложенные объекты передаются как JSON-строка в параметре `order`. Документация не сразу очевидна — решение нашёл в примерах API.

2. **Supabase RLS** — по умолчанию Row Level Security блокирует запросы с anon-ключом. Нужно создать policy `Allow anonymous read access` через SQL Editor.

3. **Telegram chat_id** — чтобы бот мог отправлять сообщения, нужно сначала написать ему `/start`, затем скрипт определит chat_id через `getUpdates`.

## Стек

- **RetailCRM** — CRM для хранения заказов
- **Supabase** — PostgreSQL + REST API
- **Next.js** — React фреймворк для дашборда
- **Recharts** — графики
- **Tailwind CSS** — стилизация
- **Vercel** — хостинг
- **Telegram Bot API** — уведомления
