import test from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../bot.js';
import { parseCsv, rowsToPackages, money, refreshFromSheet, getPackages, resetPackages } from '../packages.js';

const HEAD = 'Type,Title,Departure,Return,Airline,Airports,Economy,Luxury,Premium,Show';
const csv = (...lines) => [HEAD, ...lines].join('\n');

test('money formats plain numbers and keeps typed text', () => {
  assert.equal(money('2700000'), '₦2,700,000');
  assert.equal(money('₦3,000,000'), '₦3,000,000');
  assert.equal(money(' 6,000,000 '), '₦6,000,000');
  assert.equal(money(''), '');
  assert.equal(money('Call us'), 'Call us');
});

test('parseCsv handles quotes, commas and CRLF', () => {
  assert.deepEqual(parseCsv('a,b\r\n"x, y","say ""hi"""\r\n'), [['a', 'b'], ['x, y', 'say "hi"']]);
});

test('sheet rows become packages; hidden, invalid and extra rows are handled', () => {
  const rows = parseCsv(csv(
    'Umrah,3 February Package,"3 February, 2027","17 February, 2027",,,2700000,3000000,6000000,Yes',
    'Umrah,Egypt Air Pkg,"4 February, 2027","18 February, 2027",Egypt Air,Kano,2700000,3000000,,',
    'Ramadan,10 Feb Package,"10 February, 2027","10 March, 2027",,,4700000,6000000,11000000,Yes',
    'Umrah,Hidden Package,"1 Jan, 2027","10 Jan, 2027",,,2700000,3000000,6000000,No',
    'Umrah,No price,"1 Jan, 2027","10 Jan, 2027",,,,,,',
    'Hajj,Wrong type,"1 Jan, 2027","10 Jan, 2027",,,1,1,1,'));
  const p = rowsToPackages(rows);
  assert.equal(p.umrah.length, 2); assert.equal(p.ramadan.length, 1); assert.equal(p.skipped, 2);
  assert.deepEqual(p.umrah[0].airports, ['Abuja', 'Kano', 'Lagos']);
  assert.deepEqual(p.umrah[0].prices, { Economy: '₦2,700,000', Luxury: '₦3,000,000', Premium: '₦6,000,000' });
  assert.equal(p.umrah[1].airline, 'Egypt Air'); assert.deepEqual(p.umrah[1].airports, ['Kano']);
  assert.deepEqual(p.umrah[1].prices, { Economy: '₦2,700,000', Luxury: '₦3,000,000' });
});

test('a list is capped at 10 rows and a bad header gives nothing', () => {
  const many = Array.from({ length: 14 }, (_, i) => `Umrah,P${i},"${i} Jan, 2027","20 Jan, 2027",,,2700000,,,`);
  assert.equal(rowsToPackages(parseCsv(csv(...many))).umrah.length, 10);
  assert.equal(rowsToPackages(parseCsv('foo,bar\n1,2')).umrah.length, 0);
});

test('refresh swaps the live list; a bad or empty sheet keeps the old one', async () => {
  resetPackages();
  const before = getPackages().umrah.length;
  const ok = (body) => async () => ({ ok: true, text: async () => body });
  const r = await refreshFromSheet('x', ok(csv('Umrah,3 February Package,"3 February, 2027","17 February, 2027",,,2700000,3000000,6000000,Yes')));
  assert.equal(r.umrah, 1);
  const list = handle({ id: 'menu_umrah' }).replies[0].action.sections[0].rows;
  assert.equal(list.length, 1); assert.equal(list[0].title, '3 February Package');
  const det = handle({ id: list[0].id }).replies[0];
  assert.ok(det.body.text.includes('*Economy:* ₦2,700,000'));
  await assert.rejects(refreshFromSheet('x', ok(HEAD)));
  await assert.rejects(refreshFromSheet('x', async () => ({ ok: false, status: 500 })));
  assert.equal(getPackages().umrah.length, 1); // unchanged by failures
  resetPackages(); assert.equal(getPackages().umrah.length, before);
});

test('a category with no open packages offers a Bookings chat instead of an empty list', async () => {
  resetPackages();
  await refreshFromSheet('x', async () => ({ ok: true, text: async () => csv('Umrah,Only One,"1 Jan, 2027","9 Jan, 2027",,,2700000,,,') }));
  const r = handle({ id: 'menu_ramadan' }).replies[0];
  assert.equal(r.type, 'cta_url'); assert.match(r.body.text, /No packages are open/);
  resetPackages();
});
