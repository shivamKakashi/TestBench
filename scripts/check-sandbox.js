'use strict';
// Verifies the sandbox and every language runtime by compiling and running a tiny program
// in each language through exactly the same path candidates use, plus isolation probes.
const { checkSandbox } = require('../server/sandbox');
const { executeRun } = require('../server/judge');
const { LANGUAGES } = require('../server/languages');

const probes = [
  { name: 'network is blocked', language: 'python',
    code: "import socket\ntry:\n    socket.create_connection(('1.1.1.1', 53), timeout=2); print('NETWORK OPEN')\nexcept Exception as e:\n    print('blocked')\n",
    expected: 'blocked' },
  { name: 'host filesystem not visible', language: 'python',
    code: "import os\nprint('blocked' if not os.path.exists('/host') and os.listdir('/box') == ['main.py'] else 'LEAK '+str(os.listdir('/box')))\n",
    expected: 'blocked' },
  { name: 'code directory is read-only', language: 'python',
    code: "try:\n    open('/box/x','w').write('x'); print('WRITABLE')\nexcept Exception:\n    print('blocked')\n",
    expected: 'blocked' },
  { name: 'runs as non-root', language: 'python', code: "import os\nprint('blocked' if os.getuid() != 0 else 'ROOT')\n", expected: 'blocked' },
  { name: 'infinite loop hits time limit', language: 'c', code: 'int main(){for(;;);}', verdict: 'time_limit' },
  { name: 'memory hog is killed', language: 'cpp',
    code: '#include <vector>\n#include <cstdio>\nint main(){std::vector<char*> v; for(;;){char* p=new char[1<<20]; for(int i=0;i<(1<<20);i+=4096)p[i]=1; v.push_back(p);} }',
    verdict: 'memory_limit' },
];

(async () => {
  const sb = await checkSandbox(true);
  console.log(sb.message);
  if (!sb.ready) process.exit(1);
  let failed = 0;
  for (const [id, lang] of Object.entries(LANGUAGES)) {
    const t0 = Date.now();
    const r = await executeRun({ language: id, code: lang.template, timeLimitMs: 5000, memoryLimitMb: 256,
      tests: [{ id: 't', input: '20 22\n', expected: '42\n', hidden: false }] });
    const v = r.results[0];
    const ok = r.status === 'done' && v?.verdict === 'passed';
    if (!ok) failed++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${lang.label.padEnd(22)} ${Date.now() - t0} ms ${ok ? '' : JSON.stringify(r.error || r.compile?.output || v)}`);
  }
  for (const p of probes) {
    const r = await executeRun({ language: p.language, code: p.code, timeLimitMs: 2000, memoryLimitMb: 128,
      tests: [{ id: 't', input: '', expected: p.expected ?? '', hidden: false }] });
    const v = r.results[0];
    const ok = p.verdict ? v?.verdict === p.verdict : v?.verdict === 'passed';
    if (!ok) failed++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  isolation: ${p.name}${ok ? '' : ` -> ${JSON.stringify(r.error || r.compile?.output || { verdict: v?.verdict, out: v?.stdout, err: v?.stderr })}`}`);
  }
  console.log(failed ? `\n${failed} check(s) failed.` : '\nAll checks passed.');
  process.exit(failed ? 1 : 0);
})();
