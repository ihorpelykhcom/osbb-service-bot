-- SmartHouse ОСББ schema (all tables prefixed osbb_)

CREATE TABLE IF NOT EXISTS osbb_residents (
  telegram_id INTEGER PRIMARY KEY,
  username TEXT,
  first_name TEXT,
  apartment TEXT,
  phone TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS osbb_sessions (
  telegram_id INTEGER PRIMARY KEY,
  flow TEXT NOT NULL,
  step TEXT NOT NULL,
  data_json TEXT NOT NULL DEFAULT '{}',
  expires_at TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS osbb_processed_updates (
  update_id INTEGER PRIMARY KEY,
  processed_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS osbb_tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  telegram_id INTEGER NOT NULL,
  apartment TEXT,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  photo_file_id TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_progress', 'done', 'rejected')),
  status_history_json TEXT NOT NULL DEFAULT '[]',
  admin_note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_osbb_tickets_resident ON osbb_tickets(telegram_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_osbb_tickets_status ON osbb_tickets(status, created_at DESC);

CREATE TABLE IF NOT EXISTS osbb_meter_readings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  telegram_id INTEGER NOT NULL,
  apartment TEXT,
  meter_type TEXT NOT NULL CHECK (meter_type IN ('cold_water', 'hot_water', 'electricity', 'heating')),
  period TEXT NOT NULL,
  reading_value REAL NOT NULL CHECK (reading_value >= 0),
  previous_value REAL,
  delta REAL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (telegram_id, meter_type, period)
);

CREATE INDEX IF NOT EXISTS idx_osbb_meters_period ON osbb_meter_readings(period, meter_type);
CREATE INDEX IF NOT EXISTS idx_osbb_meters_resident ON osbb_meter_readings(telegram_id, meter_type, period DESC);

CREATE TABLE IF NOT EXISTS osbb_polls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  question TEXT NOT NULL,
  options_json TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_by INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  closed_at TEXT
);

CREATE TABLE IF NOT EXISTS osbb_poll_votes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  poll_id INTEGER NOT NULL,
  telegram_id INTEGER NOT NULL,
  option_index INTEGER NOT NULL CHECK (option_index >= 0),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (poll_id, telegram_id),
  FOREIGN KEY (poll_id) REFERENCES osbb_polls(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_osbb_poll_votes_poll ON osbb_poll_votes(poll_id, option_index);

CREATE TABLE IF NOT EXISTS osbb_announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  is_pinned INTEGER NOT NULL DEFAULT 0,
  created_by INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS osbb_reminder_logs (
  telegram_id INTEGER NOT NULL,
  period TEXT NOT NULL,
  sent_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (telegram_id, period)
);

-- Seed 2 demo announcements (idempotent by title)
INSERT INTO osbb_announcements (title, body, is_pinned, created_by)
SELECT
  'Плановий прийом показників лічильників',
  'Просимо передавати показники холодної та гарячої води, електроенергії й опалення щомісяця з 20 по 25 число через розділ «Показники лічильників».',
  1,
  8331424769
WHERE NOT EXISTS (
  SELECT 1 FROM osbb_announcements WHERE title = 'Плановий прийом показників лічильників'
);

INSERT INTO osbb_announcements (title, body, is_pinned, created_by)
SELECT
  'Озеленення двору у суботу о 10:00',
  'Запрошуємо мешканців на спільну толоку: висадка кущів біля дитячого майданчика та оновлення лавок. Рукавички й інвентар надає правління ОСББ.',
  0,
  8331424769
WHERE NOT EXISTS (
  SELECT 1 FROM osbb_announcements WHERE title = 'Озеленення двору у суботу о 10:00'
);

-- Seed 1 active resident poll (idempotent by question)
INSERT INTO osbb_polls (question, options_json, is_active, created_by)
SELECT
  'Яке покращення двору реалізувати в першу чергу?',
  '["Новий дитячий майданчик","Велопарковка з накриттям","Додаткове LED-освітлення","Зона відпочинку з лавками"]',
  1,
  8331424769
WHERE NOT EXISTS (
  SELECT 1 FROM osbb_polls WHERE question = 'Яке покращення двору реалізувати в першу чергу?'
);
