DROP TABLE IF EXISTS entry_details;
--> statement-breakpoint
DROP TABLE IF EXISTS entries;
--> statement-breakpoint
CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phone TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'customer',
  status TEXT NOT NULL DEFAULT 'active',
  balance_da REAL NOT NULL DEFAULT 0,
  sim_type TEXT NOT NULL DEFAULT 'eSIM · 5G ready',
  account_type TEXT NOT NULL DEFAULT 'prepaid',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE otp_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phone TEXT NOT NULL,
  code TEXT NOT NULL,
  purpose TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE packages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  name_ar TEXT NOT NULL, name_fr TEXT NOT NULL, name_en TEXT NOT NULL,
  desc_ar TEXT NOT NULL DEFAULT '', desc_fr TEXT NOT NULL DEFAULT '', desc_en TEXT NOT NULL DEFAULT '',
  price_da REAL NOT NULL,
  data_gb REAL NOT NULL DEFAULT 0,
  call_min INTEGER NOT NULL DEFAULT 0,
  sms_count INTEGER NOT NULL DEFAULT 0,
  validity_days INTEGER NOT NULL,
  published INTEGER NOT NULL DEFAULT 1,
  popular INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  package_id INTEGER REFERENCES packages(id),
  package_name_ar TEXT NOT NULL, package_name_fr TEXT NOT NULL, package_name_en TEXT NOT NULL,
  data_total_gb REAL NOT NULL DEFAULT 0, data_used_gb REAL NOT NULL DEFAULT 0,
  call_total_min INTEGER NOT NULL DEFAULT 0, call_used_min INTEGER NOT NULL DEFAULT 0,
  sms_total INTEGER NOT NULL DEFAULT 0, sms_used INTEGER NOT NULL DEFAULT 0,
  starts_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  type TEXT NOT NULL,
  title_ar TEXT NOT NULL, title_fr TEXT NOT NULL, title_en TEXT NOT NULL,
  amount_da REAL NOT NULL,
  method TEXT NOT NULL DEFAULT 'demo_card',
  status TEXT NOT NULL DEFAULT 'completed',
  reference TEXT NOT NULL UNIQUE,
  target_phone TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  number TEXT NOT NULL UNIQUE,
  period_label TEXT NOT NULL,
  amount_da REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'unpaid',
  issued_at INTEGER NOT NULL, due_at INTEGER NOT NULL, paid_at INTEGER,
  details_json TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE complaints (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  reference TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  subject TEXT NOT NULL,
  details TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'submitted',
  attachment_key TEXT, attachment_name TEXT,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE complaint_replies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  complaint_id INTEGER NOT NULL REFERENCES complaints(id),
  author_role TEXT NOT NULL,
  author_name TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  category TEXT NOT NULL DEFAULT 'announcement',
  title_ar TEXT NOT NULL, title_fr TEXT NOT NULL DEFAULT '', title_en TEXT NOT NULL DEFAULT '',
  body_ar TEXT NOT NULL DEFAULT '', body_fr TEXT NOT NULL DEFAULT '', body_en TEXT NOT NULL DEFAULT '',
  read INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE user_settings (
  user_id INTEGER PRIMARY KEY REFERENCES users(id),
  language TEXT NOT NULL DEFAULT 'ar',
  theme TEXT NOT NULL DEFAULT 'system',
  push_enabled INTEGER NOT NULL DEFAULT 1
);
--> statement-breakpoint
CREATE TABLE agencies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  place_id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  address TEXT NOT NULL DEFAULT '',
  locality TEXT NOT NULL DEFAULT '',
  region TEXT NOT NULL DEFAULT '',
  lat REAL NOT NULL, lng REAL NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  hours_json TEXT NOT NULL DEFAULT '[]'
);
--> statement-breakpoint
CREATE TABLE offers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title_ar TEXT NOT NULL, title_fr TEXT NOT NULL, title_en TEXT NOT NULL,
  desc_ar TEXT NOT NULL DEFAULT '', desc_fr TEXT NOT NULL DEFAULT '', desc_en TEXT NOT NULL DEFAULT '',
  price_da REAL,
  validity_ar TEXT NOT NULL DEFAULT '', validity_fr TEXT NOT NULL DEFAULT '', validity_en TEXT NOT NULL DEFAULT '',
  benefits_ar TEXT NOT NULL DEFAULT '', benefits_fr TEXT NOT NULL DEFAULT '', benefits_en TEXT NOT NULL DEFAULT '',
  terms_ar TEXT NOT NULL DEFAULT '', terms_fr TEXT NOT NULL DEFAULT '', terms_en TEXT NOT NULL DEFAULT '',
  image_key TEXT NOT NULL DEFAULT '5g',
  package_slug TEXT,
  published INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE consumption_days (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  day TEXT NOT NULL,
  data_gb REAL NOT NULL DEFAULT 0,
  call_min INTEGER NOT NULL DEFAULT 0,
  sms_count INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE INDEX idx_sessions_user ON sessions(user_id);
--> statement-breakpoint
CREATE INDEX idx_subscriptions_user ON subscriptions(user_id, status);
--> statement-breakpoint
CREATE INDEX idx_transactions_user ON transactions(user_id, created_at);
--> statement-breakpoint
CREATE INDEX idx_invoices_user ON invoices(user_id);
--> statement-breakpoint
CREATE INDEX idx_complaints_user ON complaints(user_id);
--> statement-breakpoint
CREATE INDEX idx_replies_complaint ON complaint_replies(complaint_id);
--> statement-breakpoint
CREATE INDEX idx_notifications_user ON notifications(user_id, read);
--> statement-breakpoint
CREATE INDEX idx_consumption_user_day ON consumption_days(user_id, day);
--> statement-breakpoint
CREATE INDEX idx_otp_phone ON otp_codes(phone, purpose);
