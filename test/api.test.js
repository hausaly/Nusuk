import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nusuk-test-'));
process.env.DATA_DIR = dir;
process.env.ADMIN_EMAIL = 'boss@example.com';
process.env.ADMIN_PASSWORD = 'correct-horse-battery';
process.env.PORT = '0';
process.env.PAYMENT_SIMULATION = '1';
process.env.ORDER_RATE_LIMIT = '200';
process.env.LOGIN_RATE_LIMIT = '20';
delete process.env.PAYSTACK_SECRET_KEY;

let base, server;
before(async () => {
  ({ server } = await import('../server/index.js'));
  await new Promise(r => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); fs.rmSync(dir, { recursive: true, force: true }); });

const call = async (method, url, body, cookie) => {
  const r = await fetch(base + url, {
    method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const ct = r.headers.get('content-type') || '';
  return { status: r.status, headers: r.headers, body: ct.includes('json') ? await r.json() : await r.text() };
};
const good = { service: 'UEA O.1 Capacity Building', mode: ['Online (Virtual)'], firstName: 'Aisha', lastName: 'Bello', email: 'a@b.ng', phone: '+2348131227047', company: 'Raudah', role: 'CEO' };
let cookie;
const login = async (email = 'boss@example.com', password = 'correct-horse-battery') => {
  const r = await call('POST', '/api/auth/login', { email, password });
  return { r, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
};

const dayStr = n => { const d = new Date(Date.now() + n * 86400000); return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(d); };
const hotelRow = (o = {}) => ({ name: 'Test Hotel', city: 'Makkah', address: 'Ajyad Rd', distanceM: 300, stars: 4, roomType: 'Double Room', capacity: 3, facilities: 'Wi-Fi, Breakfast', cost: 100, currency: 'SAR', markupPct: 10, markupFixed: 1000, ...o });

test('static site and security headers', async () => {
  const r = await call('GET', '/');
  assert.equal(r.status, 200);
  assert.match(r.body, /Beyond Compliance/);
  assert.ok(r.headers.get('content-security-policy'));
  assert.equal((await call('GET', '/img/logo.jpg')).status, 200);
  for (const p of ['/../server/config.js', '/%2e%2e/server/config.js', '/..%2fserver/config.js', '/css/..%2f..%2fpackage.json']) {
    const { status, body } = await new Promise((resolve, reject) => {
      http.get({ host: '127.0.0.1', port: server.address().port, path: p }, res => {
        let b = ''; res.on('data', d => (b += d)); res.on('end', () => resolve({ status: res.statusCode, body: b }));
      }).on('error', reject);
    });
    assert.ok([403, 404].includes(status), `${p} -> ${status}`);
    assert.doesNotMatch(body, /ADMIN_PASSWORD|"name": "nusuk-consult"/);
  }
});

test('request validation', async () => {
  const r = await call('POST', '/api/requests', { ...good, email: 'nope', mode: [], service: 'x' });
  assert.equal(r.status, 422);
  assert.deepEqual(Object.keys(r.body.errors).sort(), ['em', 'md', 'sv']);
});

test('admin endpoints require auth', async () => {
  for (const u of ['/api/admin/requests', '/api/admin/summary', '/api/admin/users', '/api/admin/requests.csv', '/api/admin/orders', '/api/admin/hotels', '/api/admin/hotels-template.xlsx'])
    assert.equal((await call('GET', u)).status, 401, u);
});

test('login rejects bad credentials, accepts good ones', async () => {
  assert.equal((await login('boss@example.com', 'wrong')).r.status, 401);
  const ok = await login();
  assert.equal(ok.r.status, 200);
  assert.match(ok.r.headers.get('set-cookie'), /HttpOnly.*SameSite=Strict/);
  cookie = ok.cookie;
  assert.equal((await call('GET', '/api/auth/me', null, cookie)).body.user.email, 'boss@example.com');
});

test('service request lifecycle', async () => {
  const sub = await call('POST', '/api/requests', good);
  assert.equal(sub.status, 200);
  const list = await call('GET', '/api/admin/requests', null, cookie);
  assert.equal(list.body.items.length, 1);
  const id = list.body.items[0].id;
  assert.equal(list.body.items[0].status, 'New');
  assert.equal((await call('PATCH', `/api/admin/requests/${id}`, { status: 'Bogus' }, cookie)).status, 422);
  const p = await call('PATCH', `/api/admin/requests/${id}`, { status: 'Contacted', notes: 'called' }, cookie);
  assert.equal(p.body.status, 'Contacted'); assert.equal(p.body.notes, 'called');
  assert.equal((await call('GET', '/api/admin/summary', null, cookie)).body.requests, 1);
  const csv = await call('GET', '/api/admin/requests.csv', null, cookie);
  assert.match(csv.headers.get('content-disposition'), /attachment/);
  assert.match(csv.body, /Aisha/);
  assert.equal((await call('DELETE', `/api/admin/requests/${id}`, null, cookie)).status, 200);
  assert.equal((await call('GET', '/api/admin/requests', null, cookie)).body.items.length, 0);
});

test('CSV neutralises formula injection', async () => {
  await call('POST', '/api/requests', { ...good, company: '=HYPERLINK("http://evil")' });
  const csv = await call('GET', '/api/admin/requests.csv', null, cookie);
  assert.match(csv.body, /"'=HYPERLINK/);
});

test('honeypot silently drops bots', async () => {
  const before = (await call('GET', '/api/admin/requests', null, cookie)).body.items.length;
  assert.equal((await call('POST', '/api/requests', { ...good, website: 'spam.com' })).status, 200);
  assert.equal((await call('GET', '/api/admin/requests', null, cookie)).body.items.length, before);
});

test('settings and public links', async () => {
  assert.equal((await call('PUT', '/api/admin/settings', { brochures: { 2: 'javascript:alert(1)' } }, cookie)).status, 422);
  await call('PUT', '/api/admin/settings', { brochures: { 2: 'https://example.com/b.pdf' }, youtube: { 1: 'https://youtu.be/x' } }, cookie);
  assert.equal((await call('PUT', '/api/admin/settings', { fxRate: 'abc' }, cookie)).status, 422);
  assert.equal((await call('PUT', '/api/admin/settings', { fxRate: '-5' }, cookie)).status, 422);
  await call('PUT', '/api/admin/settings', { brochures: { 2: 'https://example.com/b.pdf' }, youtube: { 1: 'https://youtu.be/x' }, fxRate: '412.456' }, cookie);
  assert.equal((await call('GET', '/api/public-settings')).body.fxRate, 412.46);
  const pub = await call('GET', '/api/public-settings');
  assert.equal(pub.body.brochures[2], true);          // link itself is released only after an email is given
});

test('users: staff role is restricted, last admin protected, password change revokes sessions', async () => {
  const created = await call('POST', '/api/admin/users', { name: 'Staffer', email: 'staff@example.com', role: 'staff', password: 'a-long-password' }, cookie);
  assert.equal(created.status, 200);
  assert.equal((await call('POST', '/api/admin/users', { name: 'x', email: 'staff@example.com', role: 'staff', password: 'a-long-password' }, cookie)).status, 422);
  assert.equal((await call('POST', '/api/admin/users', { name: 'x', email: 'y@example.com', role: 'staff', password: 'short' }, cookie)).status, 422);

  const s = await login('staff@example.com', 'a-long-password');
  assert.equal(s.r.status, 200);
  assert.equal((await call('GET', '/api/admin/requests', null, s.cookie)).status, 200);
  assert.equal((await call('GET', '/api/admin/users', null, s.cookie)).status, 403);
  assert.equal((await call('PUT', '/api/admin/settings', {}, s.cookie)).status, 403);

  const staffId = created.body.items.find(u => u.email === 'staff@example.com').id;
  const adminId = created.body.items.find(u => u.email === 'boss@example.com').id;
  assert.equal((await call('PUT', `/api/admin/users/${adminId}`, { name: 'A', email: 'boss@example.com', role: 'staff' }, cookie)).status, 422);
  assert.equal((await call('DELETE', `/api/admin/users/${adminId}`, null, cookie)).status, 422);
  await call('PUT', `/api/admin/users/${staffId}`, { name: 'Staffer', email: 'staff@example.com', role: 'staff', password: 'another-long-one' }, cookie);
  assert.equal((await call('GET', '/api/auth/me', null, s.cookie)).body.user, null);
  assert.equal((await call('DELETE', `/api/admin/users/${staffId}`, null, cookie)).status, 200);
});

test('logout invalidates the session; cross-origin writes are blocked', async () => {
  const x = await fetch(base + '/api/requests', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' }, body: JSON.stringify(good) });
  assert.equal(x.status, 403);
  const { cookie: c } = await login();
  await call('POST', '/api/auth/logout', null, c);
  assert.equal((await call('GET', '/api/admin/summary', null, c)).status, 401);
});

test('guide area: guide logs in, sees only their own bookings, accepts or declines, and cannot reach the admin API', async () => {
  const mk = async (name, email) => { const u = await call('POST', '/api/admin/users', { name, email, role: 'guide', password: 'guide-password-123' }, cookie); assert.equal(u.status, 200); return u.body.items.find(x => x.email === email).id; };
  const g1 = await mk('Usman Daudawa', 'usman@example.com'), g2 = await mk('Other Guide', 'other@example.com');
  assert.equal((await call('POST', '/api/admin/special-offers/mutawef', { title: 'X', description: 'd', sightseeing: 'Masjid Quba', price: '1000', guideId: 'nope' }, cookie)).status, 422);
  const offer = (guide) => call('POST', '/api/admin/special-offers/mutawef', { title: 'Guide ' + guide, description: 'Guided ziyarah', sightseeing: 'Masjid Quba\nMount Uhud', price: '10000', guideId: guide }, cookie).then(r => r.body);
  const o1 = await offer(g1), o2 = await offer(g2);
  const customer = { fullName: 'Hauwa Sani', phone: '+2348131227047', email: 'h@example.com', country: 'Nigeria', gender: 'Female' };
  const place = (o) => call('POST', '/api/orders/mutawef', { offerId: o.id, stops: ['Masjid Quba'], people: 2, meetingPoint: 'Hotel lobby', customer, payMode: 'later' }).then(r => r.body);
  const b1 = await place(o1), b2 = await place(o1), b3 = await place(o2);
  const guide = (await login('usman@example.com', 'guide-password-123')); assert.equal(guide.r.status, 200); assert.equal(guide.r.body.user.role, 'guide');
  const list = (await call('GET', '/api/guide/bookings', null, guide.cookie)).body;
  assert.deepEqual(list.items.map(i => i.bookingId).sort(), [b1.bookingId, b2.bookingId].sort()); assert.equal(list.pending, 2);
  assert.ok(list.items[0].customer.phone && !('token' in list.items[0]));
  const id1 = list.items.find(i => i.bookingId === b1.bookingId).id, id2 = list.items.find(i => i.bookingId === b2.bookingId).id;
  const acc = await call('POST', `/api/guide/bookings/${id1}/respond`, { action: 'accept' }, guide.cookie); assert.equal(acc.status, 200); assert.equal(acc.body.guideStatus, 'Accepted');
  assert.equal((await call('POST', `/api/guide/bookings/${id1}/respond`, { action: 'decline', note: 'changed my mind' }, guide.cookie)).status, 409);
  assert.equal((await call('POST', `/api/guide/bookings/${id2}/respond`, { action: 'decline' }, guide.cookie)).status, 422);   // reason required
  assert.equal((await call('POST', `/api/guide/bookings/${id2}/respond`, { action: 'decline', note: 'Not available that day' }, guide.cookie)).body.guideStatus, 'Declined');
  // a different guide cannot answer someone else's booking; guides cannot use admin or staff APIs
  const other = await login('other@example.com', 'guide-password-123');
  assert.equal((await call('POST', `/api/guide/bookings/${id1}/respond`, { action: 'accept' }, other.cookie)).status, 404);
  assert.equal((await call('GET', '/api/guide/bookings', null, other.cookie)).body.items.length, 1);
  for (const url of ['/api/admin/orders', '/api/admin/summary', '/api/admin/leads', '/api/admin/users']) assert.equal((await call('GET', url, null, guide.cookie)).status, 403, url);
  assert.equal((await call('GET', '/api/guide/bookings')).status, 401);
  assert.equal((await call('GET', '/api/guide/bookings', null, cookie)).status, 200);   // staff/admin are not blocked from it, they simply own no bookings
  const adminOrders = (await call('GET', '/api/admin/orders', null, cookie)).body.items;
  assert.equal(adminOrders.find(o => o.bookingId === b1.bookingId).guideStatus, 'Accepted');
  assert.equal(adminOrders.find(o => o.bookingId === b3.bookingId).guideStatus, undefined);
  for (const o of [o1, o2]) await call('DELETE', `/api/admin/special-offers/mutawef/${o.id}`, null, cookie);
});

test('hotel provider is visible to admin and staff only (not guides, not customers)', async () => {
  const hr = await call('POST', '/api/admin/hotels', hotelRow({ name: 'Staff Provider Hotel', cost: 30000, currency: 'NGN', provider: 'Laith' }), cookie);
  assert.equal(hr.status, 200);
  const s = { city: hr.body.city, checkIn: dayStr(60), checkOut: dayStr(62), adults: 2, children: 0, rooms: 1 };
  const o = await call('POST', '/api/orders/hotel', { ...s, hotelId: hr.body.id, payMode: 'later', customer: { fullName: 'Vis Tester', phone: '+2348031112222', email: 'v@t.ng', country: 'Nigeria', gender: 'Male' } });
  assert.equal(o.status, 200);
  const mkS = await call('POST', '/api/admin/users', { name: 'Prov Staff', email: 'provstaff@example.com', role: 'staff', password: 'a-long-password' }, cookie);
  assert.equal(mkS.status, 200, JSON.stringify(mkS.body));
  const mkG = await call('POST', '/api/admin/users', { name: 'Prov Guide', email: 'provguide@example.com', role: 'guide', password: 'guide-password-123' }, cookie);
  assert.equal(mkG.status, 200, JSON.stringify(mkG.body));
  const staff = await login('provstaff@example.com', 'a-long-password'), guide = await login('provguide@example.com', 'guide-password-123');
  assert.equal(staff.r.status, 200, 'staff login ' + staff.r.status + JSON.stringify(staff.r.body)); assert.equal(guide.r.status, 200, 'guide login');
  // staff see it in both the hotel list and the orders
  assert.equal((await call('GET', '/api/admin/hotels', null, staff.cookie)).body.items.find(h => h.id === hr.body.id).provider, 'Laith');
  assert.equal((await call('GET', '/api/admin/orders', null, staff.cookie)).body.items.find(x => x.bookingId === o.body.bookingId).hotelProvider, 'Laith');
  // guides and anonymous visitors are refused
  for (const c of [guide.cookie, undefined]) for (const url of ['/api/admin/hotels', '/api/admin/orders']) assert.ok([401, 403].includes((await call('GET', url, null, c)).status), url);
  // customer-facing responses never contain it
  const slip = await call('GET', `/api/orders/${o.body.bookingId}/slip?t=${encodeURIComponent(o.body.token)}`);
  assert.ok(!JSON.stringify(slip.body).includes('Laith'));
  assert.ok(!JSON.stringify((await call('GET', '/api/hotels/search?' + new URLSearchParams(s))).body).includes('Laith'));
  assert.ok(!JSON.stringify((await call('GET', '/api/hotels/featured')).body).includes('Laith'));
  // leave no trace for the tests that follow
  const adm = (await call('GET', '/api/admin/orders', null, cookie)).body.items.find(x => x.bookingId === o.body.bookingId);
  await call('DELETE', '/api/admin/orders/' + adm.id, null, cookie); await call('DELETE', '/api/admin/hotels/' + hr.body.id, null, cookie);
  for (const u of (await call('GET', '/api/admin/users', null, cookie)).body.items.filter(x => /^prov(staff|guide)@/.test(x.email))) await call('DELETE', '/api/admin/users/' + u.id, null, cookie);
});

test('login is rate limited', async () => {
  let last;
  for (let i = 0; i < 25; i++) last = (await login('boss@example.com', 'bad' + i)).r.status;
  assert.equal(last, 429);
});

test('works when mounted under BASE_PATH', async () => {
  const { spawn } = await import('node:child_process');
  const d2 = fs.mkdtempSync(path.join(os.tmpdir(), 'nusuk-bp-'));
  const port = 3900 + Math.floor(Math.random() * 90);
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/index.js'], {
    env: { ...process.env, PORT: String(port), DATA_DIR: d2, BASE_PATH: '/nusuk', ADMIN_PASSWORD: 'correct-horse-battery' }, stdio: 'ignore' });
  try {
    const b = `http://127.0.0.1:${port}/nusuk`;
    for (let i = 0; i < 30; i++) { try { await fetch(b + '/api/health'); break; } catch { await new Promise(r => setTimeout(r, 100)); } }
    const redirect = await fetch(b, { redirect: 'manual' });
    assert.equal(redirect.status, 301); assert.equal(redirect.headers.get('location'), '/nusuk/');
    assert.equal((await fetch(b + '/')).status, 200);
    assert.equal((await fetch(b + '/css/style.css')).status, 200);
    assert.equal((await fetch(`http://127.0.0.1:${port}/api/health`)).status, 200);   // prefix already stripped by host
    const l = await fetch(b + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'boss@example.com', password: 'correct-horse-battery' }) });
    assert.equal(l.status, 200);
    assert.match(l.headers.get('set-cookie'), /Path=\/nusuk;/);
  } finally { child.kill(); fs.rmSync(d2, { recursive: true, force: true }); }
});

