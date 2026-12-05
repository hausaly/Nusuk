import { records, settings } from './db.js';
import { readXlsx, readCsv, writeXlsx } from './xlsx.js';

export const CITIES = ['Makkah', 'Madinah'];
export const HARAM = { Makkah: 'Masjid Al-Haram', Madinah: 'Al-Masjid An-Nabawi' };
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const str = (v, max = 200) => (v == null ? '' : String(v).trim().slice(0, max));
const num = v => { const n = Number(String(v ?? '').replace(/[, ]/g, '')); return Number.isFinite(n) ? n : NaN; };

export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date());   // YYYY-MM-DD
const dayDiff = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
export const validDate = s => ISO.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
const excelDate = v => { const s = str(v); if (/^\d{5}(\.\d+)?$/.test(s)) { const n = Math.floor(+s); if (n > 20000 && n < 80000) return new Date(Date.UTC(1899, 11, 30) + n * 86400000).toISOString().slice(0, 10); } return s; };

export function distanceLabel(h) {
  const d = h.distanceM; if (d == null || d === '') return '';
  return `${d >= 1000 ? (d / 1000).toFixed(d % 1000 ? 1 : 0) + ' km' : d + ' m'} to ${HARAM[h.city] || 'the Haram'}`;
}

/** Validate + normalise one inventory row (manual form or Excel row). Returns {value} | {errors}. */
const MAP_URL = /^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|(www\.|maps\.)?google\.[a-z.]{2,6}\/maps|maps\.google\.[a-z.]{2,6})(\/|\?|$)\S*$/i;
export function normalizeHotel(b = {}, defaults = {}) {
  const errors = {};
  const cityRaw = str(b.city).toLowerCase();
  const city = CITIES.find(c => c.toLowerCase() === cityRaw) || (cityRaw.startsWith('mad') ? 'Madinah' : cityRaw.startsWith('mak') || cityRaw === 'mecca' ? 'Makkah' : '');
  const fac = Array.isArray(b.facilities) ? b.facilities : str(b.facilities, 600).split(/[,;|\n]/);
  const v = {
    name: str(b.name, 120), provider: str(b.provider, 80), city, address: str(b.address, 220), description: str(b.description, 140), roomType: str(b.roomType, 80),
    distanceM: b.distanceM === '' || b.distanceM == null ? null : Math.round(num(b.distanceM)),
    stars: b.stars === '' || b.stars == null ? 0 : Math.round(num(b.stars)),
    facilities: fac.map(x => str(x, 40)).filter(Boolean).slice(0, 20),
    cost: num(b.cost), currency: str(b.currency || 'SAR', 3).toUpperCase(),
    capacity: b.capacity === '' || b.capacity == null ? 4 : Math.round(num(b.capacity)),
    mapUrl: str(b.mapUrl, 300), imageUrl: str(b.imageUrl, 300), validFrom: excelDate(b.validFrom), validTo: excelDate(b.validTo),
    markupPct: b.markupPct === '' || b.markupPct == null ? (defaults.markupPct ?? 0) : num(b.markupPct),
    markupFixed: b.markupFixed === '' || b.markupFixed == null ? (defaults.markupFixed ?? 0) : num(b.markupFixed),
    active: b.active === false || /^(false|no|0|off)$/i.test(String(b.active ?? '')) ? false : true,
    featured: b.featured === true || /^(true|yes|1|on)$/i.test(String(b.featured ?? '')),
    offerPdf: str(b.offerPdf, 120),
  };
  if (!v.name) errors.name = 'Hotel name is required.';
  if (!v.city) errors.city = 'City must be Makkah or Madinah.';
  if (!v.roomType) errors.roomType = 'Room type is required.';
  if (!(v.cost > 0) || v.cost > 1e8) errors.cost = 'Rate per night must be a positive number.';
  if (!['SAR', 'NGN'].includes(v.currency)) errors.currency = 'Currency must be SAR or NGN.';
  if (v.distanceM != null && (Number.isNaN(v.distanceM) || v.distanceM < 0 || v.distanceM > 100000)) errors.distanceM = 'Distance must be metres (0–100000).';
  if (Number.isNaN(v.stars) || v.stars < 0 || v.stars > 5) errors.stars = 'Stars must be 0–5.';
  if (Number.isNaN(v.capacity) || v.capacity < 1 || v.capacity > 12) errors.capacity = 'Capacity per room must be 1–12.';
  if (Number.isNaN(v.markupPct) || v.markupPct < 0 || v.markupPct > 500) errors.markupPct = 'Mark-up % must be 0–500.';
  if (Number.isNaN(v.markupFixed) || v.markupFixed < 0 || v.markupFixed > 1e7) errors.markupFixed = 'Fixed mark-up must be ₦0–10,000,000.';
  for (const k of ['validFrom', 'validTo']) if (v[k] && !validDate(v[k])) errors[k] = 'Use the date format YYYY-MM-DD.';
  if (v.validFrom && v.validTo && v.validTo < v.validFrom) errors.validTo = '“Valid to” must be after “valid from”.';
  if (v.mapUrl && !MAP_URL.test(v.mapUrl)) errors.mapUrl = 'Use a Google Maps link (https://maps.app.goo.gl/… or https://www.google.com/maps/…).';
  if (v.imageUrl && !/^(https?:\/\/\S+|api\/media\/[\w.-]+)$/i.test(v.imageUrl)) errors.imageUrl = 'Image must be an http(s) link or an uploaded image.';
  return Object.keys(errors).length ? { errors } : { value: v };
}

