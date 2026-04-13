-- Запусти этот SQL в Supabase → SQL Editor
-- Создаёт таблицу orders для хранения заказов

CREATE TABLE IF NOT EXISTS orders (
  id BIGSERIAL PRIMARY KEY,
  retailcrm_id INTEGER UNIQUE,
  external_id TEXT,
  first_name TEXT NOT NULL DEFAULT '',
  last_name TEXT NOT NULL DEFAULT '',
  email TEXT,
  phone TEXT,
  status TEXT DEFAULT 'new',
  total_sum NUMERIC DEFAULT 0,
  items JSONB DEFAULT '[]',
  city TEXT DEFAULT '',
  address TEXT DEFAULT '',
  utm_source TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Индексы для быстрых запросов дашборда
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders (created_at);
CREATE INDEX IF NOT EXISTS idx_orders_city ON orders (city);
CREATE INDEX IF NOT EXISTS idx_orders_utm_source ON orders (utm_source);
CREATE INDEX IF NOT EXISTS idx_orders_total_sum ON orders (total_sum);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (status);

-- RLS: разрешаем анонимный доступ на чтение (для дашборда)
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow anonymous read access"
  ON orders
  FOR SELECT
  USING (true);

CREATE POLICY "Allow anonymous insert"
  ON orders
  FOR INSERT
  WITH CHECK (true);

-- Upsert: при конфликте retailcrm_id — обновляем
-- (это нужно для Prefer: resolution=merge-duplicates)
