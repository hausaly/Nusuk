// Package store. Defaults come from config.js; if PACKAGES_SHEET_URL is set, the list is refreshed
// from a published Google Sheet (CSV). Any failure keeps the last good list, so the bot never goes blank.
import { UMRAH_PACKAGES, RAMADAN_PACKAGES } from './config.js';

const DEFAULT_AIRPORTS = ['Abuja', 'Kano', 'Lagos'];
const MAX_ROWS = 10; // WhatsApp list limit

let store = { umrah: UMRAH_PACKAGES, ramadan: RAMADAN_PACKAGES };
export const getPackages = () => store;
export const setPackages = (p) => { store = p; };
export const resetPackages = () => { store = { umrah: UMRAH_PACKAGES, ramadan: RAMADAN_PACKAGES }; };

// Minimal CSV parser (quotes, commas and newlines inside quotes, CRLF)
export function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}

// "2700000" or "2,700,000" or "₦2,700,000" -> "₦2,700,000"; anything else is shown as typed
export function money(v) {
  const s = String(v || '').trim(); if (!s) return '';
  const digits = s.replace(/[₦,\s]/g, '');
  return /^\d+$/.test(digits) ? '₦' + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : s;
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 40);

// rows (array of arrays, first row = header) -> { umrah, ramadan, skipped }
export function rowsToPackages(rows) {
  const out = { umrah: [], ramadan: [], skipped: 0 };
  if (!rows.length) return out;
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (name) => head.indexOf(name);
  const C = { type: col('type'), title: col('title'), dep: col('departure'), ret: col('return'), air: col('airline'), ap: col('airports'), eco: col('economy'), lux: col('luxury'), pre: col('premium'), show: col('show') };
  if (C.type < 0 || C.title < 0 || C.dep < 0 || C.ret < 0) return out;
  const get = (r, i) => (i >= 0 ? (r[i] || '').trim() : '');
  for (const r of rows.slice(1)) {
    const type = get(r, C.type).toLowerCase();
    const title = get(r, C.title), dep = get(r, C.dep), ret = get(r, C.ret);
    const show = get(r, C.show).toLowerCase();
    if (show === 'no' || show === 'false' || show === 'hide') continue;
    const prices = {};
    for (const [name, i] of [['Economy', C.eco], ['Luxury', C.lux], ['Premium', C.pre]]) { const m = money(get(r, i)); if (m) prices[name] = m; }
    if (!['umrah', 'ramadan'].includes(type) || !title || !dep || !ret || !Object.keys(prices).length) { out.skipped++; continue; }
    const airports = get(r, C.ap) ? get(r, C.ap).split(/[,;|]/).map((x) => x.trim()).filter(Boolean) : DEFAULT_AIRPORTS;
    const p = { id: `${type}_${slug(title + dep)}`, title, departure: dep, arrival: ret, airports, prices };
    if (get(r, C.air)) p.airline = get(r, C.air);
    out[type].push(p);
  }
  out.umrah = out.umrah.slice(0, MAX_ROWS); out.ramadan = out.ramadan.slice(0, MAX_ROWS);
  return out;
}

export async function refreshFromSheet(url, fetchImpl = fetch) {
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error('sheet HTTP ' + res.status);
  const parsed = rowsToPackages(parseCsv(await res.text()));
  // An empty or unreadable sheet never wipes the bot's packages
  if (!parsed.umrah.length && !parsed.ramadan.length) throw new Error('sheet has no valid package rows; keeping previous list');
  store = { umrah: parsed.umrah, ramadan: parsed.ramadan };
  return { umrah: parsed.umrah.length, ramadan: parsed.ramadan.length, skipped: parsed.skipped };
}

export function startSheetRefresh(url, everyMs = 120000) {
  if (!url) return;
  const run = () => refreshFromSheet(url).then((r) => console.log(`Packages from sheet: ${r.umrah} Umrah, ${r.ramadan} Ramadan, ${r.skipped} rows skipped`)).catch((e) => console.log('Sheet refresh failed (using last good list):', e.message));
  run(); setInterval(run, everyMs).unref();
}
