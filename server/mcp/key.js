'use strict';
// The API key that protects the HTTP MCP endpoint (POST /mcp).
// Only a SHA-256 hash is stored (data/mcp.json); the key itself is shown once by `npm run mcp-key`.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { DATA_DIR, writeJsonAtomic, readJson } = require('../persist');

const KEY_FILE = path.join(DATA_DIR, 'mcp.json');
const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest();

/** Create (or replace) the key. Returns the plain key: show it once, it is not stored. */
function createKey() {
  const key = `lcmcp_${crypto.randomBytes(24).toString('base64url')}`;
  writeJsonAtomic(KEY_FILE, { keyHash: sha256(key).toString('hex'), createdAt: Date.now() });
  return key;
}

/** Delete the key, which turns the HTTP endpoint off. */
function removeKey() {
  try { fs.unlinkSync(KEY_FILE); return true; } catch { return false; }
}

const hasKey = () => !!readJson(KEY_FILE, null)?.keyHash;

/** null = no key configured (HTTP MCP disabled); otherwise whether `key` is correct (constant time). */
function checkKey(key) {
  const hash = readJson(KEY_FILE, null)?.keyHash;
  if (!hash || !/^[0-9a-f]{64}$/.test(hash)) return null;
  return crypto.timingSafeEqual(sha256(key), Buffer.from(hash, 'hex'));
}

module.exports = { createKey, removeKey, hasKey, checkKey, KEY_FILE };
