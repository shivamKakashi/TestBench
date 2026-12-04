/**
 * Question JSON (the format produced by the question-generator prompt) → { problem, tests }.
 * Shared by the admin Import box (web) and the server (e.g. an MCP server), so both apply the same rules.
 *
 * Accepts both styles:
 *   function style: { function: {name, params, returnType}, tests: [{ args, returns, hidden }] }
 *   program style:  { tests: [{ input, expected, hidden }] }
 * plus "publicTests" / "hiddenTests" arrays and a few field aliases (signature, output, expectedOutput).
 */
import * as Sig from './signature.mjs';

export const MAX_TESTS = 100;

const asText = (v) => (Array.isArray(v) ? v.join('\n') : v == null ? '' : String(v));
const asIo = (v) => { const t = asText(v); return t && !t.endsWith('\n') ? `${t}\n` : t; };

/** Find the JSON object in pasted text (tolerates ```json fences and text around it) and parse it. */
export function extractJson(text) {
  const s = String(text || '').trim();
  if (!s) throw new Error('Paste the JSON first.');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('No JSON object found. It must start with { and end with }.');
  try { return JSON.parse(s.slice(a, b + 1)); } catch (err) { throw new Error(`Not valid JSON: ${err.message}`); }
}

/** Convert an already-parsed question object to { problem, tests }. Throws an Error with a readable message. */
export function normalizeQuestion(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Error('The question must be a JSON object.');
  if (!asText(d.title).trim()) throw new Error('"title" is missing.');

  const rawSig = d.function || d.signature || null;
  let sig = null;
  if (rawSig) { try { sig = Sig.normalizeSignature(rawSig); } catch (err) { throw new Error(`"function": ${err.message}`); } }

  let raw = Array.isArray(d.tests) ? d.tests : [];
  if (Array.isArray(d.publicTests)) raw = raw.concat(d.publicTests.map((t) => ({ ...t, hidden: false })));
  if (Array.isArray(d.hiddenTests)) raw = raw.concat(d.hiddenTests.map((t) => ({ ...t, hidden: true })));

  const tests = raw.map((t, i) => {
    if (!t || typeof t !== 'object') throw new Error(`Test ${i + 1} is not an object.`);
    const hidden = t.hidden === true || t.hidden === 'true';
    if (sig && t.args !== undefined) {
      const ret = t.returns !== undefined ? t.returns : t.expected;
      if (ret === undefined) throw new Error(`Test ${i + 1} needs "returns".`);
      try {
        return { input: Sig.serializeArgs(sig, t.args), expected: Sig.serializeReturn(sig, ret), hidden };
      } catch (err) { throw new Error(`Test ${i + 1}: ${err.message}`); }
    }
    const expected = t.expected ?? t.output ?? t.expectedOutput;
    if (t.input == null || expected == null) throw new Error(`Test ${i + 1} needs ${sig ? '"args" and "returns"' : '"input" and "expected"'}.`);
    return { input: asIo(t.input), expected: asIo(expected), hidden };
  });
  if (!tests.length) throw new Error('"tests" is empty — add at least one test.');
  if (tests.length > MAX_TESTS) throw new Error(`Too many tests (${tests.length}); the limit is ${MAX_TESTS}.`);

  return {
    problem: {
      title: asText(d.title).trim().slice(0, 200),
      description: asText(d.description), inputFormat: asText(d.inputFormat), outputFormat: asText(d.outputFormat),
      constraints: asText(d.constraints), examples: asText(d.examples),
      timeLimitMs: Number(d.timeLimitMs) || 2000, memoryLimitMb: Number(d.memoryLimitMb) || 256,
      signature: sig,
    },
    tests,
  };
}

/** Pasted text → { problem, tests } (what the admin Import box uses). */
export const parseQuestionJson = (text) => normalizeQuestion(extractJson(text));
