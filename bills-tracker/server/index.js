import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config, BUILD } from './config.js';
import { db, uid, nowIso, tx, settings, DEFAULT_SETTINGS } from './db.js';
import * as auth from './auth.js';
import { isDate, todayIn, addDays, addMonths, daysBetween } from './dates.js';
import { CATEGORIES, FREQUENCIES, decorate, allBills, occurrences, toBase, round2, REMINDER_DAYS } from './logic.js';
import { analyse } from './analysis.js';
import { runReminders, startScheduler } from './reminders.js';
import { sendMail, mailConfigured } from './mail.js';

auth.bootstrapAdmin();

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json',
};
const FILE_TYPES = { 'application/pdf': '.pdf', 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp' };
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'";

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const bad = msg => new HttpError(400, msg);
const send = (res, status, body, headers = {}) => {
  const json = typeof body !== 'string' && !Buffer.isBuffer(body);
  res.writeHead(status, { 'Content-Type': json ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(json ? JSON.stringify(body) : body);
};
async function readBody(req, max = 64 * 1024) {
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > max) throw new HttpError(413, 'Payload too large'); chunks.push(c); }
  if (!size) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw bad('Invalid JSON'); }
}

const COOKIE = 'hb_session';
const cookies = req => Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split(/=(.*)/s).slice(0, 2)).filter(c => c[0]));
const setCookie = (token, maxAge) => `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=${config.basePath || '/'}; Max-Age=${maxAge}${config.https ? '; Secure' : ''}`;

const hits = new Map();
function limit(req, bucket, max, windowMs) {
  const ip = config.https ? (req.headers['x-forwarded-for'] || '').split(',').pop().trim() || req.socket.remoteAddress : req.socket.remoteAddress;
  const key = `${bucket}:${ip}`, t = Date.now();
  const arr = (hits.get(key) || []).filter(x => t - x < windowMs);
  if (arr.length >= max) throw new HttpError(429, 'Too many attempts. Please wait a few minutes and try again.');
  arr.push(t); hits.set(key, arr);
}
setInterval(() => { const t = Date.now(); for (const [k, a] of hits) if (!a.some(x => t - x < 3600e3)) hits.delete(k); }, 600e3).unref();

// ---------- CSV ----------
const csvCell = x => { let s = String(x ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };   // blocks spreadsheet formula injection
const toCsv = (cols, rows) => '﻿' + [cols.map(c => csvCell(c[1])).join(','), ...rows.map(r => cols.map(c => csvCell(r[c[0]])).join(','))].join('\r\n');
const csvRes = (res, name, body) => send(res, 200, body, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"` });

// ---------- validation ----------
const str = (v, max, label, required = false) => {
  const s = String(v ?? '').trim();
  if (required && !s) throw bad(`${label} is required`);
  if (s.length > max) throw bad(`${label} is too long`);
  return s;
};
const num = (v, label) => { const n = Number(v); if (!Number.isFinite(n) || n < 0 || n > 1e12) throw bad(`${label} must be a valid amount`); return round2(n); };
const optDate = (v, label) => { if (v == null || v === '') return null; if (!isDate(v)) throw bad(`${label} must be a valid date`); return v; };
const reqDate = (v, label) => { if (!isDate(v)) throw bad(`${label} is required (YYYY-MM-DD)`); return v; };
const cur = v => { const c = String(v || '').trim().toUpperCase(); if (!/^[A-Z]{3}$/.test(c)) throw bad('Currency must be a 3-letter code such as NGN or USD'); return c; };
const fileRef = v => { if (!v) return null; if (!db.prepare('SELECT 1 FROM files WHERE id = ?').get(String(v))) throw bad('Attachment not found — upload it again'); return String(v); };
const email = v => { const e = String(v).trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) || e.length > 200) throw bad(`"${v}" is not a valid email address`); return e; };

