'use strict';
// Builds the sandbox image used to compile and run candidate code.
const { spawnSync } = require('child_process');
const path = require('path');
const { SANDBOX_CLI, SANDBOX_IMAGE } = require('../server/sandbox');

const ctx = path.join(__dirname, '..', 'sandbox');
console.log(`Building ${SANDBOX_IMAGE} with ${SANDBOX_CLI} (first build downloads ~400 MB)…\n`);
const r = spawnSync(SANDBOX_CLI, ['build', '-t', SANDBOX_IMAGE, ctx], { stdio: 'inherit', windowsHide: true });
if (r.error) {
  console.error(`\nCould not run "${SANDBOX_CLI}": ${r.error.message}\nInstall Docker Desktop (Windows/macOS) or Docker Engine / Podman (Linux) first.`);
  process.exit(1);
}
if (r.status !== 0) { console.error('\nImage build failed (see output above).'); process.exit(r.status || 1); }
console.log(`\nDone. Verify with: npm run check-sandbox`);
