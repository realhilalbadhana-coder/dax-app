// DAX smoke test: quick health + chat check.
// Usage: BASE=https://dax-hilal.onrender.com node scripts/smoke.mjs
const BASE = (process.env.BASE || 'http://localhost:8080').replace(/\/+$/, '');
let fail = 0;
try {
  const h = await (await fetch(BASE + '/api/health')).json();
  console.log('health:', JSON.stringify(h));
  if (!h.ok) { console.log('FAIL health'); fail = 1; }
} catch (e) { console.log('FAIL health:', e.message); fail = 1; }
try {
  const t0 = Date.now();
  const r = await fetch(BASE + '/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: 'groq:openai/gpt-oss-120b', chatId: 'smoke-' + Date.now(), messages: [{ role: 'user', content: 'Reply with exactly: OK' }] }) });
  if (!r.ok || !r.body) { console.log('FAIL chat HTTP', r.status); process.exit(1); }
  const dec = new TextDecoder(); let buf = '', out = '';
  const reader = r.body.getReader();
  for (;;) { const { done, value } = await reader.read(); if (done) break; buf += dec.decode(value, { stream: true });
    let i; while ((i = buf.indexOf('\n\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 2);
      if (!line.startsWith('data: ') || line.includes('[DONE]')) continue;
      try { const j = JSON.parse(line.slice(6)); const d = j.choices && j.choices[0] && j.choices[0].delta; if (d && d.content) out += d.content; } catch {} } }
  const ms = Date.now() - t0;
  console.log('chat reply:', JSON.stringify(out.trim().slice(0, 200)), '(' + ms + ' ms)');
  if (!out.trim()) { console.log('FAIL empty reply'); fail = 1; }
} catch (e) { console.log('FAIL chat:', e.message); fail = 1; }
console.log(fail ? 'SMOKE: FAIL' : 'SMOKE: PASS');
process.exit(fail);