/** Selling price per night in NGN (integer) or null when it cannot be computed (SAR rate but no FX set). */
export function nightlyNgn(h, fx) {
  const base = h.currency === 'SAR' ? (fx > 0 ? h.cost * fx : null) : h.cost;
  if (base == null) return null;
  return Math.round(base * (1 + (h.markupPct || 0) / 100) + (h.markupFixed || 0));
}

const publicHotel = (h, nights, rooms, perNight) => ({
  id: h.id, name: h.name, city: h.city, address: h.address, mapUrl: h.mapUrl || '', description: h.description || '', distance: distanceLabel(h), distanceM: h.distanceM, stars: h.stars,
  facilities: h.facilities, roomType: h.roomType, capacity: h.capacity, image: h.imageUrl || '',
  nights, rooms, perNight, total: perNight * nights * rooms, currency: 'NGN',
});

export function parseStay(q = {}) {
  const errors = {};
  const city = CITIES.find(c => c.toLowerCase() === str(q.city).toLowerCase());
  const checkIn = str(q.checkIn, 10), checkOut = str(q.checkOut, 10);
  const adults = Math.round(num(q.adults ?? 2)), children = Math.round(num(q.children ?? 0)), rooms = Math.round(num(q.rooms ?? 1));
  if (!city) errors.city = 'Choose Makkah or Madinah.';
  if (!validDate(checkIn)) errors.checkIn = 'Choose a check-in date.'; else if (checkIn < today()) errors.checkIn = 'Check-in cannot be in the past.';
  if (!validDate(checkOut)) errors.checkOut = 'Choose a check-out date.';
  const nights = validDate(checkIn) && validDate(checkOut) ? dayDiff(checkIn, checkOut) : 0;
  if (validDate(checkIn) && validDate(checkOut) && (nights < 1 || nights > 60)) errors.checkOut = nights < 1 ? 'Check-out must be after check-in.' : 'Maximum stay is 60 nights.';
  if (!(adults >= 1 && adults <= 40)) errors.adults = 'Adults must be 1–40.';
  if (!(children >= 0 && children <= 40)) errors.children = 'Children must be 0–40.';
  if (!(rooms >= 1 && rooms <= 20)) errors.rooms = 'Rooms must be 1–20.';
  return Object.keys(errors).length ? { errors } : { value: { city, checkIn, checkOut, nights, adults, children, rooms } };
}

function available(h, s, fx) {
  if (!h.active || h.city !== s.city) return null;
  if (h.validFrom && s.checkIn < h.validFrom) return null;
  if (h.validTo && s.checkOut > h.validTo) return null;
  if (h.capacity * s.rooms < s.adults + s.children) return null;
  const p = nightlyNgn(h, fx); if (p == null) return null;
  return publicHotel(h, s.nights, s.rooms, p);
}

export function searchHotels(s) {
  const fx = Number(settings.all().fxRate) || 0;
  return records.list('hotels').map(h => available(h, s, fx)).filter(Boolean)
    .sort((a, b) => a.total - b.total || (a.distanceM ?? 1e9) - (b.distanceM ?? 1e9) || a.name.localeCompare(b.name));
}
export function quoteHotel(id, s) {
  const h = records.get('hotels', id); if (!h) return null;
  return available(h, s, Number(settings.all().fxRate) || 0);
}

