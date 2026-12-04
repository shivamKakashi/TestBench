'use strict';
// MCP server for question authoring, shared by the stdio entry (server/mcp/stdio.js) and the
// HTTP endpoint (POST /mcp in server/index.js).
//
// Scope: the question library only. No tool can read or change the live session, candidates,
// their code or results. Code only ever runs in the Docker sandbox, via judge.executeRun.

const fs = require('fs');
const path = require('path');
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { z } = require('zod');
const library = require('../library');
const judge = require('../judge');
const { checkSandbox } = require('../sandbox');
const { LANGUAGE_IDS } = require('../languages');
const Sig = require('../../shared/signature.mjs');
const { normalizeQuestion } = require('../../shared/question-format.mjs');
const { validateQuestion, describeTest } = require('../questions');

const PROMPT_FILE = path.join(__dirname, '..', '..', 'prompt_question_generate.txt');
const OUTPUT_CLIP = 600;   // chars of stdout / stderr / expected per test in tool results
const COMPILE_CLIP = 4000; // chars of compiler output

const clip = (s, n) => { s = String(s ?? ''); return s.length > n ? `${s.slice(0, n)}… (${s.length - n} more chars)` : s; };
const ok = (text, structured) => ({ content: [{ type: 'text', text }], ...(structured ? { structuredContent: structured } : {}) });
const fail = (text) => ({ content: [{ type: 'text', text }], isError: true });

const QuestionInput = z.object({}).passthrough().describe(
  'The question as ONE JSON object in the generator format (see get_question_format): title, description, '
  + 'inputFormat, outputFormat, constraints, examples, timeLimitMs, memoryLimitMb, optional "function" '
  + '{name, params:[{name,type}], returnType}, and "tests". Function style tests: {args:{...}, returns, hidden}; '
  + 'program style tests: {input, expected, hidden}. A question from get_question is also accepted as is.',
);
const Language = z.enum(LANGUAGE_IDS).describe('c, cpp, java, javascript or python');

/** Generator JSON → validated { problem, tests } (same rules as the admin Import + Save). */
function toQuestion(json) {
  const { problem, tests } = normalizeQuestion(json);
  return validateQuestion(problem, tests);
}

/** A library question in the same JSON shape save_question accepts (tests as raw input / expected). */
function toEditable(q) {
  const { signature, ...rest } = q.problem;
  return {
    id: q.id,
    ...rest,
    ...(signature ? { function: { name: signature.functionName, params: signature.params, returnType: signature.returnType } } : {}),
    tests: q.tests.map((t) => ({ input: t.input, expected: t.expected, hidden: !!t.hidden })),
  };
}

/** Run `code` against every test of the question in the sandbox. */
async function runAgainst(q, language, code) {
  const sb = await checkSandbox();
  if (!sb.ready) throw new Error(`The code-execution sandbox is not ready: ${sb.message}`);
  const tests = q.tests.map((t, i) => ({ ...t, id: `t${i + 1}` }));
  const source = q.problem.signature ? Sig.buildSource(q.problem.signature, language, code) : code;
  const r = await judge.executeRun({
    language, code: source, tests, timeLimitMs: q.problem.timeLimitMs, memoryLimitMb: q.problem.memoryLimitMb,
  });
  const passed = r.results.filter((x) => x.verdict === 'passed').length;
  return {
    status: r.status,
    passed,
    total: tests.length,
    allPassed: r.status === 'done' && passed === tests.length,
    ...(r.error ? { error: r.error } : {}),
    ...(r.compile && !r.compile.ok ? { compileOutput: clip(r.compile.output, COMPILE_CLIP) } : {}),
    results: r.results.map((x, i) => ({
      test: i + 1,
      hidden: !!tests[i].hidden,
      verdict: x.verdict,
      timeMs: x.timeMs,
      call: describeTestSafe(q.problem.signature, tests[i]),
      ...(x.verdict === 'passed' ? {} : {
        expected: clip(tests[i].expected, OUTPUT_CLIP),
        stdout: clip(x.stdout, OUTPUT_CLIP),
        stderr: clip(x.stderr, OUTPUT_CLIP),
        message: x.message,
      }),
    })),
  };
}
function describeTestSafe(sig, t) { try { return describeTest(sig, t); } catch { return undefined; } }

function runSummary(r) {
  if (r.status === 'compile_error') return `Compilation failed:\n${r.compileOutput}`;
  if (r.status === 'system_error') return `Could not run: ${r.error}`;
  const failed = r.results.filter((x) => x.verdict !== 'passed');
  return `${r.passed}/${r.total} tests passed.`
    + (failed.length ? `\nFailed tests:\n${JSON.stringify(failed, null, 2)}` : '');
}

