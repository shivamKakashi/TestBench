'use strict';
// Create, replace or remove the key for the HTTP MCP endpoint (http://<host>:3000/mcp).
//   npm run mcp-key            create a key (replaces the old one)
//   npm run mcp-key -- --off   remove the key: HTTP MCP is disabled again
// Only a hash is stored in data/mcp.json, so the key is shown once. No restart is needed.
const path = require('path');
const { createKey, removeKey } = require('../server/mcp/key');
const { lanAddresses } = require('../server/hosting');

if (process.argv.includes('--off')) {
  console.log(removeKey() ? 'MCP key removed. The HTTP MCP endpoint is disabled.' : 'There was no MCP key. The HTTP MCP endpoint is already disabled.');
  process.exit(0);
}

const key = createKey();
const lan = lanAddresses();
const base = (lan.find((a) => !a.virtual) || lan[0])?.url || `http://localhost:${Number(process.env.PORT) || 3000}/`;
const stdio = path.join(__dirname, '..', 'server', 'mcp', 'stdio.js');
console.log(`
New MCP key (shown only once, store it somewhere safe; any older key no longer works):

  ${key}

Connect Claude Code on ANOTHER computer (the platform must be running with "npm start"):

  claude mcp add --transport http testbench ${base}mcp --header "Authorization: Bearer ${key}"
${lan.filter((a) => a.url !== base).map((a) => `  (other address of this computer: ${a.url}mcp — ${a.iface})
`).join('')}
On THIS computer you don't need the key; use stdio instead:

  claude mcp add testbench -- node "${stdio}"

Disable HTTP MCP again with: npm run mcp-key -- --off
`);