function billFields(b) {
  if (!CATEGORIES.includes(b.category)) throw bad('Choose a category');
  if (!FREQUENCIES[b.frequency]) throw bad('Choose a payment frequency');
  return {
    name: str(b.name, 120, 'Bill name', true), category: b.category, provider: str(b.provider, 120, 'Provider'),
    amount: num(b.amount, 'Amount'), currency: cur(b.currency), frequency: b.frequency, interval_months: FREQUENCIES[b.frequency].months,
    next_due: reqDate(b.nextDue, 'Next due date'), last_renewal_date: optDate(b.lastRenewalDate, 'Last renewal date'),
    notes: str(b.notes, 2000, 'Notes'), file_id: fileRef(b.fileId),
    state: ['active', 'paused', 'cancelled'].includes(b.state) ? b.state : 'active',
  };
}

const ctx = () => { const s = settings.all(); return { s, today: todayIn(s.timezone) }; };
const getBill = id => { const b = db.prepare('SELECT * FROM bills WHERE id = ?').get(String(id)); if (!b) throw new HttpError(404, 'Bill not found'); return b; };
const paymentOut = p => ({
  id: p.id, billId: p.bill_id, billName: p.bill_name, category: p.category, provider: p.provider, paidDate: p.paid_date,
  amount: p.amount, currency: p.currency, reference: p.reference, fileId: p.file_id, fileName: p.file_name || null,
  settledDue: p.settled_due, nextDueAfter: p.next_due_after, renewal: !!p.renewal, notes: p.notes, recordedBy: p.recorded_by, createdAt: p.created_at,
});
const PAY_SELECT = 'SELECT p.*, f.name AS file_name FROM payments p LEFT JOIN files f ON f.id = p.file_id';

function queryPayments(q) {
  const where = [], args = [];
  if (q.billId) { where.push('p.bill_id = ?'); args.push(q.billId); }
  if (isDate(q.from)) { where.push('p.paid_date >= ?'); args.push(q.from); }
  if (isDate(q.to)) { where.push('p.paid_date <= ?'); args.push(q.to); }
  if (q.category && CATEGORIES.includes(q.category)) { where.push('p.category = ?'); args.push(q.category); }
  if (q.q) { where.push('(p.bill_name LIKE ? OR p.provider LIKE ? OR p.reference LIKE ?)'); const l = `%${String(q.q).replace(/[%_]/g, '')}%`; args.push(l, l, l); }
  return db.prepare(`${PAY_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY p.paid_date DESC, p.created_at DESC LIMIT 5000`).all(...args).map(paymentOut);
}

// ---------- routes ----------
const routes = [];
const route = (method, pattern, opts, handler) => {
  if (typeof opts === 'function') { handler = opts; opts = {}; }
  const keys = []; const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '$');
  routes.push({ method, re, keys, opts, handler });
};

route('POST', '/api/login', { public: true }, async ({ req, body, res }) => {
  limit(req, 'login', config.loginLimit, 15 * 60e3);
  const r = auth.login(body.email || '', body.password || '');
  if (!r) throw new HttpError(401, 'Incorrect email or password');
  return { user: r.user, headers: { 'Set-Cookie': setCookie(r.token, auth.SESSION_MS / 1000) } };
});
route('POST', '/api/logout', { public: true }, ({ token }) => { auth.logout(token); return { ok: true, headers: { 'Set-Cookie': setCookie('', 0) } }; });
route('GET', '/api/session', { public: true }, ({ user }) => {
  if (!user) return { user: null };
  const { s, today } = ctx();
  return { user, today, build: BUILD, categories: CATEGORIES, frequencies: Object.fromEntries(Object.entries(FREQUENCIES).map(([k, v]) => [k, v.label])), baseCurrency: s.baseCurrency };
});

