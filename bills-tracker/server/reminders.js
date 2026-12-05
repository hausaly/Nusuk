import { db, uid, nowIso, settings } from './db.js';
import { config } from './config.js';
import { todayIn, hourIn, daysBetween } from './dates.js';
import { thresholdsFor, REMINDER_DAYS } from './logic.js';
import { sendMail, mailConfigured } from './mail.js';

const fmt = (n, c) => `${c} ${Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
const nice = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** Which reminder (if any) is due today for a bill. Returns { kind, level } or null. */
export function reminderFor(b, today) {
  const d = daysBetween(today, b.next_due);
  if (d < 0) return { kind: `overdue-${Math.floor(-d / 7)}`, level: 'overdue', d };          // day 1, then weekly until paid
  if (d === 0) return { kind: 'd0', level: 'due', d };
  const t = thresholdsFor(b.interval_months).filter(x => d <= x).sort((a, b) => a - b)[0];  // smallest window we are inside
  return t ? { kind: `d${t}`, level: t <= 10 ? 'soon' : 'info', d } : null;
}
const wording = (b, r) => {
  const amt = fmt(b.amount, b.currency);
  if (r.level === 'overdue') return [`Overdue: ${b.name}`, `${b.name} (${amt}) was due on ${nice(b.next_due)} — ${-r.d} day${-r.d === 1 ? '' : 's'} ago — and has not been marked as paid.`];
  if (r.level === 'due') return [`Due today: ${b.name}`, `${b.name} (${amt}) is due today.`];
  return [`Due in ${r.d} days: ${b.name}`, `${b.name} (${amt}) is due on ${nice(b.next_due)}, in ${r.d} day${r.d === 1 ? '' : 's'}.`];
};

function digest(items, today) {
  const od = items.filter(i => i.level === 'overdue').length;
  const subject = `Hausaly Bills — ${od ? od + ' overdue, ' : ''}${items.length} reminder${items.length === 1 ? '' : 's'} (${nice(today)})`;
  const text = `${config.company} — recurring bills reminders\n\n` + items.map(i => `• ${i.body}`).join('\n') + '\n\nOpen the Bills Tracker to record a payment.\n';
  const colour = { overdue: '#b42318', due: '#b54708', soon: '#b54708', info: '#344054' };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const html = `<div style="font-family:Arial,sans-serif;max-width:560px"><h2 style="margin:0 0 4px">${esc(config.company)}</h2><p style="color:#667085;margin:0 0 16px">Recurring bills reminders · ${esc(nice(today))}</p>` +
    items.map(i => `<div style="border-left:4px solid ${colour[i.level]};padding:6px 12px;margin:8px 0;background:#f9fafb"><strong style="color:${colour[i.level]}">${esc(i.title)}</strong><br>${esc(i.body)}</div>`).join('') + '</div>';
  return { subject, text, html };
}

/** Create in-app notifications for newly reached milestones and email them as one digest. */
export async function runReminders({ now = new Date(), force = false } = {}) {
  const s = settings.all(), today = todayIn(s.timezone, now);
  const bills = db.prepare("SELECT * FROM bills WHERE state = 'active'").all();
  const created = [];
  for (const b of bills) {
    const r = reminderFor(b, today); if (!r) continue;
    const ins = db.prepare('INSERT OR IGNORE INTO reminder_log VALUES (?,?,?,?)').run(b.id, b.next_due, r.kind, nowIso());
    if (!ins.changes) continue;
    const [title, body] = wording(b, r);
    const id = uid();
    db.prepare('INSERT INTO notifications (id,bill_id,kind,due_date,level,title,body,email_status,created_at) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(id, b.id, r.kind, b.next_due, r.level, title, body, 'pending', nowIso());
    created.push(id);
  }
  // Email everything still pending (new ones plus earlier failures from the last 3 days).
  const wantEmail = s.emailEnabled && mailConfigured() && s.emails.length;
  const pending = db.prepare("SELECT * FROM notifications WHERE email_status IN ('pending','failed') AND created_at > ? ORDER BY created_at")
    .all(new Date(now.getTime() - 3 * 864e5).toISOString());
  let emailed = 0, emailError = '';
  const mark = (rows, st) => rows.forEach(x => db.prepare('UPDATE notifications SET email_status = ? WHERE id = ?').run(st, x.id));
  if (pending.length) {
    if (!wantEmail) mark(pending, 'off');
    else {
      try { await sendMail({ to: s.emails, ...digest(pending, today) }); mark(pending, 'sent'); emailed = pending.length; }
      catch (e) { emailError = e.message; mark(pending, 'failed'); console.warn('reminder email failed:', e.message); }
    }
  }
  if (!emailError) settings.set('lastReminderRun', today);   // on an email error, try again at the next tick
  return { today, created: created.length, emailed, emailError, emailConfigured: mailConfigured() };
}

let timer;
export function startScheduler() {
  const tick = async () => {
    try {
      const s = settings.all();
      if (s.lastReminderRun === todayIn(s.timezone) || hourIn(s.timezone) < s.reminderHour) return;
      const r = await runReminders();
      console.log(`reminders: ${r.created} new, ${r.emailed} emailed${r.emailError ? ' (email error: ' + r.emailError + ')' : ''}`);
    } catch (e) { console.error('reminder run failed:', e); }
  };
  tick();
  timer = setInterval(tick, 10 * 60 * 1000); timer.unref();
}
export { REMINDER_DAYS };
