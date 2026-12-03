import { handle } from '../bot.js';
import fs from 'node:fs';
const S = (m) => handle(m).replies;
const user = (t) => ({ side: 'out', text: t });
const bot = (r) => ({ side: 'in', r });
const scenes = [
  { name: '1-welcome-menu', title: '1. Client says hi: main menu (7 options)', chat: [user('Hi'), ...S({ text: 'hi' }).map(bot)] },
  { name: '2-umrah-packages', title: '2. Book Umrah Package: package list', chat: [user('Book Umrah Package'), ...S({ id: 'menu_umrah' }).map(bot)] },
  { name: '3-package-details', title: '3. BOOK NOW! stays on the ads number', chat: [user('10 December Package'), ...S({ id: 'umrah_dec10' }).map(bot), user('BOOK NOW!'), ...S({ id: 'book_umrah_dec10' }).map(bot), { side: 'chair', text: 'Assalamu alaikum, let us complete your booking.' }] },
  { name: '4-ramadan-list', title: '4. Umrah Ramadan Package: list', chat: [user('Umrah Ramadan Package'), ...S({ id: 'menu_ramadan' }).map(bot)] },
  { name: '5-ramadan-details', title: '5. Ramadan package + BOOK NOW!', chat: [user('16 February Package'), ...S({ id: 'ramadan_feb16' }).map(bot), user('BOOK NOW!'), ...S({ id: 'book_ramadan_feb16' }).map(bot)] },
  { name: '6-hajj', title: '6. Book Hajj Package: stays on the bot number', chat: [user('Book Hajj Package'), ...S({ id: 'menu_hajj' }).map(bot), { side: 'chair', text: 'Assalamu alaikum, how may we help with your 2028 Hajj deposit?' }] },
  { name: '7-complain', title: '7. Customer Complain: opens +2348131227047', chat: [user('Customer Complain'), ...S({ id: 'menu_complain' }).map(bot)] },
  { name: '8-support', title: '8. Customer Support: opens +2348131227047', chat: [user('Customer Support'), ...S({ id: 'menu_support' }).map(bot)] },
  { name: '9-chairman', title: '9. Chairman / Special Requests: stays on the bot number', chat: [user('Speak with Chairman'), ...S({ id: 'menu_chairman' }).map(bot), { side: 'chair', text: 'Assalamu alaikum, how may I help you?' }] },
];
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\*(.+?)\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
const render = (m) => {
  if (m.side === 'out') return `<div class="b out">${esc(m.text)}<i>10:02 ✓✓</i></div>`;
  if (m.side === 'chair') return `<div class="b in">${esc(m.text)}<i>10:05</i></div>`;
  const r = m.r;
  if (typeof r === 'string') return `<div class="b in">${esc(r)}<i>10:02</i></div>`;
  let h = `<div class="b in">${esc(r.body.text)}<i>10:02</i>`;
  if (r.type === 'list') {
    h += `</div><div class="sheet"><div class="st">${esc(r.action.button)}</div>` + r.action.sections[0].rows.map((x) => `<div class="row"><span>${esc(x.title)}</span>${x.description ? `<small>${esc(x.description)}</small>` : ''}<em></em></div>`).join('') + '</div>';
  } else if (r.type === 'button') h += `<div class="cta">${esc(r.action.buttons[0].reply.title)}</div></div>`;
  else h += `<div class="cta">🔗 ${esc(r.action.parameters.display_text)}</div></div>`;
  return h;
};
const html = `<!doctype html><meta charset=utf-8><style>
body{margin:0;background:#ddd;font-family:Segoe UI,Helvetica,Arial,sans-serif}
.phone{width:380px;height:760px;background:#efeae2;display:flex;flex-direction:column;overflow:hidden;border-radius:0}
.hd{background:#075e54;color:#fff;padding:14px;display:flex;gap:10px;align-items:center}
.av{width:38px;height:38px;border-radius:50%;background:#fff;color:#075e54;display:grid;place-items:center;font-weight:700}
.hd b{display:block}.hd small{opacity:.8;font-size:12px}
.chat{flex:1;padding:12px;display:flex;flex-direction:column;gap:8px;justify-content:flex-end}
.b{max-width:80%;min-width:90px;padding:8px 10px 18px;border-radius:8px;font-size:14px;line-height:1.35;position:relative;box-shadow:0 1px 1px #0002}
.b i{position:absolute;right:8px;bottom:3px;font-size:10px;color:#777;font-style:normal}
.in{background:#fff;align-self:flex-start}.out{background:#d9fdd3;align-self:flex-end}
.cta{margin:8px -10px -10px;padding:9px;border-top:1px solid #eee;color:#027eb5;text-align:center;font-weight:600;margin-bottom:-4px}
.sheet{background:#fff;border-radius:12px;padding:6px 12px;box-shadow:0 1px 4px #0003;font-size:14px}
.st{text-align:center;color:#027eb5;font-weight:600;padding:8px 0;border-bottom:1px solid #eee}
.row{padding:9px 0;border-bottom:1px solid #f0f0f0;position:relative}.row small{display:block;color:#777;font-size:12px}
.row em{position:absolute;right:0;top:12px;width:16px;height:16px;border:2px solid #999;border-radius:50%}
.cap{background:#222;color:#fff;text-align:center;padding:8px;font-size:13px}
</style>${scenes.map((s) => `<div id="${s.name}"><div class="cap">${s.title}</div><div class="phone"><div class="hd"><div class="av">R</div><div><b>Raudah Travels &amp; Tours</b><small>Business account</small></div></div><div class="chat">${s.chat.map(render).join('')}</div></div></div>`).join('')}`;
fs.writeFileSync('demo.html', html);
fs.writeFileSync('scenes.json', JSON.stringify(scenes.map((s) => s.name)));