// ================= DIY booking =================
let hotelId;

test('hotel inventory: CRUD, validation and pricing', async () => {
  assert.equal((await call('POST', '/api/admin/hotels', hotelRow({ city: 'Lagos' }), cookie)).status, 422);
  assert.equal((await call('POST', '/api/admin/hotels', hotelRow({ cost: 0 }), cookie)).status, 422);
  const c = await call('POST', '/api/admin/hotels', hotelRow(), cookie);
  assert.equal(c.status, 200); hotelId = c.body.id; assert.deepEqual(c.body.facilities, ['Wi-Fi', 'Breakfast']);
  await call('POST', '/api/admin/hotels', hotelRow({ name: 'Cheap Inn', cost: 50, markupPct: 0, markupFixed: 0, distanceM: 900 }), cookie);
  await call('POST', '/api/admin/hotels', hotelRow({ name: 'Naira Hotel', cost: 20000, currency: 'NGN', markupPct: 5, markupFixed: 0 }), cookie);
  await call('POST', '/api/admin/hotels', hotelRow({ name: 'Madinah Stay', city: 'Madinah' }), cookie);
  await call('POST', '/api/admin/hotels', hotelRow({ name: 'Inactive', active: false, cost: 1 }), cookie);
  await call('POST', '/api/admin/hotels', hotelRow({ name: 'Seasonal', cost: 10, validFrom: dayStr(100), validTo: dayStr(120) }), cookie);
  const u = await call('PUT', `/api/admin/hotels/${hotelId}`, { distanceM: 250 }, cookie);
  assert.equal(u.body.distanceM, 250); assert.equal(u.body.name, 'Test Hotel');
});

