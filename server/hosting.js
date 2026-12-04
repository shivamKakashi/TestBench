'use strict';
// Where the platform is hosted: a PC on the local network (default), GitHub Codespaces, or any
// server behind a reverse proxy. Decides the address shown to candidates and how client IPs are read.
//
//   PUBLIC_URL   Address candidates should open, e.g. https://test.example.com/ (auto-detected in Codespaces)
//   TRUST_PROXY  1 = requests come through a reverse proxy: read the client IP from X-Forwarded-For
//                and never treat a request as "from this computer" (on by default in Codespaces)

const { isLoopback } = require('./auth');

const env = process.env;
const PORT = Number(env.PORT) || 3000;
const inCodespaces = env.CODESPACES === 'true' && !!env.CODESPACE_NAME;

function detectPublicUrl() {
  if (env.PUBLIC_URL) return env.PUBLIC_URL.endsWith('/') ? env.PUBLIC_URL : `${env.PUBLIC_URL}/`;
  if (inCodespaces) {
    const domain = env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN || 'app.github.dev';
    return `https://${env.CODESPACE_NAME}-${PORT}.${domain}/`;
  }
  return null;
}

const PUBLIC_URL = detectPublicUrl();
const TRUST_PROXY = env.TRUST_PROXY != null ? /^(1|true|yes)$/i.test(env.TRUST_PROXY) : inCodespaces;
const HOST_KIND = inCodespaces ? 'codespaces' : PUBLIC_URL ? 'public' : 'lan';

/** The client's IP: the first X-Forwarded-For entry behind a trusted proxy, else the socket address. */
function clientIp(req) {
  if (TRUST_PROXY) {
    const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (fwd) return fwd;
  }
  return req.socket.remoteAddress || 'unknown';
}

/**
 * Is the request from the host computer itself? Behind a proxy every visitor arrives from the
 * proxy's (often local) address, so nobody counts as local: the first admin PIN must then be set
 * with "npm run set-pin" or ADMIN_PIN.
 */
function isLocalRequest(req) {
  if (TRUST_PROXY) return false;
  return isLoopback(req.socket.remoteAddress || '');
}

module.exports = { PUBLIC_URL, TRUST_PROXY, HOST_KIND, inCodespaces, clientIp, isLocalRequest };
