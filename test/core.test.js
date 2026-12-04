'use strict';
// Unit tests for session rules, test-set snapshots and candidate data sanitization.
// The judge is replaced with a controllable fake, so no sandbox is needed.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'testbench-test-'));
process.env.WORK_DIR = path.join(process.env.DATA_DIR, 'work');

const judge = require('../server/judge');
const auth = require('../server/auth');

let release;
let calls = [];
judge.executeRun = async ({ tests, onProgress }) => {
  calls.push(tests);
  onProgress({ status: 'running', compile: { ok: true, output: '' }, results: [] });
  await new Promise((r) => { release = r; });
  return {
    status: 'done', compile: { ok: true, output: '' },
    results: tests.map((t) => ({ testId: t.id, hidden: t.hidden, verdict: t.input.includes('fail') ? 'wrong_answer' : 'passed',
      message: '', timeMs: 5, exitCode: 0, stdout: `out:${t.input}`, stderr: '' })),
  };
};
const { Core } = require('../server/core');
const tick = () => new Promise((r) => setImmediate(r));

test('session codes are 12 unambiguous characters and format as XXXX-XXXX-XXXX', () => {
  for (let i = 0; i < 200; i++) {
    const c = auth.newSessionCode();
    assert.match(c, /^[ACEFGHJKMNPRTWXY346789]{12}$/);
    assert.doesNotMatch(c, /[O0I1LSZ2BDQUV5]/);
    assert.match(auth.formatCode(c), /^.{4}-.{4}-.{4}$/);
    assert.strictEqual(auth.normalizeCode(auth.formatCode(c).toLowerCase()), c);
  }
  assert.strictEqual(auth.normalizeCode('OOOO-0000-1111'), null);
});

test('PIN hashing round-trips', () => {
  auth.setPin('4821');
  assert.ok(auth.verifyPin('4821'));
  assert.ok(!auth.verifyPin('4822'));
  assert.ok(auth.validatePin('12'));
});

test('lobby hides the problem; candidates only see their own data', () => {
  const core = new Core();
  core.createSession({ keepProblem: false });
  core.updateProblem({ title: 'P' });
  core.updateTests([{ input: 'a', expected: 'A', hidden: false }, { input: 'secret-in', expected: 'secret-out', hidden: true }]);
  const a = core.joinCandidate({ code: core.session.code, name: 'Ann' });
  const b = core.joinCandidate({ code: auth.formatCode(core.session.code).toLowerCase(), name: 'Bob' });
  assert.strictEqual(core.candidateView(a.id).problem, null, 'problem hidden before start');
  assert.throws(() => core.updateCode(a.id, { language: 'python', code: 'x' }), /not started/);
  core.startSession({});
  core.updateCode(a.id, { language: 'python', code: 'print("ann secret")' });
  const vb = JSON.stringify(core.candidateView(b.id));
  assert.ok(!vb.includes('ann secret'), "Bob's view must not contain Ann's code");
  assert.ok(!vb.includes('secret-in') && !vb.includes('secret-out'), 'hidden tests not exposed in problem');
  assert.strictEqual(core.candidateView(b.id).problem.hiddenCount, 1);
  assert.throws(() => core.joinCandidate({ code: core.session.code, name: 'ann' }), /already taken/);
  assert.strictEqual(core.joinCandidate({ code: core.session.code, name: 'ANN', rejoinKey: a.rejoinKey.toLowerCase() }).id, a.id);
  assert.throws(() => core.joinCandidate({ code: 'ACEF-GHJK-MNPR', name: 'Zed' }), /not valid/);
});

