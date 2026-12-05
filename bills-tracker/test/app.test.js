import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hb-test-'));
Object.assign(process.env, { DATA_DIR: dir, ADMIN_EMAIL: 'boss@example.com', ADMIN_PASSWORD: 'correct-horse-battery', LOGIN_RATE_LIMIT: '50' });
let base, server, cookie, mod;
before(async () => {
  mod = await import('../server/index.js'); server = mod.server;
  await new Promise(r => server.listen(0, r)); base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); fs.rmSync(dir, { recursive: true, force: true }); });

const call = async (method, url, body, ck = cookie) => {
  const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'hausaly-bills', ...(ck ? { Cookie: ck } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  return { status: r.status, body: j, headers: r.headers };
};
const { addDays, todayIn } = await import('../server/dates.js');
const today = todayIn('Africa/Lagos');
const bill = (o = {}) => ({ name: 'VPS', category: 'Hosting, VPS & Domains', provider: 'Hostinger', amount: 100, currency: 'NGN', frequency: 'annual', nextDue: addDays(today, 5), ...o });

test('API requires login; login works; wrong password fails', async () => {
  assert.equal((await call('GET', '/api/bills')).status, 401);
  assert.equal((await call('POST', '/api/login', { email: 'boss@example.com', password: 'nope' })).status, 401);
  const r = await call('POST', '/api/login', { email: 'boss@example.com', password: 'correct-horse-battery' });
  assert.equal(r.status, 200); assert.match(r.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
  cookie = r.headers.get('set-cookie').split(';')[0];
});
test('mutations need the CSRF header', async () => {
  const r = await fetch(base + '/api/bills', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: '{}' });
  assert.equal(r.status, 403);
});
test('validation rejects bad bills', async () => {
  assert.equal((await call('POST', '/api/bills', bill({ category: 'Furniture' }))).status, 400);
  assert.equal((await call('POST', '/api/bills', bill({ amount: -5 }))).status, 400);
  assert.equal((await call('POST', '/api/bills', bill({ nextDue: '2026-02-31' }))).status, 400);
});

let id;
test('create bill with a last payment creates a history record; pay advances due date and keeps old records', async () => {
  const c = await call('POST', '/api/bills', bill({ lastPaymentDate: addDays(today, -360), lastPaymentAmount: 80 }));
  assert.equal(c.status, 200); id = c.body.bill.id;
  assert.equal(c.body.bill.lastPaymentAmount, 80);
  assert.equal((await call('GET', '/api/payments')).body.payments.length, 1);
  const due = c.body.bill.nextDue, next = addDays(due, 365);
  assert.equal((await call('POST', `/api/bills/${id}/pay`, { paidDate: today, amount: 100, nextDue: due, reference: 'X1' })).status, 400, 'next due must move forward');
  const p = await call('POST', `/api/bills/${id}/pay`, { paidDate: today, amount: 120, nextDue: next, reference: 'TRX-1', renewal: true, updateAmount: true });
  assert.equal(p.status, 200); assert.equal(p.body.bill.nextDue, next); assert.equal(p.body.bill.amount, 120); assert.equal(p.body.bill.lastRenewalDate, today);
  const h = (await call('GET', `/api/bills/${id}`)).body;
  assert.equal(h.payments.length, 2); assert.equal(h.payments[0].reference, 'TRX-1'); assert.equal(h.payments[1].amount, 80);
});
test('payment records are permanent; billed with history cannot be deleted', async () => {
  const { db } = await import('../server/db.js');
  assert.throws(() => db.prepare('UPDATE payments SET amount = 1').run(), /permanent/);
  assert.throws(() => db.prepare('DELETE FROM payments').run(), /permanent/);
  assert.equal((await call('DELETE', `/api/bills/${id}`)).status, 409);
  const fresh = (await call('POST', '/api/bills', bill({ name: 'Mistake' }))).body.bill;
  assert.equal((await call('DELETE', `/api/bills/${fresh.id}`)).status, 200);
});
test('reminder schedule: 60/30/10, due date, then overdue weekly; monthly skips 60/30', async () => {
  const { reminderFor } = await import('../server/reminders.js');
  const mk = (days, m = 12) => ({ next_due: addDays(today, days), interval_months: m });
  assert.equal(reminderFor(mk(60), today).kind, 'd60'); assert.equal(reminderFor(mk(45), today).kind, 'd60');
  assert.equal(reminderFor(mk(30), today).kind, 'd30'); assert.equal(reminderFor(mk(10), today).kind, 'd10');
  assert.equal(reminderFor(mk(3), today).kind, 'd10'); assert.equal(reminderFor(mk(0), today).kind, 'd0');
  assert.equal(reminderFor(mk(-1), today).kind, 'overdue-0'); assert.equal(reminderFor(mk(-8), today).kind, 'overdue-1');
  assert.equal(reminderFor(mk(70), today), null);
});
test('running reminders creates in-app notifications once per milestone', async () => {
  await call('POST', '/api/bills', bill({ name: 'Domain', nextDue: addDays(today, 20) }));
  const a = (await call('POST', '/api/reminders/run')).body; assert.ok(a.created >= 1);
  const b = (await call('POST', '/api/reminders/run')).body; assert.equal(b.created, 0);
  const n = (await call('GET', '/api/notifications')).body; assert.ok(n.unread >= 1);
  await call('POST', '/api/notifications/read'); assert.equal((await call('GET', '/api/notifications')).body.unread, 0);
});
test('dashboard totals, exports and cost analysis', async () => {
  for (const n of ['Zoom A', 'Zoom B']) await call('POST', '/api/bills', bill({ name: n, provider: 'Zoomco', frequency: 'monthly', amount: 20000 }));
  await call('POST', '/api/bills', bill({ name: 'Cloud', frequency: 'monthly', amount: 10, currency: 'USD' }));
  const d = (await call('GET', '/api/dashboard')).body;
  assert.deepEqual(d.missingRates, ['USD']);
  assert.ok(d.stats.annualBase > 0 && d.outlook.length === 12);
  assert.ok(d.analysis.opportunities.length >= 1 && d.analysis.opportunities.length <= 3);
  const csv = await fetch(base + '/api/export/payments.csv', { headers: { Cookie: cookie } });
  assert.match(csv.headers.get('content-type'), /text\/csv/); assert.match(await csv.text(), /TRX-1/);
});
test('receipt upload is validated and served only to signed-in users', async () => {
  const pdf = Buffer.from('%PDF-1.4 test').toString('base64');
  assert.equal((await call('POST', '/api/upload', { name: 'x.pdf', type: 'application/pdf', data: Buffer.from('nope').toString('base64') })).status, 400);
  const u = await call('POST', '/api/upload', { name: 'r.pdf', type: 'application/pdf', data: pdf }); assert.equal(u.status, 200);
  assert.equal((await fetch(`${base}/api/files/${u.body.file.id}`)).status, 401);
  assert.equal((await fetch(`${base}/api/files/${u.body.file.id}`, { headers: { Cookie: cookie } })).status, 200);
});
test('SMTP client delivers a message to a fake server', async () => {
  const { sendMail } = await import('../server/mail.js');
  let data = '';
  const srv = net.createServer(s => {
    s.write('220 hi\r\n'); let inData = false, buf = '';
    s.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\r\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 2);
      if (inData) { if (l === '.') { inData = false; s.write('250 ok\r\n'); } else data += l + '\n'; }
      else if (/^EHLO/.test(l)) s.write('250 hi\r\n'); else if (l === 'DATA') { inData = true; s.write('354 go\r\n'); } else if (l === 'QUIT') s.end('221 bye\r\n'); else s.write('250 ok\r\n'); } });
  });
  await new Promise(r => srv.listen(0, r));
  await sendMail({ to: 'a@b.com', subject: 'Test ✓', text: 'hello' }, { host: '127.0.0.1', port: srv.address().port, from: 'Bills <x@y.com>', user: '', pass: '' });
  srv.close(); assert.match(data, /Subject: =\?UTF-8\?B\?/); assert.match(data, /To: a@b.com/);
});