test('hotel search: restricted cities, sorted by lowest price, FX-aware, validity & capacity', async () => {
  const q = (o = {}) => new URLSearchParams({ city: 'Makkah', checkIn: dayStr(10), checkOut: dayStr(13), adults: 2, children: 0, rooms: 1, ...o });
  assert.equal((await call('GET', '/api/hotels/search?' + q({ city: 'Dubai' }))).status, 422);
  assert.equal((await call('GET', '/api/hotels/search?' + q({ checkIn: dayStr(-3), checkOut: dayStr(2) }))).status, 422);
  assert.equal((await call('GET', '/api/hotels/search?' + q({ checkOut: dayStr(10) }))).status, 422);
  // No FX rate → SAR rates are hidden, NGN rate shows
  await call('PUT', '/api/admin/settings', { fxRate: '', markupPct: '0', markupFixed: '0' }, cookie);
  let r = await call('GET', '/api/hotels/search?' + q());
  assert.deepEqual(r.body.results.map(h => h.name), ['Naira Hotel']);
  assert.equal(r.body.results[0].total, 21000 * 3);
  await call('PUT', '/api/admin/settings', { fxRate: '400', markupPct: '10', markupFixed: '0' }, cookie);
  r = await call('GET', '/api/hotels/search?' + q());
  const names = r.body.results.map(h => h.name);
  assert.deepEqual(names, ['Cheap Inn', 'Naira Hotel', 'Test Hotel']);      // ₦20,000 < ₦21,000 < ₦45,000 per night
  assert.ok(r.body.results.every((h, i, a) => i === 0 || a[i - 1].total <= h.total), 'ascending by total');
  const test = r.body.results.find(h => h.name === 'Test Hotel');
  assert.equal(test.perNight, Math.round(100 * 400 * 1.1 + 1000)); assert.equal(test.nights, 3); assert.equal(test.total, test.perNight * 3);
  assert.match(test.distance, /250 m to Masjid Al-Haram/);
  r = await call('GET', '/api/hotels/search?' + q({ city: 'Madinah' }));
  assert.deepEqual(r.body.results.map(h => h.name), ['Madinah Stay']); assert.match(r.body.results[0].distance, /Al-Masjid An-Nabawi/);
  r = await call('GET', '/api/hotels/search?' + q({ rooms: 2, adults: 2 }));
  assert.equal(r.body.results.find(h => h.name === 'Test Hotel').total, test.perNight * 3 * 2);
  r = await call('GET', '/api/hotels/search?' + q({ adults: 4, children: 0 }));        // capacity 3 per room → needs 2 rooms
  assert.ok(!r.body.results.some(h => h.name === 'Test Hotel'));
  r = await call('GET', '/api/hotels/search?' + q({ checkIn: dayStr(101), checkOut: dayStr(103) }));
  assert.ok(r.body.results.some(h => h.name === 'Seasonal')); 
});

test('hotel order → simulated payment → slip', async () => {
  const stay = { city: 'Makkah', checkIn: dayStr(10), checkOut: dayStr(12), adults: 2, children: 1, rooms: 1 };
  const customer = { fullName: 'Aisha Bello', phone: '+2348131227047', email: 'aisha@example.com', country: 'Nigeria', gender: 'Female', guestList: 'Aisha Bello\nFatima Bello' };
  assert.equal((await call('POST', '/api/orders/hotel', { ...stay, hotelId, customer: { ...customer, email: 'bad' } })).status, 422);
  assert.equal((await call('POST', '/api/orders/hotel', { ...stay, hotelId: 'nope', customer })).status, 409);
  assert.equal((await call('POST', '/api/orders/hotel', { ...stay, hotelId, customer: { ...customer, country: '' } })).status, 422);
  assert.equal((await call('POST', '/api/orders/hotel', { ...stay, hotelId, customer: { ...customer, gender: 'Other' } })).status, 422);
  const o = await call('POST', '/api/orders/hotel', { ...stay, hotelId, customer, amount: 1 /* client price must be ignored */ });
  assert.equal(o.status, 200); assert.match(o.body.bookingId, /^NC-H-[A-Z0-9]{6}$/);
  { const sl = await call('GET', `/api/orders/${o.body.bookingId}/slip?t=${o.body.token}`); assert.equal(sl.body.order.customer.country, 'Nigeria'); assert.equal(sl.body.order.customer.gender, 'Female'); assert.equal(sl.body.order.customer.guestList, 'Aisha Bello\nFatima Bello'); }
  const quote = (await call('GET', '/api/hotels/search?' + new URLSearchParams(stay))).body.results.find(h => h.id === hotelId);
  const slip0 = await call('GET', `/api/orders/${o.body.bookingId}/slip?t=${o.body.token}`);
  assert.equal(slip0.body.order.amount, quote.total); assert.equal(slip0.body.order.paymentStatus, 'unpaid');
  assert.equal((await call('GET', `/api/orders/${o.body.bookingId}/slip?t=wrong`)).status, 404);
  // unpaid → simulated Paystack page → callback
  const ref = new URL(o.body.authorizationUrl).searchParams.get('reference');
  const page = await fetch(o.body.authorizationUrl); assert.equal(page.status, 200); assert.match(await page.text(), /TEST MODE/);
  let cb = await fetch(`${base}/pay/callback?reference=${ref}`, { redirect: 'manual' });          // cancelled
  assert.equal(cb.status, 302); assert.equal((await call('GET', `/api/orders/${o.body.bookingId}/slip?t=${o.body.token}`)).body.order.paymentStatus, 'unpaid');
  const retry = await call('POST', `/api/orders/${o.body.bookingId}/pay?t=${o.body.token}`, {});
  assert.match(retry.body.authorizationUrl, /reference=NC-H-[A-Z0-9]{6}-2/);
  const ref2 = new URL(retry.body.authorizationUrl).searchParams.get('reference');
  cb = await fetch(`${base}/pay/callback?reference=${ref2}&sim=ok`, { redirect: 'manual' });
  assert.match(cb.headers.get('location'), new RegExp(`#/slip/${o.body.bookingId}/${o.body.token}$`));
  const slip = (await call('GET', `/api/orders/${o.body.bookingId}/slip?t=${o.body.token}`)).body.order;
  assert.equal(slip.paymentStatus, 'paid'); assert.equal(slip.status, 'Pending'); assert.equal(slip.details.hotelName, 'Test Hotel'); assert.ok(!('token' in slip));
  const list = await call('GET', '/api/admin/orders', null, cookie);
  assert.equal(list.body.items.find(x => x.bookingId === o.body.bookingId).paymentStatus, 'paid');
  assert.equal((await call('PATCH', `/api/admin/orders/${list.body.items[0].id}`, { status: 'Fulfilled', notes: 'voucher sent' }, cookie)).body.status, 'Fulfilled');
  assert.equal((await call('PATCH', `/api/admin/orders/${list.body.items[0].id}`, { status: 'Bogus' }, cookie)).status, 422);
  assert.ok((await call('GET', '/api/admin/summary', null, cookie)).body.revenue >= quote.total);
});

test('payment connection check is admin-only and explains a missing key', async () => {
  assert.equal((await call('GET', '/api/admin/payments/check')).status, 401);
  const r = await call('GET', '/api/admin/payments/check', null, cookie);
  assert.equal(r.status, 200); assert.equal(r.body.ok, false); assert.match(r.body.message, /Test mode|PAYSTACK_SECRET_KEY/);
});

test('payment webhook requires a valid Paystack signature and a matching amount', async () => {
  const stay = { city: 'Makkah', checkIn: dayStr(20), checkOut: dayStr(21), adults: 1, children: 0, rooms: 1 };
  const o = await call('POST', '/api/orders/hotel', { ...stay, hotelId, customer: { fullName: 'Musa Ibrahim', phone: '08131227047', email: 'm@example.com', country: 'Nigeria', gender: 'Male' } });
  const ref = new URL(o.body.authorizationUrl).searchParams.get('reference');
  const amount = (await call('GET', `/api/orders/${o.body.bookingId}/slip?t=${o.body.token}`)).body.order.amount;
  const crypto = await import('node:crypto');
  const send = (body, key) => fetch(base + '/api/paystack/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-paystack-signature': crypto.createHmac('sha512', key).update(body).digest('hex') }, body });
  process.env.PAYSTACK_SECRET_KEY = 'sk_test_x';
  try {
    assert.equal((await send(JSON.stringify({ event: 'charge.success', data: { reference: ref, amount, currency: 'NGN' } }), 'wrong-key')).status, 401);
    await send(JSON.stringify({ event: 'charge.success', data: { reference: ref, amount: 1, currency: 'NGN' } }), 'sk_test_x');            // wrong amount (kobo)
    assert.equal((await call('GET', `/api/orders/${o.body.bookingId}/slip?t=${o.body.token}`)).body.order.paymentStatus, 'unpaid');
    assert.equal((await send(JSON.stringify({ event: 'charge.success', data: { reference: ref, amount: amount * 100, currency: 'NGN', channel: 'card' } }), 'sk_test_x')).status, 200);
    assert.equal((await call('GET', `/api/orders/${o.body.bookingId}/slip?t=${o.body.token}`)).body.order.paymentStatus, 'paid');
  } finally { delete process.env.PAYSTACK_SECRET_KEY; }
});

