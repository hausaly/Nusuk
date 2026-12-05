import { db } from './db.js';
import { daysBetween, addMonths } from './dates.js';

export const CATEGORIES = [
  'Rent & Facilities', 'Hosting, VPS & Domains', 'Software & Technology', 'Statutory Filings & Taxes',
  'Licences & Registrations', 'Internet & Communication', 'Salaries & Allowances', 'Agreements & Partnerships',
];
export const FREQUENCIES = {
  monthly: { months: 1, label: 'Monthly' }, quarterly: { months: 3, label: 'Quarterly' },
  semiannual: { months: 6, label: 'Every 6 months' }, annual: { months: 12, label: 'Annually' },
  biennial: { months: 24, label: 'Every 2 years' }, triennial: { months: 36, label: 'Every 3 years' },
  fiveyear: { months: 60, label: 'Every 5 years' },
};
export const REMINDER_DAYS = [60, 30, 10];
export const round2 = n => Math.round(n * 100) / 100;

/** Convert to the base currency. Returns null when no exchange rate has been set for that currency. */
export function toBase(amount, currency, s) {
  if (currency === s.baseCurrency) return amount;
  const r = Number(s.rates[currency]);
  return r > 0 ? amount * r : null;
}
/** Reminder thresholds that make sense for a bill: a monthly bill is not reminded 60 days ahead. */
export const thresholdsFor = months => REMINDER_DAYS.filter(t => t < months * 30);

/** Derive payment status from state, due date and last confirmed payment. */
export function statusOf(b, today) {
  if (b.state !== 'active') return b.state;
  const d = daysBetween(today, b.next_due);
  if (d < 0) return 'overdue';
  if (d <= 30) return 'due_soon';
  const window = Math.max(0, ...thresholdsFor(b.interval_months));
  if (d <= window) return 'upcoming';
  return b.settled_for && b.settled_for === b.next_due ? 'paid' : 'scheduled';
}

export function decorate(b, today, s) {
  const perYear = 12 / b.interval_months;
  const annual = b.amount * perYear;
  const annualBase = toBase(annual, b.currency, s);
  return {
    id: b.id, name: b.name, category: b.category, provider: b.provider, amount: b.amount, currency: b.currency,
    frequency: b.frequency, frequencyLabel: FREQUENCIES[b.frequency]?.label, intervalMonths: b.interval_months,
    lastPaymentDate: b.last_payment_date, lastPaymentAmount: b.last_payment_amount, lastRenewalDate: b.last_renewal_date,
    nextDue: b.next_due, state: b.state, notes: b.notes, fileId: b.file_id,
    daysToDue: daysBetween(today, b.next_due), status: statusOf(b, today),
    annualNative: round2(annual), annualBase: annualBase == null ? null : round2(annualBase),
    amountBase: (v => v == null ? null : round2(v))(toBase(b.amount, b.currency, s)),
  };
}

export const allBills = (today, s) => db.prepare('SELECT * FROM bills ORDER BY next_due, name').all().map(b => decorate(b, today, s));

/** Every occurrence of a bill from its next due date up to `end` (overdue ones included once). */
export function occurrences(b, end) {
  const out = []; let d = b.next_due;
  const anchor = b.anchor_day || Number(b.next_due.slice(8));
  for (let i = 0; i < 400 && d <= end; i++) { out.push(d); d = addMonths(d, b.interval_months, anchor); }
  return out;
}
