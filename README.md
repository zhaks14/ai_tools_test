

## Промпты для Claude

### Промпт 1: Генерация всего проекта
> «Построй мини-дашборд заказов. Есть аккаунты RetailCRM, Supabase, Vercel, Telegram Bot. Вот mock_orders.json — 50 заказов. Нужно: скрипт загрузки в RetailCRM через API, скрипт синхронизации RetailCRM → Supabase, дашборд на Next.js с графиками (данные из Supabase, деплой на Vercel), и Telegram-бот для уведомлений о заказах > 50,000 ₸.»

Claude сгенерировал полную структуру проекта: 4 скрипта, дашборд, SQL-схему, конфиги, README.

### Промпт 2: Фикс ошибки API
> «Скрипт upload выдаёт "API method not found". Вот что возвращает API...»

Claude предложил проверить доступные endpoint'ы, нашли что `/api/v5/credentials` не работает, а `/api/v5/orders` — работает.

### Промпт 3: Фикс типа заказа
> «Все 50 заказов выдают ошибку "OrderType with code eshop-individual does not exist"»

Claude предложил проверить справочник типов через `/api/v5/reference/order-types`. Оказалось что в демо-аккаунте тип заказа — `main`, а не `eshop-individual`. Заменили в скрипте.

### Промпт 4: Фикс CSS
> «Build Error: @import rules must precede all rules aside from @charset and @layer statements»

Claude объяснил, что `@import url(...)` должен быть перед директивами `@tailwind`. Переставили строки местами.

### Промпт 5: Фикс Vercel деплоя
> «Error: supabaseUrl is required»

Vercel не видел переменные окружения — нужно было добавить их в Settings → Environment Variables и сделать Redeploy.

---

## Где застрял и как решил

### 1. RetailCRM API — endpoint credentials не работает
**Проблема:** Скрипт проверял API через `/api/v5/credentials`, но этот метод возвращал 404.
**Решение:** Проверили `/api/api-versions` — API v5 доступен. Заменили проверку на `/api/v5/orders?limit=20` — работает.

### 2. RetailCRM — неизвестный тип заказа
**Проблема:** Все 50 заказов не загружались — `"OrderType with code eshop-individual does not exist"`.
**Решение:** Запросили `/api/v5/reference/order-types` — в демо-аккаунте единственный тип `main`. Заменили `orderType` в скрипте загрузки.

### 3. RetailCRM — параметр limit
**Проблема:** API требует limit = 20, 50 или 100. Значение `1` не принимается.
**Решение:** Заменили `limit=1` на `limit=20`.

### 4. CSS @import порядок
**Проблема:** Next.js не собирался — `@import` шёл после `@tailwind` директив.
**Решение:** Перенесли `@import url(...)` в самое начало файла, перед `@tailwind base/components/utilities`.

### 5. Vercel — отсутствуют env variables
**Проблема:** При деплое Supabase клиент не мог найти URL — переменные окружения не были заданы.
**Решение:** Добавили `NEXT_PUBLIC_SUPABASE_URL` и `NEXT_PUBLIC_SUPABASE_ANON_KEY` в Vercel → Settings → Environment Variables → Redeploy.

### 6. Telegram — chat_id
**Проблема:** Бот не знал куда отправлять сообщения.
**Решение:** Сначала написали боту `/start` в Telegram, затем скрипт определил `chat_id` через `getUpdates`.

---

## Стек

- **RetailCRM** — CRM для хранения заказов
- **Supabase** — PostgreSQL + REST API
- **Next.js 14** — React фреймворк для дашборда
- **Recharts** — графики
- **Tailwind CSS** — стилизация
- **Vercel** — хостинг
- **Telegram Bot API** — уведомления