test('HHR train and transfer requests', async () => {
  const cust = { fullName: 'Hauwa Musa', phone: '+2348131227047', email: 'h@example.com' };
  assert.equal((await call('POST', '/api/orders/train', { from: 'Makkah Station', to: 'Makkah Station', date: dayStr(5), adults: 1, children: 0, ...cust })).status, 422);
  assert.equal((await call('POST', '/api/orders/train', { from: 'Medina', to: 'KAEC', date: dayStr(5), adults: 1, ...cust })).status, 422);
  assert.equal((await call('POST', '/api/orders/train', { from: 'Makkah Station', to: 'Madinah Station', date: dayStr(5), adults: 1, ...cust })).status, 200);   // Madinah Station is valid
  const t = await call('POST', '/api/orders/train', { from: 'Makkah Station', to: 'Jeddah Airport', date: dayStr(5), time: '09:30', adults: 2, children: 1, ...cust });
  assert.equal(t.status, 200); assert.match(t.body.bookingId, /^NC-T-/);
  assert.equal((await call('POST', '/api/orders/transfer', { pickup: 'Jeddah Airport', dropoff: 'Makkah', date: dayStr(5), time: '25:00', vehicle: 'sedan', quantity: 1, ...cust })).status, 422);
  assert.equal((await call('POST', '/api/orders/transfer', { pickup: 'Jeddah Airport', dropoff: 'Makkah', date: dayStr(5), time: '10:00', vehicle: 'rocket', quantity: 1, ...cust })).status, 422);
  const r = await call('POST', '/api/orders/transfer', { pickup: 'Jeddah Airport (JED)', dropoff: 'Makkah hotel', date: dayStr(5), time: '10:00', vehicle: 'coaster', quantity: 2, notes: 'EK123', ...cust });
  assert.equal(r.status, 200); assert.match(r.body.bookingId, /^NC-R-/);
  const slip = (await call('GET', `/api/orders/${r.body.bookingId}/slip?t=${r.body.token}`)).body.order;
  assert.equal(slip.details.vehicle, 'Coaster'); assert.equal(slip.details.capacity, '18 Pax + 25 Luggage'); assert.equal(slip.status, 'Pending');
  const cfg = (await call('GET', '/api/booking-config')).body;
  assert.deepEqual(cfg.stations, ['Makkah Station', 'Madinah Station', 'Jeddah Airport', 'Jeddah Al-Sulaymaniyah', 'KAEC Station']);
  assert.deepEqual(cfg.vehicles.map(v => v.name), ['Sedan', 'SUV', 'GMC', 'HiAce', 'Coaster', 'Bus']);
  const csv = await call('GET', '/api/admin/orders.csv', null, cookie); assert.match(csv.body, /NC-T-/);
});

test('bulk upload: xlsx + csv, mark-up applied, upsert, bad rows reported', async () => {
  const { writeXlsx } = await import('../server/xlsx.js');
  const rows = [['hotel_name', 'city', 'address', 'distance_m', 'stars', 'facilities', 'room_type', 'rate_per_night', 'currency', 'capacity', 'valid_from', 'markup_pct'],
    ['Bulk One', 'Makkah', 'Addr 1', 150, 5, 'Wi-Fi; Pool', 'Suite', 800, 'SAR', 2, '', ''],
    ['Bulk Two', 'Madinah', '', 400, 3, '', 'Quad', 250, 'SAR', 4, '', 20],
    ['Bad City', 'Dubai', '', '', '', '', 'Room', 100, 'SAR', '', '', ''],
    ['No Rate', 'Makkah', '', '', '', '', 'Room', '', 'SAR', '', '', '']];
  const post = (buf, extra = {}) => call('POST', '/api/admin/hotels/import', { filename: 'f', data: buf.toString('base64'), markupPct: '15', markupFixed: '0', ...extra }, cookie);
  const r = await post(writeXlsx(rows));
  assert.equal(r.status, 200); assert.equal(r.body.created, 2); assert.equal(r.body.skipped, 2); assert.equal(r.body.errors[0].row, 4);
  const inv = (await call('GET', '/api/admin/hotels', null, cookie)).body.items;
  assert.equal(inv.find(h => h.name === 'Bulk One').markupPct, 15);      // upload mark-up applied
  assert.equal(inv.find(h => h.name === 'Bulk Two').markupPct, 20);      // row's own mark-up wins
  assert.deepEqual(inv.find(h => h.name === 'Bulk One').facilities, ['Wi-Fi', 'Pool']);
  const again = await post(writeXlsx(rows), { markupPct: '30' });
  assert.equal(again.body.created, 0); assert.equal(again.body.updated, 2);                 // upsert, no duplicates
  const csv = await post(Buffer.from('hotel_name,city,room_type,rate_per_night,currency\nCsv Hotel,Makkah,Single,300,NGN\n'));
  assert.equal(csv.body.created, 1);
  assert.equal((await post(Buffer.from('a,b\n1,2\n'))).status, 422);                       // missing columns
  assert.equal((await call('POST', '/api/admin/hotels/import', { data: 'AAAA' }, cookie)).status, 422);   // not a spreadsheet
  const tpl = await fetch(base + '/api/admin/hotels-template.xlsx', { headers: { Cookie: cookie } });
  assert.equal(tpl.status, 200); assert.match(tpl.headers.get('content-type'), /spreadsheetml/);
});

test('hotel image and original-offer PDF uploads are validated and stored', async () => {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);
  assert.equal((await call('POST', `/api/admin/hotels/${hotelId}/image`, { data: Buffer.from('not an image').toString('base64') }, cookie)).status, 422);
  const im = await call('POST', `/api/admin/hotels/${hotelId}/image`, { data: png.toString('base64') }, cookie);
  assert.match(im.body.imageUrl, /^api\/media\/[a-f0-9]{16}\.png$/);
  assert.equal((await fetch(base + '/' + im.body.imageUrl)).status, 200);
  assert.equal((await fetch(base + '/api/media/..%2f..%2fnusuk.db')).status, 404);
  assert.equal((await call('POST', `/api/admin/hotels/${hotelId}/offer`, { data: Buffer.from('nope').toString('base64') }, cookie)).status, 422);
  const pdf = await call('POST', `/api/admin/hotels/${hotelId}/offer`, { filename: 'offer.pdf', data: Buffer.from('%PDF-1.4\n%test').toString('base64') }, cookie);
  assert.match(pdf.body.offerPdf, /^[a-f0-9]{16}\.pdf$/);
  assert.equal((await fetch(base + '/api/admin/offers/' + pdf.body.offerPdf)).status, 401);          // offers are private
  assert.equal((await fetch(base + '/api/admin/offers/' + pdf.body.offerPdf, { headers: { Cookie: cookie } })).status, 200);
});

test('manual payment mode (no Paystack): reservation → pending slip → admin marks paid', async () => {
  process.env.PAYMENT_SIMULATION = '0';
  try {
    assert.equal((await call('GET', '/api/booking-config')).body.payment, 'off');
    const stay = { city: 'Makkah', checkIn: dayStr(30), checkOut: dayStr(32), adults: 2, children: 0, rooms: 1 };
    const customer = { fullName: 'Zainab Yusuf', phone: '+2348131227047', email: 'z@example.com', country: 'Nigeria', gender: 'Female' };
    const o = await call('POST', '/api/orders/hotel', { ...stay, hotelId, customer });
    assert.equal(o.status, 200); assert.equal(o.body.manual, true); assert.ok(!o.body.authorizationUrl);
    const slip = (await call('GET', `/api/orders/${o.body.bookingId}/slip?t=${o.body.token}`)).body.order;
    assert.equal(slip.paymentStatus, 'unpaid'); assert.equal(slip.status, 'Awaiting payment'); assert.equal(slip.payment.mode, 'manual');
    assert.equal((await call('POST', `/api/orders/${o.body.bookingId}/pay?t=${o.body.token}`, {})).status, 409);   // no online payment in manual mode
    const row = (await call('GET', '/api/admin/orders', null, cookie)).body.items.find(x => x.bookingId === o.body.bookingId);
    assert.equal((await call('PATCH', `/api/admin/orders/${row.id}`, { paymentStatus: 'refunded' }, cookie)).status, 422);
    const paid = await call('PATCH', `/api/admin/orders/${row.id}`, { paymentStatus: 'paid' }, cookie);
    assert.equal(paid.body.paymentStatus, 'paid'); assert.equal(paid.body.status, 'Pending'); assert.ok(paid.body.payment.paidAt);
    assert.equal((await call('GET', `/api/orders/${o.body.bookingId}/slip?t=${o.body.token}`)).body.order.paymentStatus, 'paid');
    const train = (await call('GET', '/api/admin/orders', null, cookie)).body.items.find(x => x.type === 'train');
    assert.equal((await call('PATCH', `/api/admin/orders/${train.id}`, { paymentStatus: 'paid' }, cookie)).status, 422);   // only hotel orders carry payment
    assert.equal((await call('PATCH', `/api/admin/orders/${row.id}`, { paymentStatus: 'unpaid' }, cookie)).body.paymentStatus, 'unpaid');
  } finally { process.env.PAYMENT_SIMULATION = '1'; }
});

