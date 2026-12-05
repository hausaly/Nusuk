import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';

fs.mkdirSync(path.join(config.dataDir, 'receipts'), { recursive: true });
export const db = new DatabaseSync(path.join(config.dataDir, 'bills.db'));
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
  pass_hash TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS files (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS bills (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL, category TEXT NOT NULL, provider TEXT NOT NULL DEFAULT '',
  amount REAL NOT NULL, currency TEXT NOT NULL, frequency TEXT NOT NULL, interval_months INTEGER NOT NULL,
  anchor_day INTEGER,
  last_payment_date TEXT, last_payment_amount REAL, last_renewal_date TEXT,
  next_due TEXT NOT NULL,
  settled_for TEXT,                       -- the next_due value set by the latest confirmed payment
  state TEXT NOT NULL DEFAULT 'active' CHECK (state IN ('active','paused','cancelled')),
  notes TEXT NOT NULL DEFAULT '', file_id TEXT REFERENCES files(id),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS bills_due ON bills(state, next_due);
-- Payment history is append-only: triggers below forbid UPDATE and DELETE.
CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  bill_id TEXT NOT NULL REFERENCES bills(id) ON DELETE RESTRICT,
  bill_name TEXT NOT NULL, category TEXT NOT NULL, provider TEXT NOT NULL DEFAULT '',
  paid_date TEXT NOT NULL, amount REAL NOT NULL, currency TEXT NOT NULL,
  reference TEXT NOT NULL DEFAULT '', file_id TEXT REFERENCES files(id),
  settled_due TEXT, next_due_after TEXT, renewal INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '', recorded_by TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS payments_bill ON payments(bill_id, paid_date);
CREATE INDEX IF NOT EXISTS payments_date ON payments(paid_date);
CREATE TRIGGER IF NOT EXISTS payments_no_update BEFORE UPDATE ON payments
  BEGIN SELECT RAISE(ABORT, 'Payment records are permanent and cannot be changed'); END;
CREATE TRIGGER IF NOT EXISTS payments_no_delete BEFORE DELETE ON payments
  BEGIN SELECT RAISE(ABORT, 'Payment records are permanent and cannot be deleted'); END;
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY, bill_id TEXT REFERENCES bills(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, due_date TEXT, level TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL,
  email_status TEXT NOT NULL DEFAULT 'off', created_at TEXT NOT NULL, read_at TEXT
);
CREATE INDEX IF NOT EXISTS notif_created ON notifications(created_at);
CREATE TABLE IF NOT EXISTS reminder_log (
  bill_id TEXT NOT NULL, due_date TEXT NOT NULL, kind TEXT NOT NULL, sent_at TEXT NOT NULL,
  PRIMARY KEY (bill_id, due_date, kind)
);
`);

export const uid = () => crypto.randomBytes(8).toString('hex');
export const nowIso = () => new Date().toISOString();

export function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

export const DEFAULT_SETTINGS = {
  baseCurrency: 'NGN',
  rates: {},                    // { USD: 1500 } = 1 USD is 1500 units of the base currency
  timezone: 'Africa/Lagos',
  reminderHour: 8,
  emails: [],
  emailEnabled: true,
  annualDiscountPct: 15,        // assumption used for the "switch to annual billing" estimate
  lastReminderRun: '',
};
export const settings = {
  all() {
    const stored = Object.fromEntries(db.prepare('SELECT key, value FROM settings').all().map(r => [r.key, JSON.parse(r.value)]));
    return { ...DEFAULT_SETTINGS, ...stored };
  },
  set(key, value) {
    db.prepare('INSERT INTO settings VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, JSON.stringify(value));
  },
};
