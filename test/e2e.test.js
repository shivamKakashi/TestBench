'use strict';
// End-to-end: real server process, real HTTP + Socket.IO clients.
const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { io } = require('socket.io-client');

const PORT = 39000 + Math.floor(Math.random() * 500);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'testbench-e2e-'));
let server;

const post = async (p, body, token) => {
  const r = await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};
const once = (sock, ev, ms = 5000) => new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error(`timeout waiting for ${ev}`)), ms);
  sock.once(ev, (d) => { clearTimeout(t); res(d); });
});
const waitFor = (sock, ev, pred, ms = 15000) => new Promise((res, rej) => {
  const t = setTimeout(() => { sock.off(ev, h); rej(new Error(`timeout waiting for ${ev}`)); }, ms);
  const h = (d) => { if (pred(d)) { clearTimeout(t); sock.off(ev, h); res(d); } };
  sock.on(ev, h);
});
const call = (sock, ev, p, ms = 5000) => sock.timeout(ms).emitWithAck(ev, p);
const connect = (ns, token) => new Promise((res, rej) => {
  const s = io(BASE + ns, { auth: { token }, transports: ['websocket'], reconnection: false });
  // The server sends 'full' / 'state' right after connecting; listen before that can arrive.
  s.first = { full: new Promise((r) => s.once('full', r)), state: new Promise((r) => s.once('state', r)) };
  s.once('connect', () => res(s));
  s.once('connect_error', (e) => { s.close(); rej(e); });
});

test.before(async () => {
  server = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'index.js')], {
    env: { ...process.env, PORT: String(PORT), DATA_DIR, ADMIN_PIN: '2468', WORK_DIR: path.join(DATA_DIR, 'work') },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  await new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error(`server did not start:\n${out}`)), 20000);
    const on = (d) => { out += d; if (out.includes('Sandbox:')) { clearTimeout(t); res(); } };
    server.stdout.on('data', on); server.stderr.on('data', on);
  });
});
test.after(() => server.kill());

