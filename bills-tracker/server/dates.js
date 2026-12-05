// All dates are plain 'YYYY-MM-DD' strings (calendar dates, no timezone drift).
const pad = n => String(n).padStart(2, '0');
export const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  !isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
export const dayNum = s => Math.round(Date.parse(s + 'T00:00:00Z') / 86400000);
export const daysBetween = (a, b) => dayNum(b) - dayNum(a);
export const addDays = (s, n) => new Date((dayNum(s) + n) * 86400000).toISOString().slice(0, 10);

/** Add n calendar months, keeping the original day-of-month (anchor) where the month is long enough. */
export function addMonths(s, n, anchor) {
  const [y, m, d] = s.split('-').map(Number);
  const t = y * 12 + (m - 1) + n, ny = Math.floor(t / 12), nm = t % 12;
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  return `${ny}-${pad(nm + 1)}-${pad(Math.min(anchor || d, last))}`;
}
export function todayIn(tz = 'Africa/Lagos', now = new Date()) {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now); }
  catch { return now.toISOString().slice(0, 10); }
}
export function hourIn(tz = 'Africa/Lagos', now = new Date()) {
  try { return Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).format(now)); }
  catch { return now.getUTCHours(); }
}
