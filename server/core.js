'use strict';
// Domain state + rules for one assessment session. Transport-agnostic: index.js wires the
// emitted events to Socket.IO rooms. All authorization decisions about *what* data a viewer
// may see are made here (adminView vs candidateView / sanitizeRunForCandidate).

const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { EventEmitter } = require('events');
const { DATA_DIR, writeJsonAtomic, readJson } = require('./persist');
const { newSessionCode, formatCode, normalizeCode, normalizeShortKey, randomCode } = require('./auth');
const { LANGUAGES, LANGUAGE_IDS } = require('./languages');
const judge = require('./judge');
const library = require('./library');
const Sig = require('../shared/signature.mjs');

const STATE_FILE = path.join(DATA_DIR, 'state.json');
const ARCHIVE_DIR = path.join(DATA_DIR, 'archive');
const MAX_CANDIDATES = Math.max(1, Number(process.env.MAX_CANDIDATES) || 10);
const MAX_CODE_CHARS = 100 * 1024;
const MAX_TESTS = 100;
const MAX_TEST_CHARS = 2 * 1024 * 1024;
const MAX_RUNS_PER_CANDIDATE = 300; // oldest non-submission runs are pruned beyond this

const DEFAULT_LIMITS = { timeLimitMs: 2000, memoryLimitMb: 256 };
const ACTIVE_RUN_STATES = new Set(['queued', 'compiling', 'running']);

const id = (p) => `${p}_${crypto.randomBytes(6).toString('hex')}`;
const now = () => Date.now();
const str = (v, max) => String(v ?? '').slice(0, max);
const clampInt = (v, lo, hi, dflt) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
};

class AppError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

function emptyProblem() {
  return {
    title: '', description: '', inputFormat: '', outputFormat: '', constraints: '', examples: '',
    ...DEFAULT_LIMITS, signature: null,
  };
}

function sampleProblem() {
  return {
    title: 'Sum of Two Numbers',
    description: 'Read two integers and print their sum.',
    inputFormat: 'A single line containing two integers a and b separated by a space.',
    outputFormat: 'Print a single integer: a + b.',
    constraints: '-10^9 ≤ a, b ≤ 10^9',
    examples: 'Input:\n2 3\n\nOutput:\n5',
    ...DEFAULT_LIMITS, signature: null,
  };
}
function sampleTests() {
  return [
    { id: id('t'), input: '2 3\n', expected: '5\n', hidden: false },
    { id: id('t'), input: '-4 10\n', expected: '6\n', hidden: false },
    { id: id('t'), input: '1000000000 1000000000\n', expected: '2000000000\n', hidden: true },
    { id: id('t'), input: '0 0\n', expected: '0\n', hidden: true },
    { id: id('t'), input: '-1000000000 -7\n', expected: '-1000000007\n', hidden: true },
  ];
}

class Core extends EventEmitter {
  constructor() {
    super();
    this.session = null;
    this.connections = new Map(); // candidateId -> live socket count (not persisted)
    this.saveTimer = null;
    this.load();
  }

