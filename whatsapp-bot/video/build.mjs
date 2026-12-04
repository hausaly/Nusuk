import { handle } from '../bot.js';
import { TEXT } from '../config.js';
import fs from 'node:fs';
const S = (m) => handle(m).replies;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\*(.+?)\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
const menu = S({ text: 'hi' })[0];
const umrah = S({ id: 'menu_umrah' })[0];
const det = S({ id: 'umrah_dec19' })[0];
const rowsHtml = (r, hl, hlT) => r.action.sections[0].rows.map((x, i) =>
  `<div class="row${i === hl ? ' hl' : ''}" ${i === hl ? `style="--t:${hlT}s"` : ''}><span>${esc(x.title)}</span>${x.description ? `<small>${esc(x.description)}</small>` : ''}</div>`).join('');
const sheet = (r, t, hl, hlT) => `<div class="sheet pop" style="--t:${t}s"><div class="st">☰ ${esc(r.action.button)}</div>${rowsHtml(r, hl, hlT)}</div>`;
const user = (txt, t) => `<div class="b out pop" style="--t:${t}s">${esc(txt)}<i>10:02 ✓✓</i></div>`;
const botb = (txt, t, extra = '') => `<div class="b in pop" style="--t:${t}s">${esc(txt)}${extra}<i>10:02</i></div>`;
const win = (s, e) => `style="--s:${s}s;--e:${e - 0.3}s"`;
const logo = (w) => `<img class="logo" src="logo.png" width="${w}">`;

const header = (name, sub, s, e) => `<div class="hd fade" ${win(s, e)}><div class="av">R</div><div><b>${name}</b><small>${sub}</small></div></div>`;
const pane = (s, e, name, sub, body) => `<div class="pane fade" ${win(s, e)}><div class="hd"><div class="av">R</div><div><b>${name}</b><small>${sub}</small></div></div><div class="chat">${body}</div></div>`;
const cap = (s, e, n, t) => `<div class="cap fade" ${win(s, e)}><span class="n">${n}</span><span class="t">${t}</span></div>`;