/** Read the generate_question arguments leniently: any case or spelling, missing or "anything" = the AI chooses. */
function readPromptArgs({ topic, difficulty, style, tests } = {}) {
  const any = (v) => !v || !v.trim() || /^(any|anything|whatever|random|any ?one|surprise( me)?|-|\*|you choose|auto)$/i.test(v.trim());
  const d = String(difficulty || '').trim().toLowerCase();
  const level = /^(e|easy|beginner|simple|basic)$/.test(d) ? 'easy'
    : /^(m|med|medium|moderate|intermediate|normal)$/.test(d) ? 'medium'
      : /^(h|hard|difficult|advanced|expert)$/.test(d) ? 'hard' : null;
  const st = String(style || '').trim().toLowerCase();
  const kind = /^(f|fn|func|functions?|functional|hackerrank|leetcode|method)\b/.test(st) ? 'FUNCTION (HackerRank-style function)'
    : /^(p|prog|programs?|stdin|stdout|io|full|console)\b/.test(st) ? 'PROGRAM (reads stdin, writes stdout)' : null;
  return {
    topic: any(topic) ? 'your choice: pick a classic, interview-style topic' : topic.trim(),
    difficulty: level || (any(difficulty) ? 'your choice' : `your choice, guided by "${difficulty.trim()}"`),
    style: kind || (any(style) ? 'your choice (FUNCTION is usually best)' : `your choice, guided by "${style.trim()}"`),
    tests: any(tests) ? '2 public samples and 8 hidden tests' : tests.trim(),
  };
}

