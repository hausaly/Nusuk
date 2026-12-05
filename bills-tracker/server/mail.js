// Minimal SMTP client (implicit TLS on 465, or STARTTLS on 587/25). No dependencies.
import net from 'node:net';
import tls from 'node:tls';
import crypto from 'node:crypto';
import { config } from './config.js';

export const mailConfigured = () => !!config.smtp.host && !!config.smtp.from;

function reader(sock) {
  let buf = '', pending = null; const ready = [];
  const push = r => { if (pending) { const p = pending; pending = null; p.resolve(r); } else ready.push(r); };
  const fail = e => { if (pending) { const p = pending; pending = null; p.reject(e); } else ready.push({ error: e }); };
  const onData = d => {
    buf += d.toString('utf8');
    for (;;) {
      const lines = buf.split('\r\n'); let i = 0, done = false;
      for (; i < lines.length - 1; i++) if (/^\d{3}( |$)/.test(lines[i])) { done = true; break; }
      if (!done) return;
      const resp = lines.slice(0, i + 1);
      buf = lines.slice(i + 1).join('\r\n');
      push({ code: Number(resp[i].slice(0, 3)), lines: resp });
    }
  };
  sock.on('data', onData); sock.on('error', fail); sock.on('close', () => fail(new Error('SMTP connection closed')));
  return {
    read: () => { const r = ready.shift(); if (r) return r.error ? Promise.reject(r.error) : Promise.resolve(r); return new Promise((resolve, reject) => { pending = { resolve, reject }; }); },
    stop: () => { sock.removeListener('data', onData); },
  };
}

const b64 = s => Buffer.from(s, 'utf8').toString('base64');
const wrap = s => s.replace(/(.{76})/g, '$1\r\n');
const clean = s => String(s).replace(/[\r\n]+/g, ' ').trim();
const encWord = s => /^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`;
const addr = s => (String(s).match(/<([^>]+)>/) || [null, s])[1].trim();

export function buildMessage({ from, to, subject, text, html }) {
  const boundary = 'hb_' + crypto.randomBytes(8).toString('hex');
  const head = [
    `From: ${clean(from)}`, `To: ${to.map(clean).join(', ')}`, `Subject: ${encWord(clean(subject))}`,
    `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`, `Message-ID: <${crypto.randomBytes(12).toString('hex')}@hausaly-bills>`,
    'MIME-Version: 1.0', `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ];
  const part = (type, body) => `--${boundary}\r\nContent-Type: ${type}; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap(b64(body))}\r\n`;
  return head.join('\r\n') + '\r\n\r\n' + part('text/plain', text) + (html ? part('text/html', html) : '') + `--${boundary}--\r\n`;
}

export async function sendMail({ to, subject, text, html }, cfg = config.smtp) {
  const recipients = [...new Set([].concat(to).filter(Boolean))];
  if (!recipients.length) throw new Error('No recipients');
  if (!cfg.host) throw new Error('SMTP is not configured');
  const implicit = cfg.port === 465;
  let sock = await new Promise((resolve, reject) => {
    const s = implicit ? tls.connect({ host: cfg.host, port: cfg.port, servername: cfg.host }, () => resolve(s)) : net.connect(cfg.port, cfg.host, () => resolve(s));
    s.once('error', reject);
  });
  sock.setTimeout(20000, () => sock.destroy(new Error('SMTP timeout')));
  let r = reader(sock);
  const expect = async (ok, what) => { const x = await r.read(); if (!ok.includes(x.code)) throw new Error(`SMTP ${what} failed: ${x.lines.join(' | ')}`); return x; };
  const cmd = async (line, ok, what) => { sock.write(line + '\r\n'); return expect(ok, what || line.split(' ')[0]); };
  try {
    await expect([220], 'greeting');
    let ehlo = await cmd('EHLO hausaly-bills', [250], 'EHLO');
    if (!implicit && ehlo.lines.some(l => /STARTTLS/i.test(l))) {
      await cmd('STARTTLS', [220], 'STARTTLS');
      r.stop(); sock.removeAllListeners();
      sock = tls.connect({ socket: sock, servername: cfg.host }); sock.setTimeout(20000, () => sock.destroy(new Error('SMTP timeout')));
      await new Promise((res, rej) => { sock.once('secureConnect', res); sock.once('error', rej); });
      r = reader(sock);
      ehlo = await cmd('EHLO hausaly-bills', [250], 'EHLO');
    }
    if (cfg.user) await cmd('AUTH PLAIN ' + Buffer.from(`\0${cfg.user}\0${cfg.pass}`).toString('base64'), [235], 'AUTH');
    await cmd(`MAIL FROM:<${addr(cfg.from)}>`, [250], 'MAIL FROM');
    for (const t of recipients) await cmd(`RCPT TO:<${addr(t)}>`, [250, 251], 'RCPT TO');
    await cmd('DATA', [354], 'DATA');
    const msg = buildMessage({ from: cfg.from, to: recipients, subject, text, html }).replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..');
    sock.write(msg + '\r\n.\r\n');
    await expect([250], 'message');
    try { sock.write('QUIT\r\n'); } catch {}
  } finally { sock.destroy(); }
}
