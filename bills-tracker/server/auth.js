import crypto from 'node:crypto';
import { db, uid, nowIso, settings } from './db.js';
import { config } from './config.js';

export const SESSION_MS = 1000 * 60 * 60 * 12;
const sha = t => crypto.createHash('sha256').update(t).digest('hex');

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  return `scrypt$${salt.toString('hex')}$${crypto.scryptSync(pw, salt, 64).toString('hex')}`;
}
export function verifyPassword(pw, stored) {
  const [alg, salt, hash] = String(stored).split('$');
  if (alg !== 'scrypt' || !salt || !hash) return false;
  const key = crypto.scryptSync(pw, Buffer.from(salt, 'hex'), 64), want = Buffer.from(hash, 'hex');
  return key.length === want.length && crypto.timingSafeEqual(key, want);
}
export const publicUser = u => u && { id: u.id, name: u.name, email: u.email, createdAt: u.created_at };

export function createUser({ name, email, password }) {
  const id = uid();
  db.prepare('INSERT INTO users VALUES (?,?,?,?,?)').run(id, name, email.toLowerCase(), hashPassword(password), nowIso());
  return id;
}

export function bootstrapAdmin() {
  if (db.prepare('SELECT COUNT(*) n FROM users').get().n) return;
  const generated = !config.adminPassword;
  const password = config.adminPassword || crypto.randomBytes(9).toString('base64url');
  createUser({ name: 'Administrator', email: config.adminEmail, password });
  if (!settings.all().emails.length) settings.set('emails', [config.adminEmail]);
  console.log(`\n  First-run administrator created\n    email:    ${config.adminEmail}\n    password: ${generated ? password + '   (generated — change it in Settings → Account)' : '(from ADMIN_PASSWORD)'}\n`);
}

const DUMMY = hashPassword('dummy-password-for-timing');
export function login(email, password) {
  const u = db.prepare('SELECT * FROM users WHERE email = ?').get(String(email).trim().toLowerCase());
  const ok = verifyPassword(String(password), u ? u.pass_hash : DUMMY) && !!u;   // always run scrypt: no user enumeration by timing
  if (!ok) return null;
  const token = crypto.randomBytes(32).toString('base64url');
  db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(sha(token), u.id, Date.now() + SESSION_MS);
  return { token, user: publicUser(u) };
}
export const logout = token => { if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha(token)); };
export function userFromToken(token) {
  if (!token) return null;
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
  return publicUser(db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?').get(sha(token))) || null;
}
export function changePassword(userId, current, next) {
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!u || !verifyPassword(String(current), u.pass_hash)) return false;
  db.prepare('UPDATE users SET pass_hash = ? WHERE id = ?').run(hashPassword(next), userId);
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);   // sign out everywhere
  return true;
}
