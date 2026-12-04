'use strict';
// MCP server: stdio transport (spawned like Claude Code would) and the HTTP endpoint on the web server.
const test = require('node:test');
const assert = require('node:assert');
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');

const ROOT = path.join(__dirname, '..');
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'testbench-mcp-'));
const WORK_DIR = path.join(DATA_DIR, 'work');
const ENV = { ...process.env, DATA_DIR, WORK_DIR };
const PORT = 39600 + Math.floor(Math.random() * 300);
const BASE = `http://127.0.0.1:${PORT}`;

// A run folder that belongs to "another process" (the web server mid-grading).
const FOREIGN_RUN = path.join(WORK_DIR, 'run-foreign');
fs.mkdirSync(FOREIGN_RUN, { recursive: true });

const twoSum = {
  title: 'Two Sum',
  description: 'Return the indices of the two numbers that add up to target.',
  function: { name: 'twoSum', params: [{ name: 'nums', type: 'int[]' }, { name: 'target', type: 'int' }], returnType: 'int[]' },
  tests: [
    { args: { nums: [2, 7, 11, 15], target: 9 }, returns: [0, 1], hidden: false },
    { args: { nums: [3, 2, 4], target: 6 }, returns: [1, 2], hidden: true },
  ],
};
const GOOD = 'def twoSum(nums, target):\n    seen = {}\n    for i, v in enumerate(nums):\n        if target - v in seen:\n            return [seen[target - v], i]\n        seen[v] = i\n    return []\n';
const WRONG = 'def twoSum(nums, target):\n    return [0, 1]\n';

let sandboxReady = false;
let client;
const textOf = (r) => r.content.map((c) => c.text).join('\n');

test.before(async () => {
  try {
    const out = execFileSync(process.execPath, ['-e', "require('./server/sandbox').checkSandbox().then((s)=>process.stdout.write(String(s.ready)))"], { cwd: ROOT, env: ENV, timeout: 30000 });
    sandboxReady = String(out) === 'true';
  } catch { sandboxReady = false; }
  client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [path.join(ROOT, 'server', 'mcp', 'stdio.js')], env: ENV, stderr: 'pipe' }));
});
test.after(async () => { await client?.close(); });

test('stdio: tools and prompt are listed; loading the judge keeps other processes\' run folders', async () => {
  const { tools } = await client.listTools();
  assert.deepStrictEqual(tools.map((t) => t.name).sort(),
    ['get_question', 'get_question_format', 'list_questions', 'run_solution', 'save_question', 'validate_question']);
  assert.ok(tools.find((t) => t.name === 'list_questions').annotations.readOnlyHint);
  const { prompts } = await client.listPrompts();
  assert.ok(prompts.some((p) => p.name === 'generate_question'));
  // Prompt arguments are free text: any case, "anything", or left out.
  const loose = await client.getPrompt({ name: 'generate_question', arguments: { topic: 'Array', difficulty: 'Easy', style: 'Anything' } });
  assert.match(loose.messages[0].content.text, /Difficulty: easy/);
  assert.match(loose.messages[0].content.text, /Style: your choice/);
  const empty = await client.getPrompt({ name: 'generate_question', arguments: {} });
  assert.match(empty.messages[0].content.text, /Topic: your choice/);
  const fmt = await client.callTool({ name: 'get_question_format', arguments: {} });
  assert.match(textOf(fmt), /FUNCTION style/);
  assert.ok(fs.existsSync(FOREIGN_RUN), 'the MCP process must not delete run folders it does not own');
});

test('stdio: validate_question explains good and bad questions', async () => {
  const good = await client.callTool({ name: 'validate_question', arguments: { question: twoSum } });
  assert.ok(!good.isError, textOf(good));
  assert.match(textOf(good), /twoSum\(nums = \[2, 7, 11, 15\], target = 9\) → \[0, 1\]/);

  const bad = await client.callTool({ name: 'validate_question', arguments: { question: { ...twoSum, tests: [{ args: { nums: [1], target: 'x' }, returns: [0] }] } } });
  assert.ok(bad.isError);
  assert.match(textOf(bad), /Test 1/);
  const noTitle = await client.callTool({ name: 'validate_question', arguments: { question: { tests: [{ input: '1', expected: '1' }] } } });
  assert.ok(noTitle.isError);
  assert.match(textOf(noTitle), /title/);
});

