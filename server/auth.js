'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { DATA_DIR, writeJsonAtomic } = require('./persist');

const ADMIN_FILE = path.join(DATA_DIR, 'admin.json');
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

// ---- easy-to-type codes ------------------------------------------------------------
// Drops every character of confusable groups O/0/Q/D, I/1/L, S/5, Z/2, U/V, plus B (vs 8).
// 22 symbols remain ⇒ 22^12 ≈ 1.3e16 possible codes.
const CODE_ALPHABET = 'ACEFGHJKMNPRTWXY346789';

function randomCode(len) {
  let s = '';
  for (let i = 0; i < len; i++) s += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
  return s;
}
function newSessionCode() { return randomCode(12); }
function formatCode(code) { return code.replace(/(.{4})(?=.)/g, '$1-'); }
/** Accepts "abcd-efgh-jkmn", spaces, lowercase, etc. Returns the canonical 12-char code or null. */
function normalizeCode(input) {
  const c = String(input || '').toUpperCase().replace(/[\s\-_.]/g, '');
  return c.length === 12 && [...c].every((ch) => CODE_ALPHABET.includes(ch)) ? c : null;
}
function normalizeShortKey(input) {
  return String(input || '').toUpperCase().replace(/[\s\-_.]/g, '');
}

// ---- admin PIN ---------------------------------------------------------------------
function readAdminFile() {
  try { return JSON.parse(fs.readFileSync(ADMIN_FILE, 'utf8')); } catch (_) { return {}; }
}
function hasPin() { return !!readAdminFile().pinHash; }

function validatePin(pin) {
  pin = String(pin ?? '');
  if (pin.length < 4 || pin.length > 32) return 'PIN must be 4–32 characters.';
  return null;
}
function setPin(pin) {
  const err = validatePin(pin);
  if (err) throw new Error(err);
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(pin), salt, 32);
  writeJsonAtomic(ADMIN_FILE, { pinHash: `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`, updatedAt: new Date().toISOString() });
  adminTokens.clear(); // changing the PIN signs out every admin browser
}
function verifyPin(pin) {
  const rec = readAdminFile().pinHash;
  if (!rec) return false;
  const [, saltHex, hashHex] = rec.split('$');
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(String(pin ?? ''), Buffer.from(saltHex, 'hex'), expected.length);
  return crypto.timingSafeEqual(expected, actual);
}

// ---- admin tokens (in memory; restarting the server signs admins out) --------------
const adminTokens = new Map();
function issueAdminToken() {
  const t = crypto.randomBytes(32).toString('hex');
  adminTokens.set(t, Date.now() + TOKEN_TTL_MS);
  return t;
}
function checkAdminToken(t) {
  if (typeof t !== 'string') return false;
  const exp = adminTokens.get(t);
  if (!exp) return false;
  if (exp < Date.now()) { adminTokens.delete(t); return false; }
  return true;
}
function revokeAdminToken(t) { adminTokens.delete(t); }

// ---- brute-force protection ---------------------------------------------------------
class AttemptLimiter {
  constructor({ maxFailures, windowMs, lockMs }) {
    Object.assign(this, { maxFailures, windowMs, lockMs });
    this.map = new Map();
  }
  check(key) {
    const e = this.map.get(key);
    if (e && e.lockedUntil > Date.now()) return Math.ceil((e.lockedUntil - Date.now()) / 1000);
    return 0;
  }
  fail(key) {
    const now = Date.now();
    let e = this.map.get(key);
    if (!e || now - e.first > this.windowMs) e = { first: now, count: 0, lockedUntil: 0, strikes: e?.strikes || 0 };
    e.count++;
    if (e.count >= this.maxFailures) {
      e.strikes++;
      e.lockedUntil = now + this.lockMs * Math.min(16, 2 ** (e.strikes - 1));
      e.count = 0;
      e.first = now;
    }
    this.map.set(key, e);
  }
  succeed(key) { this.map.delete(key); }
}

function isLoopback(addr) {
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
}

module.exports = {
  CODE_ALPHABET, newSessionCode, formatCode, normalizeCode, normalizeShortKey, randomCode,
  hasPin, setPin, verifyPin, validatePin,
  issueAdminToken, checkAdminToken, revokeAdminToken,
  AttemptLimiter, isLoopback,
};
