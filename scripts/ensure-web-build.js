'use strict';
/* Run by "npm start": builds the web app once if web/dist is missing, so a fresh checkout just works. */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const index = path.join(__dirname, '..', 'web', 'dist', 'index.html');
if (fs.existsSync(index)) process.exit(0);
console.log('Building the web app (first start only)…');
const r = spawnSync('npm', ['run', 'build'], { stdio: 'inherit', shell: true, cwd: path.join(__dirname, '..') });
process.exit(r.status ?? 1);