route('GET', '/api/dashboard', () => {
  const { s, today } = ctx();
  const bills = allBills(today, s), active = bills.filter(b => b.state === 'active');
  const sum = list => round2(list.reduce((t, b) => t + (b.amountBase || 0), 0));
  const within = (a, b) => active.filter(x => x.daysToDue >= a && x.daysToDue <= b);
  const overdue = active.filter(b => b.daysToDue < 0);
  const missingRates = [...new Set(active.filter(b => b.annualBase == null).map(b => b.currency))];
  const annualBase = round2(active.reduce((t, b) => t + (b.annualBase || 0), 0));
  const cats = {};
  for (const b of active) { const c = cats[b.category] ||= { category: b.category, count: 0, annualBase: 0 }; c.count++; c.annualBase += b.annualBase || 0; }
  // 12-month cash outlook (overdue items land in the current month)
  const months = []; const startMonth = today.slice(0, 7);
  for (let i = 0; i < 12; i++) months.push({ month: addMonths(startMonth + '-01', i), amountBase: 0, count: 0 });
  const end = addMonths(startMonth + '-01', 12);
  for (const row of db.prepare("SELECT * FROM bills WHERE state = 'active'").all()) {
    for (const d of occurrences(row, addDays(end, -1))) {
      const m = months.find(x => x.month.slice(0, 7) === (d < today ? today : d).slice(0, 7)); if (!m) continue;
      m.amountBase += toBase(row.amount, row.currency, s) || 0; m.count++;
    }
  }
  const unread = db.prepare('SELECT COUNT(*) n FROM notifications WHERE read_at IS NULL').get().n;
  return {
    today, base: s.baseCurrency, missingRates,
    stats: {
      active: active.length, paused: bills.length - active.length,
      upcoming: { count: within(0, 60).length, amountBase: sum(within(0, 60)) },
      due30: { count: within(0, 30).length, amountBase: sum(within(0, 30)) },
      overdue: { count: overdue.length, amountBase: sum(overdue) },
      annualBase, monthlyBase: round2(annualBase / 12),
    },
    overdue, schedule: active.filter(b => b.daysToDue <= 90).slice(0, 40),
    byCategory: Object.values(cats).map(c => ({ ...c, annualBase: round2(c.annualBase) })).sort((a, b) => b.annualBase - a.annualBase),
    outlook: months.map(m => ({ ...m, amountBase: round2(m.amountBase) })),
    analysis: analyse(bills, s), unread,
  };
});