test('hotel pay options: Pay Now goes to Paystack, Pay Later is a manual reservation', async () => {
  const stay = { city: 'Makkah', checkIn: dayStr(40), checkOut: dayStr(42), adults: 2, children: 0, rooms: 1 };
  const customer = { fullName: 'Hauwa Sani', phone: '+2348131227047', email: 'h@example.com', country: 'Nigeria', gender: 'Female' };
  const now = await call('POST', '/api/orders/hotel', { ...stay, hotelId, customer, payMode: 'now' });
  assert.equal(now.status, 200); assert.ok(now.body.authorizationUrl); assert.ok(!now.body.manual);
  const later = await call('POST', '/api/orders/hotel', { ...stay, hotelId, customer, payMode: 'later' });
  assert.equal(later.status, 200); assert.equal(later.body.manual, true); assert.ok(!later.body.authorizationUrl);
  const slip = (await call('GET', `/api/orders/${later.body.bookingId}/slip?t=${later.body.token}`)).body.order;
  assert.equal(slip.payment.mode, 'manual'); assert.equal(slip.paymentStatus, 'unpaid');
  assert.equal((await call('POST', `/api/orders/${later.body.bookingId}/pay?t=${later.body.token}`, {})).status, 409);
  assert.equal((await call('POST', '/api/orders/hotel', { ...stay, hotelId, customer, payMode: 'bogus' })).status, 422);
});

test('featured offers: flagged hotels first, max 3, one card per hotel', async () => {
  const list = (await call('GET', '/api/admin/hotels', null, cookie)).body.items;
  const target = list.find(h => h.name === 'Madinah Stay');
  assert.equal((await call('PUT', `/api/admin/hotels/${target.id}`, { featured: true }, cookie)).body.featured, true);
  const r = await call('GET', '/api/hotels/featured');
  assert.equal(r.status, 200); assert.ok(r.body.items.length >= 1 && r.body.items.length <= 3);
  assert.equal(r.body.items[0].name, 'Madinah Stay'); assert.equal(r.body.items[0].featured, true);
  assert.equal((await call('PUT', `/api/admin/hotels/${target.id}`, { description: 'Quiet stay close to the Prophet’s Mosque' }, cookie)).body.description, 'Quiet stay close to the Prophet’s Mosque');
  assert.equal((await call('GET', '/api/hotels/featured')).body.items[0].description, 'Quiet stay close to the Prophet’s Mosque');
  assert.equal(new Set(r.body.items.map(i => i.name)).size, r.body.items.length);
  assert.ok(r.body.items.every(i => i.perNight > 0 && !('cost' in i)));          // price only, never the supplier cost
});

test('eSIM inventory is gone', async () => {
  assert.equal((await call('GET', '/api/admin/esims', null, cookie)).status, 404);
  assert.ok(!('esims' in (await call('GET', '/api/admin/summary', null, cookie)).body));
});

test('build number is consistent (cache-busting): config, index.html, app.js, /api/health', async () => {
  const { BUILD } = await import('../server/config.js');
  const idx = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const app = fs.readFileSync(new URL('../public/js/app.js', import.meta.url), 'utf8');
  assert.match(idx, new RegExp(`css/style\\.css\\?v=${BUILD}`)); assert.match(idx, new RegExp(`js/app\\.js\\?v=${BUILD}`));
  assert.match(app, new RegExp(`const BUILD='${BUILD}'`));
  assert.equal((await call('GET', '/api/health')).body.build, BUILD);
});

test('installable web app: manifest, icons and service worker match the build', async () => {
  const { BUILD } = await import('../server/config.js');
  const pub = (f) => fs.readFileSync(new URL('../public/' + f, import.meta.url), 'utf8');
  const m = JSON.parse(pub('manifest.webmanifest'));
  assert.equal(m.display, 'standalone');
  for (const i of m.icons) assert.ok(fs.existsSync(new URL('../public/' + i.src, import.meta.url)), i.src);
  assert.match(pub('sw.js'), new RegExp(`nusuk-${BUILD}`));
  assert.match(pub('index.html'), /rel="manifest"/);
});

test('quick tour: script and footer replay link are wired in, visa tab title is renamed', async () => {
  const idx = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(idx, /js\/tour\.js\?v=/); assert.match(idx, /id="tour-again"/);
  assert.ok(fs.existsSync(new URL('../public/js/tour.js', import.meta.url)));
  const bk = fs.readFileSync(new URL('../public/js/booking.js', import.meta.url), 'utf8');
  assert.ok(bk.includes('Umrah Visa Only – Group &amp; Individual')); assert.ok(!bk.includes('Umrah eVisa – Group'));
});

test('brochure link for service 7 (Umrah Agent Bootcamp) is configurable and public', async () => {
  const put = (b) => call('PUT', '/api/admin/settings', { fxRate: '400', markupPct: '10', markupFixed: '0', ...b }, cookie);
  assert.equal((await put({ brochures: { 7: 'javascript:alert(1)' } })).status, 422);
  assert.equal((await put({ brochures: { 7: 'https://example.com/bootcamp.pdf' } })).status, 200);
  assert.equal((await call('GET', '/api/public-settings')).body.brochures[7], true);
});

test('brochure download needs an email, builds the email list and then releases the link', async () => {
  await call('PUT', '/api/admin/settings', { fxRate: '400', markupPct: '10', markupFixed: '0', brochures: { 7: 'https://example.com/bootcamp.pdf' } }, cookie);
  assert.equal((await call('POST', '/api/leads', { service: 7 })).status, 422);
  assert.equal((await call('POST', '/api/leads', { email: 'nope', service: 7 })).status, 422);
  assert.equal((await call('POST', '/api/leads', { email: 'a@example.com', service: 3 })).status, 404);   // no link set for service 3
  const ok = await call('POST', '/api/leads', { email: 'Ada@Example.com', service: 7 });
  assert.equal(ok.status, 200); assert.equal(ok.body.url, 'https://example.com/bootcamp.pdf');
  await call('POST', '/api/leads', { email: 'ada@example.com', service: 7 });
  const list = (await call('GET', '/api/admin/leads', null, cookie)).body.items;
  assert.equal(list.length, 1); assert.equal(list[0].email, 'ada@example.com'); assert.equal(list[0].downloads, 2);
  assert.equal((await call('GET', '/api/admin/leads')).status, 401);
  const csv = (await call('GET', '/api/admin/leads.csv', null, cookie)).body;
  assert.match(csv, /ada@example\.com/);
});

test('Umrah visa: fees from settings, server-side total, terms required, admin can mark paid', async () => {
  const set = (visa) => call('PUT', '/api/admin/settings', { brochures: {}, youtube: {}, fxRate: '', markupPct: 0, markupFixed: 0, visa }, cookie);
  assert.equal((await set({ adult: '300000', child: '200000', infant: '', service: '5000' })).status, 200);
  const cfg = (await call('GET', '/api/booking-config')).body;
  assert.deepEqual(cfg.visa, { adult: 300000, child: 200000, infant: 300000, service: 5000 });   // blank infant = adult fee
  assert.ok(cfg.stations.includes('Madinah Station'));
  const cust = { fullName: 'Aisha Bello', phone: '+2348131227047', email: 'a@b.ng' };
  let r = await call('POST', '/api/orders/visa', { adults: 2, children: 1, infants: 0, ...cust });
  assert.equal(r.status, 422); assert.ok(r.body.errors.terms);                                   // terms must be accepted
  r = await call('POST', '/api/orders/visa', { adults: 0, children: 0, infants: 0, acceptTerms: true, ...cust });
  assert.equal(r.status, 422); assert.ok(r.body.errors.adults);
  r = await call('POST', '/api/orders/visa', { adults: 2, children: 1, infants: 0, acceptTerms: true, amount: 1, ...cust });
  assert.equal(r.status, 200); assert.match(r.body.bookingId, /^NC-V-/);
  const slip = (await call('GET', `/api/orders/${r.body.bookingId}/slip?t=${r.body.token}`)).body.order;
  assert.equal(slip.type, 'visa'); assert.equal(slip.amount, 2 * 300000 + 200000 + 5000);       // client-sent amount ignored
  assert.equal(slip.paymentStatus, 'unpaid');
  const id = (await call('GET', '/api/admin/orders', null, cookie)).body.items.find(o => o.bookingId === r.body.bookingId).id;
  const p = await call('PATCH', `/api/admin/orders/${id}`, { paymentStatus: 'paid' }, cookie);
  assert.equal(p.status, 200); assert.equal(p.body.paymentStatus, 'paid'); assert.equal(p.body.status, 'Pending');
  assert.equal((await set({ adult: '-5', service: '' })).status, 422);
  await set({ adult: '', child: '', infant: '', service: '' });
  const q = await call('POST', '/api/orders/visa', { adults: 1, acceptTerms: true, ...cust });
  assert.equal((await call('GET', `/api/orders/${q.body.bookingId}/slip?t=${q.body.token}`)).body.order.amount, 0);   // no fees set = team quotes
});

