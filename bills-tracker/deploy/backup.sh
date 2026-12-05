#!/bin/sh
# Daily backup: consistent SQLite copy + receipts. Cron: 30 2 * * * /opt/hausaly-bills/deploy/backup.sh
set -e
DATA=/var/lib/hausaly-bills; OUT=/var/backups/hausaly-bills; mkdir -p "$OUT"
node --disable-warning=ExperimentalWarning -e "
const {DatabaseSync}=require('node:sqlite');const d=new DatabaseSync('$DATA/bills.db');
d.exec(\"VACUUM INTO '$OUT/bills-\"+new Date().toISOString().slice(0,10)+\".db'\")"
tar -czf "$OUT/receipts-$(date +%F).tgz" -C "$DATA" receipts
find "$OUT" -type f -mtime +30 -delete