route('GET', '/api/bills', () => { const { s, today } = ctx(); return { today, bills: allBills(today, s) }; });
route('GET', '/api/bills/:id', ({ params }) => {
  const { s, today } = ctx(); const b = getBill(params.id);
  const file = b.file_id ? db.prepare('SELECT id, name FROM files WHERE id = ?').get(b.file_id) : null;
  return { bill: decorate(b, today, s), file, payments: queryPayments({ billId: b.id }) };
});
route('POST', '/api/bills', ({ body, user }) => {
  const f = billFields(body), t = nowIso();
  const lpDate = optDate(body.lastPaymentDate, 'Last payment date');
  const lpAmount = body.lastPaymentAmount === '' || body.lastPaymentAmount == null ? f.amount : num(body.lastPaymentAmount, 'Last payment amount');
  const id = uid();
  tx(() => {
    db.prepare(`INSERT INTO bills (id,name,category,provider,amount,currency,frequency,interval_months,anchor_day,last_payment_date,last_payment_amount,last_renewal_date,next_due,settled_for,state,notes,file_id,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id, f.name, f.category, f.provider, f.amount, f.currency, f.frequency, f.interval_months, Number(f.next_due.slice(8)),
      lpDate, lpDate ? lpAmount : null, f.last_renewal_date, f.next_due, lpDate ? f.next_due : null, f.state, f.notes, f.file_id, t, t);
    if (lpDate) db.prepare(`INSERT INTO payments (id,bill_id,bill_name,category,provider,paid_date,amount,currency,reference,file_id,settled_due,next_due_after,renewal,notes,recorded_by,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(uid(), id, f.name, f.category, f.provider, lpDate, lpAmount, f.currency, 'Prior record', null, null, f.next_due, 0, 'Entered when the bill was added', user.email, t);
  });
  const { s, today } = ctx(); return { bill: decorate(getBill(id), today, s) };
});
route('PUT', '/api/bills/:id', ({ params, body }) => {
  const cur0 = getBill(params.id), f = billFields(body);
  const anchor = f.next_due === cur0.next_due ? cur0.anchor_day : Number(f.next_due.slice(8));
  db.prepare(`UPDATE bills SET name=?,category=?,provider=?,amount=?,currency=?,frequency=?,interval_months=?,anchor_day=?,next_due=?,last_renewal_date=?,notes=?,file_id=?,state=?,updated_at=? WHERE id=?`)
    .run(f.name, f.category, f.provider, f.amount, f.currency, f.frequency, f.interval_months, anchor, f.next_due, f.last_renewal_date, f.notes, f.file_id, f.state, nowIso(), cur0.id);
  const { s, today } = ctx(); return { bill: decorate(getBill(cur0.id), today, s) };
});
route('DELETE', '/api/bills/:id', ({ params }) => {
  const b = getBill(params.id);
  if (db.prepare('SELECT 1 FROM payments WHERE bill_id = ?').get(b.id)) throw new HttpError(409, 'This bill has payment history, which is permanent. Mark it as Cancelled instead.');
  db.prepare('DELETE FROM bills WHERE id = ?').run(b.id); return { ok: true };
});

route('POST', '/api/bills/:id/pay', ({ params, body, user }) => {
  const b = getBill(params.id), { today } = ctx();
  const paidDate = reqDate(body.paidDate, 'Payment date');
  if (paidDate > addDays(today, 1)) throw bad('Payment date cannot be in the future');
  const amount = num(body.amount, 'Amount'), currency = cur(body.currency || b.currency);
  const nextDue = reqDate(body.nextDue, 'Next due date');
  if (nextDue <= b.next_due) throw bad(`The next due date must be after the date being paid (${b.next_due})`);
  const reference = str(body.reference, 120, 'Payment reference'), notes = str(body.notes, 1000, 'Notes'), file = fileRef(body.fileId);
  const id = uid();
  tx(() => {
    db.prepare(`INSERT INTO payments (id,bill_id,bill_name,category,provider,paid_date,amount,currency,reference,file_id,settled_due,next_due_after,renewal,notes,recorded_by,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id, b.id, b.name, b.category, b.provider, paidDate, amount, currency, reference, file, b.next_due, nextDue, body.renewal ? 1 : 0, notes, user.email, nowIso());
    db.prepare(`UPDATE bills SET last_payment_date=?, last_payment_amount=?, last_renewal_date=?, next_due=?, settled_for=?, anchor_day=?, amount=?, currency=?, updated_at=? WHERE id=?`)
      .run(paidDate, amount, body.renewal ? paidDate : b.last_renewal_date, nextDue, nextDue, Number(nextDue.slice(8)),
        body.updateAmount ? amount : b.amount, body.updateAmount ? currency : b.currency, nowIso(), b.id);
    db.prepare('UPDATE notifications SET read_at = COALESCE(read_at, ?) WHERE bill_id = ? AND due_date = ?').run(nowIso(), b.id, b.next_due);
  });
  const { s } = ctx();
  return { payment: paymentOut(db.prepare(`${PAY_SELECT} WHERE p.id = ?`).get(id)), bill: decorate(getBill(b.id), today, s) };
});

route('GET', '/api/payments', ({ url }) => {
  const q = Object.fromEntries(url.searchParams), payments = queryPayments(q), totals = {};
  for (const p of payments) totals[p.currency] = round2((totals[p.currency] || 0) + p.amount);
  return { payments, totals };
});

route('GET', '/api/notifications', () => ({
  unread: db.prepare('SELECT COUNT(*) n FROM notifications WHERE read_at IS NULL').get().n,
  items: db.prepare('SELECT id, bill_id AS billId, kind, level, title, body, email_status AS emailStatus, created_at AS createdAt, read_at AS readAt FROM notifications ORDER BY created_at DESC, rowid DESC LIMIT 60').all(),
}));
route('POST', '/api/notifications/read', () => { db.prepare('UPDATE notifications SET read_at = ? WHERE read_at IS NULL').run(nowIso()); return { ok: true }; });

// ---------- files ----------
route('POST', '/api/upload', { max: 8 * 1024 * 1024 }, ({ body }) => {
  const mime = String(body.type || ''), ext = FILE_TYPES[mime];
  if (!ext) throw bad('Only PDF, PNG, JPG or WebP files can be attached');
  const buf = Buffer.from(String(body.data || ''), 'base64');
  if (!buf.length) throw bad('The file is empty');
  if (buf.length > 5 * 1024 * 1024) throw bad('Files must be 5 MB or smaller');
  const magic = { '.pdf': '%PDF', '.png': '\x89PNG', '.jpg': '\xff\xd8\xff', '.webp': 'RIFF' }[ext];
  if (buf.subarray(0, magic.length).toString('latin1') !== magic) throw bad('The file contents do not match its type');
  const id = crypto.randomBytes(12).toString('hex'), name = str(body.name, 120, 'File name', true).replace(/[^\w.\- ()]/g, '_');
  fs.writeFileSync(path.join(config.dataDir, 'receipts', id + ext), buf);
  db.prepare('INSERT INTO files VALUES (?,?,?,?,?)').run(id, name, mime, buf.length, nowIso());
  return { file: { id, name } };
});
route('GET', '/api/files/:id', { raw: true }, ({ params, res }) => {
  const f = db.prepare('SELECT * FROM files WHERE id = ?').get(params.id);
  if (!f) throw new HttpError(404, 'File not found');
  const p = path.join(config.dataDir, 'receipts', f.id + FILE_TYPES[f.mime]);
  if (!fs.existsSync(p)) throw new HttpError(404, 'File not found');
  res.writeHead(200, { 'Content-Type': f.mime, 'Content-Length': f.size, 'Content-Disposition': `inline; filename="${f.name.replace(/"/g, '')}"`, 'Content-Security-Policy': 'sandbox', 'Cache-Control': 'private, max-age=300' });
  fs.createReadStream(p).pipe(res);
});

// ---------- exports ----------
route('GET', '/api/export/payments.csv', { raw: true }, ({ url, res }) => {
  const rows = queryPayments(Object.fromEntries(url.searchParams)).map(p => ({ ...p, renewal: p.renewal ? 'Yes' : 'No', receipt: p.fileName || '' }));
  csvRes(res, `hausaly-payment-history-${ctx().today}.csv`, toCsv([
    ['paidDate', 'Payment date'], ['billName', 'Bill'], ['category', 'Category'], ['provider', 'Provider'], ['amount', 'Amount'], ['currency', 'Currency'],
    ['reference', 'Payment reference'], ['settledDue', 'Due date paid'], ['nextDueAfter', 'Next due date set'], ['renewal', 'Renewal'], ['receipt', 'Receipt file'],
    ['notes', 'Notes'], ['recordedBy', 'Recorded by'], ['createdAt', 'Recorded at']], rows));
});
route('GET', '/api/export/bills.csv', { raw: true }, ({ res }) => {
  const { s, today } = ctx();
  csvRes(res, `hausaly-bills-register-${today}.csv`, toCsv([
    ['name', 'Bill'], ['category', 'Category'], ['provider', 'Provider'], ['amount', 'Amount'], ['currency', 'Currency'], ['frequencyLabel', 'Frequency'],
    ['annualNative', 'Annual cost (own currency)'], ['annualBase', `Annual cost (${s.baseCurrency})`], ['lastPaymentDate', 'Last payment date'], ['lastPaymentAmount', 'Last payment amount'],
    ['lastRenewalDate', 'Last renewal date'], ['nextDue', 'Next due'], ['status', 'Status'], ['notes', 'Notes']], allBills(today, s)));
});
route('GET', '/api/export/schedule.csv', { raw: true }, ({ res }) => {
  const { s, today } = ctx(), end = addMonths(today, 12), rows = [];
  for (const b of db.prepare("SELECT * FROM bills WHERE state = 'active'").all())
    for (const d of occurrences(b, end)) rows.push({ due: d, name: b.name, category: b.category, provider: b.provider, amount: b.amount, currency: b.currency, base: (v => v == null ? '' : round2(v))(toBase(b.amount, b.currency, s)), overdue: d < today ? 'Overdue' : '' });
  rows.sort((a, b) => a.due.localeCompare(b.due) || a.name.localeCompare(b.name));
  csvRes(res, `hausaly-payment-schedule-${today}.csv`, toCsv([['due', 'Due date'], ['name', 'Bill'], ['category', 'Category'], ['provider', 'Provider'], ['amount', 'Amount'], ['currency', 'Currency'], ['base', `Amount (${s.baseCurrency})`], ['overdue', 'Flag']], rows));
});

// ---------- settings & account ----------
const settingsOut = () => {
  const s = settings.all();
  return { ...s, emailConfigured: mailConfigured(), smtpHost: config.smtp.host, mailFrom: config.smtp.from, reminderDays: REMINDER_DAYS, company: config.company, build: BUILD };
};
route('GET', '/api/settings', () => settingsOut());
route('PUT', '/api/settings', ({ body }) => {
  const rates = {};
  const base = cur(body.baseCurrency ?? DEFAULT_SETTINGS.baseCurrency);
  for (const [k, v] of Object.entries(body.rates || {})) { const c = cur(k); if (c === base || v === '' || v == null) continue; const n = Number(v); if (!(n > 0)) throw bad(`Exchange rate for ${c} must be greater than 0`); rates[c] = n; }
  const emails = [...new Set((body.emails || []).map(email))];
  if (emails.length > 10) throw bad('At most 10 reminder recipients');
  const hour = Number(body.reminderHour), pct = Number(body.annualDiscountPct);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) throw bad('Reminder hour must be 0–23');
  if (!(pct >= 0 && pct <= 50)) throw bad('Annual discount assumption must be between 0 and 50');
  const tz = String(body.timezone || '').trim();
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch { throw bad('Unknown time zone (e.g. Africa/Lagos)'); }
  for (const [k, v] of Object.entries({ baseCurrency: base, rates, emails, reminderHour: hour, annualDiscountPct: pct, timezone: tz, emailEnabled: body.emailEnabled !== false })) settings.set(k, v);
  return settingsOut();
});
route('POST', '/api/settings/test-email', async ({ user }) => {
  const s = settings.all();
  if (!mailConfigured()) throw bad('Email is not set up on the server yet (SMTP_HOST / MAIL_FROM).');
  if (!s.emails.length) throw bad('Add at least one reminder recipient first.');
  try { await sendMail({ to: s.emails, subject: 'Hausaly Bills — test email', text: `This is a test message from the Bills Tracker, requested by ${user.email}. Reminders will arrive at this address.` }); }
  catch (e) { throw bad('Email failed: ' + e.message); }
  return { ok: true, sentTo: s.emails };
});
route('POST', '/api/reminders/run', async () => runReminders({ force: true }));
route('POST', '/api/account/password', ({ body, user }) => {
  const next = String(body.newPassword || '');
  if (next.length < 10) throw bad('The new password must be at least 10 characters');
  if (!auth.changePassword(user.id, body.currentPassword || '', next)) throw new HttpError(403, 'Current password is incorrect');
  return { ok: true, headers: { 'Set-Cookie': setCookie('', 0) } };
});
route('GET', '/api/users', () => ({ users: db.prepare('SELECT id, name, email, created_at AS createdAt FROM users ORDER BY created_at').all() }));
route('POST', '/api/users', ({ body }) => {
  const e = email(body.email), name = str(body.name, 80, 'Name', true), pw = String(body.password || '');
  if (pw.length < 10) throw bad('Password must be at least 10 characters');
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(e)) throw bad('That email already has an account');
  return { id: auth.createUser({ name, email: e, password: pw }) };
});
route('DELETE', '/api/users/:id', ({ params, user }) => {
  if (params.id === user.id) throw bad('You cannot remove your own account');
  db.prepare('DELETE FROM users WHERE id = ?').run(params.id); return { ok: true };
});

// ---------- dispatch ----------
async function handleApi(req, res, url) {
  try {
    const cookie = cookies(req)[COOKIE], user = auth.userFromToken(cookie);
    const method = req.method;
    let hit, params = {};
    for (const r of routes) {
      if (r.method !== method) continue;
      const m = r.re.exec(url.pathname); if (!m) continue;
      hit = r; r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); }); break;
    }
    if (!hit) throw new HttpError(404, 'Not found');
    if (!hit.opts.public && !user) throw new HttpError(401, 'Please sign in');
    if (method !== 'GET' && req.headers['x-requested-with'] !== 'hausaly-bills') throw new HttpError(403, 'Forbidden');
    const body = method === 'GET' ? {} : await readBody(req, hit.opts.max);
    const out = await hit.handler({ req, res, url, params, body, user, token: cookie });
    if (hit.opts.raw) return;
    const { headers, ...rest } = out ?? { ok: true };
    send(res, 200, rest, headers);
  } catch (e) {
    if (e instanceof HttpError) return send(res, e.status, { error: e.message });
    if (/Payment records are permanent/.test(e.message)) return send(res, 409, { error: 'Payment records are permanent and cannot be changed' });
    console.error(e); send(res, 500, { error: 'Internal server error' });
  }
}

