const pptxgen = require('pptxgenjs');
const React = require('react'), { renderToStaticMarkup } = require('react-dom/server'), sharp = require('sharp');
const fa = require('react-icons/fa');
const { applyTheme } = require('/root/.claude/skills/synced/4ac50048-7992-4fef-87c7-c666924a309d_e6c1e7fc-3618-41ee-a600-d133944cdba9/pptx/scripts/apply_theme.js');

const THEME = { name: 'Raudah', headFontFace: 'Cambria', bodyFontFace: 'Calibri',
  colors: { dk1: '1B1C4A', lt1: 'FFFFFF', dk2: '3E4095', lt2: 'F3F4FA', accent1: '3E4095', accent2: 'ED3237', accent3: 'E6E7E8', accent4: '2A2B75', accent5: '5B5DB5', accent6: '128C7E', hlink: '3E4095', folHlink: '5B5DB5' } };
const pres = new pptxgen(); pres.layout = 'LAYOUT_16x9'; pres.theme = { headFontFace: 'Cambria', bodyFontFace: 'Calibri' };
pres.title = 'Raudah WhatsApp Bot: Setup Manual'; pres.author = 'Raudah Travels & Tours';
const C = pres.SchemeColor; const LOGO = __dirname + '/logo.png';

const icon = async (name, color = '#FFFFFF') => 'image/png;base64,' + (await sharp(Buffer.from(renderToStaticMarkup(React.createElement(fa[name], { color, size: 256 })))).png().toBuffer()).toString('base64');

// ---- layouts
pres.defineSlideMaster({ title: 'DARK', masterName: 'DARK', objects: [{ rect: { x: 0, y: 0, w: 10, h: 5.625, fill: { color: C.text2 } } }] });
pres.defineSlideMaster({ title: 'CONTENT', masterName: 'CONTENT',
  slideNumber: { x: 9.0, y: 5.22, w: 0.5, h: 0.3, fontSize: 10, color: C.text1 },
  objects: [
    { image: { x: 8.55, y: 0.3, w: 0.95, h: 0.484, path: LOGO } },
    { text: { text: 'Raudah WhatsApp Bot  |  Setup Manual', options: { x: 0.5, y: 5.22, w: 5, h: 0.3, fontSize: 10, color: C.text1, margin: 0 } } },
    { placeholder: { options: { name: 'title', type: 'title', x: 0.5, y: 0.3, w: 7.9, h: 0.8, fontSize: 30, bold: true, color: C.text2, valign: 'middle', align: 'left', margin: 0 }, text: '' } },
  ] });

const SEC = {}; const section = (t) => { if (!SEC[t]) { pres.addSection({ title: t }); SEC[t] = 1; } return t; };
const content = (sec, title, notes) => { const s = pres.addSlide({ masterName: 'CONTENT', sectionTitle: section(sec) }); s.addText(title, { placeholder: 'title' }); if (notes) s.addNotes(notes); return s; };
const card = (s, x, y, w, h, name, fill = C.background2) => s.addShape(pres.ShapeType.roundRect, { x, y, w, h, rectRadius: 0.1, fill: { color: fill }, line: { type: 'none' }, objectName: name });
const circle = (s, x, y, d, fill, name) => s.addShape(pres.ShapeType.ellipse, { x, y, w: d, h: d, fill: { color: fill }, line: { type: 'none' }, objectName: name });
const txt = (s, t, o) => s.addText(t, Object.assign({ isTextBox: true, margin: 0, fontSize: 14, color: C.text1, valign: 'top' }, o));
const arrow = (s, x1, y1, x2, y2, name) => { const o = { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1) || 0.001, h: Math.abs(y2 - y1) || 0.001, line: { color: C.accent2, width: 2.25, endArrowType: 'triangle' }, objectName: name };
  if (x2 >= x1 && y2 < y1) o.flipV = true; if (x2 < x1 && y2 >= y1) o.flipH = true; if (x2 < x1 && y2 < y1) { o.flipH = true; o.flipV = true; } s.addShape(pres.ShapeType.line, o); };

