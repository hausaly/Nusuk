import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Minimal .env loader (no dependency); real environment variables win.
try {
  for (const line of fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
    }
  }
} catch {}

export const BUILD = '20261205a';

export const config = {
  port: Number(process.env.PORT) || 3100,
  host: process.env.HOST || '127.0.0.1',
  dataDir: path.resolve(ROOT, process.env.DATA_DIR || 'data'),
  publicDir: path.join(ROOT, 'public'),
  adminEmail: (process.env.ADMIN_EMAIL || 'admin@hausaly.com').trim().toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || '',
  basePath: ('/' + (process.env.BASE_PATH || '').replace(/^\/+|\/+$/g, '')).replace(/^\/$/, ''),
  https: process.env.HTTPS === '1',
  company: 'Hausaly EduTravels Ltd',
  smtp: {
    host: process.env.SMTP_HOST || '', port: Number(process.env.SMTP_PORT) || 465,
    user: process.env.SMTP_USER || '', pass: process.env.SMTP_PASS || '',
    from: process.env.MAIL_FROM || process.env.SMTP_USER || '',
  },
  loginLimit: Number(process.env.LOGIN_RATE_LIMIT) || 8,
};