function serveStatic(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
  let p; try { p = decodeURIComponent(url.pathname); } catch { return send(res, 400, 'Bad request'); }
  if (p === '/') p = '/index.html';
  const file = path.join(config.publicDir, path.normalize(p));
  if (!file.startsWith(config.publicDir + path.sep) || p.includes('\0')) return send(res, 403, 'Forbidden');
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'Not found');
    const ext = path.extname(file), type = MIME[ext] || 'application/octet-stream';
    if (ext === '.html') {
      const html = fs.readFileSync(file, 'utf8').replaceAll('{{BUILD}}', BUILD);
      res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' }); return res.end(req.method === 'HEAD' ? undefined : html);
    }
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Cache-Control': 'public, max-age=3600' });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

export const server = http.createServer((req, res) => {
  res.setHeader('Content-Security-Policy', CSP);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (config.https) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  const url = new URL(req.url, 'http://localhost'), bp = config.basePath;
  if (bp) {
    if (url.pathname === bp) { res.writeHead(301, { Location: bp + '/' + url.search }); return res.end(); }
    if (url.pathname.startsWith(bp + '/')) url.pathname = url.pathname.slice(bp.length);
  }
  if (url.pathname === '/api/health') return send(res, 200, { ok: true, build: BUILD });
  if (url.pathname.startsWith('/api/')) return handleApi(req, res, url);
  serveStatic(req, res, url);
});

if (import.meta.url === `file://${process.argv[1]}`) {
  server.listen(config.port, config.host, () => { console.log(`Hausaly Bills Tracker on http://${config.host}:${config.port}${config.basePath}/ (build ${BUILD})`); startScheduler(); });
}
export { startScheduler };
