'use strict';
// Question library: every problem the admin saves is kept as data/questions/<id>.json,
// so importing or writing a new question never loses an earlier one.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { DATA_DIR, writeJsonAtomic, readJson } = require('./persist');

const DIR = path.join(DATA_DIR, 'questions');
const ID_RE = /^q_[a-f0-9]{12}$/;
const PROBLEM_KEYS = ['title', 'description', 'inputFormat', 'outputFormat', 'constraints', 'examples', 'timeLimitMs', 'memoryLimitMb', 'signature'];

const fileOf = (id) => path.join(DIR, `${id}.json`);
const cleanProblem = (p) => Object.fromEntries(PROBLEM_KEYS.map((k) => [k, p?.[k] ?? (k === 'signature' ? null : '')]));
const cleanTests = (tests) => (tests || []).map((t) => ({ input: String(t.input ?? ''), expected: String(t.expected ?? ''), hidden: !!t.hidden }));
const contentHash = (problem, tests) => crypto.createHash('sha256')
  .update(JSON.stringify([cleanProblem(problem), cleanTests(tests)])).digest('hex');

function all() {
  if (!fs.existsSync(DIR)) return [];
  const out = [];
  for (const f of fs.readdirSync(DIR)) {
    if (!f.endsWith('.json')) continue;
    const q = readJson(path.join(DIR, f), null);
    if (q && ID_RE.test(q.id)) out.push(q);
  }
  return out.sort((a, b) => b.updatedAt - a.updatedAt);
}

function list() {
  return all().map((q) => ({
    id: q.id, title: q.problem.title || '(untitled)', updatedAt: q.updatedAt, createdAt: q.createdAt,
    mode: q.problem.signature ? 'function' : 'stdin',
    publicTests: q.tests.filter((t) => !t.hidden).length, hiddenTests: q.tests.filter((t) => t.hidden).length,
  }));
}

function get(id) {
  if (!ID_RE.test(String(id))) return null;
  return readJson(fileOf(id), null);
}

/** Save a question. With a known id it is updated; otherwise identical content is reused, or a new entry is made. */
function upsert({ id, problem, tests }) {
  const hash = contentHash(problem, tests);
  let q = id ? get(id) : null;
  if (!q) q = all().find((x) => x.hash === hash) || null;
  const t = Date.now();
  if (q && q.hash === hash) return q.id; // nothing changed
  q = {
    id: q ? q.id : `q_${crypto.randomBytes(6).toString('hex')}`,
    createdAt: q ? q.createdAt : t,
    updatedAt: t,
    hash,
    problem: cleanProblem(problem),
    tests: cleanTests(tests),
  };
  writeJsonAtomic(fileOf(q.id), q);
  return q.id;
}

function remove(id) {
  if (!ID_RE.test(String(id))) return false;
  try { fs.unlinkSync(fileOf(id)); return true; } catch { return false; }
}

/**
 * First run with the library: recover the questions of earlier sessions from data/archive
 * (and the current session) so nothing that was used before is lost.
 */
function migrate(currentSession) {
  if (fs.existsSync(DIR)) return;
  fs.mkdirSync(DIR, { recursive: true });
  const sessions = [];
  const archive = path.join(DATA_DIR, 'archive');
  if (fs.existsSync(archive)) {
    for (const f of fs.readdirSync(archive).sort()) {
      if (f.endsWith('.json')) sessions.push(readJson(path.join(archive, f), null));
    }
  }
  if (currentSession) sessions.push(currentSession);
  let n = 0;
  for (const s of sessions) {
    const p = s?.problem;
    const tests = s?.testSets?.[s.testsVersion];
    if (!p || !p.title || !Array.isArray(tests) || !tests.length) continue;
    if (p.title === 'Sum of Two Numbers' && tests.length === 5) continue; // the built-in sample
    const qid = upsert({ problem: p, tests });
    if (s === currentSession) currentSession.problem.libraryId = qid;
    n++;
  }
  if (n) console.log(`Question library: recovered ${n} question(s) from earlier sessions.`);
}

module.exports = { list, get, upsert, remove, migrate };
