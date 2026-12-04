'use strict';
const http = require('http');
const os = require('os');
const path = require('path');
const express = require('express');
const { Server } = require('socket.io');

const auth = require('./auth');
const { Core, AppError } = require('./core');
const { checkSandbox } = require('./sandbox');
const judge = require('./judge');
const { LANGUAGES, publicLanguageList } = require('./languages');
const library = require('./library');
const { mountMcpHttp } = require('./mcp/http');
const mcpKey = require('./mcp/key');
const hosting = require('./hosting');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const ROOT = path.join(__dirname, '..');

// ---------------------------------------------------------------- bootstrap
if (process.env.ADMIN_PIN && !auth.hasPin()) {
  auth.setPin(process.env.ADMIN_PIN);
  console.log('Admin PIN set from the ADMIN_PIN environment variable.');
}
judge.cleanStaleWorkDirs(); // leftovers from a crash (only this process cleans, see judge.js)
const core = new Core();
if (!core.session) core.createSession();
// First start with the question library: keep the questions of earlier sessions.
library.migrate(core.session);
core.saveNow();

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws: wss:; frame-ancestors 'none'");
  next();
});
// MCP for AI question authoring (POST /mcp). Mounted before the app-wide JSON parser so its own 2 MB limit applies.
mountMcpHttp(app, { clientIp: hosting.clientIp });
app.use(express.json({ limit: '1mb' }));

// ---------------------------------------------------------------- web app (React, built by Vite into web/dist)
const WEB_DIST = path.join(ROOT, 'web', 'dist');
const WEB_INDEX = path.join(WEB_DIST, 'index.html');
app.use('/assets', express.static(path.join(WEB_DIST, 'assets'), { index: false, immutable: true, maxAge: '1y' }));
app.use(express.static(WEB_DIST, { index: false }));
// Client-side routes: / (candidate) and /admin both load the single-page app.
app.get(['/', '/admin'], (req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(WEB_INDEX, (err) => {
    if (err) res.status(503).type('text').send('The web app is not built yet. Run "npm run build" (or just "npm start") in the project folder.');
  });
});

// ---------------------------------------------------------------- helpers
/** Addresses candidates can open: the public URL when hosted (Codespaces / PUBLIC_URL), else this PC's LAN IPs. */
function lanAddresses() {
  if (hosting.PUBLIC_URL) {
    const u = new URL(hosting.PUBLIC_URL);
    return [{ iface: hosting.inCodespaces ? 'GitHub Codespaces' : 'Public address', address: u.host, url: hosting.PUBLIC_URL, virtual: false, public: true }];
  }
  const out = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    for (const a of addrs || []) {
      if (a.family !== 'IPv4' && a.family !== 4) continue;
      if (a.internal || a.address.startsWith('169.254.')) continue;
      const virtual = /vEthernet|virtualbox|vmware|vbox|docker|wsl|hyper-v|loopback|tailscale|zerotier|utun|br-|veth/i.test(name);
      out.push({ iface: name, address: a.address, url: `http://${a.address}:${PORT}/`, virtual });
    }
  }
  return out.sort((x, y) => Number(x.virtual) - Number(y.virtual));
}
const { clientIp } = hosting;
const bearer = (req) => (req.headers.authorization || '').replace(/^Bearer\s+/i, '');

function requireAdmin(req, res, next) {
  if (!auth.checkAdminToken(bearer(req))) return res.status(401).json({ error: 'Admin login required.' });
  next();
}
function sendError(res, err, status = 400) {
  if (err instanceof AppError) return res.status(status).json({ error: err.message, code: err.code });
  console.error(err);
  return res.status(500).json({ error: 'Internal server error.' });
}

const loginLimiter = new auth.AttemptLimiter({ maxFailures: 5, windowMs: 5 * 60000, lockMs: 30000 });
const joinLimiter = new auth.AttemptLimiter({ maxFailures: 10, windowMs: 60000, lockMs: 60000 });

// ---------------------------------------------------------------- REST
app.get('/api/info', (req, res) => {
  res.json({
    hasPin: auth.hasPin(),
    isLocal: hosting.isLocalRequest(req),
    hosting: hosting.HOST_KIND,
    port: PORT,
    lan: lanAddresses(),
    languages: publicLanguageList(),
  });
});

