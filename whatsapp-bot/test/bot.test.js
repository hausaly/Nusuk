import test from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../bot.js';
const ctx = { from: '2348000000000', name: 'Aminu' };

test('any text shows 5-option menu', () => {
  const r = handle({ text: 'hi' }, ctx).replies[0];
  assert.equal(r.action.sections[0].rows.length, 5);
});
test('umrah lists packages', () => {
  assert.equal(handle({ id: 'menu_umrah' }, ctx).replies[0].action.sections[0].rows.length, 6);
});
test('package shows prices + BOOK NOW link to bookings agent', () => {
  const r = handle({ id: 'umrah_dec20' }, ctx).replies[0];
  assert.match(r.body.text, /Kano/); assert.match(r.body.text, /Economy: ₦2,700,000/); assert.match(r.body.text, /Premium: ₦6,000,000/);
  assert.equal(r.action.parameters.display_text, 'BOOK NOW!');
  assert.match(r.action.parameters.url, /^https:\/\/wa\.me\/\d+/);
});
test('chairman + special pause the bot, no link; support alerts agent', () => {
  for (const id of ['menu_chairman', 'menu_special']) {
    const r = handle({ id }, ctx);
    assert.equal(r.handover, true); assert.equal(typeof r.replies[0], 'string');
  }
  assert.ok(handle({ id: 'menu_support' }, ctx).alert.includes('+2348000000000'));
});
test('row titles within WhatsApp 24 char limit', () => {
  for (const id of ['menu_umrah']) for (const row of handle({ id }, ctx).replies[0].action.sections[0].rows) assert.ok(row.title.length <= 24);
});