  // ---------------------------------------------------------------- persistence
  load() {
    const data = readJson(STATE_FILE, null);
    if (data && data.session) {
      this.session = data.session;
      // Runs interrupted by a server restart can never finish; mark them as such.
      for (const run of Object.values(this.session.runs)) {
        if (ACTIVE_RUN_STATES.has(run.status)) {
          run.status = 'system_error';
          run.error = 'The server restarted while this run was in progress. Please run again.';
          run.finishedAt = now();
        }
      }
    }
  }
  scheduleSave() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => { this.saveTimer = null; this.saveNow(); }, 500);
  }
  saveNow() {
    if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveTimer = null; }
    try { writeJsonAtomic(STATE_FILE, { savedAt: now(), session: this.session }); }
    catch (err) { console.error('Failed to save state:', err.message); }
  }

  requireSession() {
    if (!this.session) throw new AppError('no_session', 'No assessment has been created yet.');
    return this.session;
  }

  // ---------------------------------------------------------------- session lifecycle
  createSession({ keepProblem = true } = {}) {
    const prev = this.session;
    if (prev && prev.status === 'live') throw new AppError('session_live', 'End the current session before creating a new one.');
    if (prev) this.archive(prev);
    const problem = keepProblem && prev ? { ...prev.problem } : (prev ? emptyProblem() : sampleProblem());
    const tests = keepProblem && prev ? prev.testSets[prev.testsVersion].map((t) => ({ ...t, id: id('t') })) : (prev ? [] : sampleTests());
    this.session = {
      id: id('s'),
      code: newSessionCode(),
      status: 'lobby', // lobby -> live -> ended
      createdAt: now(),
      startedAt: null,
      endedAt: null,
      endReason: null,
      durationMin: null, // optional timer
      endsAt: null,
      problem,
      testsVersion: 1,
      testSets: { 1: tests },
      testsUpdatedAt: now(),
      candidates: {},
      runs: {},
    };
    this.connections.clear();
    this.saveNow();
    this.emit('session:reset');
    return this.session;
  }

  archive(session) {
    try {
      const stamp = new Date(session.createdAt).toISOString().replace(/[:.]/g, '-');
      writeJsonAtomic(path.join(ARCHIVE_DIR, `session-${stamp}-${session.code}.json`), session);
    } catch (err) { console.error('Failed to archive session:', err.message); }
  }

  startSession({ durationMin } = {}) {
    const s = this.requireSession();
    if (s.status === 'live') throw new AppError('already_live', 'Session is already live.');
    if (s.status === 'ended') throw new AppError('ended', 'This session has ended. Create a new session to run another assessment.');
    if (!s.problem.title.trim()) throw new AppError('no_title', 'Give the problem a title before starting.');
    if (this.currentTests().length === 0) throw new AppError('no_tests', 'Add at least one test case before starting.');
    s.status = 'live';
    s.startedAt = now();
    if (durationMin !== undefined) s.durationMin = durationMin ? clampInt(durationMin, 1, 24 * 60, null) : null;
    s.endsAt = s.durationMin ? s.startedAt + s.durationMin * 60000 : null;
    this.changed();
  }

  endSession(reason = 'admin') {
    const s = this.requireSession();
    if (s.status === 'ended') return;
    s.status = 'ended';
    s.endedAt = now();
    s.endReason = reason; // 'admin' | 'timer'
    if (s.endsAt && s.endsAt > s.endedAt) s.endsAt = s.endedAt;
    this.changed();
  }

  /** Set/clear the timer. Before start: duration. While live: minutes remaining from now. */
  setTimer({ minutes }) {
    const s = this.requireSession();
    if (s.status === 'ended') throw new AppError('ended', 'Session has ended.');
    const m = minutes ? clampInt(minutes, 1, 24 * 60, null) : null;
    if (s.status === 'lobby') {
      s.durationMin = m;
    } else {
      s.endsAt = m ? now() + m * 60000 : null;
      s.durationMin = m ? Math.round((s.endsAt - s.startedAt) / 60000) : null;
    }
    this.changed();
  }
  addTime({ minutes }) {
    const s = this.requireSession();
    if (s.status !== 'live' || !s.endsAt) throw new AppError('no_timer', 'There is no running timer to extend.');
    s.endsAt += clampInt(minutes, -600, 600, 0) * 60000;
    if (s.endsAt < now()) s.endsAt = now();
    s.durationMin = Math.round((s.endsAt - s.startedAt) / 60000);
    this.changed();
  }

  /** Called every second by the server. */
  tick() {
    const s = this.session;
    if (s && s.status === 'live' && s.endsAt && now() >= s.endsAt) this.endSession('timer');
  }

  changed() {
    this.scheduleSave();
    this.emit('session:changed');
  }

  // ---------------------------------------------------------------- problem & tests
  currentTests() {
    const s = this.requireSession();
    return s.testSets[s.testsVersion] || [];
  }

  /** Validate a signature from the admin; AppError on problems. */
  static checkSignature(raw) {
    try { return Sig.normalizeSignature(raw); } catch (err) { throw new AppError('bad_signature', err.message); }
  }

  /** In function mode every test must match the parameter / return formats. */
  static checkTestsForSignature(sig, tests) {
    if (!sig) return;
    tests.forEach((t, i) => {
      const label = `Test ${i + 1}${t.hidden ? ' (hidden)' : ''}`;
      try { Sig.parseInput(sig, t.input); } catch (err) { throw new AppError('bad_test', `${label} input: ${err.message}`); }
      try { Sig.parseOutput(sig, t.expected); } catch (err) { throw new AppError('bad_test', `${label}: ${err.message}`); }
    });
  }

  /**
   * Save problem + tests together (validated first, so nothing is half-applied) and keep a
   * copy in the question library. libraryId null => stored as a new library question.
   */
  saveQuestion({ problem, tests, libraryId }) {
    const s = this.requireSession();
    if (!problem || typeof problem !== 'object') throw new AppError('bad_problem', 'Invalid problem.');
    if (!str(problem.title, 200).trim()) throw new AppError('no_title', 'Give the problem a title.');
    const sig = problem.signature !== undefined ? Core.checkSignature(problem.signature) : (s.problem.signature || null);
    if (!Array.isArray(tests)) throw new AppError('bad_tests', 'Invalid test list.');
    Core.checkTestsForSignature(sig, tests.map((t) => ({ input: String(t.input ?? ''), expected: String(t.expected ?? ''), hidden: !!t.hidden })));
    this.updateProblem({ ...problem, signature: sig });
    const r = this.updateTests(tests);
    let qid = null;
    try {
      qid = library.upsert({ id: libraryId || null, problem: s.problem, tests: this.currentTests() });
      s.problem.libraryId = qid;
      this.changed();
    } catch (err) { console.error('Could not save to the question library:', err.message); }
    return { ...r, libraryId: qid };
  }

  updateProblem(input) {
    const s = this.requireSession();
    const p = s.problem;
    if (input.signature !== undefined) p.signature = Core.checkSignature(input.signature);
    p.title = str(input.title ?? p.title, 200).trim();
    for (const k of ['description', 'inputFormat', 'outputFormat', 'constraints', 'examples']) {
      if (input[k] !== undefined) p[k] = str(input[k], 50000);
    }
    p.timeLimitMs = clampInt(input.timeLimitMs ?? p.timeLimitMs, 100, 20000, DEFAULT_LIMITS.timeLimitMs);
    p.memoryLimitMb = clampInt(input.memoryLimitMb ?? p.memoryLimitMb, 32, 2048, DEFAULT_LIMITS.memoryLimitMb);
    this.changed();
  }

  /**
   * Replace the whole test set. Creates a NEW immutable version; runs already started keep
   * referencing the version they were created with, so completed results never change.
   */
  updateTests(list) {
    const s = this.requireSession();
    if (!Array.isArray(list)) throw new AppError('bad_tests', 'Invalid test list.');
    if (list.length > MAX_TESTS) throw new AppError('too_many_tests', `At most ${MAX_TESTS} test cases.`);
    const next = list.map((t) => {
      const input = String(t.input ?? '');
      const expected = String(t.expected ?? '');
      if (input.length + expected.length > MAX_TEST_CHARS) throw new AppError('test_too_big', 'A test case is larger than 2 MB.');
      return { id: typeof t.id === 'string' && /^t_[a-f0-9]{12}$/.test(t.id) ? t.id : id('t'), input, expected, hidden: !!t.hidden };
    });
    Core.checkTestsForSignature(s.problem.signature, next);
    const ids = new Set();
    for (const t of next) { if (ids.has(t.id)) t.id = id('t'); ids.add(t.id); }
    const cur = this.currentTests();
    const same = cur.length === next.length && cur.every((t, i) =>
      t.id === next[i].id && t.input === next[i].input && t.expected === next[i].expected && t.hidden === next[i].hidden);
    if (same) return { changed: false, version: s.testsVersion };
    s.testsVersion += 1;
    s.testSets[s.testsVersion] = next;
    s.testsUpdatedAt = now();
    this.pruneTestSets();
    this.changed();
    return { changed: true, version: s.testsVersion };
  }

  /** Drop old test-set versions no run refers to (keeps state.json small). */
  pruneTestSets() {
    const s = this.session;
    const used = new Set([String(s.testsVersion)]);
    for (const r of Object.values(s.runs)) used.add(String(r.testsVersion));
    for (const v of Object.keys(s.testSets)) if (!used.has(v)) delete s.testSets[v];
  }

  // ---------------------------------------------------------------- candidates
  joinCandidate({ code, name, rejoinKey }) {
    const s = this.session;
    const c = normalizeCode(code);
    if (!s || !c || c !== s.code) throw new AppError('bad_code', 'That session code is not valid. Check it with the admin and try again.');
    name = str(name, 40).replace(/\s+/g, ' ').trim();
    if (!name) throw new AppError('bad_name', 'Please enter your name.');
    const existing = Object.values(s.candidates).find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      if (rejoinKey && normalizeShortKey(rejoinKey) === existing.rejoinKey) return existing;
      throw new AppError('name_taken', rejoinKey
        ? 'That rejoin key does not match this name.'
        : 'That name is already taken. If it is you on a new device, enter your rejoin key (shown in your header), or choose another name.');
    }
    if (s.status === 'ended') throw new AppError('ended', 'This session has already ended.');
    if (Object.keys(s.candidates).length >= MAX_CANDIDATES) throw new AppError('full', `This session is full (${MAX_CANDIDATES} candidates).`);
    const cand = {
      id: id('c'),
      token: crypto.randomBytes(32).toString('hex'),
      rejoinKey: randomCode(6),
      name,
      joinedAt: now(),
      lastActivity: now(),
      language: 'python',
      code: {}, // language -> source
      codeUpdatedAt: null,
    };
    s.candidates[cand.id] = cand;
    this.scheduleSave();
    this.emit('candidate:changed', cand.id);
    return cand;
  }

  candidateByToken(token) {
    if (!this.session || typeof token !== 'string') return null;
    return Object.values(this.session.candidates).find((c) => c.token === token) || null;
  }

  removeCandidate(cid) {
    const s = this.requireSession();
    if (!s.candidates[cid]) throw new AppError('not_found', 'Candidate not found.');
    delete s.candidates[cid];
    for (const [rid, r] of Object.entries(s.runs)) if (r.candidateId === cid) delete s.runs[rid];
    this.connections.delete(cid);
    this.pruneTestSets();
    this.scheduleSave();
    this.emit('candidate:removed', cid);
  }

  setConnected(cid, delta) {
    const n = Math.max(0, (this.connections.get(cid) || 0) + delta);
    this.connections.set(cid, n);
    const c = this.session?.candidates[cid];
    if (c) { c.lastActivity = now(); this.emit('candidate:changed', cid); }
  }

  /** Only the candidate's own authenticated socket reaches this; the admin has no code-writing path. */
  updateCode(cid, { language, code }) {
    const s = this.requireSession();
    const c = s.candidates[cid];
    if (!c) throw new AppError('not_found', 'Candidate not found.');
    if (s.status !== 'live') throw new AppError(s.status === 'ended' ? 'ended' : 'not_started',
      s.status === 'ended' ? 'The session has ended; edits are no longer saved.' : 'The session has not started yet.');
    if (!LANGUAGES[language]) throw new AppError('bad_language', 'Unsupported language.');
    if (typeof code !== 'string') throw new AppError('bad_code', 'Invalid code.');
    if (code.length > MAX_CODE_CHARS) throw new AppError('too_big', 'Code is larger than 100 KB.');
    const langChanged = c.language !== language;
    const codeChanged = c.code[language] !== code;
    c.language = language;
    c.code[language] = code;
    c.lastActivity = now();
    c.codeUpdatedAt = now();
    this.scheduleSave();
    if (codeChanged || langChanged) this.emit('code:changed', cid);
    this.emit('candidate:changed', cid);
    return { savedAt: c.codeUpdatedAt };
  }

  touch(cid) {
    const c = this.session?.candidates[cid];
    if (c) c.lastActivity = now();
  }

  // ---------------------------------------------------------------- runs
  /**
   * kind: 'run' (public samples, or custom stdin) | 'submit' (public + hidden).
   * The test snapshot is fixed right here, when the request is accepted.
   */
  startRun(cid, { kind, language, code, customInput }) {
    const s = this.requireSession();
    const c = s.candidates[cid];
    if (!c) throw new AppError('not_found', 'Candidate not found.');
    if (s.status !== 'live') throw new AppError('not_live', s.status === 'ended'
      ? 'The session has ended. Running and submitting are disabled.' : 'The session has not started yet.');
    if (!['run', 'submit'].includes(kind)) throw new AppError('bad_kind', 'Invalid run type.');
    // Save the code being run first so the admin sees exactly what was executed.
    this.updateCode(cid, { language, code });
    const busy = Object.values(s.runs).find((r) => r.candidateId === cid && ACTIVE_RUN_STATES.has(r.status));
    if (busy) throw new AppError('busy', 'Your previous run is still in progress. Wait for it to finish.');

    const version = s.testsVersion;
    const all = s.testSets[version];
    let tests;
    let custom = false;
    if (kind === 'submit') {
      tests = [...all.filter((t) => !t.hidden), ...all.filter((t) => t.hidden)];
    } else if (typeof customInput === 'string') {
      if (customInput.length > 1024 * 1024) throw new AppError('too_big', 'Custom input is larger than 1 MB.');
      if (s.problem.signature) {
        try { Sig.parseInput(s.problem.signature, customInput); } catch (err) {
          throw new AppError('bad_input', `Your custom input doesn't match the function's parameters. ${err.message}`);
        }
      }
      custom = true;
      tests = [{ id: 'custom', input: customInput, expected: null, hidden: false, custom: true }];
    } else {
      tests = all.filter((t) => !t.hidden);
    }
    const run = {
      id: id('r'),
      candidateId: cid,
      kind,
      custom,
      customInput: custom ? customInput : undefined,
      language,
      code,
      testsVersion: version,
      testIds: tests.map((t) => t.id),
      status: 'queued',
      createdAt: now(),
      finishedAt: null,
      compile: null,
      results: [],
      error: null,
      timeLimitMs: s.problem.timeLimitMs,
      memoryLimitMb: s.problem.memoryLimitMb,
      signature: s.problem.signature || null, // snapshot: later signature edits don't affect this run
    };
    s.runs[run.id] = run;
    this.pruneRuns(cid);
    this.scheduleSave();
    this.emit('run:changed', run.id);
    this.emit('candidate:changed', cid);

    const sessionId = s.id;
    // Function mode: append the hidden driver (server side only; candidates never see it).
    const source = run.signature ? Sig.buildSource(run.signature, language, code) : code;
    judge.executeRun({
      language, code: source, tests,
      timeLimitMs: run.timeLimitMs, memoryLimitMb: run.memoryLimitMb,
      onProgress: (p) => {
        if (this.session?.id !== sessionId || !this.session.runs[run.id]) return;
        run.status = p.status;
        if (p.compile) run.compile = p.compile;
        if (p.results) run.results = p.results.slice();
        this.emit('run:changed', run.id);
        this.emit('candidate:changed', cid);
      },
    }).then((res) => {
      if (this.session?.id !== sessionId || !this.session.runs[run.id]) return;
      run.status = res.status;
      run.compile = res.compile || run.compile;
      run.results = res.results || [];
      run.error = res.error || null;
      run.finishedAt = now();
      run.summary = summarize(run, tests);
      this.scheduleSave();
      this.emit('run:changed', run.id);
      this.emit('candidate:changed', cid);
    });
    return run;
  }

  pruneRuns(cid) {
    const runs = Object.values(this.session.runs).filter((r) => r.candidateId === cid && r.kind === 'run')
      .sort((a, b) => a.createdAt - b.createdAt);
    while (runs.length > MAX_RUNS_PER_CANDIDATE) delete this.session.runs[runs.shift().id];
  }

  runsFor(cid) {
    return Object.values(this.session?.runs || {}).filter((r) => r.candidateId === cid)
      .sort((a, b) => a.createdAt - b.createdAt);
  }

  // ---------------------------------------------------------------- views
  timerView() {
    const s = this.session;
    return { status: s.status, startedAt: s.startedAt, endedAt: s.endedAt, endReason: s.endReason,
      durationMin: s.durationMin, endsAt: s.endsAt, serverNow: now() };
  }

  candidateSummary(c) {
    const runs = this.runsFor(c.id);
    const subs = runs.filter((r) => r.kind === 'submit' && r.summary && r.status === 'done');
    const latestSub = subs[subs.length - 1] || null;
    const best = subs.reduce((b, r) => (!b || r.summary.ratio > b.summary.ratio ? r : b), null);
    const last = runs[runs.length - 1] || null;
    const pick = (r) => r && { id: r.id, kind: r.kind, status: r.status, summary: r.summary || null,
      testsVersion: r.testsVersion, createdAt: r.createdAt, finishedAt: r.finishedAt, custom: !!r.custom };
    return {
      id: c.id, name: c.name, joinedAt: c.joinedAt, lastActivity: c.lastActivity,
      connected: (this.connections.get(c.id) || 0) > 0,
      language: c.language, codeUpdatedAt: c.codeUpdatedAt,
      runCount: runs.filter((r) => r.kind === 'run').length,
      submitCount: runs.filter((r) => r.kind === 'submit').length,
      lastRun: pick(last),
      latestSubmission: pick(latestSub),
      bestSubmission: pick(best),
    };
  }

  /** Full run detail for the admin, including hidden inputs/outputs from the run's own snapshot. */
  adminRun(run) {
    const set = this.session.testSets[run.testsVersion] || [];
    const byId = new Map(set.map((t) => [t.id, t]));
    let pub = 0; let hid = 0;
    const labels = run.testIds.map((tid) => {
      if (tid === 'custom') return { label: 'Custom input', input: run.customInput, expected: null, hidden: false };
      const t = byId.get(tid) || { input: '(unavailable)', expected: '(unavailable)', hidden: false };
      return { label: t.hidden ? `Hidden ${++hid}` : `Sample ${++pub}`, input: t.input, expected: t.expected, hidden: t.hidden };
    });
    return {
      ...run,
      tests: labels,
      results: run.results.map((r, i) => ({ ...r, ...labels[i] })),
    };
  }

  /** What a candidate may see about their own run: hidden tests show verdict only. */
  sanitizeRunForCandidate(run) {
    const set = this.session.testSets[run.testsVersion] || [];
    const byId = new Map(set.map((t) => [t.id, t]));
    let pub = 0; let hid = 0;
    const labels = run.testIds.map((tid) => {
      if (tid === 'custom') return { label: 'Custom input', hidden: false, input: run.customInput, expected: null };
      const t = byId.get(tid);
      if (!t || t.hidden) return { label: `Hidden test ${++hid}`, hidden: true };
      return { label: `Sample ${++pub}`, hidden: false, input: t.input, expected: t.expected };
    });
    return {
      id: run.id, kind: run.kind, custom: !!run.custom, language: run.language, status: run.status,
      createdAt: run.createdAt, finishedAt: run.finishedAt, error: run.error,
      compile: run.compile, total: run.testIds.length, summary: run.summary || null,
      results: run.results.map((r, i) => (labels[i].hidden
        ? { label: labels[i].label, hidden: true, verdict: r.verdict, timeMs: r.timeMs }
        : { label: labels[i].label, hidden: false, input: labels[i].input, expected: labels[i].expected,
          verdict: r.verdict, message: r.message, timeMs: r.timeMs, exitCode: r.exitCode, stdout: r.stdout, stderr: r.stderr })),
    };
  }

  publicProblem() {
    const s = this.session;
    const tests = this.currentTests();
    const { libraryId, ...problem } = s.problem;
    const sig = problem.signature || null;
    return {
      ...problem,
      signature: sig,
      templates: sig ? Sig.stubs(sig) : null, // starter function per language
      samples: tests.filter((t) => !t.hidden).map((t) => ({ input: t.input, expected: t.expected })),
      hiddenCount: tests.filter((t) => t.hidden).length,
    };
  }

  candidateView(cid) {
    const s = this.session;
    const c = s.candidates[cid];
    return {
      sessionCode: formatCode(s.code),
      timer: this.timerView(),
      // The problem statement is only revealed once the session is live.
      problem: s.status === 'lobby' ? null : this.publicProblem(),
      me: { id: c.id, name: c.name, rejoinKey: c.rejoinKey, language: c.language, code: c.code, codeUpdatedAt: c.codeUpdatedAt },
      runs: this.runsFor(cid).slice(-30).map((r) => this.sanitizeRunForCandidate(r)),
    };
  }

  adminSessionView() {
    const s = this.session;
    if (!s) return null;
    return {
      id: s.id, code: s.code, codeFormatted: formatCode(s.code),
      timer: this.timerView(), problem: s.problem,
      tests: this.currentTests(), testsVersion: s.testsVersion, testsUpdatedAt: s.testsUpdatedAt,
      maxCandidates: MAX_CANDIDATES,
    };
  }

  adminCandidateCode(cid) {
    const c = this.session.candidates[cid];
    return { candidateId: cid, language: c.language, code: c.code[c.language] ?? '', codeUpdatedAt: c.codeUpdatedAt };
  }

  adminFullView() {
    const s = this.session;
    if (!s) return { session: null, candidates: [], codes: {} };
    const candidates = Object.values(s.candidates).sort((a, b) => a.joinedAt - b.joinedAt);
    return {
      session: this.adminSessionView(),
      candidates: candidates.map((c) => this.candidateSummary(c)),
      codes: Object.fromEntries(candidates.map((c) => [c.id, this.adminCandidateCode(c.id)])),
    };
  }

  adminRunsFor(cid) {
    return this.runsFor(cid).map((r) => this.adminRun(r));
  }

  resultsCsv() {
    const s = this.requireSession();
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [['Candidate', 'Joined', 'Language (current)', 'Runs', 'Submissions',
      'Latest submission score', 'Latest submission tests version', 'Latest submission time',
      'Best submission score', 'Public passed (latest)', 'Hidden passed (latest)']];
    for (const c of Object.values(s.candidates).sort((a, b) => a.joinedAt - b.joinedAt)) {
      const sm = this.candidateSummary(c);
      const l = sm.latestSubmission; const b = sm.bestSubmission;
      rows.push([c.name, new Date(c.joinedAt).toISOString(), LANGUAGES[c.language]?.label, sm.runCount, sm.submitCount,
        l ? `${l.summary.passed}/${l.summary.total}` : '', l ? l.testsVersion : '',
        l ? new Date(l.finishedAt).toISOString() : '', b ? `${b.summary.passed}/${b.summary.total}` : '',
        l ? `${l.summary.publicPassed}/${l.summary.publicTotal}` : '', l ? `${l.summary.hiddenPassed}/${l.summary.hiddenTotal}` : '']);
    }
    return rows.map((r) => r.map(esc).join(',')).join('\r\n');
  }
}

function summarize(run, tests) {
  const total = tests.length;
  let passed = 0, publicPassed = 0, hiddenPassed = 0;
  const publicTotal = tests.filter((t) => !t.hidden).length;
  run.results.forEach((r, i) => {
    if (r.verdict === 'passed') { passed++; if (tests[i].hidden) hiddenPassed++; else publicPassed++; }
  });
  return {
    passed, total, publicPassed, publicTotal, hiddenPassed, hiddenTotal: total - publicTotal,
    ratio: total ? passed / total : 0,
    allPassed: run.status === 'done' && total > 0 && passed === total,
    outcome: run.status,
  };
}

module.exports = { Core, AppError, LANGUAGE_IDS, MAX_CANDIDATES };
