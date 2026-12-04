'use strict';
// Compiles and runs a candidate program against a frozen snapshot of test cases.
// Every compile and every individual test runs in its own disposable sandbox container,
// so a program only ever sees the stdin of the single test it is running.

const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const { LANGUAGES } = require('./languages');
const { runContainer, checkSandbox } = require('./sandbox');

const MAX_CONCURRENT = Math.max(1, Number(process.env.MAX_CONCURRENT_RUNS) || 2);
const COMPILE_TIME_MS = 30000;
const COMPILE_MEMORY_MB = 1024;
const STORE_OUTPUT_LIMIT = 64 * 1024; // chars of stdout/stderr kept per test
const CAPTURE_LIMIT = 1024 * 1024;    // bytes of stdout before "Output limit exceeded"

function resolveWorkRoot() {
  const base = process.env.WORK_DIR || path.join(os.tmpdir(), 'testbench-work');
  fs.mkdirSync(base, { recursive: true });
  // Expand Windows 8.3 short names (C:\Users\ABCDEF~1) which some container engines reject.
  return fs.realpathSync.native(base);
}
const WORK_ROOT = resolveWorkRoot();

/**
 * Remove run folders left over from a previous crash. Only the web server calls this, at
 * startup: another process (e.g. the stdio MCP server) also loads this module, and must not
 * delete folders the web server is still grading in.
 */
function cleanStaleWorkDirs() {
  for (const entry of fs.readdirSync(WORK_ROOT)) {
    if (entry.startsWith('run-')) fs.rmSync(path.join(WORK_ROOT, entry), { recursive: true, force: true });
  }
}

// ---- simple FIFO concurrency limiter -------------------------------------------------
let active = 0;
const waiting = [];
function acquire() {
  if (active < MAX_CONCURRENT) { active++; return Promise.resolve(); }
  return new Promise((resolve) => waiting.push(resolve));
}
function release() {
  const next = waiting.shift();
  if (next) next(); else active--;
}
function queueDepth() { return { active, waiting: waiting.length, max: MAX_CONCURRENT }; }

// ---- output comparison -------------------------------------------------------------
function normalizeOutput(s) {
  return String(s ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/, ''))
    .join('\n')
    .replace(/\n+$/, '');
}
function outputsMatch(actual, expected) {
  return normalizeOutput(actual) === normalizeOutput(expected);
}

function clip(s, n = STORE_OUTPUT_LIMIT) {
  s = String(s ?? '');
  return s.length > n ? `${s.slice(0, n)}\n… [truncated ${s.length - n} more characters]` : s;
}

function classify(res, test, timeLimitMs, memoryLimitMb) {
  if (!res.ok) return { verdict: 'system_error', message: res.systemError };
  if (res.outputExceeded) return { verdict: 'output_limit', message: 'Program printed more than 1 MB of output.' };
  const killedByTimeout = (res.exitCode === 137 || res.exitCode === 124)
    && res.elapsedMs != null && res.elapsedMs >= timeLimitMs - 5;
  if (res.hostTimedOut || killedByTimeout || (res.elapsedMs != null && res.elapsedMs > timeLimitMs)) {
    return { verdict: 'time_limit', message: `Exceeded the ${timeLimitMs} ms time limit.` };
  }
  const err = res.stderr || '';
  const looksOom = /OutOfMemoryError|MemoryError|heap out of memory|std::bad_alloc|Cannot allocate memory/i.test(err);
  if (res.exitCode === 137 || (res.exitCode !== 0 && looksOom)) {
    return { verdict: 'memory_limit', message: `Killed — most likely exceeded the ${memoryLimitMb} MB memory limit.` };
  }
  if (res.exitCode !== 0) {
    const sig = res.exitCode > 128 ? ` (signal ${res.exitCode - 128}${res.exitCode === 139 ? ', segmentation fault' : res.exitCode === 134 ? ', aborted' : res.exitCode === 136 ? ', arithmetic error' : ''})` : '';
    return { verdict: 'runtime_error', message: `Program exited with code ${res.exitCode}${sig}.` };
  }
  if (test.expected == null) return { verdict: 'finished', message: 'Program finished (custom input — nothing to compare).' };
  if (outputsMatch(res.stdout, test.expected)) return { verdict: 'passed', message: '' };
  return { verdict: 'wrong_answer', message: 'Output does not match the expected output.' };
}

