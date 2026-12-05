// Loads CLEARLY-LABELLED SAMPLE data so you can explore the app. Never run this on the live database.
// Usage:  DATA_DIR=/tmp/demo-data node scripts/seed-demo.js   then   DATA_DIR=/tmp/demo-data npm start
import { db, uid, nowIso, settings } from '../server/db.js';
import { FREQUENCIES } from '../server/logic.js';
import { todayIn, addDays, addMonths } from '../server/dates.js';
import { bootstrapAdmin } from '../server/auth.js';

if (db.prepare('SELECT COUNT(*) n FROM bills').get().n) { console.log('Database already has bills — refusing to add sample data.'); process.exit(1); }
bootstrapAdmin();
settings.set('rates', { USD: 1550, GBP: 1950 });
const today = todayIn('Africa/Lagos');
// [name, category, provider, amount, currency, frequency, daysToNextDue, [last paid days ago, last amount]]
const rows = [
  ['SAMPLE Office rent', 'Rent & Facilities', 'Sample Landlord', 3600000, 'NGN', 'annual', 48, [317, 3300000]],
  ['SAMPLE VPS hosting', 'Hosting, VPS & Domains', 'Sample Host', 14, 'USD', 'monthly', 6, [24, 14]],
  ['SAMPLE Shared hosting', 'Hosting, VPS & Domains', 'Sample Host', 9, 'USD', 'monthly', 19, [11, 9]],
  ['SAMPLE Domain renewal', 'Hosting, VPS & Domains', 'Sample Registrar', 15, 'USD', 'annual', 92, [273, 12]],
  ['SAMPLE Email & office suite', 'Software & Technology', 'Sample Workspace Inc', 12, 'USD', 'monthly', 3, [27, 12]],
  ['SAMPLE Zoom plan', 'Software & Technology', 'Sample Meet', 15, 'USD', 'monthly', 12, [18, 15]],
  ['SAMPLE Microsoft 365', 'Software & Technology', 'Sample Office', 10, 'USD', 'monthly', 25, [5, 10]],
  ['SAMPLE Annual returns filing', 'Statutory Filings & Taxes', 'Corporate Affairs Commission', 25000, 'NGN', 'annual', -4, [369, 25000]],
  ['SAMPLE Company income tax', 'Statutory Filings & Taxes', 'Revenue Service', 450000, 'NGN', 'annual', 130, [235, 450000]],
  ['SAMPLE Travel agency licence', 'Licences & Registrations', 'Sample Regulator', 150000, 'NGN', 'annual', 57, [308, 150000]],
  ['SAMPLE Office internet', 'Internet & Communication', 'Sample ISP', 55000, 'NGN', 'monthly', 9, [21, 55000]],
  ['SAMPLE Staff salaries', 'Salaries & Allowances', 'Payroll', 2400000, 'NGN', 'monthly', 24, [6, 2400000]],
  ['SAMPLE Partnership agreement', 'Agreements & Partnerships', 'Sample Partner Ltd', 800000, 'NGN', 'annual', 210, [155, 800000]],
];
const t = nowIso();
for (const [name, category, provider, amount, currency, frequency, due, last] of rows) {
  const id = uid(), months = FREQUENCIES[frequency].months, nextDue = addDays(today, due);
  const lastDate = last ? addDays(today, -last[0]) : null;
  db.prepare(`INSERT INTO bills (id,name,category,provider,amount,currency,frequency,interval_months,anchor_day,last_payment_date,last_payment_amount,last_renewal_date,next_due,settled_for,state,notes,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,'active','Sample data',?,?)`).run(id, name, category, provider, amount, currency, frequency, months, Number(nextDue.slice(8)), lastDate, last?.[1], months >= 12 ? lastDate : null, nextDue, lastDate ? nextDue : null, t, t);
  if (lastDate) db.prepare(`INSERT INTO payments (id,bill_id,bill_name,category,provider,paid_date,amount,currency,reference,settled_due,next_due_after,renewal,notes,recorded_by,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(uid(), id, name, category, provider, lastDate, last[1], currency, 'SAMPLE-' + id.slice(0, 6), null, nextDue, months >= 12 ? 1 : 0, 'Sample record', 'seed', t);
}
console.log('Sample data loaded. Sign in with the admin account shown above (or ADMIN_PASSWORD).');