const html = `<!doctype html><meta charset=utf-8><style>
:root{--navy:#3E4095;--red:#ED3237;--grey:#E6E7E8;--ink:#23245f}
*{box-sizing:border-box}
html,body{margin:0;width:1080px;height:1920px;overflow:hidden;background:#fff;font-family:"Segoe UI",Helvetica,Arial,sans-serif}
.serif{font-family:Georgia,"Times New Roman",serif}
.scene{position:absolute;inset:0;opacity:0;overflow:hidden}
.fade{opacity:0;animation:fin .3s ease var(--s) both,fout .3s ease var(--e) forwards}
.last.fade{animation:fin .3s ease var(--s) both}
@keyframes fin{from{opacity:0}to{opacity:1}}
@keyframes fout{from{opacity:1}to{opacity:0}}
.pop{opacity:0;animation:pop .5s cubic-bezier(.2,.8,.2,1) var(--t) both}
@keyframes pop{from{opacity:0;transform:translateY(40px) scale(.96)}to{opacity:1;transform:none}}
.rise{opacity:0;animation:rise .7s cubic-bezier(.2,.8,.2,1) var(--t) both}
@keyframes rise{from{opacity:0;transform:translateY(60px)}to{opacity:1;transform:none}}
.zoom{opacity:0;animation:zoom .9s cubic-bezier(.2,.9,.2,1) var(--t) both}
@keyframes zoom{from{opacity:0;transform:scale(.7)}to{opacity:1;transform:none}}
.wipe{transform-origin:left;transform:scaleX(0);animation:wipe .8s ease var(--t) forwards}
@keyframes wipe{to{transform:scaleX(1)}}
/* scene 1 + 5 : light */
.light{background:radial-gradient(circle at 50% 40%,#fff 0%,#f3f4fa 70%)}
.arc{position:absolute;border-radius:50%;border:34px solid var(--red);opacity:.9}
.arc.g{border-color:var(--grey)}
.center{position:absolute;left:0;right:0;text-align:center}
.tag{font-size:44px;letter-spacing:6px;color:var(--navy);text-transform:uppercase}
/* scene 2/4 : navy */
.navy{background:linear-gradient(160deg,#3E4095 0%,#2a2b75 100%);color:#fff}
.h1{font-family:Georgia,serif;font-size:112px;line-height:1.08;font-weight:700}
.h1 em{font-style:normal;color:#fff;border-bottom:12px solid var(--red)}
.sub{font-size:46px;opacity:.92;line-height:1.35}
/* scene 3 */
.stage{background:linear-gradient(180deg,#f4f5fa,#e6e8f4)}
.cap{position:absolute;left:0;right:0;top:110px;display:flex;flex-direction:column;align-items:center;gap:22px}
.cap .n{background:var(--red);color:#fff;font-weight:800;font-size:38px;letter-spacing:4px;padding:12px 34px;border-radius:40px}
.cap .t{font-family:Georgia,serif;font-size:84px;font-weight:700;color:var(--navy);text-align:center;line-height:1.1;padding:0 60px}
.phone{position:absolute;left:110px;top:430px;width:860px;height:1380px;background:#efeae2;border:20px solid var(--navy);border-radius:100px;overflow:hidden;box-shadow:0 50px 110px #3E409555}
.pane{position:absolute;inset:0;display:flex;flex-direction:column}
.hd{background:#075e54;color:#fff;padding:34px 40px;display:flex;gap:26px;align-items:center;height:150px}
.av{width:84px;height:84px;border-radius:50%;background:#fff;color:var(--navy);display:grid;place-items:center;font-weight:800;font-size:46px;font-family:Georgia,serif}
.hd b{display:block;font-size:36px}.hd small{opacity:.85;font-size:26px}
.chat{flex:1;padding:30px;display:flex;flex-direction:column;gap:22px;justify-content:flex-start}
.b{max-width:84%;padding:20px 26px 46px;border-radius:22px;font-size:31px;line-height:1.38;position:relative;box-shadow:0 2px 2px #0002;color:#111}
.b i{position:absolute;right:20px;bottom:10px;font-size:22px;color:#777;font-style:normal}
.in{background:#fff;align-self:flex-start;border-top-left-radius:6px}
.out{min-width:170px;background:#d9fdd3;align-self:flex-end;border-top-right-radius:6px}
.sheet{background:#fff;border-radius:26px;box-shadow:0 2px 2px #0002;overflow:hidden;align-self:flex-start;width:94%}
.st{color:#027eb5;text-align:center;font-weight:700;font-size:32px;padding:22px;border-bottom:2px solid #eee}
.row{padding:9px 30px;border-bottom:2px solid #f1f1f1;font-size:31px;display:flex;flex-direction:column;position:relative}
.row small{font-size:23px;color:#6b6b6b;margin-top:2px}
.row.hl{animation:hl .4s ease var(--t) both}
@keyframes hl{from{background:#fff}to{background:#fde3e4;box-shadow:inset 10px 0 0 var(--red)}}
.cta{margin:30px -10px -26px;padding:30px;text-align:center;border-top:2px solid #eee;color:#027eb5;font-weight:700;font-size:42px;position:relative}
.cta.press{animation:press .6s ease var(--t) both}
@keyframes press{0%{background:#fff;transform:scale(1)}40%{background:#d4eefb;transform:scale(.94)}100%{background:#d4eefb;transform:scale(1)}}
.ripple{position:absolute;left:50%;top:50%;width:40px;height:40px;margin:-20px;border-radius:50%;background:#ED323766;opacity:0;animation:rip .8s ease-out var(--t) both}
@keyframes rip{0%{opacity:.9;transform:scale(.3)}100%{opacity:0;transform:scale(9)}}
.go{align-self:center;background:var(--navy);color:#fff;border-radius:50px;padding:20px 40px;font-size:32px;font-weight:700}
/* scene 4 */
.ben{position:absolute;left:90px;right:70px;display:flex;gap:36px;align-items:center;font-size:50px;line-height:1.2;font-weight:600;color:#fff}
.tick{flex:none;width:96px;height:96px;border-radius:50%;background:var(--red);display:grid;place-items:center;font-size:58px}
.cta5{display:inline-block;background:var(--red);color:#fff;font-size:48px;font-weight:800;padding:34px 56px;border-radius:100px;box-shadow:0 24px 60px #ED323755;animation:beat 1.2s ease-in-out infinite}
@keyframes beat{50%{transform:scale(1.06)}}
.num{font-family:Georgia,serif;font-size:104px;font-weight:700;color:var(--navy);letter-spacing:2px}
</style>

<!-- SCENE 1: logo -->
<div class="scene light fade" ${win(0, 3.6)}>
  <div class="arc" style="width:1500px;height:1500px;left:-210px;top:-640px;border-width:60px;opacity:.08"></div>
  <div class="arc g" style="width:1200px;height:1200px;left:-60px;top:1050px;border-width:50px;opacity:.5"></div>
  <div class="center zoom" style="top:640px;--t:.2s">${logo(860)}</div>
  <div class="center rise tag" style="top:1130px;--t:1.2s">Umrah &amp; Hajj Travel Services</div>
  <div class="center" style="top:1230px"><div class="wipe" style="--t:1.5s;display:inline-block;width:260px;height:10px;background:var(--red)"></div></div>
</div>

<!-- SCENE 2: hook -->
<div class="scene navy fade" ${win(3.4, 6.8)}>
  <div class="arc" style="width:1300px;height:1300px;left:-420px;top:1100px;border-color:#ED323733;border-width:60px"></div>
  <div style="position:absolute;left:90px;right:90px;top:520px">
    <div class="h1 rise" style="--t:3.6s">Your Umrah journey starts with one <em>“Hi”</em></div>
    <div class="sub rise" style="--t:4.6s;margin-top:70px">Packages • Prices • Booking<br>all on WhatsApp.</div>
  </div>
</div>

<!-- SCENE 3: walkthrough -->
<div class="scene stage fade" ${win(6.6, 21.2)}>
  ${cap(6.6, 9.8, 'STEP 1', 'Say Hi')}
  ${cap(9.8, 13.4, 'STEP 2', 'Pick your package')}
  ${cap(13.4, 18.6, 'STEP 3', 'See dates &amp; prices')}
  ${cap(18.6, 21.2, 'STEP 4', 'Book in one tap')}
  <div class="phone">
    ${pane(6.6, 9.8, 'Raudah Travels &amp; Tours', 'online',
      user('Hi', 7.0) + botb(TEXT.welcome, 7.8) + sheet(menu, 8.5, 0, 9.2))}
    ${pane(9.8, 13.4, 'Raudah Travels &amp; Tours', 'online',
      user('Book Umrah Package', 10.1) + botb(umrah.body.text, 10.7) + sheet(umrah, 11.3, 2, 12.6))}
    ${pane(13.4, 18.6, 'Raudah Travels &amp; Tours', 'online',
      user('19 December Package', 13.7) +
      `<div class="b in pop big" style="--t:14.4s;max-width:94%;font-size:39px;padding:30px 34px 60px">${esc(det.body.text)}<div class="cta press" style="--t:17.2s"><div class="ripple" style="--t:17.2s"></div>🔗 ${esc(det.action.parameters.display_text)}</div><i style="display:none"></i></div>`)}
    ${pane(18.6, 21.2, 'Raudah Bookings', 'online',
      `<div class="b out pop" style="--t:18.9s;font-size:38px">Hello, I want to book the 19 December Package.<i>10:03 ✓✓</i></div><div class="b in pop" style="--t:19.8s;font-size:38px">Assalamu alaikum! Welcome to Raudah. Let us confirm your booking details.<i>10:03</i></div>`)}
  </div>
</div>

<!-- SCENE 4: benefits -->
<div class="scene navy fade" ${win(21.0, 24.4)}>
  <div class="center h1 rise" style="top:330px;--t:21.2s;font-size:96px">Why book with Raudah?</div>
  <div class="ben rise" style="top:700px;--t:21.6s"><div class="tick">✓</div>Instant replies, any time</div>
  <div class="ben rise" style="top:900px;--t:22.0s"><div class="tick">✓</div>Clear dates, airlines &amp; prices</div>
  <div class="ben rise" style="top:1100px;--t:22.4s"><div class="tick">✓</div>Flights from Abuja, Kano &amp; Lagos</div>
  <div class="ben rise" style="top:1300px;--t:22.8s"><div class="tick">✓</div>Book with our team in one tap</div>
</div>

<!-- SCENE 5: CTA -->
<div class="scene light fade last" ${win(24.2, 99)}>
  <div class="arc" style="width:1500px;height:1500px;left:-210px;top:-760px;border-width:60px;opacity:.08"></div>
  <div class="arc g" style="width:1200px;height:1200px;left:-60px;top:1150px;border-width:50px;opacity:.5"></div>
  <div class="center zoom" style="top:260px;--t:24.4s">${logo(700)}</div>
  <div class="center h1 rise" style="top:720px;--t:25.0s;color:var(--navy);font-size:92px;padding:0 70px">Start your Umrah journey today</div>
  <div class="center rise" style="top:1060px;--t:25.6s"><div class="cta5">💬 Message us on WhatsApp</div></div>
  <div class="center rise" style="top:1330px;--t:26.1s"><div class="num">+234 912 908 3555</div></div>
  <div class="center rise tag" style="top:1500px;--t:26.6s;font-size:40px">Say “Hi” to begin</div>
  <div class="center rise" style="top:1700px;--t:27.0s;font-size:36px;color:#666">Raudah Travels &amp; Tours</div>
</div>
<script>window.seek=(t)=>{document.getAnimations().forEach(a=>{a.pause();a.currentTime=t*1000})}</script>`;
fs.writeFileSync(new URL('./index.html', import.meta.url), html);