/**
 * Execute a run. `tests` must be a frozen snapshot (array of {id, input, expected, hidden}).
 * onProgress(partial) is called as the run advances.
 */
async function executeRun({ language, code, tests, timeLimitMs, memoryLimitMb, onProgress = () => {} }) {
  const lang = LANGUAGES[language];
  if (!lang) return { status: 'system_error', error: `Unsupported language: ${language}`, results: [] };

  const sandbox = await checkSandbox();
  if (!sandbox.ready) {
    return { status: 'system_error', error: `Code execution is unavailable: ${sandbox.message}`, results: [], sandboxUnavailable: true };
  }

  onProgress({ status: 'queued' });
  await acquire();
  const dir = await fsp.mkdtemp(path.join(WORK_ROOT, 'run-'));
  try {
    // Make the directory usable by the unprivileged container user on Linux hosts.
    await fsp.chmod(dir, 0o777);
    await fsp.writeFile(path.join(dir, lang.file), code, { encoding: 'utf8', mode: 0o644 });

    // 1) compile / syntax-check (writable mount so the compiler can emit binaries)
    onProgress({ status: 'compiling' });
    const comp = await runContainer({
      workDir: dir, readOnly: false, cmd: lang.compile, stdin: '',
      memoryMb: COMPILE_MEMORY_MB, timeLimitMs: COMPILE_TIME_MS, pids: 256, maxOutput: 256 * 1024,
    });
    if (!comp.ok) return { status: 'system_error', error: comp.systemError, results: [] };
    const compileOutput = clip(`${comp.stderr}${comp.stdout}`.replace(/\/box\//g, ''), 20000);
    if (comp.hostTimedOut || comp.exitCode !== 0) {
      const msg = comp.hostTimedOut || comp.elapsedMs >= COMPILE_TIME_MS ? `Compilation timed out after ${COMPILE_TIME_MS / 1000}s.\n` : '';
      return { status: 'compile_error', compile: { ok: false, output: msg + compileOutput, timeMs: comp.elapsedMs }, results: [] };
    }
    const compile = { ok: true, output: compileOutput, timeMs: comp.elapsedMs };

    // 2) run each test in its own container with a read-only mount
    const results = [];
    onProgress({ status: 'running', compile, results, total: tests.length });
    const memoryMb = memoryLimitMb + lang.memOverheadMb;
    for (const test of tests) {
      const res = await runContainer({
        workDir: dir, readOnly: true, cmd: lang.run(memoryLimitMb), stdin: test.input,
        memoryMb, timeLimitMs, pids: 128, maxOutput: CAPTURE_LIMIT,
      });
      const { verdict, message } = classify(res, test, timeLimitMs, memoryLimitMb);
      results.push({
        testId: test.id,
        hidden: !!test.hidden,
        verdict,
        message,
        timeMs: res.elapsedMs ?? null,
        exitCode: res.exitCode ?? null,
        stdout: clip(res.stdout),
        stderr: clip(String(res.stderr ?? '').replace(/^.*lc-run.*(\r?\n)?/gm, '').replace(/\/box\//g, '')),
      });
      onProgress({ status: 'running', compile, results, total: tests.length });
      if (verdict === 'system_error') {
        return { status: 'system_error', error: message, compile, results };
      }
    }
    return { status: 'done', compile, results };
  } catch (err) {
    return { status: 'system_error', error: `Internal error: ${err.message}`, results: [] };
  } finally {
    release();
    await fsp.rm(dir, { recursive: true, force: true, maxRetries: 3 }).catch((err) => console.error(`Could not delete ${dir}: ${err.message}`));
  }
}

module.exports = { cleanStaleWorkDirs, executeRun, normalizeOutput, outputsMatch, queueDepth, WORK_ROOT, classify };