// ---------- Excel / CSV import ----------
// Lean template: only the columns the platform really uses. (Cover images are added from the hotel form; an existing image is kept on re-upload.)
export const TEMPLATE_COLUMNS = ['hotel_name', 'city', 'provider', 'room_type', 'rate_per_night', 'currency', 'stars', 'distance_m', 'capacity', 'facilities', 'address', 'map_link', 'description', 'valid_from', 'valid_to', 'markup_pct'];
const ALIAS = {
  hotel_name: 'name', name: 'name', hotel: 'name', provider: 'provider', supplier: 'provider', hotel_provider: 'provider', vendor: 'provider', city: 'city', destination: 'city', address: 'address', distance_m: 'distanceM', distance: 'distanceM', distance_to_haram: 'distanceM',
  stars: 'stars', star: 'stars', facilities: 'facilities', amenities: 'facilities', room_type: 'roomType', room: 'roomType', roomtype: 'roomType',
  rate_per_night: 'cost', rate: 'cost', price: 'cost', cost: 'cost', price_per_night: 'cost', currency: 'currency', capacity: 'capacity', max_guests: 'capacity',
  featured: 'featured', map_link: 'mapUrl', map: 'mapUrl', google_map: 'mapUrl', map_url: 'mapUrl', location_link: 'mapUrl', active: 'active', live: 'active', visible: 'active', valid_from: 'validFrom', valid_to: 'validTo', markup_pct: 'markupPct', markup: 'markupPct', markup_fixed: 'markupFixed', description: 'description', short_description: 'description', about: 'description',
};
export function templateXlsx() {
  const col = k => TEMPLATE_COLUMNS.indexOf(k);
  const row = o => TEMPLATE_COLUMNS.map(k => o[k] ?? '');
  return writeXlsx([TEMPLATE_COLUMNS,
    row({ hotel_name: 'Sample Makkah Hotel', city: 'Makkah', provider: 'Provider name', room_type: 'Double Room', rate_per_night: 450, currency: 'SAR', stars: 5, distance_m: 250, capacity: 3, facilities: 'Wi-Fi, Breakfast, Shuttle', address: 'Ibrahim Al-Khalil Rd, Makkah', map_link: 'https://maps.app.goo.gl/your-hotel-link', description: 'Walking distance to the Haram, ideal for families', valid_from: '2026-11-01', valid_to: '2027-03-31' }),
    row({ hotel_name: 'Sample Madinah Hotel', city: 'Madinah', provider: 'Provider name', room_type: 'Quad Room', rate_per_night: 380, currency: 'SAR', stars: 4, distance_m: 120, capacity: 4, facilities: 'Wi-Fi, Breakfast', address: 'Central Area, Madinah', description: 'Quiet stay close to the Prophet’s Mosque', markup_pct: 12 })], 'Hotel rates');
}

/** The current inventory in the same layout as the template, so it can be edited and uploaded straight back.
 *  Only columns that hold data are written (the five required ones always are), so there is nothing to scroll past. */
export function inventoryXlsx(list = records.list('hotels')) {
  const rows = [...list].sort((a, b) => a.city.localeCompare(b.city) || a.name.localeCompare(b.name) || a.roomType.localeCompare(b.roomType) || (a.validFrom || '').localeCompare(b.validFrom || ''));
  const any = f => rows.some(f);
  const cols = [
    ['hotel_name', true, h => h.name], ['city', true, h => h.city], ['provider', any(h => h.provider), h => h.provider || ''], ['room_type', true, h => h.roomType], ['rate_per_night', true, h => h.cost], ['currency', true, h => h.currency],
    ['stars', any(h => h.stars), h => h.stars || ''], ['distance_m', any(h => h.distanceM != null), h => h.distanceM ?? ''], ['capacity', true, h => h.capacity],
    ['facilities', any(h => h.facilities?.length), h => (h.facilities || []).join(', ')], ['address', any(h => h.address), h => h.address || ''], ['map_link', any(h => h.mapUrl), h => h.mapUrl || ''], ['description', any(h => h.description), h => h.description || ''],
    ['valid_from', any(h => h.validFrom), h => h.validFrom || ''], ['valid_to', any(h => h.validTo), h => h.validTo || ''],
    ['markup_pct', true, h => h.markupPct ?? 0], ['markup_fixed', any(h => h.markupFixed), h => h.markupFixed || ''],
    ['live', any(h => !h.active), h => h.active ? 'yes' : 'no'], ['featured', any(h => h.featured), h => h.featured ? 'yes' : ''],
  ].filter(c => c[1]);
  return writeXlsx([cols.map(c => c[0]), ...rows.map(h => cols.map(c => c[2](h)))], 'Hotel inventory');
}

