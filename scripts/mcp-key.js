'use strict';
// Create, replace or remove the key for the HTTP MCP endpoint (http://<host>:3000/mcp).
//   npm run mcp-key            create a key (replaces the old one)
//   npm run mcp-key -- --off   remove the key: HTTP MCP is disabled again
// Only a hash is stored in data/mcp.json, so the key is shown once. No restart is needed.
const { createKey, removeKey } = require('../server/mcp/key');

if (process.argv.includes('--off')) {
  console.log(removeKey() ? 'MCP key removed. The HTTP MCP endpoint is disabled.' : 'There was no MCP key. The HTTP MCP endpoint is already disabled.');
  process.exit(0);
}

const key = createKey();
console.log(`
New MCP key (shown only once, store it somewhere safe; any older key no longer works):

  ${key}

Connect an AI client on another computer, for example Claude Code:

  claude mcp add --transport http lancode http://<this-computer's-Wi-Fi-IP>:3000/mcp --header "Authorization: Bearer ${key}"

Disable it again with: npm run mcp-key -- --off
`);
