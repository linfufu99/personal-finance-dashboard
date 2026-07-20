CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  date TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('expense','income')),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  category TEXT NOT NULL,
  budget_group TEXT CHECK (budget_group IS NULL OR budget_group IN ('living','fun','fixed')),
  description TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_transactions_user_date ON transactions(user_id, date);
CREATE INDEX IF NOT EXISTS idx_transactions_user_type_date ON transactions(user_id, type, date);
CREATE INDEX IF NOT EXISTS idx_transactions_user_budget_date ON transactions(user_id, budget_group, date);

CREATE TABLE IF NOT EXISTS daily_totals (
  user_id TEXT NOT NULL,
  date TEXT NOT NULL,
  actual_expense_cents INTEGER NOT NULL CHECK (actual_expense_cents >= 0),
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, date)
);

CREATE TABLE IF NOT EXISTS asset_snapshots (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  date TEXT NOT NULL,
  total_assets_cents INTEGER NOT NULL CHECK (total_assets_cents >= 0),
  cash_cents INTEGER CHECK (cash_cents IS NULL OR cash_cents >= 0),
  wechat_cents INTEGER CHECK (wechat_cents IS NULL OR wechat_cents >= 0),
  alipay_cents INTEGER CHECK (alipay_cents IS NULL OR alipay_cents >= 0),
  bank_cents INTEGER CHECK (bank_cents IS NULL OR bank_cents >= 0),
  other_cents INTEGER CHECK (other_cents IS NULL OR other_cents >= 0),
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, date)
);

CREATE INDEX IF NOT EXISTS idx_asset_snapshots_user_date ON asset_snapshots(user_id, date);

CREATE TABLE IF NOT EXISTS monthly_budgets (
  user_id TEXT NOT NULL,
  month TEXT NOT NULL,
  living_budget_cents INTEGER NOT NULL CHECK (living_budget_cents >= 0),
  fun_budget_cents INTEGER NOT NULL CHECK (fun_budget_cents >= 0),
  fixed_budget_cents INTEGER NOT NULL CHECK (fixed_budget_cents >= 0),
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, month)
);

CREATE TABLE IF NOT EXISTS user_secrets (
  user_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  encrypted_value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, provider)
);

CREATE TABLE IF NOT EXISTS ai_reviews (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  summary TEXT NOT NULL,
  model TEXT NOT NULL,
  source_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ai_reviews_user_range ON ai_reviews(user_id, start_date, end_date, created_at);