export function parseRatesFile(buf, filename = '', defaults = {}) {
  const isXlsx = buf.length > 4 && buf.readUInt32LE(0) === 0x04034b50;
  const rows = isXlsx ? readXlsx(buf) : readCsv(buf.toString('utf8'));
  if (rows.length < 2) throw new Error('The file has no data rows.');
  const head = rows[0].map(h => ALIAS[String(h).trim().toLowerCase().replace(/[\s-]+/g, '_')] || null);
  for (const need of ['name', 'city', 'roomType', 'cost']) if (!head.includes(need)) throw new Error(`Missing required column for “${need === 'roomType' ? 'room_type' : need === 'cost' ? 'rate_per_night' : need === 'name' ? 'hotel_name' : need}”. Download the template to see the expected columns.`);
  if (rows.length > 5001) throw new Error('Too many rows (max 5000 per upload).');
  const out = [], errors = [];
  rows.slice(1).forEach((r, i) => {
    if (!r.some(x => String(x).trim())) return;
    const obj = {}; head.forEach((k, ci) => { if (k) obj[k] = r[ci]; });
    const res = normalizeHotel(obj, defaults);
    if (res.errors) errors.push({ row: i + 2, errors: Object.values(res.errors).join(' ') }); else out.push(res.value);
  });
  return { rows: out, errors, cols: new Set(head.filter(Boolean)) };
}