test('About-page showcase PDF is downloadable and served as a PDF', async () => {
  const r = await fetch(base + '/downloads/NUSUK-CONSULT-Platform-Showcase.pdf');
  assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'application/pdf');
  assert.equal(Buffer.from(await r.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
});

test('HHR train: one way vs round trip', async () => {
  const cust = { fullName: 'Hauwa Musa', phone: '+2348131227047', email: 'h@example.com' }, base = { from: 'Makkah Station', to: 'Madinah Station', date: dayStr(5), adults: 1, ...cust };
  const ow = await call('POST', '/api/orders/train', { ...base, tripType: 'one-way', returnDate: dayStr(9) });       // return ignored on one way
  assert.equal(ow.status, 200);
  const o1 = (await call('GET', `/api/orders/${ow.body.bookingId}/slip?t=${ow.body.token}`)).body.order.details;
  assert.equal(o1.tripType, 'one-way'); assert.equal(o1.returnDate, ''); assert.equal(o1.service, 'HHR Train (one-way)');
  let r = await call('POST', '/api/orders/train', { ...base, tripType: 'round-trip' });
  assert.equal(r.status, 422); assert.ok(r.body.errors.returnDate);                                                   // return date required
  r = await call('POST', '/api/orders/train', { ...base, tripType: 'round-trip', returnDate: dayStr(4) });
  assert.equal(r.status, 422);                                                                                         // before departure
  r = await call('POST', '/api/orders/train', { ...base, tripType: 'round-trip', returnDate: dayStr(9), returnTime: '16:00' });
  assert.equal(r.status, 200);
  const d = (await call('GET', `/api/orders/${r.body.bookingId}/slip?t=${r.body.token}`)).body.order.details;
  assert.equal(d.tripType, 'round-trip'); assert.equal(d.returnDate, dayStr(9)); assert.equal(d.service, 'HHR Train (round trip)');
  assert.equal((await call('POST', '/api/orders/train', { ...base, tripType: 'zigzag' })).status, 422);
});

test('offers: admin manages bed space + mutawef offers, public Offers tab lists only live ones', async () => {
  const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const bs = { title: 'Maysan Al Taqwa Madinah', offer: '1 Bed Space for Men', location: 'Madinah, 200 m from Masjid an-Nabawi', stars: 4, checkIn: day(30), checkOut: day(37), price: '350000' };
  assert.equal((await call('POST', '/api/admin/special-offers/bedspace', bs)).status, 401);
  assert.equal((await call('POST', '/api/admin/special-offers/bedspace', { ...bs, checkOut: bs.checkIn }, cookie)).status, 422);
  assert.equal((await call('POST', '/api/admin/special-offers/nope', bs, cookie)).status, 404);
  const a = await call('POST', '/api/admin/special-offers/bedspace', bs, cookie);
  assert.equal(a.status, 200); assert.equal(a.body.nights, 7);
  const hidden = await call('POST', '/api/admin/special-offers/bedspace', { ...bs, title: 'Hidden one', active: false }, cookie);
  const expired = await call('POST', '/api/admin/special-offers/bedspace', { ...bs, title: 'Old', checkIn: day(-20), checkOut: day(-10) }, cookie);
  assert.equal(expired.status, 200);
  assert.equal((await call('POST', '/api/admin/special-offers/mutawef', { title: 'Madinah Ziyarah Mutawef', description: 'Guided ziyarah', price: '25000' }, cookie)).status, 422);   // needs sightseeing
  const m = await call('POST', '/api/admin/special-offers/mutawef', { title: 'Madinah Ziyarah Mutawef', description: 'Guided ziyarah of the holy sites', sightseeing: 'Masjid Quba\nMasjid Qiblatain\nMount Uhud', price: '25000' }, cookie);
  assert.equal(m.status, 200);
  { const u = await call('PUT', `/api/admin/special-offers/mutawef/${m.body.id}`, { based: 'Madinah, Saudi Arabia', experience: '1+ Year', languages: 'English, Hausa, Arabic', verified: true }, cookie); assert.equal(u.status, 200); assert.deepEqual(u.body.languages, ['English', 'Hausa', 'Arabic']); assert.equal(u.body.verified, true);
    const pub = (await call('GET', '/api/offers')).body.mutawef.find(x => x.id === m.body.id); assert.equal(pub.based, 'Madinah, Saudi Arabia'); assert.equal(pub.experience, '1+ Year'); assert.deepEqual(pub.languages, ['English', 'Hausa', 'Arabic']); assert.equal(pub.verified, true); }
  assert.equal(m.status, 200); assert.deepEqual(m.body.sightseeing, ['Masjid Quba', 'Masjid Qiblatain', 'Mount Uhud']);
  const pub = (await call('GET', '/api/offers')).body;
  assert.deepEqual(pub.bedspace.map(o => o.title), ['Maysan Al Taqwa Madinah']);     // hidden + expired are not shown
  assert.equal(pub.bedspace[0].price, 350000); assert.equal(pub.bedspace[0].stars, 4); assert.equal(pub.bedspace[0].location, 'Madinah, 200 m from Masjid an-Nabawi');
  assert.equal((await call('POST', '/api/admin/special-offers/bedspace', { ...bs, stars: 9 }, cookie)).status, 422); assert.equal(pub.mutawef.length, 1);
  assert.equal((await call('PUT', `/api/admin/special-offers/bedspace/${hidden.body.id}`, { active: true }, cookie)).status, 200);
  assert.equal((await call('GET', '/api/offers')).body.bedspace.length, 2);
  assert.equal((await call('DELETE', `/api/admin/special-offers/mutawef/${m.body.id}`, null, cookie)).status, 200);
  assert.equal((await call('GET', '/api/offers')).body.mutawef.length, 0);
});

test('offer orders: bed space + mutawef support Pay Now / Pay Later, slip and dashboard fulfilment', async () => {
  const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const bs = (await call('POST', '/api/admin/special-offers/bedspace', { title: 'Maysan Al Taqwa Madinah', offer: '1 Bed Space for Men', checkIn: day(30), checkOut: day(37), price: '350000' }, cookie)).body;
  const mt = (await call('POST', '/api/admin/special-offers/mutawef', { title: 'Madinah Ziyarah Mutawef', description: 'Guided ziyarah', sightseeing: 'Masjid Quba\nMasjid Qiblatain\nMount Uhud', price: '25000' }, cookie)).body;
  const customer = { fullName: 'Hauwa Sani', phone: '+2348131227047', email: 'h@example.com', country: 'Nigeria', gender: 'Female' };
  // bed space: Pay Now -> payment link, price comes from the server record
  const now = await call('POST', '/api/orders/bedspace', { offerId: bs.id, customer, payMode: 'now', amount: 1 });
  assert.equal(now.status, 200); assert.ok(now.body.authorizationUrl);
  let slip = (await call('GET', `/api/orders/${now.body.bookingId}/slip?t=${now.body.token}`)).body.order;
  assert.equal(slip.type, 'bedspace'); assert.equal(slip.amount, 350000); assert.equal(slip.paymentStatus, 'unpaid');
  // Pay Later -> manual reservation, online payment refused
  const later = await call('POST', '/api/orders/bedspace', { offerId: bs.id, customer, payMode: 'later' });
  assert.equal(later.body.manual, true);
  assert.equal((await call('POST', `/api/orders/${later.body.bookingId}/pay?t=${later.body.token}`, {})).status, 409);
  assert.equal((await call('POST', '/api/orders/bedspace', { offerId: bs.id, customer, payMode: 'bogus' })).status, 422);
  assert.equal((await call('POST', '/api/orders/bedspace', { offerId: bs.id, customer: { ...customer, email: 'x' }, payMode: 'now' })).status, 422);
  // mutawef: total = price x selected services
  assert.equal((await call('POST', '/api/orders/bedspace', { offerId: (await call('GET', '/api/offers')).body.bedspace[0].id, customer: { ...customer, gender: 'Other' }, payMode: 'later' })).status, 422);
  assert.equal((await call('POST', '/api/orders/mutawef', { offerId: mt.id, stops: ['Not a stop'], people: 2, customer, payMode: 'later' })).status, 422);
  assert.equal((await call('POST', '/api/orders/mutawef', { offerId: mt.id, stops: ['Masjid Quba'], people: 2, customer, payMode: 'later' })).status, 422); // meeting point required
  const m = await call('POST', '/api/orders/mutawef', { offerId: mt.id, stops: ['Masjid Quba', 'Mount Uhud'], people: 3, meetingPoint: 'Hotel lobby', date: day(20), customer, payMode: 'later' });
  assert.equal(m.status, 200); assert.equal(m.body.manual, true);
  slip = (await call('GET', `/api/orders/${m.body.bookingId}/slip?t=${m.body.token}`)).body.order;
  assert.equal(slip.amount, 50000); assert.equal(slip.type, 'mutawef'); assert.deepEqual(slip.details.stops, ['Masjid Quba', 'Mount Uhud']);
  // dashboard: appears in orders, can be marked paid and fulfilled
  const list = (await call('GET', '/api/admin/orders', null, cookie)).body.items;
  const rec = list.find(o => o.bookingId === m.body.bookingId); assert.ok(rec);
  const paid = await call('PATCH', `/api/admin/orders/${rec.id}`, { paymentStatus: 'paid' }, cookie);
  assert.equal(paid.body.paymentStatus, 'paid'); assert.equal(paid.body.status, 'Pending');
  assert.equal((await call('PATCH', `/api/admin/orders/${rec.id}`, { status: 'Fulfilled' }, cookie)).body.status, 'Fulfilled');
  assert.match((await call('GET', '/api/admin/orders.csv', null, cookie)).body, /Madinah Ziyarah Mutawef/);
});

test('home banners: admin uploads, orders and hides them; public list shows only live ones with an image', async () => {
  const png1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  assert.equal((await call('POST', '/api/admin/banners', { title: '' }, cookie)).status, 422);
  assert.equal((await call('POST', '/api/admin/banners', { title: 'x', link: 'javascript:alert(1)' }, cookie)).status, 422);
  const b = await call('POST', '/api/admin/banners', { title: 'Event', link: '#/services', order: 1 }, cookie);
  assert.equal(b.status, 200);
  assert.deepEqual((await call('GET', '/api/banners')).body.items, []);   // no image yet
  assert.equal((await call('POST', `/api/admin/banners/${b.body.id}/image`, { data: Buffer.from('nope').toString('base64') }, cookie)).status, 422);
  assert.match((await call('POST', `/api/admin/banners/${b.body.id}/image`, { data: png1.toString('base64') }, cookie)).body.imageUrl, /^api\/media\/[a-f0-9]{16}\.png$/);
  assert.equal((await call('GET', '/api/banners')).body.items.length, 1);
  assert.equal((await call('GET', '/api/admin/banners')).status, 401);
  await call('PUT', `/api/admin/banners/${b.body.id}`, { active: false }, cookie);
  assert.equal((await call('GET', '/api/banners')).body.items.length, 0);
  assert.equal((await call('DELETE', `/api/admin/banners/${b.body.id}`, null, cookie)).status, 200);
});

test('hotel inventory export round-trips and lean sheets never blank other details', async () => {
  const { inventoryXlsx, templateXlsx, parseRatesFile, upsertHotels, TEMPLATE_COLUMNS } = await import('../server/hotels.js');
  const { readXlsx, writeXlsx } = await import('../server/xlsx.js');
  const { records } = await import('../server/db.js');
  // template: lean, no image column
  const t = readXlsx(templateXlsx());
  assert.deepEqual(t[0], TEMPLATE_COLUMNS);
  assert.ok(!t[0].includes('image_url'));
  // export: required columns always, empty optional columns left out, hidden/featured only when used
  const before = records.list('hotels').length;
  assert.ok(before > 0);
  const x = readXlsx(inventoryXlsx());
  for (const c of ['hotel_name', 'city', 'room_type', 'rate_per_night', 'currency']) assert.ok(x[0].includes(c), c);
  assert.ok(!x[0].includes('image_url'));
  assert.equal(x[0].includes('markup_fixed'), records.list('hotels').some(h => h.markupFixed));
  assert.ok(x[0].includes('live'), 'hidden hotel present, so the live column is exported');
  assert.equal(x.length - 1, before);
  // re-uploading the export changes nothing
  const snap = JSON.stringify(records.list('hotels').map(({ id, name, city, roomType, cost, active, address, distanceM, stars, facilities, capacity }) => ({ id, name, city, roomType, cost, active, address, distanceM, stars, facilities, capacity })));
  const p = parseRatesFile(inventoryXlsx(), 'inv.xlsx', { markupPct: 0, markupFixed: 0 });
  assert.equal(p.errors.length, 0);
  const res = upsertHotels(p.rows, p.cols);
  assert.equal(res.created, 0); assert.equal(res.updated, before);
  assert.equal(JSON.stringify(records.list('hotels').map(({ id, name, city, roomType, cost, active, address, distanceM, stars, facilities, capacity }) => ({ id, name, city, roomType, cost, active, address, distanceM, stars, facilities, capacity }))), snap);
  // a lean sheet (name, city, room, rate only) updates the rate and keeps address, stars, facilities, visibility
  const h = records.list('hotels').find(r => r.name === 'Inactive');
  const lean = parseRatesFile(writeXlsx([['hotel_name', 'city', 'room_type', 'rate_per_night', 'currency'], [h.name, h.city, h.roomType, 77, h.currency]]), 'lean.xlsx', { markupPct: h.markupPct, markupFixed: h.markupFixed });
  upsertHotels(lean.rows, lean.cols);
  const after = records.get('hotels', h.id);
  assert.equal(after.cost, 77); assert.equal(after.active, false); assert.equal(after.address, h.address); assert.equal(after.stars, h.stars);
  // endpoint is admin-only and serves a real xlsx
  assert.equal((await call('GET', '/api/admin/hotels-export.xlsx')).status, 401);
  const r = await fetch(base + '/api/admin/hotels-export.xlsx', { headers: { Cookie: cookie } });
  assert.equal(r.status, 200); assert.match(r.headers.get('content-disposition'), /nusuk-hotel-inventory-\d{4}-\d{2}-\d{2}\.xlsx/);
  assert.equal(Buffer.from(await r.arrayBuffer()).readUInt32LE(0), 0x04034b50);
});

test('hotel Google Maps link: validated, saved, shown to clients, kept on lean uploads', async () => {
  const bad = await call('POST', '/api/admin/hotels', hotelRow({ name: 'Map Bad', mapUrl: 'https://evil.example.com/maps' }), cookie);
  assert.equal(bad.status, 422);
  assert.equal((await call('POST', '/api/admin/hotels', hotelRow({ name: 'Map Bad2', mapUrl: 'javascript:alert(1)' }), cookie)).status, 422);
  for (const u of ['https://maps.app.goo.gl/abc123', 'https://www.google.com/maps/place/Hotel', 'https://goo.gl/maps/xyz', 'https://maps.google.com/?q=21.42,39.82']) {
    const ok = await call('POST', '/api/admin/hotels', hotelRow({ name: 'Map Ok ' + u.length, mapUrl: u, cost: 20000, currency: 'NGN' }), cookie);
    assert.equal(ok.status, 200, u); assert.equal(ok.body.mapUrl, u);
  }
  const { records } = await import('../server/db.js');
  const { parseRatesFile, upsertHotels } = await import('../server/hotels.js');
  const { writeXlsx } = await import('../server/xlsx.js');
  const h = records.list('hotels').find(r => r.mapUrl === 'https://maps.app.goo.gl/abc123');
  const lean = parseRatesFile(writeXlsx([['hotel_name', 'city', 'room_type', 'rate_per_night', 'currency'], [h.name, h.city, h.roomType, 21000, h.currency]]), 'l.xlsx', { markupPct: h.markupPct, markupFixed: h.markupFixed });
  upsertHotels(lean.rows, lean.cols);
  assert.equal(records.get('hotels', h.id).mapUrl, 'https://maps.app.goo.gl/abc123');
  const withCol = parseRatesFile(writeXlsx([['hotel_name', 'city', 'room_type', 'rate_per_night', 'currency', 'map_link'], [h.name, h.city, h.roomType, 21000, h.currency, 'https://maps.app.goo.gl/new']]), 'm.xlsx', { markupPct: h.markupPct, markupFixed: h.markupFixed });
  upsertHotels(withCol.rows, withCol.cols);
  assert.equal(records.get('hotels', h.id).mapUrl, 'https://maps.app.goo.gl/new');
  const bd = parseRatesFile(writeXlsx([['hotel_name', 'city', 'room_type', 'rate_per_night', 'currency', 'map_link'], ['X', 'Makkah', 'Room', 10, 'SAR', 'http://nope.com']]), 'b.xlsx', {});
  assert.equal(bd.rows.length, 0); assert.equal(bd.errors.length, 1);
  const s = await call('GET', '/api/hotels/search?' + new URLSearchParams({ city: 'Makkah', checkIn: dayStr(5), checkOut: dayStr(7), adults: 2, children: 0, rooms: 1 }));
  assert.equal(s.status, 200);
  assert.ok(s.body.results.some(r => r.mapUrl === 'https://maps.app.goo.gl/new'), JSON.stringify(s.body.results.map(r => [r.name, r.mapUrl])));
  assert.ok(s.body.results.every(r => typeof r.mapUrl === 'string'));
});

test('hotel booking keeps the hotel Google Maps link for the slip', async () => {
  const link = 'https://maps.app.goo.gl/slipTest1';
  const hr = await call('POST', '/api/admin/hotels', hotelRow({ name: 'Slip Map Hotel', cost: 30000, currency: 'NGN', mapUrl: link }), cookie);
  assert.equal(hr.status, 200);
  const s = { city: 'Makkah', checkIn: dayStr(40), checkOut: dayStr(42), adults: 2, children: 0, rooms: 1 };
  const o = await call('POST', '/api/orders/hotel', { ...s, hotelId: hr.body.id, payMode: 'later', customer: { fullName: 'Map Tester', phone: '+2348031112222', email: 'm@t.ng', country: 'Nigeria', gender: 'Male' } });
  assert.equal(o.status, 200);
  const slip = await call('GET', `/api/orders/${o.body.bookingId}/slip?t=${encodeURIComponent(o.body.token)}`);
  assert.equal(slip.body.order.details.mapUrl, link);
  // the booking keeps its own copy: changing the hotel's link later does not change an issued slip
  await call('PUT', `/api/admin/hotels/${hr.body.id}`, { mapUrl: 'https://maps.app.goo.gl/changed' }, cookie);
  const again = await call('GET', `/api/orders/${o.body.bookingId}/slip?t=${encodeURIComponent(o.body.token)}`);
  assert.equal(again.body.order.details.mapUrl, link);
});

test('hotel photos: one photo per hotel shared by all its rows; photos can arrive before the hotel', async () => {
  const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
  const { records } = await import('../server/db.js');
  const { parseRatesFile, upsertHotels, TEMPLATE_COLUMNS } = await import('../server/hotels.js');
  const { writeXlsx } = await import('../server/xlsx.js');
  assert.ok(!TEMPLATE_COLUMNS.includes('image_url'));
  const mk = (roomType) => call('POST', '/api/admin/hotels', hotelRow({ name: 'Photo Test Hotel', roomType, cost: 20000, currency: 'NGN' }), cookie);
  const a = await mk('Double Room'), b = await mk('Quad Room');
  assert.equal(a.status, 200); assert.equal(a.body.imageUrl, '');
  // not logged in: refused; wrong type: refused
  assert.equal((await call('POST', '/api/admin/hotel-images', { name: 'x', data: PNG })).status, 401);
  assert.equal((await call('POST', '/api/admin/hotel-images', { name: 'Photo Test Hotel', data: Buffer.from('not an image').toString('base64') }, cookie)).status, 422);
  // the file name matches the hotel name (case and punctuation do not matter) and covers every row of that hotel
  const r = await call('POST', '/api/admin/hotel-images', { name: 'photo-test HOTEL', data: PNG }, cookie);
  assert.equal(r.status, 200); assert.equal(r.body.matched, true); assert.equal(r.body.rows, 2);
  const ra = records.get('hotels', a.body.id), rb = records.get('hotels', b.body.id);
  assert.match(ra.imageUrl, /^api\/media\/[\w.-]+\.png$/); assert.equal(ra.imageUrl, rb.imageUrl);
  // a new rate row for that hotel (single form or Excel upload) picks the photo up
  const c = await call('POST', '/api/admin/hotels', hotelRow({ name: 'Photo Test Hotel', roomType: 'Triple Room', cost: 20000, currency: 'NGN' }), cookie);
  assert.equal(c.body.imageUrl, ra.imageUrl);
  const up = parseRatesFile(writeXlsx([['hotel_name', 'city', 'room_type', 'rate_per_night', 'currency'], ['Photo Test Hotel', 'Makkah', 'Suite', 99, 'SAR']]), 'x.xlsx', { markupPct: 0, markupFixed: 0 });
  upsertHotels(up.rows, up.cols);
  assert.equal(records.list('hotels').find(h => h.name === 'Photo Test Hotel' && h.roomType === 'Suite').imageUrl, ra.imageUrl);
  // a photo for a hotel that is not in the inventory yet is kept, and applied when the hotel is added
  const f = await call('POST', '/api/admin/hotel-images', { name: 'Future Hotel', data: PNG }, cookie);
  assert.equal(f.body.matched, false); assert.equal(f.body.rows, 0);
  const fh = await call('POST', '/api/admin/hotels', hotelRow({ name: 'Future Hotel', cost: 20000, currency: 'NGN' }), cookie);
  assert.match(fh.body.imageUrl, /^api\/media\//);
  // replacing a photo from the hotel form updates all of its rows
  const rep = await call('POST', `/api/admin/hotels/${a.body.id}/image`, { data: PNG }, cookie);
  assert.equal(rep.status, 200);
  assert.equal(new Set(records.list('hotels').filter(h => h.name === 'Photo Test Hotel').map(h => h.imageUrl)).size, 1);
});

test('hotel inventory stats: live properties per city, closed properties, bookable room rates', async () => {
  const base = (await call('GET', '/api/admin/hotels', null, cookie)).body.stats;
  const mk = (over) => call('POST', '/api/admin/hotels', hotelRow({ currency: 'NGN', cost: 20000, ...over }), cookie);
  const a = await mk({ name: 'Stats Madinah Inn', city: 'Madinah', roomType: 'Double Room' });
  await mk({ name: 'Stats Madinah Inn', city: 'Madinah', roomType: 'Quad Room' });           // 2nd room of the same property
  const b = await mk({ name: 'Stats Makkah Tower', city: 'Makkah', roomType: 'Double Room' });
  let s = (await call('GET', '/api/admin/hotels', null, cookie)).body.stats;
  assert.equal(s.madinah, base.madinah + 1);                 // one property, however many rooms
  assert.equal(s.makkah, base.makkah + 1);
  assert.equal(s.rooms, base.rooms + 3);
  assert.equal(s.closed, base.closed);
  await call('PUT', '/api/admin/hotels/' + b.body.id, { active: false }, cookie);              // switch the only Makkah row off -> closed
  s = (await call('GET', '/api/admin/hotels', null, cookie)).body.stats;
  assert.equal(s.makkah, base.makkah); assert.equal(s.closed, base.closed + 1); assert.equal(s.rooms, base.rooms + 2);
  await call('PUT', '/api/admin/hotels/' + a.body.id, { active: false }, cookie);              // one room off, property still live
  s = (await call('GET', '/api/admin/hotels', null, cookie)).body.stats;
  assert.equal(s.madinah, base.madinah + 1); assert.equal(s.rooms, base.rooms + 1);
});

test('hotel provider: saved per hotel, in the Excel export/import, copied to the order for staff only', async () => {
  const hr = await call('POST', '/api/admin/hotels', hotelRow({ name: 'Provider Test Hotel', cost: 30000, currency: 'NGN', provider: ' Maysan ' }), cookie);
  assert.equal(hr.status, 200); assert.equal(hr.body.provider, 'Maysan');
  const { records } = await import('../server/db.js');
  const { parseRatesFile, upsertHotels, inventoryXlsx, TEMPLATE_COLUMNS } = await import('../server/hotels.js');
  const { writeXlsx } = await import('../server/xlsx.js');
  assert.ok(TEMPLATE_COLUMNS.includes('provider'));
  // export contains the provider column and round-trips
  const back = parseRatesFile(inventoryXlsx(), 'x.xlsx', { markupPct: 0, markupFixed: 0 });
  assert.ok(back.cols.has('provider')); assert.equal(back.rows.find(r => r.name === 'Provider Test Hotel').provider, 'Maysan');
  // a lean sheet without a provider column leaves it alone; with the column it updates
  const lean = (extra = {}) => parseRatesFile(writeXlsx([['hotel_name', 'city', 'room_type', 'rate_per_night', 'currency', 'capacity', ...Object.keys(extra)], ['Provider Test Hotel', hr.body.city, hr.body.roomType, 30000, 'NGN', hr.body.capacity, ...Object.values(extra)]]), 'l.xlsx', { markupPct: hr.body.markupPct, markupFixed: hr.body.markupFixed });
  let p = lean(); upsertHotels(p.rows, p.cols); assert.equal(records.get('hotels', hr.body.id).provider, 'Maysan');
  p = lean({ provider: 'Laith' }); upsertHotels(p.rows, p.cols); assert.equal(records.get('hotels', hr.body.id).provider, 'Laith');
  // the order keeps the provider for staff; the customer's slip never shows it
  const s = { city: hr.body.city, checkIn: dayStr(50), checkOut: dayStr(52), adults: 2, children: 0, rooms: 1 };
  const o = await call('POST', '/api/orders/hotel', { ...s, hotelId: hr.body.id, payMode: 'later', customer: { fullName: 'Prov Tester', phone: '+2348031112222', email: 'p@t.ng', country: 'Nigeria', gender: 'Male' } });
  assert.equal(o.status, 200);
  const adm = (await call('GET', '/api/admin/orders', null, cookie)).body.items.find(x => x.bookingId === o.body.bookingId);
  assert.equal(adm.hotelProvider, 'Laith');
  const slip = await call('GET', `/api/orders/${o.body.bookingId}/slip?t=${encodeURIComponent(o.body.token)}`);
  assert.ok(!JSON.stringify(slip.body).includes('Laith'));
  assert.ok(!JSON.stringify((await call('GET', '/api/hotels/search?' + new URLSearchParams(s))).body).includes('Laith'));
});

test('hotel booking availability: first / last check-in, gaps and status from the rate rows', async () => {
  const { coverage } = await import('../server/hotels.js');
  const T = '2026-12-05', r = (o) => ({ active: true, cost: 100, currency: 'NGN', markupPct: 0, markupFixed: 0, ...o });
  // nothing bookable
  assert.equal(coverage([], T, 412.5).status, 'unavailable');
  assert.equal(coverage([r({ active: false, validFrom: '2027-01-01', validTo: '2027-12-31' }), r({ validTo: '2026-12-01' })], T, 412.5).status, 'unavailable');
  assert.equal(coverage([r({ currency: 'SAR', validFrom: '2027-01-01', validTo: '2027-12-31' })], T, 0).status, 'unavailable');   // SAR rate, no FX rate -> hidden from clients
  // one range opening later: first check-in = its start, last = the night before its end
  let c = coverage([r({ validFrom: '2027-01-01', validTo: '2027-12-31' })], T, 0);
  assert.deepEqual([c.status, c.from, c.until, c.openEnded], ['partial', '2027-01-01', '2027-12-30', false]);
  // two touching ranges merge; a range that is open at both ends is bookable today with no end date
  c = coverage([r({ validFrom: '2027-01-01', validTo: '2027-03-01' }), r({ validFrom: '2027-03-01', validTo: '2027-06-01' })], T, 0);
  assert.deepEqual([c.from, c.until, c.gaps.length], ['2027-01-01', '2027-05-31', 0]);
  c = coverage([r({})], T, 0); assert.deepEqual([c.status, c.from, c.openEnded], ['bookable', T, true]);
  // a hotel valid now plus another opening later leaves a gap that is reported
  c = coverage([r({ validTo: '2027-01-11' }), r({ validFrom: '2027-02-01', validTo: '2027-03-01' })], T, 0);
  assert.equal(c.status, 'partial'); assert.deepEqual(c.gaps, [['2027-01-11', '2027-01-31']]); assert.equal(c.from, T); assert.equal(c.until, '2027-02-28');
  // an expired row is ignored; a past start counts from today
  c = coverage([r({ validFrom: '2026-01-01', validTo: '2027-02-01' })], T, 0); assert.deepEqual([c.status, c.from, c.until], ['bookable', T, '2027-01-31']);
  // the dashboard summary carries both cities for admin and staff
  const sm = (await call('GET', '/api/admin/summary', null, cookie)).body.hotelAvailability;
  for (const city of ['Makkah', 'Madinah']) assert.ok(['bookable', 'partial', 'unavailable'].includes(sm[city].status), city);
  assert.equal((await call('GET', '/api/admin/summary')).status, 401);
});
