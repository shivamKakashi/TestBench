#!/usr/bin/env node
'use strict';
// MCP server over stdio, for AI clients on this computer (Claude Code, Claude Desktop, Cursor…).
//   claude mcp add lancode -- node "<project folder>/server/mcp/stdio.js"
//
// stdout carries the MCP protocol, so nothing else may be printed there: route every log to stderr
// BEFORE loading any other module.
console.log = console.info = console.debug = (...args) => console.error(...args);

const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const { createMcpServer } = require('./tools');

createMcpServer()
  .connect(new StdioServerTransport())
  .then(() => console.error('LanCode Assess MCP server ready (stdio).'))
  .catch((err) => { console.error('MCP server failed to start:', err); process.exit(1); });
