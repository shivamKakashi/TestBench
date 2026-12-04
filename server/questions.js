'use strict';
// Validation of a whole question ({ problem, tests }) outside a session, with the same rules the
// admin "Save problem & tests" applies (see Core.saveQuestion / updateProblem / updateTests).
// Used by the MCP server so questions it saves always load and save cleanly in the admin panel.

const Sig = require('../shared/signature.mjs');
const { Core } = require('./core');

const MAX_TESTS = 100;
const MAX_TEST_CHARS = 2 * 1024 * 1024;
const TEXT_FIELDS = ['description', 'inputFormat', 'outputFormat', 'constraints', 'examples'];

const clampInt = (v, lo, hi, dflt) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(hi, Math.max(lo, n)) : dflt;
};

/**
 * Validate and clean a question. Returns { problem, tests } with every library field set.
 * Throws an Error with a readable message (e.g. "Test 3 (hidden) input: …").
 */
function validateQuestion(problem, tests) {
  if (!problem || typeof problem !== 'object') throw new Error('Invalid problem.');
  const title = String(problem.title ?? '').slice(0, 200).trim();
  if (!title) throw new Error('Give the problem a title.');
  if (!Array.isArray(tests) || !tests.length) throw new Error('Add at least one test.');
  if (tests.length > MAX_TESTS) throw new Error(`At most ${MAX_TESTS} test cases.`);

  const sig = problem.signature ? Core.checkSignature(problem.signature) : null;
  const clean = tests.map((t, i) => {
    const input = String(t?.input ?? '');
    const expected = String(t?.expected ?? '');
    if (input.length + expected.length > MAX_TEST_CHARS) throw new Error(`Test ${i + 1} is larger than 2 MB.`);
    return { input, expected, hidden: !!t?.hidden };
  });
  Core.checkTestsForSignature(sig, clean);

  const out = { title, signature: sig };
  for (const k of TEXT_FIELDS) out[k] = String(problem[k] ?? '').slice(0, 50000);
  out.timeLimitMs = clampInt(problem.timeLimitMs, 100, 20000, 2000);
  out.memoryLimitMb = clampInt(problem.memoryLimitMb, 32, 2048, 256);
  return { problem: out, tests: clean };
}

/** One test as a readable line, e.g. twoSum(nums = [2, 7], target = 9) → [0, 1]. */
function describeTest(sig, t) {
  const short = (s) => JSON.stringify(s.length > 120 ? `${s.slice(0, 120)}…` : s);
  if (!sig) return `stdin ${short(t.input)} → stdout ${short(t.expected)}`;
  return `${sig.functionName}(${Sig.formatArgs(sig, t.input).replace(/\n/g, ', ')}) → ${Sig.formatReturn(sig, t.expected)}`;
}

module.exports = { validateQuestion, describeTest, MAX_TESTS };