app.post('/api/admin/setup-pin', (req, res) => {
  if (auth.hasPin()) return res.status(409).json({ error: 'An admin PIN is already set. Log in instead.' });
  if (!hosting.isLocalRequest(req)) {
    return res.status(403).json({ error: hosting.TRUST_PROXY
      ? 'For safety, set the first admin PIN in the server terminal with "npm run set-pin".'
      : 'For safety, the first admin PIN can only be set from the host computer itself (open http://localhost:' + PORT + '/admin there) or with "npm run set-pin".' });
  }
  const err = auth.validatePin(req.body?.pin);
  if (err) return res.status(400).json({ error: err });
  auth.setPin(req.body.pin);
  res.json({ token: auth.issueAdminToken() });
});

app.post('/api/admin/login', (req, res) => {
  const ip = clientIp(req);
  const wait = loginLimiter.check(ip);
  if (wait) return res.status(429).json({ error: `Too many wrong PINs. Try again in ${wait}s.` });
  if (!auth.hasPin()) return res.status(409).json({ error: 'No admin PIN has been set yet.', code: 'no_pin' });
  if (!auth.verifyPin(req.body?.pin)) {
    loginLimiter.fail(ip);
    return res.status(401).json({ error: 'Incorrect PIN.' });
  }
  loginLimiter.succeed(ip);
  res.json({ token: auth.issueAdminToken() });
});

app.post('/api/admin/logout', (req, res) => { auth.revokeAdminToken(bearer(req)); res.json({ ok: true }); });

app.post('/api/admin/change-pin', requireAdmin, (req, res) => {
  if (!auth.verifyPin(req.body?.current)) return res.status(401).json({ error: 'Current PIN is incorrect.' });
  const err = auth.validatePin(req.body?.next);
  if (err) return res.status(400).json({ error: err });
  auth.setPin(req.body.next);
  res.json({ token: auth.issueAdminToken() });
});

