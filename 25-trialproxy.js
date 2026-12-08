'use strict';
// TEMPORARY trial endpoint (Dec 8): OpenAI-compatible chat for one external browser-use trial, so the Groq key never leaves this server.
// Only the SHA-256 of the bearer is stored here. Hard expiry (21:15 UTC Dec 8 = 02:45 IST Dec 9), request cap, per-minute cap, model allowlist,
// no prompt logging (only counters). After expiry the route answers 404 as if it did not exist. Remove this file after the trial.
const crypto = require('crypto');
const HASH = 'b76d9b838d03485cec55b881ef3ea3312a595d5af1fea9bff91e913dd08f8147';
const EXPIRES = 1796764500000;
const CAP = +process.env.TRIAL_CAP || 400, PER_MIN = 20, MAX_BODY = 700000, MAX_TOK = 2048;
const MODELS = ['meta-llama/llama-4-scout-17b-16e-instruct', 'llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b'];
const st = { n: 0, denied: 0, upstream_err: 0, recent: [] };
const base = () => process.env.TRIAL_UPSTREAM || 'https://api.groq.com/openai/v1/chat/completions';
const live = () => Date.now() < EXPIRES;
function json(res, c, o) { res.writeHead(c, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); }
function authed(req) { const m = /^Bearer\s+(\S+)$/.exec(req.headers.authorization || ''); if (!m) return false; const a = Buffer.from(crypto.createHash('sha256').update(m[1]).digest('hex')), b = Buffer.from(HASH); return a.length === b.length && crypto.timingSafeEqual(a, b); }
// returns true when it handled the request
function handle(req, res, ctx) {
  const p = req.url.split('?')[0];
  if (!p.startsWith('/api/_trial/')) return false;
  if (!live()) { json(res, 404, { error: 'not found' }); return true; }
  if (!authed(req)) { st.denied++; json(res, 401, { error: 'unauthorized' }); return true; }
  if (req.method === 'GET' && p === '/api/_trial/v1/models') { json(res, 200, { object: 'list', data: MODELS.map(id => ({ id, object: 'model' })) }); return true; }
  if (req.method !== 'POST' || p !== '/api/_trial/v1/chat/completions') { json(res, 404, { error: 'not found' }); return true; }
  const now = Date.now(); st.recent = st.recent.filter(t => now - t < 60000);
  if (st.n >= CAP) { json(res, 429, { error: 'trial request cap reached' }); return true; }
  if (st.recent.length >= PER_MIN) { json(res, 429, { error: 'too many requests this minute' }); return true; }
  let body = '', big = false;
  req.on('data', c => { body += c; if (body.length > MAX_BODY) { big = true; req.destroy(); } });
  req.on('end', async () => {
    if (big) return;
    let j; try { j = JSON.parse(body); } catch { return json(res, 400, { error: 'bad json' }); }
    if (!j || !Array.isArray(j.messages) || !j.messages.length) return json(res, 400, { error: 'messages required' });
    if (!MODELS.includes(j.model)) return json(res, 400, { error: 'model not allowed', allowed: MODELS });
    j.max_tokens = Math.min(+j.max_tokens || MAX_TOK, MAX_TOK); delete j.max_completion_tokens; j.n = 1;
    const key = ctx && ctx.key; if (!key) return json(res, 503, { error: 'upstream not configured' });
    st.n++; st.recent.push(Date.now());
    try {
      const r = await fetch(base(), { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key }, body: JSON.stringify(j), signal: AbortSignal.timeout(60000) });
      const ct = r.headers.get('content-type') || 'application/json';
      if (!r.ok) st.upstream_err++;
      res.writeHead(r.status, { 'content-type': ct, 'cache-control': 'no-store' });
      if (j.stream && r.body) { for await (const c of r.body) res.write(c); res.end(); } else res.end(await r.text());
    } catch (e) { st.upstream_err++; if (!res.headersSent) json(res, 502, { error: 'upstream failed' }); else try { res.end(); } catch {} }
  });
  return true;
}
const status = () => ({ live: live(), expires: new Date(EXPIRES).toISOString(), used: st.n, cap: CAP, denied: st.denied, upstream_err: st.upstream_err });
module.exports = { handle, status, _HASH: HASH, _EXPIRES: EXPIRES };
