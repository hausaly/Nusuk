# Hausaly Bills Tracker

Recurring-obligations tracker for **Hausaly EduTravels Ltd**: what must be paid, when, how much, and when it was last paid.
Zero npm dependencies — Node.js ≥ 22.13 with built-in SQLite, the same stack as the existing NUSUK app, so the VPS needs nothing new (no database server, no packages).

## Features
- **Dashboard** — active bills, upcoming (60 days), due ≤ 30 days, overdue, monthly/annual commitment, payment schedule, 12-month cash outlook, category breakdown, top-3 cost-saving opportunities.
- **All Bills** — add/edit/pause/cancel; fields: name, category, provider, amount + currency, frequency, last payment (date + amount), last renewal, next due, derived status, notes, receipt/contract attachment.
- **Upcoming Renewals** — overdue / 30 / 60 / 90 days / 6 / 12 months, grouped by month, one-click *Mark paid*.
- **Payment History** — permanent, append-only records (database triggers forbid edit/delete) with date, amount, currency, reference, receipt. *Mark paid* records the payment **and** sets the next due date; earlier records are never touched. CSV export with filters.
- **Reminders** — 60, 30, 10 days before, on the due date, and every 7 days after while unpaid (bills with short cycles skip windows that don't fit: monthly bills get 10 days). In-app bell + one email digest per day. Failed emails retry automatically.
- **Settings** — base currency + exchange rates, time zone, recipients, reminder hour, test email, administrators, password.
- **Security** — scrypt passwords, HttpOnly + SameSite=Strict + Secure session cookie (12 h), login rate limit, CSRF header, strict CSP, CSV formula-injection guard, receipt type/magic-byte checks, files served only to signed-in users.

Scope is limited to the eight recurring categories; there is no one-off/asset/accounting functionality.

## Cost optimisation — how it works
Rule-based, from your own data only, and each result states its basis. Fewer than three is a valid answer.
1. **Annual billing** for monthly/quarterly hosting, software and connectivity bills — estimate uses the discount % in Settings (default 15%, *an assumption to confirm with providers*).
2. **Overlap** — same provider billed twice, or two tools of the same kind (email suite, video meetings, hosting…) — upper bound = cheapest of the group.
3. **Price creep** — latest recorded payment ≥ 5% above the first recorded payment.
The three largest by yearly saving are shown.

## Run locally
```bash
cp .env.example .env        # set ADMIN_EMAIL / ADMIN_PASSWORD
npm start                   # http://127.0.0.1:3100
npm test
```
`npm run seed:demo` (with a throw-away `DATA_DIR`) loads clearly-labelled **SAMPLE** data. Never run it on the live database.

## Deploy on the existing Hostinger VPS (Ubuntu + nginx)
```bash
# 1. Code + data location
sudo useradd -r -s /usr/sbin/nologin bills
sudo git clone <repo> /tmp/nusuk && sudo cp -r /tmp/nusuk/bills-tracker /opt/hausaly-bills
sudo mkdir -p /var/lib/hausaly-bills && sudo chown -R bills: /var/lib/hausaly-bills
# 2. Config
sudo cp /opt/hausaly-bills/.env.example /opt/hausaly-bills/.env && sudo nano /opt/hausaly-bills/.env
#    set DATA_DIR=/var/lib/hausaly-bills  ADMIN_PASSWORD=…  HTTPS=1  and the SMTP_* values
sudo chmod 600 /opt/hausaly-bills/.env
# 3. Service
sudo cp /opt/hausaly-bills/deploy/hausaly-bills.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now hausaly-bills
# 4. nginx + HTTPS (point a DNS A record for bills.hausaly.com at the VPS first)
sudo cp /opt/hausaly-bills/deploy/nginx.conf /etc/nginx/sites-available/bills.hausaly.com
sudo ln -s /etc/nginx/sites-available/bills.hausaly.com /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx && sudo certbot --nginx -d bills.hausaly.com
```
Needs Node ≥ 22.13 (`node -v`); if the VPS has older Node, install 22 from NodeSource, or use the `Dockerfile` (`docker run -d -p 127.0.0.1:3100:3100 -v hb-data:/data --env-file .env hausaly-bills`).
To serve under a path of an existing domain instead, set `BASE_PATH=/bills` and proxy `location /bills/` unchanged (same pattern as the NUSUK app).

**Existing database infrastructure:** SQLite is embedded, so there is no server to share. The tracker keeps its own file (`bills.db`) so it can never interfere with the NUSUK data; it may sit in the same parent directory/backup routine.

**Email (reminders):** use any SMTP mailbox, e.g. a Hostinger mailbox: `SMTP_HOST=smtp.hostinger.com`, `SMTP_PORT=465`, user/password of the mailbox, `MAIL_FROM="Hausaly Bills <bills@hausaly.com>"`. Then Settings → *Send test email*.

**Backups:** `deploy/backup.sh` (cron daily) keeps 30 days of consistent database copies and receipts. Also download the payment history CSV periodically.

**Updating:** copy new code over `/opt/hausaly-bills`, `sudo systemctl restart hausaly-bills`. The data folder is untouched; schema is created automatically.

## Notes
- Reminders run in-process (checked every 10 minutes, once per day after the configured hour, in the configured time zone). No cron needed; a missed day is caught up on restart.
- Entering a "last payment" when adding a bill creates a history record labelled *Prior record*.
- A payment must move the next due date forward. A bill with history can be Cancelled but not deleted.
