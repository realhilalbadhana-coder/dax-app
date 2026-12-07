// Test-only preload (node --require). Redirects every outbound fetch so tests never touch real providers.
// Groq / OpenRouter -> local fake LLM. Upstash is reached through UPSTASH_REDIS_REST_URL (local fake).
// Any other non-local host -> 503 "blocked in tests". Production code is not modified.
const realFetch = globalThis.fetch;
const LLM = process.env.TEST_FAKE_LLM_URL;
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : (input.url || String(input));
  let host = '';
  try { host = new URL(url).hostname; } catch {}
  if (process.env.TEST_MOCK_MODULE) { const r = await require(process.env.TEST_MOCK_MODULE)(url, init); if (r) return r; }
  if (host === '127.0.0.1' || host === 'localhost') return realFetch(input, init);
  if (host === 'api.groq.com' || host === 'openrouter.ai') return realFetch(LLM + new URL(url).pathname, init);
  if ((process.env.TEST_OK_HOSTS || '').split(',').includes(host)) { const dl = process.env['TEST_DELAY_' + host.replace(/[^a-z0-9]/gi, '_').toUpperCase()]; if (dl) await new Promise(r => setTimeout(r, +dl)); if (process.env.TEST_BLOCK_LOG) require('fs').appendFileSync(process.env.TEST_BLOCK_LOG, 'OK:' + host + '\n'); const mk = process.env['TEST_MOCK_' + host.replace(/[^a-z0-9]/gi, '_').toUpperCase()]; return new Response(mk || '[]', { status: 200, headers: { 'content-type': 'application/json' } }); } // test-only: pretend this host accepted the call
  if (process.env.TEST_BLOCK_LOG) require('fs').appendFileSync(process.env.TEST_BLOCK_LOG, host + '\n');
  return new Response(JSON.stringify({ error: 'blocked in tests', host }), { status: 503, headers: { 'content-type': 'application/json' } });
};
