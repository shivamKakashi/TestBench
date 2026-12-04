'use strict';
// Container sandbox driver. Candidate code is ONLY ever executed through runContainer(),
// which starts a disposable container with no network, a read-only root filesystem,
// a non-root user, dropped capabilities and CPU / memory / PID / file-size limits.
// There is deliberately no "run on host" fallback.

const { spawn, spawnSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// Find the container CLI. On Windows/macOS, a terminal opened before Docker Desktop was
// installed has a stale PATH, so also look in Docker Desktop's standard install folders.
function resolveCli() {
  if (process.env.SANDBOX_CLI) return process.env.SANDBOX_CLI;
  const onPath = spawnSync('docker', ['--version'], { windowsHide: true, stdio: 'ignore' });
  if (!onPath.error) return 'docker';
  const candidates = process.platform === 'win32'
    ? [
      // per-user install (Docker Desktop's default for non-admin installs)
      process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs', 'DockerDesktop', 'resources', 'bin', 'docker.exe'),
      path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Docker', 'Docker', 'resources', 'bin', 'docker.exe'),
    ].filter(Boolean)
    : process.platform === 'darwin'
      ? ['/usr/local/bin/docker', '/opt/homebrew/bin/docker', '/Applications/Docker.app/Contents/Resources/bin/docker']
      : [];
  return candidates.find((p) => fs.existsSync(p)) || 'docker';
}

const SANDBOX_CLI = resolveCli(); // 'docker', a full path to docker, or 'podman'
const SANDBOX_IMAGE = process.env.SANDBOX_IMAGE || 'testbench-sandbox:1';
const SANDBOX_CPUS = process.env.SANDBOX_CPUS || '1';
const SANDBOX_UID = '10001:10001';

let cached = null;
let checking = null;

/** Run a host process (only ever the container CLI) and collect output with limits. */
function runProcess(cmd, args, { input = null, timeoutMs = 30000, maxOutput = 1 << 20, onTimeout } = {}) {
  return new Promise((resolve) => {
    let stdout = Buffer.alloc(0);
    let stderr = Buffer.alloc(0);
    let timedOut = false;
    let outputExceeded = false;
    let settled = false;
    let child;
    try {
      child = spawn(cmd, args, { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    } catch (err) {
      resolve({ code: null, stdout: '', stderr: '', spawnError: err });
      return;
    }
    const finish = (res) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(res);
    };
    const timer = setTimeout(() => {
      timedOut = true;
      if (onTimeout) onTimeout();
      try { child.kill('SIGKILL'); } catch (_) { /* ignore */ }
    }, timeoutMs);

    child.stdout.on('data', (d) => {
      if (stdout.length + d.length > maxOutput) {
        stdout = Buffer.concat([stdout, d.subarray(0, Math.max(0, maxOutput - stdout.length))]);
        if (!outputExceeded) {
          outputExceeded = true;
          if (onTimeout) onTimeout();
          try { child.kill('SIGKILL'); } catch (_) { /* ignore */ }
        }
      } else {
        stdout = Buffer.concat([stdout, d]);
      }
    });
    child.stderr.on('data', (d) => {
      if (stderr.length < maxOutput) stderr = Buffer.concat([stderr, d.subarray(0, maxOutput - stderr.length)]);
    });
    child.on('error', (err) => finish({ code: null, stdout: '', stderr: '', spawnError: err }));
    child.on('close', (code) => finish({
      code,
      stdout: stdout.toString('utf8'),
      stderr: stderr.toString('utf8'),
      timedOut,
      outputExceeded,
    }));
    child.stdin.on('error', () => { /* EPIPE when the program exits without reading input */ });
    if (input != null) child.stdin.end(input);
    else child.stdin.end();
  });
}

/**
 * Check that the container CLI is installed, its daemon is reachable and the sandbox image
 * exists. Results are cached briefly so status checks are cheap.
 */
async function checkSandbox(force = false) {
  if (!force && cached && Date.now() - cached.checkedAt < 15000) return cached;
  if (checking) return checking;
  checking = (async () => {
    const base = { cli: SANDBOX_CLI, image: SANDBOX_IMAGE, checkedAt: Date.now() };
    const ver = await runProcess(SANDBOX_CLI, ['version', '--format', '{{.Server.Version}}'], { timeoutMs: 15000 });
    if (ver.spawnError) {
      return { ...base, ready: false, reason: 'cli_missing',
        message: `"${SANDBOX_CLI}" was not found on this computer. Install Docker Desktop (or Docker Engine / Podman) to enable code execution.` };
    }
    if (ver.code !== 0 || ver.timedOut) {
      return { ...base, ready: false, reason: 'daemon_down',
        message: `"${SANDBOX_CLI}" is installed but its engine is not running. Start Docker Desktop (or the Docker service) and wait until it reports "running".`,
        detail: (ver.stderr || '').trim().slice(0, 500) };
    }
    const img = await runProcess(SANDBOX_CLI, ['image', 'inspect', SANDBOX_IMAGE, '--format', '{{.Id}}'], { timeoutMs: 15000 });
    if (img.code !== 0) {
      return { ...base, ready: false, reason: 'image_missing', engineVersion: ver.stdout.trim(),
        message: `Sandbox image "${SANDBOX_IMAGE}" is not built yet. Run "npm run build-sandbox" once (needs internet the first time).` };
    }
    return { ...base, ready: true, reason: 'ok', engineVersion: ver.stdout.trim(),
      message: `Sandbox ready (${SANDBOX_CLI} ${ver.stdout.trim()}, image ${SANDBOX_IMAGE}).` };
  })();
  try {
    cached = await checking;
    return cached;
  } finally {
    checking = null;
  }
}

function invalidateSandboxCache() { cached = null; }

/**
 * Run one command inside a fresh, disposable sandbox container.
 * @returns {{ok:boolean, exitCode?:number, elapsedMs?:number, stdout:string, stderr:string,
 *            hostTimedOut:boolean, outputExceeded:boolean, systemError?:string}}
 */
async function runContainer({ workDir, readOnly, cmd, stdin = '', memoryMb, timeLimitMs, pids = 128,
  maxOutput = 1 << 20, tmpfsMb = 64 }) {
  if (/[,"]/.test(workDir)) {
    return { ok: false, stdout: '', stderr: '', hostTimedOut: false, outputExceeded: false,
      systemError: `Work directory path contains characters the sandbox mount cannot handle: ${workDir}. Set WORK_DIR to a simpler path.` };
  }
  const name = `testbench-${crypto.randomBytes(8).toString('hex')}`;
  const marker = `__LCMETA_${crypto.randomBytes(12).toString('hex')}__`;
  const limitSec = (Math.max(100, timeLimitMs) / 1000).toFixed(3);
  const mount = `type=bind,source=${workDir},target=/box${readOnly ? ',readonly' : ''}`;
  const args = [
    'run', '--rm', '-i',
    '--name', name,
    '--network', 'none',
    '--cap-drop', 'ALL',
    '--security-opt', 'no-new-privileges',
    '--pids-limit', String(pids),
    '--cpus', String(SANDBOX_CPUS),
    '--memory', `${memoryMb}m`,
    '--memory-swap', `${memoryMb}m`,
    '--read-only',
    '--tmpfs', `/tmp:rw,exec,nosuid,size=${tmpfsMb}m`,
    '--user', SANDBOX_UID,
    '--ulimit', 'fsize=33554432:33554432',
    '--ulimit', 'nofile=256:256',
    '--ulimit', 'core=0:0',
    '-e', 'HOME=/tmp',
    '--mount', mount,
    '-w', '/box',
    SANDBOX_IMAGE,
    'lc-run', marker, limitSec, ...cmd,
  ];
  // Host-side safety net: container start-up + limit + grace. If exceeded we kill the container.
  const hostTimeoutMs = timeLimitMs + 20000;
  const killContainer = () => {
    runProcess(SANDBOX_CLI, ['rm', '-f', name], { timeoutMs: 20000 }).catch(() => {});
  };
  const res = await runProcess(SANDBOX_CLI, args, { input: stdin, timeoutMs: hostTimeoutMs, maxOutput, onTimeout: killContainer });
  if (res.timedOut || res.outputExceeded) killContainer();

  const out = interpretContainerResult(res, marker, timeLimitMs);
  if (!out.ok) invalidateSandboxCache();
  return out;
}

/** Turn raw CLI output into a run result, stripping the wrapper's metadata line from stderr. */
function interpretContainerResult(res, marker, timeLimitMs) {
  if (res.spawnError) {
    return { ok: false, stdout: '', stderr: '', hostTimedOut: false, outputExceeded: false,
      systemError: `Could not start "${SANDBOX_CLI}": ${res.spawnError.message}` };
  }
  let stderr = res.stderr;
  const re = new RegExp(`\\n?${marker} (-?\\d+) (\\d+)\\s*$`);
  const m = stderr.match(re);
  if (m) {
    stderr = stderr.slice(0, m.index);
    return { ok: true, exitCode: Number(m[1]), elapsedMs: Number(m[2]), stdout: res.stdout, stderr,
      hostTimedOut: false, outputExceeded: !!res.outputExceeded };
  }
  if (res.outputExceeded) {
    return { ok: true, exitCode: null, elapsedMs: null, stdout: res.stdout, stderr, hostTimedOut: false, outputExceeded: true };
  }
  if (res.timedOut) {
    return { ok: true, exitCode: null, elapsedMs: timeLimitMs, stdout: res.stdout, stderr, hostTimedOut: true, outputExceeded: false };
  }
  // No metadata line: the wrapper never finished. Either the container engine failed (exit 125-127)
  // or the whole container was OOM-killed (137).
  if (res.code === 137) {
    return { ok: true, exitCode: 137, elapsedMs: null, stdout: res.stdout, stderr, hostTimedOut: false, outputExceeded: false, containerKilled: true };
  }
  return { ok: false, stdout: res.stdout, stderr, hostTimedOut: false, outputExceeded: false,
    systemError: `Sandbox failed (exit ${res.code}): ${stderr.trim().slice(0, 800) || 'no output'}` };
}

module.exports = { checkSandbox, runContainer, interpretContainerResult, invalidateSandboxCache, runProcess, SANDBOX_CLI, SANDBOX_IMAGE };