test('stdio: save without verify, list, get, update by id', async () => {
  const saved = await client.callTool({ name: 'save_question', arguments: { question: { ...twoSum, title: 'Unverified' } } });
  assert.ok(!saved.isError, textOf(saved));
  const { id } = saved.structuredContent;
  assert.match(id, /^q_[0-9a-f]{12}$/);
  assert.ok(fs.existsSync(path.join(DATA_DIR, 'questions', `${id}.json`)));

  const list = await client.callTool({ name: 'list_questions', arguments: {} });
  assert.ok(list.structuredContent.questions.some((q) => q.id === id && q.mode === 'function'));

  const got = await client.callTool({ name: 'get_question', arguments: { id } });
  const editable = got.structuredContent.question;
  assert.strictEqual(editable.function.name, 'twoSum');
  // The editable form round-trips: change the title and save it back under the same id.
  const updated = await client.callTool({ name: 'save_question', arguments: { id, question: { ...editable, title: 'Renamed' } } });
  assert.ok(!updated.isError, textOf(updated));
  assert.strictEqual(updated.structuredContent.id, id);
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'questions', `${id}.json`), 'utf8')).problem.title, 'Renamed');

  const missing = await client.callTool({ name: 'get_question', arguments: { id: 'q_000000000000' } });
  assert.ok(missing.isError);
});

test('stdio: run_solution and verified save use the Docker sandbox', async (t) => {
  if (!sandboxReady) { t.skip('Docker sandbox not ready'); return; }
  const good = await client.callTool({ name: 'run_solution', arguments: { question: twoSum, language: 'python', code: GOOD } });
  assert.ok(!good.isError, textOf(good));
  assert.strictEqual(good.structuredContent.allPassed, true);

  const wrong = await client.callTool({ name: 'run_solution', arguments: { question: twoSum, language: 'python', code: WRONG } });
  assert.strictEqual(wrong.structuredContent.passed, 1);
  assert.strictEqual(wrong.structuredContent.results[1].verdict, 'wrong_answer');

  const refused = await client.callTool({ name: 'save_question', arguments: { question: { ...twoSum, title: 'Refused' }, verify: { language: 'python', code: WRONG } } });
  assert.ok(refused.isError);
  assert.match(textOf(refused), /Not saved/);
  const before = fs.readdirSync(path.join(DATA_DIR, 'questions')).length;

  const savedOk = await client.callTool({ name: 'save_question', arguments: { question: { ...twoSum, title: 'Verified' }, verify: { language: 'python', code: GOOD } } });
  assert.ok(!savedOk.isError, textOf(savedOk));
  assert.strictEqual(savedOk.structuredContent.verified, true);
  assert.strictEqual(fs.readdirSync(path.join(DATA_DIR, 'questions')).length, before + 1);
});

test('http: /mcp needs a key, then works; the web server cleans stale run folders at startup', async () => {
  const server = spawn(process.execPath, [path.join(ROOT, 'server', 'index.js')], {
    env: { ...ENV, PORT: String(PORT), ADMIN_PIN: '2468' }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    let out = '';
    await new Promise((res, rej) => {
      const timer = setTimeout(() => rej(new Error(`server did not start:\n${out}`)), 20000);
      const on = (d) => { out += d; if (out.includes('MCP (HTTP)')) { clearTimeout(timer); res(); } };
      server.stdout.on('data', on); server.stderr.on('data', on);
    });
    assert.match(out, /MCP \(HTTP\): disabled/);
    assert.ok(!fs.existsSync(FOREIGN_RUN), 'the web server removes leftover run folders when it starts');

    const rpc = (headers = {}) => fetch(`${BASE}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
    });
    assert.strictEqual((await rpc()).status, 503, 'disabled without a key');

    const keyOut = execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'mcp-key.js')], { env: ENV }).toString();
    const key = keyOut.match(/lcmcp_[A-Za-z0-9_-]+/)[0];
    assert.strictEqual((await rpc()).status, 401, 'no key');
    assert.strictEqual((await rpc({ Authorization: 'Bearer lcmcp_wrong' })).status, 401, 'wrong key');
    assert.strictEqual((await rpc({ Authorization: `Bearer ${key}`, Origin: 'http://evil.example' })).status, 403, 'foreign browser origin');
    assert.strictEqual((await fetch(`${BASE}/mcp`)).status, 405);

    const http = new Client({ name: 'http-test', version: '1.0.0' });
    await http.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${key}` } } }));
    const { tools } = await http.listTools();
    assert.strictEqual(tools.length, 6);
    const v = await http.callTool({ name: 'validate_question', arguments: { question: twoSum } });
    assert.ok(!v.isError, textOf(v));
    await http.close();

    execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'mcp-key.js'), '--off'], { env: ENV });
    assert.strictEqual((await rpc({ Authorization: `Bearer ${key}` })).status, 503, 'disabled again after --off');
  } finally {
    server.kill();
  }
});