app.get('/api/admin/results.csv', requireAdmin, (req, res) => {
  try {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="results-${core.session.code}.csv"`);
    res.send('﻿' + core.resultsCsv());
  } catch (err) { sendError(res, err); }
});

app.get('/api/admin/export.json', requireAdmin, (req, res) => {
  const s = core.session;
  const out = {
    exportedAt: new Date().toISOString(), sessionCode: s.code, timer: core.timerView(), problem: s.problem,
    currentTests: core.currentTests(), testsVersion: s.testsVersion,
    candidates: Object.values(s.candidates).map((c) => ({
      ...core.candidateSummary(c), code: c.code, runs: core.adminRunsFor(c.id),
    })),
  };
  res.setHeader('Content-Disposition', `attachment; filename="session-${s.code}.json"`);
  res.json(out);
});

app.post('/api/join', (req, res) => {
  const ip = clientIp(req);
  const wait = joinLimiter.check(ip);
  if (wait) return res.status(429).json({ error: `Too many failed attempts. Try again in ${wait}s.` });
  try {
    const cand = core.joinCandidate({ code: req.body?.code, name: req.body?.name, rejoinKey: req.body?.rejoinKey });
    joinLimiter.succeed(ip);
    res.json({ token: cand.token });
  } catch (err) {
    if (err.code === 'bad_code' || (err.code === 'name_taken' && req.body?.rejoinKey)) joinLimiter.fail(ip);
    sendError(res, err);
  }
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

// ---------------------------------------------------------------- Socket.IO
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 12 * 1024 * 1024, pingInterval: 10000, pingTimeout: 8000 });
const adminNs = io.of('/admin');
const candNs = io.of('/candidate');

const ack = (cb, fn) => {
  if (typeof cb !== 'function') cb = () => {};
  Promise.resolve().then(fn).then((data) => cb({ ok: true, ...(data || {}) })).catch((err) => {
    if (!(err instanceof AppError)) console.error(err);
    cb({ ok: false, error: err instanceof AppError ? err.message : 'Internal server error.', code: err.code });
  });
};

let sandboxStatus = null;
async function refreshSandbox(force) {
  const prev = sandboxStatus && JSON.stringify([sandboxStatus.ready, sandboxStatus.message]);
  sandboxStatus = await checkSandbox(force);
  if (JSON.stringify([sandboxStatus.ready, sandboxStatus.message]) !== prev) adminNs.emit('sandbox', sandboxStatus);
  return sandboxStatus;
}

function adminFull() {
  return { ...core.adminFullView(), sandbox: sandboxStatus, lan: lanAddresses(), queue: judge.queueDepth(),
    languages: publicLanguageList() };
}

adminNs.use((socket, next) => {
  if (auth.checkAdminToken(socket.handshake.auth?.token)) return next();
  next(new Error('unauthorized'));
});

adminNs.on('connection', (socket) => {
  socket.emit('full', adminFull());
  // Re-validate on every action so logout / PIN change takes effect immediately.
  socket.use((packet, next) => (auth.checkAdminToken(socket.handshake.auth?.token) ? next() : next(new Error('unauthorized'))));
  socket.on('error', () => socket.disconnect(true));

  socket.on('session:create', (p, cb) => ack(cb, () => { core.createSession({ keepProblem: p?.keepProblem !== false }); }));
  socket.on('session:start', (p, cb) => ack(cb, () => core.startSession({ durationMin: p?.durationMin })));
  socket.on('session:end', (p, cb) => ack(cb, () => core.endSession('admin')));
  socket.on('timer:set', (p, cb) => ack(cb, () => core.setTimer({ minutes: p?.minutes })));
  socket.on('timer:add', (p, cb) => ack(cb, () => core.addTime({ minutes: p?.minutes })));
  socket.on('problem:update', (p, cb) => ack(cb, () => core.updateProblem(p?.problem || {})));
  socket.on('tests:update', (p, cb) => ack(cb, () => core.updateTests(p?.tests)));
  socket.on('problem:save', (p, cb) => ack(cb, () => core.saveQuestion({ problem: p?.problem, tests: p?.tests, libraryId: p?.libraryId })));
  socket.on('library:list', (p, cb) => ack(cb, () => ({ questions: library.list() })));
  socket.on('library:get', (p, cb) => ack(cb, () => {
    const q = library.get(p?.id);
    if (!q) throw new AppError('not_found', 'That question is no longer in the library.');
    return { question: q };
  }));
  socket.on('library:delete', (p, cb) => ack(cb, () => {
    if (!library.remove(p?.id)) throw new AppError('not_found', 'That question is no longer in the library.');
    if (core.session?.problem.libraryId === p.id) { delete core.session.problem.libraryId; core.changed(); }
  }));
  socket.on('candidate:runs', (p, cb) => ack(cb, () => {
    if (!core.session?.candidates[p?.candidateId]) throw new AppError('not_found', 'Candidate not found.');
    return { runs: core.adminRunsFor(p.candidateId) };
  }));
  socket.on('candidate:remove', (p, cb) => ack(cb, () => core.removeCandidate(p?.candidateId)));
  socket.on('sandbox:check', (p, cb) => ack(cb, async () => ({ sandbox: await refreshSandbox(true) })));
  socket.on('sandbox:selftest', (p, cb) => ack(cb, async () => {
    const results = [];
    for (const [lid, lang] of Object.entries(LANGUAGES)) {
      const t0 = Date.now();
      const r = await judge.executeRun({
        language: lid, code: lang.template, timeLimitMs: 5000, memoryLimitMb: 256,
        tests: [{ id: 'self', input: '20 22\n', expected: '42\n', hidden: false }],
      });
      const v = r.results?.[0];
      results.push({
        language: lid, label: lang.label, ok: r.status === 'done' && v?.verdict === 'passed', totalMs: Date.now() - t0,
        detail: r.status === 'done' ? `${v.verdict}${v.message ? ` — ${v.message}` : ''}${v.stderr ? `\n${v.stderr}` : ''}`
          : r.status === 'compile_error' ? `compile error:\n${r.compile?.output}` : r.error,
      });
    }
    return { results };
  }));
});

candNs.use((socket, next) => {
  const cand = core.candidateByToken(socket.handshake.auth?.token);
  if (!cand) return next(new Error('unknown_candidate'));
  socket.data.cid = cand.id;
  next();
});

candNs.on('connection', (socket) => {
  const cid = socket.data.cid;
  const valid = () => !!core.session?.candidates[cid];
  socket.join(`cand:${cid}`);
  core.setConnected(cid, +1);
  socket.emit('state', core.candidateView(cid));
  socket.use((packet, next) => (valid() ? next() : next(new Error('unknown_candidate'))));
  socket.on('error', () => { socket.emit('removed', { message: 'You are no longer part of this session.' }); socket.disconnect(true); });
  socket.on('disconnect', () => { if (valid()) core.setConnected(cid, -1); });

  socket.on('code', (p, cb) => ack(cb, () => core.updateCode(cid, { language: p?.language, code: p?.code })));
  socket.on('run', (p, cb) => ack(cb, () => {
    const run = core.startRun(cid, { kind: 'run', language: p?.language, code: p?.code,
      customInput: typeof p?.customInput === 'string' ? p.customInput : undefined });
    return { runId: run.id };
  }));
  socket.on('submit', (p, cb) => ack(cb, () => ({ runId: core.startRun(cid, { kind: 'submit', language: p?.language, code: p?.code }).id })));
  socket.on('activity', () => core.touch(cid));
});

// ---------------------------------------------------------------- core events -> sockets
core.on('session:changed', () => {
  adminNs.emit('session', core.adminSessionView());
  const payload = { timer: core.timerView(), problem: core.session.status === 'lobby' ? null : core.publicProblem() };
  candNs.emit('session', payload);
});
core.on('session:reset', () => {
  candNs.emit('removed', { message: 'The admin started a new session. Ask for the new session code to join again.' });
  candNs.disconnectSockets(true);
  adminNs.emit('full', adminFull());
});
const pendingCandidate = new Set();
core.on('candidate:changed', (cid) => {
  // Coalesce bursts (typing, run progress) into one update per 250 ms per candidate.
  if (pendingCandidate.has(cid)) return;
  pendingCandidate.add(cid);
  setTimeout(() => {
    pendingCandidate.delete(cid);
    const c = core.session?.candidates[cid];
    if (c) adminNs.emit('candidate', core.candidateSummary(c));
  }, 250);
});
core.on('candidate:removed', (cid) => {
  adminNs.emit('candidate:removed', { candidateId: cid });
  candNs.to(`cand:${cid}`).emit('removed', { message: 'The admin removed you from this session.' });
  candNs.in(`cand:${cid}`).disconnectSockets(true);
});
core.on('code:changed', (cid) => adminNs.emit('code', core.adminCandidateCode(cid)));
core.on('run:changed', (rid) => {
  const run = core.session?.runs[rid];
  if (!run) return;
  adminNs.emit('run', core.adminRun(run));
  candNs.to(`cand:${run.candidateId}`).emit('run', core.sanitizeRunForCandidate(run));
  adminNs.emit('queue', judge.queueDepth());
});

setInterval(() => core.tick(), 1000).unref();
setInterval(() => { refreshSandbox(false).catch(() => {}); }, 30000).unref();

// ---------------------------------------------------------------- start
function shutdown() {
  console.log('\nSaving state and shutting down…');
  core.saveNow();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') console.error(`Port ${PORT} is already in use. Start with a different port, e.g. PORT=3001 npm start`);
  else console.error(err);
  process.exit(1);
});

server.listen(PORT, HOST, async () => {
  const lan = lanAddresses();
  const line = '─'.repeat(64);
  console.log(`\n${line}\n  LanCode Assess is running\n${line}`);
  if (hosting.PUBLIC_URL) {
    console.log(`  Admin:       ${hosting.PUBLIC_URL}admin`);
    console.log(`  Candidates:  ${hosting.PUBLIC_URL}`);
    if (hosting.inCodespaces) console.log('  (Codespaces: in the PORTS tab set port ' + PORT + ' to Public, or candidates will be asked to sign in to GitHub.)');
  } else if (lan.length) {
    console.log(`  Admin (on this computer):  http://localhost:${PORT}/admin`);
    console.log('  Candidates on the same Wi-Fi open:');
    for (const a of lan) console.log(`     ${a.url.padEnd(28)} (${a.iface}${a.virtual ? ', probably virtual — not Wi-Fi' : ''})`);
  } else {
    console.log(`  Admin (on this computer):  http://localhost:${PORT}/admin`);
    console.log('  No LAN address found — connect this computer to the Wi-Fi network.');
  }
  console.log(`  Session code: ${auth.formatCode(core.session.code)}   (status: ${core.session.status})`);
  if (!auth.hasPin()) {
    console.log(hosting.TRUST_PROXY
      ? '  No admin PIN yet: run "npm run set-pin" in a terminal here, then open the admin page.'
      : '  No admin PIN yet: open the admin page on THIS computer to set one.');
  }
  const sb = await refreshSandbox(true);
  console.log(`  Sandbox: ${sb.ready ? 'READY' : 'NOT READY'} — ${sb.message}`);
  if (!sb.ready) console.log('           Candidates can join and edit, but Run/Submit will show an error until this is fixed.');
  const mcpUrl = hosting.PUBLIC_URL || (lan.find((a) => !a.virtual) || lan[0])?.url || `http://localhost:${PORT}/`;
  console.log(mcpKey.hasKey()
    ? `  MCP (HTTP): ${mcpUrl}mcp   (key required)`
    : '  MCP (HTTP): disabled — run "npm run mcp-key" to enable it. Local stdio: npm run mcp');
  console.log(`${line}\n`);
});