test('full admin + candidate flow over sockets', async () => {
  // --- admin auth
  assert.strictEqual((await post('/api/admin/login', { pin: '0000' })).status, 401);
  const { body: { token: adminToken } } = await post('/api/admin/login', { pin: '2468' });
  assert.ok(adminToken);
  await assert.rejects(connect('/admin', 'bogus'), /unauthorized/);
  assert.strictEqual((await post('/api/admin/setup-pin', { pin: '9999' })).status, 409, 'PIN cannot be re-set without login');

  const admin = await connect('/admin', adminToken);
  const full = await admin.first.full;
  const code = full.session.code;
  assert.match(full.session.codeFormatted, /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

  // --- configure problem + tests
  assert.ok((await call(admin, 'problem:update', { problem: { title: 'Echo', description: 'echo', timeLimitMs: 1500 } })).ok);
  const t = await call(admin, 'tests:update', { tests: [
    { input: '1', expected: '1', hidden: false },
    { input: 'TOPSECRET_IN', expected: 'TOPSECRET_OUT', hidden: true },
  ] });
  assert.ok(t.ok && t.changed);

  // --- candidates join (formatted, lowercase code accepted)
  const j1 = await post('/api/join', { code: full.session.codeFormatted.toLowerCase(), name: 'Alice' });
  assert.strictEqual(j1.status, 200, JSON.stringify(j1.body));
  const j2 = await post('/api/join', { code, name: 'Bob' });
  assert.strictEqual((await post('/api/join', { code: 'ACEF-GHJK-MNPR', name: 'Eve' })).status, 400);
  assert.strictEqual((await post('/api/join', { code, name: 'alice' })).status, 400, 'duplicate name rejected');

  const alice = await connect('/candidate', j1.body.token);
  const aState = await alice.first.state;
  assert.strictEqual(aState.problem, null, 'problem hidden in lobby');
  const bob = await connect('/candidate', j2.body.token);
  await bob.first.state;
  const before = await call(alice, 'code', { language: 'python', code: 'x' });
  assert.strictEqual(before.ok, false, 'no edits before start');

  // --- start; problem revealed without hidden data
  const sessEvt = once(alice, 'session');
  assert.ok((await call(admin, 'session:start', { durationMin: 30 })).ok);
  const sess = await sessEvt;
  assert.strictEqual(sess.timer.status, 'live');
  assert.ok(sess.timer.endsAt > Date.now());
  assert.strictEqual(sess.problem.title, 'Echo');
  assert.strictEqual(sess.problem.hiddenCount, 1);
  assert.ok(!JSON.stringify(sess).includes('TOPSECRET'));

  // --- live code streaming to admin
  const codeEvt = waitFor(admin, 'code', (c) => c.code.includes('alice-private'));
  const bobSees = [];
  bob.onAny((ev, d) => bobSees.push(JSON.stringify(d)));
  assert.ok((await call(alice, 'code', { language: 'cpp', code: '// alice-private\nint main(){}' })).ok);
  const ce = await codeEvt;
  assert.strictEqual(ce.language, 'cpp');

  // --- the admin has no way to write candidate code
  await assert.rejects(call(admin, 'code', { language: 'cpp', code: 'HACKED' }, 1000), /timed out|timeout/i);
  const runs = await call(admin, 'candidate:runs', { candidateId: ce.candidateId });
  assert.ok(runs.ok);

  // --- run: either real sandbox result, or a clear "sandbox unavailable" error. Never unsandboxed.
  const runEvt = waitFor(alice, 'run', (r) => ['done', 'compile_error', 'system_error'].includes(r.status), 120000);
  const r = await call(alice, 'submit', { language: 'cpp', code: '// alice-private\nint main(){}' });
  assert.ok(r.ok, JSON.stringify(r));
  const finished = await runEvt;
  if (finished.status === 'system_error') assert.match(finished.error, /unavailable|sandbox/i);
  assert.ok(!JSON.stringify(finished).includes('TOPSECRET'), 'candidate never receives hidden test data');

  // --- Bob never saw Alice's code or runs
  await new Promise((res) => setTimeout(res, 300));
  assert.ok(!bobSees.some((s) => s.includes('alice-private')), 'Bob must not receive Alice\'s code');
  assert.ok(!bobSees.some((s) => s.includes(finished.id)), 'Bob must not receive Alice\'s runs');

  // --- end session: edits and submissions blocked
  const endEvt = waitFor(alice, 'session', (s) => s.timer.status === 'ended');
  assert.ok((await call(admin, 'session:end', {})).ok);
  const ended = await endEvt;
  assert.strictEqual(ended.timer.endReason, 'admin');
  assert.strictEqual((await call(alice, 'code', { language: 'cpp', code: 'late' })).ok, false);
  assert.strictEqual((await call(alice, 'submit', { language: 'cpp', code: 'late' })).ok, false);

  // --- CSV export requires admin auth
  assert.strictEqual((await fetch(`${BASE}/api/admin/results.csv`)).status, 401);
  const csv = await (await fetch(`${BASE}/api/admin/results.csv`, { headers: { Authorization: `Bearer ${adminToken}` } })).text();
  assert.match(csv, /Alice/);

  // --- new session signs candidates out
  const removed = once(alice, 'removed');
  assert.ok((await call(admin, 'session:create', { keepProblem: true })).ok);
  await removed;
  await assert.rejects(connect('/candidate', j1.body.token), /unknown_candidate/);

  alice.close(); bob.close(); admin.close();
});

test('function mode + question library', async () => {
  const { body: { token: adminToken } } = await post('/api/admin/login', { pin: '2468' });
  const admin = await connect('/admin', adminToken);
  const full = await admin.first.full;
  const sig = { functionName: 'twoSum', returnType: 'int[]', params: [{ name: 'nums', type: 'int[]' }, { name: 'target', type: 'int' }] };
  const tests = [
    { input: '4\n2 7 11 15\n9\n', expected: '0 1\n', hidden: false },
    { input: '3\n3 2 4\n6\n', expected: '1 2\n', hidden: true },
  ];

  // invalid signature / tests are rejected and nothing is applied
  assert.strictEqual((await call(admin, 'problem:save', { problem: { title: 'X', signature: { ...sig, functionName: 'class' } }, tests })).ok, false);
  const bad = await call(admin, 'problem:save', { problem: { title: 'X', signature: sig }, tests: [{ input: '2\n1\n3\n', expected: '0 1', hidden: false }] });
  assert.strictEqual(bad.ok, false);
  assert.match(bad.error, /Test 1 input/);

  // save two different questions: both stay in the library
  const s1 = await call(admin, 'problem:save', { problem: { title: 'Two Sum', signature: sig }, tests, libraryId: null });
  assert.ok(s1.ok && s1.libraryId, JSON.stringify(s1));
  const s2 = await call(admin, 'problem:save', { problem: { title: 'Echo again', signature: null }, tests: [{ input: '1\n', expected: '1\n', hidden: false }], libraryId: null });
  assert.ok(s2.ok && s2.libraryId !== s1.libraryId);
  let lib = (await call(admin, 'library:list', {})).questions;
  assert.ok(lib.some((q) => q.id === s1.libraryId && q.mode === 'function'));
  assert.ok(lib.some((q) => q.id === s2.libraryId && q.mode === 'stdin'));
  const got = await call(admin, 'library:get', { id: s1.libraryId });
  assert.deepStrictEqual(got.question.problem.signature, sig);

  // load Two Sum back into the session
  assert.ok((await call(admin, 'problem:save', { problem: got.question.problem, tests: got.question.tests, libraryId: s1.libraryId })).ok);
  lib = (await call(admin, 'library:list', {})).questions;
  assert.strictEqual(lib.filter((q) => q.title === 'Two Sum').length, 1, 'saving a loaded question updates it, no duplicate');

  // candidate gets starter functions, never the driver or hidden data
  const j = await post('/api/join', { code: full.session.code, name: 'Cara' });
  const cara = await connect('/candidate', j.body.token);
  await cara.first.state;
  const live = once(cara, 'session');
  assert.ok((await call(admin, 'session:start', {})).ok);
  const p = (await live).problem;
  assert.deepStrictEqual(p.signature, sig);
  assert.match(p.templates.python, /def twoSum\(nums: list\[int\], target: int\) -> list\[int\]:/);
  assert.match(p.templates.java, /public int\[\] twoSum\(int\[\] nums, int target\)/);
  assert.match(p.templates.c, /int\* twoSum\(int\* nums, int nums_count, int target, int\* result_count\)/);
  assert.ok(!JSON.stringify(p).includes('lcdrv'), 'driver code is not sent to candidates');
  assert.ok(!JSON.stringify(p).includes('3 2 4'), 'hidden test not sent');

  // custom input must match the parameters
  const bc = await call(cara, 'run', { language: 'python', code: 'def twoSum(n, t): return []', customInput: 'hello' });
  assert.strictEqual(bc.ok, false);
  assert.match(bc.error, /custom input/i);

  // a correct function passes every test (or the sandbox is clearly unavailable)
  const done = waitFor(cara, 'run', (r) => ['done', 'compile_error', 'system_error'].includes(r.status), 120000);
  const sol = 'def twoSum(nums, target):\n    seen = {}\n    for i, v in enumerate(nums):\n        if target - v in seen:\n            return [seen[target - v], i]\n        seen[v] = i\n';
  assert.ok((await call(cara, 'submit', { language: 'python', code: sol })).ok);
  const fin = await done;
  if (fin.status === 'system_error') assert.match(fin.error, /unavailable|sandbox/i);
  else assert.deepStrictEqual(fin.results.map((x) => x.verdict), ['passed', 'passed'], JSON.stringify(fin));

  // deleting from the library
  assert.ok((await call(admin, 'library:delete', { id: s2.libraryId })).ok);
  assert.ok(!(await call(admin, 'library:list', {})).questions.some((q) => q.id === s2.libraryId));
  cara.close(); admin.close();
});