test('runs use the test snapshot from when they began; edits apply to later runs only', async () => {
  const core = new Core();
  core.createSession({ keepProblem: false });
  core.updateProblem({ title: 'P' });
  core.updateTests([
    { input: 'p1', expected: 'x', hidden: false },
    { input: 'h1-secret', expected: 'hidden-expected', hidden: true },
  ]);
  const v1 = core.session.testsVersion;
  core.startSession({});
  const c = core.joinCandidate({ code: core.session.code, name: 'Cat' });
  calls = [];

  const sub = core.startRun(c.id, { kind: 'submit', language: 'python', code: 'print(1)' });
  assert.throws(() => core.startRun(c.id, { kind: 'run', language: 'python', code: 'x' }), /still in progress/);

  // Admin edits tests while the submission is in flight.
  const cur = core.currentTests();
  core.updateTests([...cur, { input: 'new-fail', expected: 'y', hidden: true }]);
  assert.strictEqual(core.session.testsVersion, v1 + 1);
  release(); await tick(); await tick();

  const done = core.session.runs[sub.id];
  assert.strictEqual(done.testsVersion, v1);
  assert.strictEqual(done.summary.total, 2, 'in-flight submission keeps the old 2-test snapshot');
  assert.strictEqual(done.summary.passed, 2);

  // Candidate view: hidden test has verdict only.
  const sv = core.sanitizeRunForCandidate(done);
  const hiddenRes = sv.results.find((r) => r.hidden);
  assert.deepStrictEqual(Object.keys(hiddenRes).sort(), ['hidden', 'label', 'timeMs', 'verdict']);
  assert.ok(!JSON.stringify(sv).includes('h1-secret') && !JSON.stringify(sv).includes('hidden-expected'));
  // Admin view: full data, from the run's own snapshot.
  const av = core.adminRun(done);
  assert.ok(JSON.stringify(av).includes('hidden-expected'));

  // A later submission uses the new version, and the old result is unchanged.
  const sub2 = core.startRun(c.id, { kind: 'submit', language: 'python', code: 'print(2)' });
  assert.strictEqual(calls[1].length, 3);
  release(); await tick(); await tick();
  assert.strictEqual(core.session.runs[sub2.id].summary.total, 3);
  assert.strictEqual(core.session.runs[sub2.id].summary.passed, 2);
  assert.strictEqual(core.session.runs[sub.id].summary.passed, 2);
  assert.strictEqual(core.candidateSummary(core.session.candidates[c.id]).bestSubmission.id, sub.id);

  // "Run" only uses public samples.
  core.startRun(c.id, { kind: 'run', language: 'python', code: 'x' });
  assert.deepStrictEqual(calls[2].map((t) => t.hidden), [false]);
  release(); await tick();
});

test('ending the session (admin or timer) locks edits and runs', async () => {
  const core = new Core();
  core.createSession({ keepProblem: false });
  core.updateProblem({ title: 'P' });
  core.updateTests([{ input: 'a', expected: 'b', hidden: false }]);
  core.startSession({ durationMin: 1 });
  const c = core.joinCandidate({ code: core.session.code, name: 'Dee' });
  core.session.endsAt = Date.now() - 1;
  core.tick();
  assert.strictEqual(core.session.status, 'ended');
  assert.strictEqual(core.session.endReason, 'timer');
  assert.throws(() => core.updateCode(c.id, { language: 'c', code: 'x' }), /ended/);
  assert.throws(() => core.startRun(c.id, { kind: 'submit', language: 'c', code: 'x' }), /ended/);
  assert.throws(() => core.joinCandidate({ code: core.session.code, name: 'New' }), /ended/);
});

test('output comparison ignores trailing whitespace and CRLF only', () => {
  assert.ok(judge.outputsMatch('5 \r\n6\r\n\r\n', '5\n6'));
  assert.ok(!judge.outputsMatch('5 6', '5  6'));
  assert.ok(!judge.outputsMatch(' 5', '5'));
});

test('verdict classification', () => {
  const T = { expected: '1' };
  const c = (r) => judge.classify({ ok: true, stdout: '', stderr: '', hostTimedOut: false, outputExceeded: false, ...r }, T, 1000, 256).verdict;
  assert.strictEqual(c({ exitCode: 0, elapsedMs: 10, stdout: '1\n' }), 'passed');
  assert.strictEqual(c({ exitCode: 0, elapsedMs: 10, stdout: '2' }), 'wrong_answer');
  assert.strictEqual(c({ exitCode: 137, elapsedMs: 1003 }), 'time_limit');
  assert.strictEqual(c({ exitCode: 137, elapsedMs: 40 }), 'memory_limit');
  assert.strictEqual(c({ exitCode: 1, elapsedMs: 40, stderr: 'java.lang.OutOfMemoryError' }), 'memory_limit');
  assert.strictEqual(c({ exitCode: 139, elapsedMs: 40 }), 'runtime_error');
  assert.strictEqual(c({ exitCode: null, hostTimedOut: true }), 'time_limit');
  assert.strictEqual(c({ outputExceeded: true }), 'output_limit');
  assert.strictEqual(judge.classify({ ok: false, systemError: 'x' }, T, 1000, 256).verdict, 'system_error');
});
