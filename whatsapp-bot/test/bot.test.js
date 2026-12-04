import test from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../bot.js';

const rows = (r) => r.action.sections[0].rows;
const text = (r) => r.body.text;
const url = (r) => r.action.parameters.url;

test('menu: 7 options in order, no emoji in welcome', () => {
  const r = handle({ text: 'hi' }).replies[0];
  assert.deepEqual(rows(r).map((x) => x.title), ['Book Umrah Package', 'Umrah Ramadan Package', 'Book Hajj Package', 'Special Requests', 'Customer Complain', 'Customer Support', 'Speak with Chairman']);
  assert.doesNotMatch(text(r), /\p{Extended_Pictographic}/u);
  for (const x of rows(r)) assert.ok(x.title.length <= 24 && (x.description || '').length <= 72);
});

test('umrah list has 8 packages; details layout; BOOK NOW opens the Chairman/bookings number', () => {
  assert.equal(rows(handle({ id: 'menu_umrah' }).replies[0]).length, 8);
  const r = handle({ id: 'umrah_dec19' }).replies[0];
  assert.ok(text(r).includes('🛫 *Departure:* 19 December, 2026\n🛬 *Return:* 2 January, 2027\n\n*Package Category:*\n\n✈️ Abuja, Kano, Lagos\n▪️ *Economy:* ₦2,700,000\n▪️ *Luxury:* ₦3,000,000\n▪️ *Premium:* ₦6,000,000'));
  assert.equal(r.action.parameters.display_text, 'BOOK NOW!');
  assert.match(url(r), /^https:\/\/wa\.me\/2348035378973/);
});

test('ramadan option and details', () => {
  const list = handle({ id: 'menu_ramadan' }).replies[0];
  assert.deepEqual(rows(list).map((x) => [x.title, x.description]), [
    ['7 February Package', '7 February, 2027 - 20 March, 2027'],
    ['16 February Package', '16 February, 2027 - 15 March, 2027'],
    ['17 February Package', '17 February, 2027 - 13 March, 2027'],
    ['18 February Package', '18 February, 2027 - 14 March, 2027'],
  ]);
  for (const id of ['ramadan_feb16', 'ramadan_feb17', 'ramadan_feb18']) {
    const d = text(handle({ id }).replies[0]);
    assert.ok(d.includes('*Economy:* ₦4,700,000') && d.includes('*Premium:* ₦11,000,000'));
  }
  const t = text(handle({ id: 'ramadan_feb7' }).replies[0]);
  assert.ok(t.includes('*Departure:* 7 February, 2027') && t.includes('*Return:* 20 March, 2027'));
  assert.ok(t.includes('*Economy:* ₦4,700,000') && t.includes('*Luxury:* ₦6,000,000') && t.includes('*Premium:* ₦11,000,000'));
});

test('hajj: tidy message, deposit button opens +2348035378973', () => {
  const r = handle({ id: 'menu_hajj' }).replies[0];
  assert.match(text(r), /^Sorry, all 2027 Hajj packages are sold out\.\nDeposit for 2028 Hajj packages is open\./);
  assert.match(url(r), /^https:\/\/wa\.me\/2348035378973/);
});

test('complain and support open +2348131227047', () => {
  for (const id of ['menu_complain', 'menu_support']) assert.match(url(handle({ id }).replies[0]), /^https:\/\/wa\.me\/2348131227047/);
});

test('chairman and special requests open +2348035378973', () => {
  for (const id of ['menu_chairman', 'menu_special']) assert.match(url(handle({ id }).replies[0]), /^https:\/\/wa\.me\/2348035378973/);
});

test('Egypt Air packages: Kano only, Economy and Luxury, airline shown', () => {
  const expected = { umrah_dec16: ['16 December, 2026', '30 December, 2026'], umrah_dec17: ['17 December, 2026', '31 December, 2026'], umrah_dec22: ['22 December, 2026', '5 January, 2027'] };
  for (const [id, [dep, ret]] of Object.entries(expected)) {
    const t = text(handle({ id }).replies[0]);
    assert.ok(t.includes(`🛫 *Departure:* ${dep}\n🛬 *Return:* ${ret}\n\n*Airline:* Egypt Air\n\n*Package Category:*\n\n✈️ Kano\n▪️ *Economy:* ₦2,700,000\n▪️ *Luxury:* ₦3,000,000`));
    assert.doesNotMatch(t, /Premium|Abuja|Lagos/);
  }
  const list = rows(handle({ id: 'menu_umrah' }).replies[0]);
  assert.equal(list.find((x) => x.id === 'umrah_dec16').description, '16 December, 2026 - 30 December, 2026 | Egypt Air');
  for (const x of list) assert.ok(x.title.length <= 24 && x.description.length <= 72);
});
