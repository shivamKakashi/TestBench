'use strict';
// MCP over HTTP ("Streamable HTTP", stateless) at POST /mcp, for AI clients on other computers.
// Protected by the key from `npm run mcp-key`; disabled until a key exists.

const express = require('express');
const { StreamableHTTPServerTransport } = require('@modelcontextprotocol/sdk/server/streamableHttp.js');
const { AttemptLimiter } = require('../auth');
const { createMcpServer } = require('./tools');
const { checkKey } = require('./key');

const limiter = new AttemptLimiter({ maxFailures: 10, windowMs: 60000, lockMs: 60000 });
const bearer = (req) => (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
const rpcError = (res, status, message) =>
  res.status(status).json({ jsonrpc: '2.0', error: { code: -32000, message }, id: null });

/** Browsers send Origin; only allow pages served by this host itself (stops DNS-rebinding tricks). */
function originAllowed(req) {
  const origin = req.headers.origin;
  if (!origin) return true; // non-browser MCP clients
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}

/** Mount the endpoint. Call this BEFORE the app-wide express.json() so the 2 MB limit applies. */
function mountMcpHttp(app, { clientIp }) {
  app.post('/mcp', express.json({ limit: '2mb' }), async (req, res) => {
    if (!originAllowed(req)) return rpcError(res, 403, 'Forbidden origin.');
    const ip = clientIp(req);
    const wait = limiter.check(ip);
    if (wait) return rpcError(res, 429, `Too many wrong MCP keys. Try again in ${wait}s.`);
    const valid = checkKey(bearer(req));
    if (valid === null) return rpcError(res, 503, 'MCP over HTTP is disabled. On the host computer run "npm run mcp-key" to create a key.');
    if (!valid) { limiter.fail(ip); return rpcError(res, 401, 'Missing or wrong MCP key (send "Authorization: Bearer <key>").'); }
    limiter.succeed(ip);

    // Stateless: a fresh server + transport per request, closed when the response ends.
    const server = createMcpServer();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => { transport.close().catch(() => {}); server.close().catch(() => {}); });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      console.error('MCP request failed:', err);
      if (!res.headersSent) rpcError(res, 500, 'Internal server error.');
    }
  });
  // Stateless mode has no server-initiated stream and no sessions to delete.
  const notAllowed = (req, res) => res.set('Allow', 'POST').status(405).json({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed.' }, id: null });
  app.get('/mcp', notAllowed);
  app.delete('/mcp', notAllowed);
}

module.exports = { mountMcpHttp };