(async () => {
  const I = {}; for (const n of ['FaMobileAlt', 'FaWhatsapp', 'FaServer', 'FaUsers', 'FaGithub', 'FaHeartbeat', 'FaCheck', 'FaKey', 'FaFacebook', 'FaPhoneAlt', 'FaUserShield', 'FaCodeBranch', 'FaCloud', 'FaSyncAlt', 'FaMoneyBillWave', 'FaLock', 'FaFileCode', 'FaLink', 'FaRocket', 'FaVial', 'FaExclamationTriangle', 'FaIdBadge']) I[n] = await icon(n);
  const IR = await icon('FaCheck', '#ED3237');

  // 1 title
  { const s = pres.addSlide({ masterName: 'DARK', sectionTitle: section('Start') });
    card(s, 0.5, 0.6, 3.3, 1.7, 'logo-card', C.background1); s.addImage({ path: LOGO, x: 0.7, y: 0.8, w: 2.9, h: 1.477, altText: 'Raudah logo' });
    txt(s, 'WhatsApp Bot Setup Manual', { x: 0.5, y: 2.75, w: 9, h: 0.9, fontSize: 44, bold: true, color: C.background1, fontFace: 'Cambria', valign: 'middle' });
    txt(s, 'From zero to live on +234 912 908 3555 with Meta, GitHub, Render and UptimeRobot', { x: 0.5, y: 3.75, w: 8.2, h: 0.8, fontSize: 20, color: C.background2 });
    circle(s, 7.6, 0.55, 1.7, C.accent2, 'wa-circle'); s.addImage({ data: I.FaWhatsapp, x: 8.0, y: 0.95, w: 0.9, h: 0.9, altText: 'WhatsApp' });
    s.addNotes('Raudah Travels & Tours. Free WhatsApp chatbot: setup manual. Total cost on free tiers: zero.'); }

  // 2 overview diagram
  { const s = content('Start', 'How the pieces connect', 'Customer message goes through Meta to the bot on Render. Replies go back the same way. GitHub updates the bot; UptimeRobot keeps it awake.');
    const bx = [0.5, 2.85, 5.2, 7.55], by = 1.5, bw = 1.8, bh = 1.05;
    const boxes = [['FaMobileAlt', 'Customer', C.background2, C.text2, 'sends Hi'], ['FaFacebook', 'Meta Cloud API', C.background2, C.text2, 'forwards to webhook'], ['FaServer', 'Bot on Render', C.text2, C.background1, 'replies in seconds'], ['FaUsers', 'Your team', C.background2, C.text2, 'tap-to-chat buttons']];
    for (let i = 0; i < 4; i++) { const [ic, t, f, tc, cap] = boxes[i]; card(s, bx[i], by, bw, bh, 'box-' + i, f);
      s.addImage({ data: await icon(ic, tc === C.background1 ? '#FFFFFF' : '#3E4095'), x: bx[i] + 0.12, y: by + 0.12, w: 0.3, h: 0.3, altText: t });
      txt(s, t, { x: bx[i] + 0.12, y: by + 0.52, w: bw - 0.24, h: 0.4, fontSize: 15, bold: true, color: tc });
      txt(s, cap, { x: bx[i] - 0.1, y: by + bh + 0.08, w: bw + 0.2, h: 0.3, fontSize: 12, align: 'center' });
      if (i < 3) arrow(s, bx[i] + bw + 0.03, by + bh / 2, bx[i + 1] - 0.03, by + bh / 2, 'arrow-' + i); }
    // GitHub + UptimeRobot
    card(s, 3.2, 3.7, 2.0, 0.85, 'box-gh'); s.addImage({ data: await icon('FaGithub', '#3E4095'), x: 3.32, y: 3.82, w: 0.3, h: 0.3, altText: 'GitHub' }); txt(s, 'GitHub', { x: 3.72, y: 3.82, w: 1.4, h: 0.3, fontSize: 15, bold: true, color: C.text2, valign: 'middle' }); txt(s, 'push = redeploy', { x: 3.32, y: 4.2, w: 1.8, h: 0.28, fontSize: 12 });
    card(s, 6.7, 3.7, 2.4, 0.85, 'box-up'); s.addImage({ data: await icon('FaHeartbeat', '#3E4095'), x: 6.82, y: 3.82, w: 0.3, h: 0.3, altText: 'UptimeRobot' }); txt(s, 'UptimeRobot', { x: 7.22, y: 3.82, w: 1.8, h: 0.3, fontSize: 15, bold: true, color: C.text2, valign: 'middle' }); txt(s, 'ping every 14 min', { x: 6.82, y: 4.2, w: 2.2, h: 0.28, fontSize: 12 });
    arrow(s, 4.3, 3.67, 5.7, 2.9, 'arrow-gh'); arrow(s, 7.7, 3.67, 6.7, 2.9, 'arrow-up'); }

  // 3 needs
  { const s = content('Start', 'What you need before starting', 'Gather these first. Keep secrets in a password manager, never in chats.');
    const items = [['FaPhoneAlt', 'A bot-only number', 'Not active in WhatsApp or Business app'], ['FaFacebook', 'A Facebook account', 'Owns the Meta app and business portfolio'], ['FaGithub', 'A GitHub account', 'Can see hausaly/nusuk'], ['FaCloud', 'A free Render account', 'Sign in with GitHub'], ['FaHeartbeat', 'A free UptimeRobot account', 'Keeps the bot awake'], ['FaMobileAlt', 'A second phone', 'To test as a customer']];
    for (let i = 0; i < 6; i++) { const x = 0.5 + (i % 3) * 3.05, y = 1.4 + Math.floor(i / 3) * 1.85; card(s, x, y, 2.85, 1.65, 'need-' + i); circle(s, x + 0.2, y + 0.2, 0.55, C.accent1, 'need-ic-' + i); s.addImage({ data: I[items[i][0]], x: x + 0.34, y: y + 0.34, w: 0.27, h: 0.27, altText: items[i][1] });
      txt(s, items[i][1], { x: x + 0.2, y: y + 0.85, w: 2.5, h: 0.3, fontSize: 15, bold: true, color: C.text2 }); txt(s, items[i][2], { x: x + 0.2, y: y + 1.15, w: 2.5, h: 0.4 }); } }

  // 4 roadmap
  { const s = content('Start', 'Five stages to go live', 'Each stage has its own section of this manual.');
    const st = [['1', 'Meta app and number', 'Token, secret, number ID'], ['2', 'Render deploy', 'Bot gets a web address'], ['3', 'Webhook and Live', 'Meta sends messages to the bot'], ['4', 'UptimeRobot', 'Bot never sleeps'], ['5', 'Test', 'Say Hi from another phone']];
    s.addShape(pres.ShapeType.line, { x: 1.1, y: 2.15, w: 7.8, h: 0.001, line: { color: C.accent3, width: 3 }, objectName: 'road-line' });
    for (let i = 0; i < 5; i++) { const cx = 0.5 + i * 1.9; circle(s, cx + 0.25, 1.75, 0.8, i === 4 ? C.accent2 : C.accent1, 'road-' + i); txt(s, st[i][0], { x: cx + 0.25, y: 1.75, w: 0.8, h: 0.8, fontSize: 26, bold: true, color: C.background1, align: 'center', valign: 'middle', fontFace: 'Cambria' });
      txt(s, st[i][1], { x: cx - 0.05, y: 2.85, w: 1.7, h: 0.6, fontSize: 16, bold: true, color: C.text2, align: 'center' }); txt(s, st[i][2], { x: cx - 0.05, y: 3.5, w: 1.7, h: 0.7, align: 'center' }); } }

  // 5 code
  { const s = content('Start', 'The code on GitHub', 'Repository hausaly/nusuk, folder whatsapp-bot, branch claude/laughing-bohr-2yuyrk. No packages to install.');
    const f = [['config.js', 'Contacts, prices, packages, texts'], ['bot.js', 'Menu and conversation logic'], ['server.js', 'Web server and webhook'], ['privacy.js', 'Privacy and deletion pages'], ['test/bot.test.js', 'Automatic checks'], ['.env.example', 'List of settings needed']];
    for (let i = 0; i < 6; i++) { const x = 0.5 + (i % 3) * 3.05, y = 1.4 + Math.floor(i / 3) * 1.55; card(s, x, y, 2.85, 1.35, 'file-' + i);
      txt(s, f[i][0], { x: x + 0.2, y: y + 0.25, w: 2.5, h: 0.35, fontSize: 16, bold: true, color: C.text2, fontFace: 'Courier New' }); txt(s, f[i][1], { x: x + 0.2, y: y + 0.7, w: 2.5, h: 0.5 }); }
    txt(s, 'Branch: claude/laughing-bohr-2yuyrk  |  Folder: whatsapp-bot  |  Node 20 or newer', { x: 0.5, y: 4.6, w: 9, h: 0.35, fontSize: 14, color: C.text2, bold: true }); }

  // step slides helper
  const steps = (s, list, y0 = 1.4, rowH = 1.1) => list.forEach((t, i) => { const y = y0 + i * rowH; card(s, 0.5, y, 9, rowH - 0.15, 'step-card-' + i); circle(s, 0.7, y + (rowH - 0.15) / 2 - 0.25, 0.5, C.accent2, 'step-n-' + i);
    txt(s, String(t[0]), { x: 0.7, y: y + (rowH - 0.15) / 2 - 0.25, w: 0.5, h: 0.5, fontSize: 18, bold: true, color: C.background1, align: 'center', valign: 'middle', fontFace: 'Cambria' });
    txt(s, [{ text: t[1] + '  ', options: { bold: true, color: C.text2 } }, { text: t[2] }], { x: 1.45, y: y + 0.1, w: 7.8, h: rowH - 0.35, valign: 'middle' }); });

  // 6-9 Meta
  { const s = content('Meta', 'Meta 1: create the app', 'developers.facebook.com. Use case: Connect with customers through WhatsApp.');
    steps(s, [[1, 'Register', 'Open developers.facebook.com, log in with Facebook and register as a developer.'], [2, 'Create app', 'Choose the use case "Connect with customers through WhatsApp". Create or pick the business portfolio Raudah Travels & Tours.'], [3, 'Open API Setup', 'WhatsApp, then API Setup. Meta shows a free test number; you will replace it with your real number.']]); }
  { const s = content('Meta', 'Meta 2: register your real number', 'Delete the WhatsApp account on that phone first. Coexistence is not available.');
    steps(s, [[4, 'Free the number', 'In the WhatsApp or Business app: Settings, Account, Delete account. A number cannot run in the app and on the API together.'], [5, 'Add phone number', 'API Setup, Add phone number. Display name: Raudah Travels & Tours. Enter the SMS or call code.'], [6, 'Copy Phone number ID', 'This is PHONE_NUMBER_ID. It differs from the phone number and the WhatsApp Business Account ID.']]); }
  { const s = content('Meta', 'Meta 3: the permanent token', 'Never use the 24-hour token: the bot would stop with authentication error 190.');
    steps(s, [[7, 'System user', 'business.facebook.com, Business settings, Users, System users, Add. Name: raudah-bot. Role: Admin.'], [8, 'Add assets', 'Give it Full control of your app and of the Raudah WhatsApp account.'], [9, 'Generate token', 'Choose the app, expiry Never, tick whatsapp_business_messaging and whatsapp_business_management. Copy it at once: this is WHATSAPP_TOKEN.']]); }
  { const s = content('Meta', 'Meta 4: your four values', 'Keep these four in a password manager. Never paste them in chats or screenshots.');
    steps(s, [[10, 'App secret', 'App settings, Basic, Show beside App secret.'], [11, 'Verify token', 'Invent a long random phrase of about 20 letters and numbers.']], 1.35, 0.95);
    const v = [['PHONE_NUMBER_ID', 'step 6'], ['WHATSAPP_TOKEN', 'step 9'], ['APP_SECRET', 'step 10'], ['VERIFY_TOKEN', 'step 11']];
    for (let i = 0; i < 4; i++) { const x = 0.5 + i * 2.28; card(s, x, 3.45, 2.1, 1.45, 'val-' + i, C.accent1); s.addImage({ data: I.FaKey, x: x + 0.15, y: 3.6, w: 0.28, h: 0.28, altText: 'key' });
      txt(s, v[i][0], { x: x + 0.15, y: 4.05, w: 1.85, h: 0.3, fontSize: 14, bold: true, color: C.background1 }); txt(s, v[i][1], { x: x + 0.15, y: 4.4, w: 1.85, h: 0.3, fontSize: 14, color: C.background2 }); } }

  // 10-12 Render
  { const s = content('Render', 'Render: create the service', 'Sign in with GitHub. Name raudah-bot gives https://raudah-bot.onrender.com.');
    steps(s, [[1, 'Sign up', 'render.com, sign up with GitHub and allow access to hausaly/nusuk.'], [2, 'New web service', 'New +, Web Service, choose the repository, then fill the form on the next slide.'], [3, 'Create and wait', 'Add the settings, click Create Web Service, wait for Live.'], [4, 'Check', 'Open raudah-bot.onrender.com/health: a short OK means the bot runs.']], 1.35, 0.9); }
  { const s = content('Render', 'Render: the form', 'If Render finds a Dockerfile, Language is wrong: set Node and root directory whatsapp-bot.');
    const rows = [['Name', 'raudah-bot'], ['Language', 'Node (not Docker)'], ['Branch', 'claude/laughing-bohr-2yuyrk'], ['Root Directory', 'whatsapp-bot'], ['Build Command', 'Render default'], ['Start Command', 'yarn start'], ['Instance Type', 'Free']];
    const hd = (t) => ({ text: t, options: { bold: true, color: C.background1, fill: { color: C.accent1 }, fontSize: 14 } });
    s.addTable([[hd('Field'), hd('Value')], ...rows.map((r, i) => [{ text: r[0], options: { bold: true, color: C.text2, fill: { color: i % 2 ? C.background1 : C.background2 } } }, { text: r[1], options: { color: C.text1, fill: { color: i % 2 ? C.background1 : C.background2 } } }])], { x: 0.5, y: 1.4, w: 9, colW: [3, 6], rowH: 0.42, fontSize: 14, border: { type: 'none' }, valign: 'middle', margin: [0, 0.15, 0, 0.15] }); }
  { const s = content('Render', 'Render: environment settings', 'Contact numbers have defaults; only the first four are required.');
    const rows = [['VERIFY_TOKEN', 'Required', 'Your invented phrase'], ['WHATSAPP_TOKEN', 'Required', 'System user token'], ['PHONE_NUMBER_ID', 'Required', 'API Setup page'], ['APP_SECRET', 'Required', 'App settings, Basic'], ['CHAIRMAN_NUMBER', 'Optional', '2348035378973'], ['BOOKINGS_NUMBER', 'Optional', '2348035378973'], ['SUPPORT_NUMBER', 'Optional', '2348131227047'], ['COMPLAINTS_NUMBER', 'Optional', '2348131227047'], ['PACKAGES_SHEET_URL', 'Optional', 'Published sheet CSV link']];
    const hd = (t) => ({ text: t, options: { bold: true, color: C.background1, fill: { color: C.accent1 } } });
    s.addTable([[hd('Variable'), hd('Need'), hd('Value / source')], ...rows.map((r, i) => r.map((c, j) => ({ text: c, options: { bold: j === 0, fontFace: j === 0 ? 'Courier New' : undefined, color: j === 1 && c === 'Required' ? C.accent2 : C.text1, fill: { color: i % 2 ? C.background1 : C.background2 } } })))], { x: 0.5, y: 1.25, w: 9, colW: [3.4, 1.4, 4.2], rowH: 0.37, fontSize: 14, border: { type: 'none' }, valign: 'middle', margin: [0, 0.15, 0, 0.15] }); }

  // 13 webhook
  { const s = content('Go live', 'Connect the webhook and go Live', 'Subscribing the WhatsApp account to the app is the step most often missed.');
    const w = [['1', 'Webhook', 'WhatsApp, Configuration, Edit. Callback URL: raudah-bot.onrender.com/webhook. Verify token: your VERIFY_TOKEN.'], ['2', 'Subscribe fields', 'Tick messages under Webhook fields.'], ['3', 'Publish the app', 'Add the /privacy and /data-deletion URLs in App settings, Basic. Switch the app to Live.'], ['4', 'Subscribe the account', 'Graph API Explorer: POST <WABA_ID>/subscribed_apps. Expect success: true.']];
    for (let i = 0; i < 4; i++) { const x = 0.5 + (i % 2) * 4.6, y = 1.4 + Math.floor(i / 2) * 1.8; card(s, x, y, 4.4, 1.65, 'wh-' + i); circle(s, x + 0.2, y + 0.2, 0.5, i === 3 ? C.accent2 : C.accent1, 'wh-n-' + i);
      txt(s, w[i][0], { x: x + 0.2, y: y + 0.2, w: 0.5, h: 0.5, fontSize: 18, bold: true, color: C.background1, align: 'center', valign: 'middle', fontFace: 'Cambria' });
      txt(s, w[i][1], { x: x + 0.85, y: y + 0.2, w: 3.4, h: 0.5, fontSize: 16, bold: true, color: C.text2, valign: 'middle' }); txt(s, w[i][2], { x: x + 0.2, y: y + 0.82, w: 4.0, h: 0.75 }); } }

  // 14 uptimerobot
  { const s = content('Go live', 'UptimeRobot keeps the bot awake', 'Render sleeps after about 15 minutes idle. If the plan only allows 30 minutes, add cron-job.org every 10 minutes.');
    const L = [[1, 'Register', 'uptimerobot.com, Register for FREE.'], [2, 'New monitor', 'HTTP(s), name Raudah Bot, URL raudah-bot.onrender.com/health.'], [3, 'Interval', '14 minutes (under 15). Tick email alerts.'], [4, 'Create', 'Status turns Up within two minutes.']];
    L.forEach((t, i) => { const y = 1.35 + i * 0.9; card(s, 0.5, y, 5.4, 0.78, 'up-card-' + i); circle(s, 0.65, y + 0.14, 0.5, C.accent2, 'up-n-' + i);
      txt(s, String(t[0]), { x: 0.65, y: y + 0.14, w: 0.5, h: 0.5, fontSize: 18, bold: true, color: C.background1, align: 'center', valign: 'middle', fontFace: 'Cambria' });
      txt(s, [{ text: t[1] + '  ', options: { bold: true, color: C.text2 } }, { text: t[2] }], { x: 1.3, y: y + 0.06, w: 4.5, h: 0.66, valign: 'middle', fontSize: 13 }); });
    card(s, 6.2, 1.35, 3.3, 3.5, 'status-card', C.accent1);
    txt(s, 'raudah-bot.onrender.com', { x: 6.4, y: 1.55, w: 2.9, h: 0.3, fontSize: 14, bold: true, color: C.background1 });
    circle(s, 6.4, 2.1, 0.9, C.accent6, 'up-dot'); s.addImage({ data: I.FaCheck, x: 6.68, y: 2.38, w: 0.34, h: 0.34, altText: 'up' });
    txt(s, 'Up', { x: 7.45, y: 2.1, w: 1.8, h: 0.9, fontSize: 44, bold: true, color: C.background1, valign: 'middle', fontFace: 'Cambria' });
    txt(s, 'Checked every 14 min', { x: 6.4, y: 3.3, w: 2.9, h: 0.3, color: C.background2 }); txt(s, '100% in the last 24 hours', { x: 6.4, y: 3.7, w: 2.9, h: 0.3, color: C.background2 }); txt(s, 'Alert by email if down', { x: 6.4, y: 4.1, w: 2.9, h: 0.3, color: C.background2 }); }

  // 15 test
  { const s = content('Go live', 'Test it from a second phone', 'Watch the Render logs with Live tail: Webhook POST received, Incoming text from.');
    const t = ['Send Hi: welcome and menu', 'Book Umrah: list, pick a package', 'BOOK NOW! opens the bookings chat', 'Ramadan: list and details', 'Hajj: sold-out and 2028 deposit', 'Complain, Support: support chat', 'Special Requests, Chairman: chat', 'Render logs show Incoming text'];
    for (let i = 0; i < 8; i++) { const x = 0.5 + (i % 2) * 4.6, y = 1.35 + Math.floor(i / 2) * 0.92; card(s, x, y, 4.4, 0.8, 'test-' + i); circle(s, x + 0.15, y + 0.17, 0.46, C.accent6, 'test-c-' + i); s.addImage({ data: I.FaCheck, x: x + 0.28, y: y + 0.3, w: 0.2, h: 0.2, altText: 'check' }); txt(s, t[i], { x: x + 0.75, y: y + 0.05, w: 3.55, h: 0.7, valign: 'middle', fontSize: 14 }); } }


  // sheet slides
  { const s = content('Packages', 'Packages from a Google Sheet: setup', 'One-time setup, about 10 minutes. If the sheet is missing or broken the bot keeps the last good list.');
    steps(s, [[1, 'Create the sheet', 'Google Sheets, Blank spreadsheet, name it Raudah Bot Packages. File, Import, upload packages-sheet-template.csv, Replace spreadsheet.'], [2, 'Publish it', 'File, Share, Publish to web. Choose the tab and Comma-separated values (.csv). Publish and copy the link.'], [3, 'Connect Render', 'Render, Environment, add PACKAGES_SHEET_URL with the link. Save: the bot restarts.'], [4, 'Check', 'Render logs show: Packages from sheet: 8 Umrah, 4 Ramadan, 0 rows skipped.']], 1.35, 0.9); }
  { const s = content('Packages', 'Packages from a Google Sheet: day to day', 'Keep the first row exactly as is. Max 10 packages per type. Changes show in 2 to 5 minutes.');
    const hd = (t) => ({ text: t, options: { bold: true, color: C.background1, fill: { color: C.accent1 } } });
    const row = (a, i) => a.map((c) => ({ text: c, options: { color: C.text1, fill: { color: i % 2 ? C.background1 : C.background2 } } }));
    s.addTable([['Type', 'Title', 'Departure', 'Return', 'Economy', 'Show'].map(hd), row(['Umrah', '19 December Package', '19 December, 2026', '2 January, 2027', '2700000', 'Yes'], 0), row(['Umrah', '3 February Package', '3 February, 2027', '17 February, 2027', '2700000', 'Yes'], 1), row(['Umrah', '20 December Package', '20 December, 2026', '3 January, 2027', '2700000', 'No'], 2), row(['Ramadan', '7 February Package', '7 February, 2027', '20 March, 2027', '4700000', 'Yes'], 3)],
      { x: 0.5, y: 1.4, w: 9, colW: [0.95, 2.35, 1.95, 1.95, 1.0, 0.8], rowH: 0.38, fontSize: 12, border: { type: 'none' }, valign: 'middle', margin: [0, 0.1, 0, 0.1] });
    const c = [['FaCodeBranch', 'Add a package', 'Add a row and fill the columns.'], ['FaLock', 'Hide or remove', 'Type No in Show, or delete the row.'], ['FaSyncAlt', 'Goes live', 'Within 2 to 5 minutes, no code.']];
    for (let i = 0; i < 3; i++) { const x = 0.5 + i * 3.05; card(s, x, 3.55, 2.85, 1.45, 'sh-' + i); circle(s, x + 0.2, 3.7, 0.5, C.accent1, 'sh-ic-' + i); s.addImage({ data: I[c[i][0]], x: x + 0.34, y: 3.84, w: 0.22, h: 0.22, altText: c[i][1] });
      txt(s, c[i][1], { x: x + 0.85, y: 3.7, w: 1.9, h: 0.5, fontSize: 16, bold: true, color: C.text2, valign: 'middle' }); txt(s, c[i][2], { x: x + 0.2, y: 4.3, w: 2.5, h: 0.6 }); } }

  // 16 routing
  { const s = content('Run', 'Who gets each customer', 'Nobody replies by hand on the bot number: every handover is a tap-to-chat button.');
    const R = [['Book Umrah, Ramadan or Hajj', 'BOOK NOW! and Hajj deposit', '+234 803 537 8973', 'Bookings'], ['Special Requests, Speak with Chairman', 'Chat with the Chairman', '+234 803 537 8973', 'Chairman'], ['Customer Complain, Customer Support', 'Chat with support', '+234 813 122 7047', 'Support team']];
    R.forEach((r, i) => { const y = 1.4 + i * 1.2; card(s, 0.5, y, 4.5, 1.0, 'route-l-' + i); txt(s, r[0], { x: 0.7, y: y + 0.1, w: 4.1, h: 0.4, fontSize: 15, bold: true, color: C.text2 }); txt(s, r[1], { x: 0.7, y: y + 0.55, w: 4.1, h: 0.3 });
      arrow(s, 5.05, y + 0.5, 5.65, y + 0.5, 'route-a-' + i); card(s, 5.7, y, 3.8, 1.0, 'route-r-' + i, C.accent1);
      txt(s, r[3], { x: 5.9, y: y + 0.12, w: 3.4, h: 0.3, color: C.background2 }); txt(s, r[2], { x: 5.9, y: y + 0.45, w: 3.4, h: 0.45, fontSize: 22, bold: true, color: C.background1, fontFace: 'Cambria' }); }); }

  // 17 daily
  { const s = content('Run', 'Daily use and changes', 'Edit config.js, run npm test, push; Render redeploys in about a minute.');
    const d = [['FaCodeBranch', 'Change a package', 'Edit a row in the Google Sheet. Live in 2 to 5 minutes, no code.'], ['FaPhoneAlt', 'Change a contact', 'Render, Environment: edit CHAIRMAN, BOOKINGS or SUPPORT number. No plus sign.'], ['FaMoneyBillWave', 'Weekly check', 'WhatsApp Manager, Overview: Approximate charges. Free to 1,000 conversations a month.'], ['FaLock', 'Protect the token', 'If it leaks: generate a new one, paste in Render, revoke the old.']];
    for (let i = 0; i < 4; i++) { const x = 0.5 + (i % 2) * 4.6, y = 1.4 + Math.floor(i / 2) * 1.8; card(s, x, y, 4.4, 1.65, 'day-' + i); circle(s, x + 0.2, y + 0.2, 0.5, C.accent1, 'day-ic-' + i); s.addImage({ data: I[d[i][0]], x: x + 0.34, y: y + 0.34, w: 0.22, h: 0.22, altText: d[i][1] });
      txt(s, d[i][1], { x: x + 0.85, y: y + 0.2, w: 3.4, h: 0.5, fontSize: 16, bold: true, color: C.text2, valign: 'middle' }); txt(s, d[i][2], { x: x + 0.2, y: y + 0.82, w: 4.0, h: 0.75 }); } }

  // 18-19 troubleshooting
  const trouble = (title, list) => { const s = content('Run', title, 'Full list in the written manual, Section 10.');
    list.forEach((t, i) => { const x = 0.5 + (i % 2) * 4.6, y = 1.4 + Math.floor(i / 2) * 1.8; card(s, x, y, 4.4, 1.65, 'tr-' + i);
      txt(s, t[0], { x: x + 0.2, y: y + 0.15, w: 4.0, h: 0.55, fontSize: 15, bold: true, color: C.accent2 }); txt(s, t[1], { x: x + 0.2, y: y + 0.75, w: 4.0, h: 0.8 }); }); };
  trouble('Troubleshooting: setup', [['Render builds Docker and fails', 'Set Language to Node and Root Directory to whatsapp-bot.'], ['Meta cannot verify the webhook', 'Open /health first; make VERIFY_TOKEN identical in Render and Meta.'], ['Number already registered', 'Delete the WhatsApp account on that number first.'], ['Menu rows missing', 'Keep to 10 rows, 24-character titles, 72-character descriptions.']]);
  trouble('Troubleshooting: running', [['Real messages never arrive', 'Publish the app and run the subscribed_apps call.'], ['Logs: Bad signature', 'Copy APP_SECRET again from the app that owns the number.'], ['Logs: Send failed, error 190', 'Use the never-expiring system-user token as WHATSAPP_TOKEN.'], ['First reply takes a minute', 'Render was asleep: check UptimeRobot is Up, interval under 15 min.']]);

  // 20 closing
  { const s = pres.addSlide({ masterName: 'DARK', sectionTitle: section('Run') });
    card(s, 3.2, 0.5, 3.6, 1.8, 'logo-card2', C.background1); s.addImage({ path: LOGO, x: 3.4, y: 0.7, w: 3.2, h: 1.63, altText: 'Raudah logo' });
    txt(s, 'Your bot is live', { x: 0.5, y: 2.6, w: 9, h: 0.8, fontSize: 40, bold: true, color: C.background1, align: 'center', valign: 'middle', fontFace: 'Cambria' });
    txt(s, 'Say Hi to +234 912 908 3555', { x: 0.5, y: 3.5, w: 9, h: 0.6, fontSize: 26, color: C.background2, align: 'center' });
    txt(s, 'Raudah Travels & Tours', { x: 0.5, y: 4.4, w: 9, h: 0.4, fontSize: 16, color: C.background2, align: 'center' }); }

  await pres.writeFile({ fileName: __dirname + '/Raudah-WhatsApp-Bot-Setup-Manual.pptx' });
  await applyTheme(__dirname + '/Raudah-WhatsApp-Bot-Setup-Manual.pptx', THEME);
  console.log('done');
})().catch((e) => { console.error(e); process.exit(1); });