function createMcpServer() {
  const server = new McpServer(
    { name: 'lancode-assess', version: '1.0.0' },
    {
      instructions: 'Author coding-assessment questions for the LanCode Assess platform. Call get_question_format '
        + 'first. Write the question, check it with validate_question, prove every expected answer by running your '
        + 'reference solution with run_solution, then save it with save_question (pass verify so it is only saved '
        + 'when the reference solution passes every test). Saved questions appear in the admin panel under '
        + 'Problem & tests → Question library; the admin loads them into a session.',
    },
  );

  server.registerTool('get_question_format', {
    title: 'Question format and rules',
    description: 'Call this first. Returns the exact JSON format for questions, the supported function types, '
      + 'test-case rules and grading rules.',
    inputSchema: {},
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, async () => {
    const prompt = fs.readFileSync(PROMPT_FILE, 'utf8');
    return ok(`${prompt}\n\nUsing the MCP tools: pass the JSON object as "question". You do not need "referenceSolution" `
      + 'inside it: pass your solution to run_solution / save_question verify instead.');
  });

  server.registerTool('list_questions', {
    title: 'List library questions',
    description: 'List the questions saved in the question library (id, title, mode, number of tests, last update).',
    inputSchema: {},
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, async () => {
    const questions = library.list().map((q) => ({ ...q, updatedAt: new Date(q.updatedAt).toISOString(), createdAt: new Date(q.createdAt).toISOString() }));
    return ok(questions.length ? JSON.stringify(questions, null, 2) : 'The question library is empty.', { questions });
  });

  server.registerTool('get_question', {
    title: 'Get a library question',
    description: 'Get one library question with all its tests, in the JSON shape save_question accepts '
      + '(tests as raw input / expected text). Edit it and call save_question with the same id to update it.',
    inputSchema: { id: z.string().describe('Question id from list_questions, e.g. q_1a2b3c4d5e6f') },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, async ({ id }) => {
    const q = library.get(id);
    if (!q) return fail(`No question with id ${id}. Use list_questions to see the ids.`);
    const question = toEditable(q);
    return ok(JSON.stringify(question, null, 2), { question });
  });

  server.registerTool('validate_question', {
    title: 'Validate a question',
    description: 'Check a question without running any code. Returns the problem errors, or every test written '
      + 'as a readable call such as twoSum(nums = [2, 7], target = 9) → [0, 1] so you can double-check it.',
    inputSchema: { question: QuestionInput },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, async ({ question }) => {
    try {
      const q = toQuestion(question);
      const sig = q.problem.signature;
      const lines = q.tests.map((t, i) => `${i + 1}${t.hidden ? ' (hidden)' : ' (public)'}: ${describeTest(sig, t)}`);
      const pub = q.tests.filter((t) => !t.hidden).length;
      const warn = pub ? '' : '\nWarning: no public sample tests; candidates\' Run will only compile their code.';
      return ok(`Valid: "${q.problem.title}", ${sig ? `function ${Sig.signatureText(sig)}` : 'full program (stdin/stdout)'}, `
        + `${q.tests.length} tests (${pub} public, ${q.tests.length - pub} hidden).${warn}\n${lines.join('\n')}`);
    } catch (err) { return fail(`Invalid question: ${err.message}`); }
  });

  server.registerTool('run_solution', {
    title: 'Run a solution against the tests',
    description: 'Compile and run code against every test of the question inside the Docker sandbox (no network, '
      + 'strict limits) and return the verdict of each test. Use it to prove your expected answers. Saves nothing. '
      + 'In function mode, write only the function (Java: inside class Solution), exactly like a candidate.',
    inputSchema: {
      question: QuestionInput,
      language: Language,
      code: z.string().max(100 * 1024).describe('The solution source code'),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, async ({ question, language, code }) => {
    let q;
    try { q = toQuestion(question); } catch (err) { return fail(`Invalid question: ${err.message}`); }
    try {
      const r = await runAgainst(q, language, code);
      return { ...ok(runSummary(r), r), ...(r.status === 'system_error' ? { isError: true } : {}) };
    } catch (err) { return fail(err.message); }
  });

  server.registerTool('save_question', {
    title: 'Save a question to the library',
    description: 'Validate the question and save it to the question library. With "verify" the solution is run first '
      + 'and the question is saved ONLY if it passes every test. With "id" an existing library question is updated; '
      + 'without it a new entry is created (identical content is not duplicated). Never changes the live session: '
      + 'the admin loads the question from Problem & tests → Question library.',
    inputSchema: {
      question: QuestionInput,
      id: z.string().optional().describe('Library id to update; omit to create a new question'),
      verify: z.object({ language: Language, code: z.string().max(100 * 1024) }).optional()
        .describe('Reference solution that must pass every test before saving (strongly recommended)'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async ({ question, id, verify }) => {
    let q;
    try { q = toQuestion(question); } catch (err) { return fail(`Not saved. Invalid question: ${err.message}`); }
    if (id && !library.get(id)) return fail(`Not saved: no question with id ${id}. Omit "id" to create a new question.`);
    let verified = null;
    if (verify) {
      try { verified = await runAgainst(q, verify.language, verify.code); } catch (err) { return fail(`Not saved: ${err.message}`); }
      if (!verified.allPassed) return fail(`Not saved: the reference solution did not pass every test.\n${runSummary(verified)}`);
    }
    try {
      const savedId = library.upsert({ id: id || null, problem: q.problem, tests: q.tests });
      const note = verified ? ` Verified: ${verified.passed}/${verified.total} tests passed with the ${verify.language} solution.` : ' (Not verified: no reference solution was run.)';
      return ok(`Saved "${q.problem.title}" as ${savedId}.${note}\nThe admin can now open Problem & tests → Question library → Load → Save problem & tests.`,
        { id: savedId, title: q.problem.title, tests: q.tests.length, verified: !!verified });
    } catch (err) { return fail(`Not saved: ${err.message}`); }
  });

  server.registerPrompt('generate_question', {
    title: 'Create a verified question',
    description: 'Create a new question, verify it with a reference solution, and save it to the library. Every argument is optional free text.',
    argsSchema: {
      topic: z.string().optional().describe('Topic or idea, e.g. "arrays" or "sliding window maximum". Empty = you choose'),
      difficulty: z.string().optional().describe('easy, medium or hard (any spelling). Anything else = you choose'),
      style: z.string().optional().describe('function (HackerRank-style) or program (stdin/stdout). Anything else = you choose'),
      tests: z.string().optional().describe('How many tests, e.g. "2 public, 8 hidden" (default)'),
    },
  }, (args) => {
    const p = readPromptArgs(args);
    return {
      messages: [{
        role: 'user',
        content: {
          type: 'text',
          text: `Create one coding question.\n- Topic: ${p.topic}\n- Difficulty: ${p.difficulty}\n- Style: ${p.style}\n- Tests: ${p.tests}\n\n`
            + '1. Call get_question_format and follow it exactly.\n'
            + '2. Call validate_question and fix every problem it reports.\n'
            + '3. Write a correct Python reference solution and call run_solution; if a test fails, decide whether the test '
            + 'or the solution is wrong and fix it.\n'
            + '4. Call save_question with verify set to that solution, and tell me the id it was saved under.',
        },
      }],
    };
  });

  return server;
}

module.exports = { createMcpServer, readPromptArgs };