/** Insert or update (match on name + city + room type + valid window). */
// ---------- Hotel photos: one photo per hotel (shared by all its rate rows), kept in a photo library so a photo can be added before the hotel exists ----------
export const hotelKey = s => String(s || '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '');
const imageOf = name => {
  const k = hotelKey(name); if (!k) return '';
  const sib = records.list('hotels').find(h => hotelKey(h.name) === k && h.imageUrl);
  return sib ? sib.imageUrl : (records.list('hotel_images').find(i => i.key === k)?.imageUrl || '');
};
/** Save `url` as the photo of the hotel called `name`: every matching rate row gets it, and it is remembered for future rows. */
export function setHotelImage(name, url) {
  const k = hotelKey(name), rows = records.list('hotels').filter(h => hotelKey(h.name) === k);
  for (const h of rows) records.update('hotels', h.id, { imageUrl: url });
  const lib = records.list('hotel_images').find(i => i.key === k);
  if (lib) records.update('hotel_images', lib.id, { imageUrl: url, name }); else records.create('hotel_images', { key: k, name, imageUrl: url });
  return { rows: rows.length, hotel: rows[0]?.name || '' };
}
export const withHotelImage = v => (v.imageUrl ? v : { ...v, imageUrl: imageOf(v.name) });

export function upsertHotels(items, cols = null) {
  const existing = records.list('hotels');
  const key = h => [h.name, h.city, h.roomType, h.validFrom || '', h.validTo || ''].join('|').toLowerCase();
  const map = new Map(existing.map(h => [key(h), h]));
  let created = 0, updated = 0;
  for (const it of items) {
    const cur = map.get(key(it));
    if (cur) {
      // a column that is not in the file leaves that field as it is (so a lean sheet never blanks details held elsewhere)
      const keep = {}; if (cols) for (const k of ['provider', 'address', 'mapUrl', 'description', 'distanceM', 'stars', 'facilities', 'capacity', 'active', 'featured']) if (!cols.has(k)) keep[k] = cur[k];
      records.update('hotels', cur.id, { ...it, ...keep, offerPdf: it.offerPdf || cur.offerPdf || '', imageUrl: it.imageUrl || cur.imageUrl || imageOf(it.name) }); updated++;
    }
    else { map.set(key(it), records.create('hotels', withHotelImage(it))); created++; }
  }
  return { created, updated };
}

/** Live counts for the admin Hotel Inventory header. A rate row is "bookable" when it is switched on, not expired and priced
 *  (SAR rates need the platform FX rate). A property (hotel name + city) is live when it has at least one bookable row,
 *  and closed when it has rows but none of them is bookable. "Available rooms" counts the bookable room rates. */
export function inventoryStats() {
  const fx = Number(settings.all().fxRate) || 0, t = today(), props = new Map();
  let rooms = 0;
  for (const h of records.list('hotels')) {
    const k = hotelKey(h.name) + '|' + h.city, ok = !!h.active && !(h.validTo && h.validTo < t) && nightlyNgn(h, fx) != null;
    const e = props.get(k) || { city: h.city, live: false }; if (ok) { e.live = true; rooms++; } props.set(k, e);
  }
  let madinah = 0, makkah = 0, closed = 0;
  for (const e of props.values()) { if (!e.live) closed++; else if (e.city === 'Madinah') madinah++; else if (e.city === 'Makkah') makkah++; }
  return { madinah, makkah, closed, rooms, properties: props.size };
}

const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const OPEN_END = '9999-12-31';

/** Pure calculation behind the admin "Hotel Booking Availability" panel, from rate rows already limited to one city.
 *  A row is bookable when it is live, priced and not expired. Its check-in dates run from its start (or today, if later)
 *  to the night before its end date (a stay needs at least one night); no end date means open-ended.
 *  The rows' date ranges are merged: "Available from" / "Last available date" are the earliest and latest check-in dates
 *  at least one hotel can take, and any days in between that no hotel covers are reported as gaps.
 *  Status: bookable = one unbroken range that starts today; partial = bookable ranges with gaps or opening later;
 *  unavailable = nothing bookable. */
export function coverage(rows, t, fx) {
  const iv = [];
  for (const h of rows) {
    if (!h.active || nightlyNgn(h, fx) == null || (h.validTo && h.validTo < t)) continue;
    const start = h.validFrom && h.validFrom > t ? h.validFrom : t, end = h.validTo ? addDays(h.validTo, -1) : OPEN_END;
    if (start <= end) iv.push([start, end]);
  }
  if (!iv.length) return { status: 'unavailable', from: null, until: null, openEnded: false, gaps: [], rates: 0 };
  iv.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
  const merged = [iv[0].slice()], gaps = [];
  for (const [a, b] of iv.slice(1)) {
    const last = merged[merged.length - 1];
    if (a <= addDays(last[1], 1)) { if (b > last[1]) last[1] = b; }
    else { gaps.push([addDays(last[1], 1), addDays(a, -1)]); merged.push([a, b]); }
  }
  const from = merged[0][0], end = merged[merged.length - 1][1];
  return { status: merged.length === 1 && from === t ? 'bookable' : 'partial', from, until: end === OPEN_END ? null : end, openEnded: end === OPEN_END, gaps, rates: iv.length };
}

export function bookingAvailability() {
  const fx = Number(settings.all().fxRate) || 0, t = today(), all = records.list('hotels');
  return Object.fromEntries(CITIES.map(c => [c, coverage(all.filter(h => h.city === c), t, fx)]));
}

/** Up to `limit` offers for the home of the booking page: hotels flagged "featured" first, then the cheapest. One card per hotel. */
export function featuredHotels(limit = 3) {
  const fx = Number(settings.all().fxRate) || 0, t = today(), seen = new Map();
  for (const h of records.list('hotels')) {
    if (!h.active || (h.validTo && h.validTo < t)) continue;
    const p = nightlyNgn(h, fx); if (p == null) continue;
    const k = (h.name + '|' + h.city).toLowerCase(), cur = seen.get(k);
    if (!cur || p < cur.p) seen.set(k, { h, p });
  }
  return [...seen.values()]
    .sort((a, b) => (b.h.featured ? 1 : 0) - (a.h.featured ? 1 : 0) || a.p - b.p)
    .slice(0, limit)
    .map(({ h, p }) => ({ id: h.id, name: h.name, city: h.city, address: h.address, description: h.description || '', distance: distanceLabel(h), stars: h.stars, facilities: h.facilities.slice(0, 4), roomType: h.roomType, image: h.imageUrl || '', perNight: p, featured: !!h.featured }));
}
