import http from 'node:http';
import crypto from 'node:crypto';
import { handle } from './bot.js';
import { CONTACTS } from './config.js';
import { PRIVACY_HTML, DELETION_HTML } from './privacy.js';

// Clients handed to the Chairman: bot stays silent so it doesn't interrupt (resets on restart)
const paused = new Map();
const PAUSE_MS = 12 * 3600 * 1000;

const { VERIFY_TOKEN, WHATSAPP_TOKEN, PHONE_NUMBER_ID, APP_SECRET, PORT = 3000 } = process.env;
const GRAPH = `https://graph.facebook.com/v21.0/${PHONE_NUMBER_ID}/messages`;

async function send(to, payload) {
  const res = await fetch(GRAPH, {
    method: 'POST',
    headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, ...payload }),
  });
  if (!res.ok) console.error('Send failed', to, res.status, await res.text());
  return res.ok;
}

const sendReply = (to, r) =>
  send(to, r.type ? { type: 'interactive', interactive: r } : { type: 'text', text: { body: r } });

async function onMessage(m, contact) {
  console.log('Incoming', m.type, 'from', m.from);
  const msg = m.type === 'interactive'
    ? { id: m.interactive?.list_reply?.id || m.interactive?.button_reply?.id }
    : { text: m.text?.body };
  const isMenu = /^\s*(menu|hi|hello|start)\s*$/i.test(msg.text || '');
  if (paused.get(m.from) > Date.now() && !isMenu && !msg.id) return;
  paused.delete(m.from);
  const { replies, alert, handover } = handle(msg, { from: m.from, name: contact?.profile?.name });
  if (handover) paused.set(m.from, Date.now() + PAUSE_MS);
  for (const r of replies) await sendReply(m.from, r);
  // Alert to the support agent only works if they messaged this number in the last 24h (WhatsApp rule)
  if (alert) await send(CONTACTS.support, { type: 'text', text: { body: alert } });
}

const validSig = (raw, sig) => {
  if (!APP_SECRET) return true; // set APP_SECRET in production
  const exp = 'sha256=' + crypto.createHmac('sha256', APP_SECRET).update(raw).digest('hex');
  return sig && sig.length === exp.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(exp));
};

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/health') return res.end('ok');
  if (url.pathname === '/data-deletion') return res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(DELETION_HTML);
  if (url.pathname === '/privacy') return res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(PRIVACY_HTML);
  if (url.pathname !== '/webhook') return res.writeHead(404).end();

  if (req.method === 'GET') { // Meta verification handshake
    const ok = url.searchParams.get('hub.verify_token') === VERIFY_TOKEN;
    return ok ? res.end(url.searchParams.get('hub.challenge')) : res.writeHead(403).end();
  }

  let raw = '';
  req.on('data', (c) => (raw += c));
  req.on('end', () => {
    if (!validSig(raw, req.headers['x-hub-signature-256'])) { console.error('Bad signature: check APP_SECRET'); return res.writeHead(401).end(); }
    console.log('Webhook POST received');
    res.writeHead(200).end(); // ack fast, process after
    try {
      for (const e of JSON.parse(raw).entry || [])
        for (const ch of e.changes || [])
          for (const m of ch.value?.messages || [])
            onMessage(m, ch.value.contacts?.[0]).catch((err) => console.error(err));
    } catch (err) { console.error(err); }
  });
}).listen(PORT, () => console.log('Bot listening on', PORT));
