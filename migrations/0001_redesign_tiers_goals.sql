-- 改版 2026-12：等级、成交信息、目标设置、沟通方式
-- 执行：npx wrangler d1 migrations apply yihe-db --local   （本地）
--       npx wrangler d1 migrations apply yihe-db --remote  （线上，先于部署）
-- 注意：加列语句不能重复执行，不要用 --file 直接跑本文件

CREATE TABLE IF NOT EXISTS app_settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,              -- JSON
  updated_at TEXT DEFAULT (datetime('now'))
);

ALTER TABLE customers ADD COLUMN tier_override TEXT NOT NULL DEFAULT '';
ALTER TABLE customers ADD COLUMN actual_amount REAL NOT NULL DEFAULT 0;
ALTER TABLE customers ADD COLUMN closed_at TEXT NOT NULL DEFAULT '';
ALTER TABLE customers ADD COLUMN expected_close_month TEXT NOT NULL DEFAULT '';

ALTER TABLE follow_up_records ADD COLUMN contact_type TEXT NOT NULL DEFAULT '';
