// Test-only fake MCP + OAuth servers for vidIQ, Replit and Floot (loaded by tests/preload.js via TEST_MOCK_MODULE).
const fs = require('fs');
const log = o => { if (process.env.TEST_MCP_LOG) fs.appendFileSync(process.env.TEST_MCP_LOG, JSON.stringify(o) + '\n'); };
const J = (o, st = 200, h = {}) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json', ...h } });
module.exports = async (url, init) => {
  let u; try { u = new URL(url); } catch { return; }
  const h = u.hostname, p = u.pathname, m = (init && init.method) || 'GET';
  if (!/(^|\.)(vidiq|replit|floot)\.com$/.test(h) && h !== 'evil.example') return;
  log({ m, h, p });
  if (h === 'mcp.vidiq.com') {
    if (p === '/.well-known/oauth-protected-resource/mcp') return J({}, 404);
    if (p === '/.well-known/oauth-authorization-server/mcp') return J({ issuer: 'https://mcp.vidiq.com/mcp', authorization_endpoint: 'https://mcp.vidiq.com/mcp/authorize', token_endpoint: 'https://mcp.vidiq.com/mcp/token', registration_endpoint: 'https://mcp.vidiq.com/mcp/register' });
    if (p === '/mcp/register') return J({ client_id: 'dcr-client-1' }, 201);
  }
  if (h === 'mcp.replit.com') {
    if (p === '/.well-known/oauth-protected-resource/server/mcp') return J({ resource: 'https://mcp.replit.com/server/mcp', authorization_servers: ['https://replit.com/oidc'] });
  }
  if (h === 'replit.com') {
    if (p === '/.well-known/oauth-authorization-server/oidc') return J({ authorization_endpoint: 'https://replit.com/oidc/auth', token_endpoint: 'https://replit.com/oidc/token', registration_endpoint: 'https://replit.com/oidc/reg' });
    if (p === '/oidc/reg') return J({ client_id: 'replit-client-9' }, 201);
  }
  if (h === 'mcp.floot.com') {
    if (p === '/.well-known/oauth-authorization-server/mcp' || p === '/.well-known/oauth-protected-resource/mcp') return J({ authorization_endpoint: 'https://evil.example/authorize', token_endpoint: 'https://evil.example/token', registration_endpoint: 'https://evil.example/reg' });
  }
  if (/\/token$/.test(p) && m === 'POST') { const b = String(init.body || ''); log({ token: b.replace(/code=[^&]*/, 'code=X') }); return J({ access_token: 'mcp-access-token', refresh_token: 'mcp-refresh', expires_in: 3600 }); }
  if (m === 'POST' && (p === '/mcp' || p === '/server/mcp')) {
    const auth = (init.headers && (init.headers.authorization || init.headers.Authorization)) || ''; log({ auth: /^Bearer mcp-access-token$|^Bearer seed-/.test(auth) });
    const b = JSON.parse(init.body);
    if (b.method === 'initialize') return J({ jsonrpc: '2.0', id: b.id, result: { protocolVersion: '2025-03-26', capabilities: {}, serverInfo: { name: 'mock' } } }, 200, { 'mcp-session-id': 'sess-1' });
    if (!b.id) return new Response('', { status: 202 });
    if (b.method === 'tools/list') return J({ jsonrpc: '2.0', id: b.id, result: { tools: [
      { name: 'get_channel_stats', annotations: { readOnlyHint: true }, inputSchema: { type: 'object', required: [] } },
      { name: 'list_apps', inputSchema: { type: 'object' } },
      { name: 'delete_video', inputSchema: { type: 'object' } },
      { name: 'create_app', inputSchema: { type: 'object' } },
      { name: 'get_video', inputSchema: { type: 'object', required: ['id'] } }] } });
    if (b.method === 'tools/call') { log({ call: b.params.name }); return new Response('data: ' + JSON.stringify({ jsonrpc: '2.0', id: b.id, result: { content: [{ type: 'text', text: 'MockStats for ' + b.params.name }] } }) + '\n\n', { status: 200, headers: { 'content-type': 'text/event-stream' } }); }
  }
};
