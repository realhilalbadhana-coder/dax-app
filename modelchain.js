// Automatic model fallback chain: every model backs the others up.
// Callers never pick a model; the chain always starts at the primary and
// silently moves to the next one whenever a model fails or is busy.
// Cloudflare Workers AI runs beside Groq on its own free daily allowance (10,000 neurons, resets 00:00 UTC), so a
// Groq rate limit or a spent Groq day moves these helper calls to Cloudflare instead of failing.
const CF_ACC = String(process.env.CF_ACCOUNT_ID || '').trim();
const CF_TOK = String(process.env.CF_CHAT_TOKEN || process.env.CF_API_TOKEN || '').trim();
const CF_URL = CF_ACC ? 'https://api.cloudflare.com/client/v4/accounts/' + CF_ACC + '/ai/v1/chat/completions' : '';
const CF_MODEL = process.env.CF_CHAT_MODEL || '@cf/openai/gpt-oss-20b';
const CHAIN = [
  { url: 'https://api.groq.com/openai/v1/chat/completions', key: 'groq', id: 'openai/gpt-oss-120b' },
  { url: 'https://api.groq.com/openai/v1/chat/completions', key: 'groq', id: 'openai/gpt-oss-20b' },
  { url: CF_URL, key: 'cloudflare', id: CF_MODEL },
  { url: 'https://api.groq.com/openai/v1/chat/completions', key: 'groq', id: 'qwen/qwen3.8-27b' },
  { url: CF_URL, key: 'cloudflare', id: '@cf/qwen/qwen3.8-27b' },
  { url: 'https://openrouter.ai/api/v1/chat/completions', key: 'openrouter', id: 'nvidia/nemotron-3-ultra-550b-a55b:free' },
];
module.exports = async function modelChain(keys, body, timeoutMs) {
  const KEYS = typeof keys === 'string' ? { groq: keys } : (keys || {});
  let last = null;
  for (const m of CHAIN) {
    const k = KEYS[m.key] || (m.key === 'groq' ? (KEYS.GROQ_API_KEY || process.env.GROQ_API_KEY) : (m.key === 'cloudflare' ? CF_TOK : (KEYS.OPENROUTER_API_KEY || process.env.OPENROUTER_API_KEY)));
    if (!k) continue;
    try {
      const r = await fetch(m.url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + k }, signal: AbortSignal.timeout(+(timeoutMs || 30000)), body: JSON.stringify(Object.assign({}, body, { model: m.id })) });
      if (r.ok) return r;
      last = new Error('model ' + m.id + ' HTTP ' + r.status);
    } catch (e) { last = e; }
  }
  throw last || new Error('no model available');
};
