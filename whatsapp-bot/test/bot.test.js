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

test('umrah list has 6 packages; details use the new layout; BOOK NOW stays on this number', () => {
  assert.equal(rows(handle({ id: 'menu_umrah' }).replies[0]).length, 6);
  const t = text(handle({ id: 'umrah_dec10' }).replies[0]);
  assert.ok(t.includes('🛫 *Departure:* 10 December, 2026\n🛬 *Return:* 2 January, 2027\n\n*Package Category:*\n\n✈️ Abuja, Kano, Lagos\n▪️ *Economy:* ₦2,700,000\n▪️ *Luxury:* ₦3,000,000\n▪️ *Premium:* ₦6,000,000'));
  const btn = handle({ id: 'umrah_dec10' }).replies[0];
  assert.equal(btn.action.buttons[0].reply.title, 'BOOK NOW!');
  const done = handle({ id: btn.action.buttons[0].reply.id });
  assert.equal(done.handover, true);
  assert.match(done.replies[0], /10 December Package has been received/);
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

test('hajj: tidy message, stays on the bot number (bot pauses)', () => {
  const r = handle({ id: 'menu_hajj' });
  assert.equal(r.handover, true);
  assert.match(r.replies[0], /^Sorry, all 2027 Hajj packages are sold out\.\nDeposit for 2028 Hajj packages is open\./);
});

test('complain and support go to +2348131227047', () => {
  for (const id of ['menu_complain', 'menu_support']) assert.match(url(handle({ id }).replies[0]), /^https:\/\/wa\.me\/2348131227047/);
});

test('chairman + special pause the bot and stay on the bot number', () => {
  for (const id of ['menu_chairman', 'menu_special']) {
    const r = handle({ id });
    assert.equal(r.handover, true); assert.equal(typeof r.replies[0], 'string');
  }
});
