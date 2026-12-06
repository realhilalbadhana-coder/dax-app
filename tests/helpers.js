'use strict';
// Test helpers: in-memory fake Upstash REST, fake OpenAI-style LLM, server boot. No real quota or accounts used.
const http = require('http'), { spawn } = require('child_process'), path = require('path'), fs = require('fs'), os = require('os');

function listen(handler) { return new Promise(r => { const s = http.createServer(handler); s.listen(0, '127.0.0.1', () => r(s)); }); }
function body(req) { return new Promise(r => { const c = []; req.on('data', d => c.push(d)); req.on('end', () => r(Buffer.concat(c).toString('utf8'))); }); }

function fakeRedis(opts = {}) {
  const kv = new Map(), exp = new Map(), log = [];
  const alive = k => { const e = exp.get(k); if (e && e < Date.now()) { kv.delete(k); exp.delete(k); } return kv.has(k); };
  const arr = k => { if (!alive(k)) kv.set(k, []); return kv.get(k); };
  const hash = k => { if (!alive(k)) kv.set(k, {}); return kv.get(k); };
  const set = k => { if (!alive(k)) kv.set(k, new Set()); return kv.get(k); };
  const z = k => { if (!alive(k)) kv.set(k, new Map()); return kv.get(k); };
  const idx = (n, len) => { n = +n; return n < 0 ? len + n : n; };
  const rng = (a, s, e) => { s = Math.max(0, idx(s, a.length)); e = idx(e, a.length); return a.slice(s, e + 1); };
  function run(c) {
    const [cmd, k, ...a] = c; const C = String(cmd).toUpperCase();
    switch (C) {
      case 'GET': return alive(k) ? kv.get(k) : null;
      case 'SET': { const nx = a.slice(1).map(String).map(x => x.toUpperCase()).includes('NX'); if (nx && alive(k)) return null; kv.set(k, String(a[0])); exp.delete(k); const i = a.findIndex(x => String(x).toUpperCase() === 'EX'); if (i > 0) exp.set(k, Date.now() + a[i + 1] * 1000); return 'OK'; }
      case 'SETNX': if (alive(k)) return 0; kv.set(k, String(a[0])); return 1;
      case 'GETDEL': { const v = alive(k) ? kv.get(k) : null; kv.delete(k); return v; }
      case 'MGET': return [k, ...a].map(x => alive(x) ? kv.get(x) : null);
      case 'DEL': return [k, ...a].reduce((n, x) => n + (kv.delete(x) ? 1 : 0), 0);
      case 'EXISTS': return alive(k) ? 1 : 0;
      case 'EXPIRE': if (!alive(k)) return 0; exp.set(k, Date.now() + a[0] * 1000); return 1;
      case 'INCR': case 'INCRBY': { const v = (alive(k) ? +kv.get(k) : 0) + (C === 'INCR' ? 1 : +a[0]); kv.set(k, String(v)); return v; }
      case 'SADD': { const s = set(k); let n = 0; a.forEach(x => { if (!s.has(String(x))) { s.add(String(x)); n++; } }); return n; }
      case 'SREM': { const s = set(k); let n = 0; a.forEach(x => { if (s.delete(String(x))) n++; }); return n; }
      case 'SMEMBERS': return alive(k) ? [...kv.get(k)] : [];
      case 'SISMEMBER': return alive(k) && kv.get(k).has(String(a[0])) ? 1 : 0;
      case 'SCARD': return alive(k) ? kv.get(k).size : 0;
      case 'HSET': { const h = hash(k); let n = 0; for (let i = 0; i < a.length; i += 2) { if (!(a[i] in h)) n++; h[a[i]] = String(a[i + 1]); } return n; }
      case 'HGET': return alive(k) && a[0] in kv.get(k) ? kv.get(k)[a[0]] : null;
      case 'HMGET': return a.map(f => alive(k) && f in kv.get(k) ? kv.get(k)[f] : null);
      case 'HDEL': { const h = hash(k); let n = 0; a.forEach(f => { if (f in h) { delete h[f]; n++; } }); return n; }
      case 'HGETALL': return alive(k) ? Object.entries(kv.get(k)).flat() : [];
      case 'RPUSH': case 'LPUSH': { const l = arr(k); a.forEach(x => C === 'RPUSH' ? l.push(String(x)) : l.unshift(String(x))); return l.length; }
      case 'LRANGE': return alive(k) ? rng(kv.get(k), a[0], a[1]) : [];
      case 'LLEN': return alive(k) ? kv.get(k).length : 0;
      case 'LTRIM': { const l = arr(k); kv.set(k, rng(l, a[0], a[1])); return 'OK'; }
      case 'ZADD': { const m = z(k); let n = 0; for (let i = 0; i < a.length; i += 2) { if (!m.has(String(a[i + 1]))) n++; m.set(String(a[i + 1]), +a[i]); } return n; }
      case 'ZRANGE': return alive(k) ? rng([...kv.get(k).entries()].sort((x, y) => x[1] - y[1]).map(e => e[0]), a[0], a[1]) : [];
      case 'ZREM': { const m = z(k); let n = 0; a.forEach(x => { if (m.delete(String(x))) n++; }); return n; }
      case 'ZCARD': return alive(k) ? kv.get(k).size : 0;
      case 'SCAN': { const pat = new RegExp('^' + String(a[1]).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$'); return ['0', [...kv.keys()].filter(x => alive(x) && pat.test(x))]; }
      case 'COPY': if (!alive(k)) return 0; kv.set(a[0], JSON.parse(JSON.stringify(kv.get(k)))); return 1;
      case 'PING': return 'PONG';
      default: throw new Error('fake redis: unsupported command ' + C);
    }
  }
  const wrap = c => { try { return { result: run(c) }; } catch (e) { return { error: e.message }; } };
  return listen(async (req, res) => {
    const b = JSON.parse(await body(req) || 'null'); res.setHeader('content-type', 'application/json');
    const rec = { t: Date.now(), cmd: Array.isArray(b) ? String(b[0]).toUpperCase() : 'PIPELINE', key: Array.isArray(b) ? b[1] : null }; log.push(rec);
    if (opts.fail && opts.fail(b)) { rec.failed = true; return res.destroy(); } // simulated outage: connection dropped, no state change
    const out = JSON.stringify(req.url.startsWith('/pipeline') ? b.map(wrap) : wrap(b)); // computed on arrival, like a real Redis
    if (opts.delay) { const d = opts.delay(b); if (d) await new Promise(r => setTimeout(r, d)); }
    res.end(out); rec.replied = Date.now();
  }).then(sv => { sv.kv = kv; sv.log = log; return sv; });
}

// Fake LLM. "Reply with only: pong" -> pong. JSON-mode calls -> {"route":"chat"} style defaults.
// Tool-calling tests: a user message may carry markers. @@loop=<tool> makes every response call that tool forever
// (bounds tests). @@step0=[{"name":..,"args":{..}}] / @@step1=[...] script tool_calls per response (response N uses
// @@stepN; N counts earlier assistant messages that carried tool_calls). With no scripted step left the model
// answers with the @@say=... text (default: DONE).
// Anything else -> echoes the system messages so tests can see what the server injected.
function fakeLlm(calls) {
  return listen(async (req, res) => {
    const j = JSON.parse(await body(req) || '{}'); calls.push({ url: req.url, model: j.model, tools: j.tools, tool_choice: j.tool_choice, stream: !!j.stream, json: !!j.response_format, messages: j.messages });
    const slowM = (j.messages || []).map(m => typeof m.content === 'string' ? m.content : '').join('\n').match(/@@slow=(\d+)/);
    if (slowM) await new Promise(r => setTimeout(r, Math.min(+slowM[1], 15000)));
    { const tx = (j.messages || []).map(m => typeof m.content === 'string' ? m.content : '').join('\n'); const isOr = req.url.startsWith('/api/v1'); const m429 = tx.match(isOr ? /@@or429=(\d+)/ : /@@groq429=(\d+)/);
      const aft = !isOr && tx.match(/@@groq429after=(\d+)/);
      if (aft && j.tools && j.tools.length) { const prior = calls.filter(c => c.tools && !c.url.startsWith('/api/v1')).length - 1; if (prior >= +aft[1]) { res.writeHead(429, { 'content-type': 'application/json', 'retry-after': '0' }); return res.end(JSON.stringify({ error: { message: 'rate limited (fake)' } })); } }
      if (m429 && j.tools && j.tools.length) { const prior = calls.filter(c => c.tools && c.url.startsWith('/api/v1') === isOr).length - 1; if (prior < +m429[1]) { res.writeHead(429, { 'content-type': 'application/json', 'retry-after': '0' }); return res.end(JSON.stringify({ error: { message: 'rate limited (fake)' } })); } } }
    { const tx2 = (j.messages || []).map(m => typeof m.content === 'string' ? m.content : '').join('\n'); const mb = tx2.match(/@@modelbusy=([^\s@]+)/); // that model id answers 429 (own free-tier bucket)
      if (mb && String(j.model || '').includes(mb[1]) && j.tools && j.tools.length) { res.writeHead(429, { 'content-type': 'application/json', 'retry-after': '0' }); return res.end(JSON.stringify({ error: { message: 'model busy (fake)' } })); } }
    const msgs = j.messages || []; const last = [...msgs].reverse().find(m => m.role === 'user');
    const lastTxt = last ? (typeof last.content === 'string' ? last.content : JSON.stringify(last.content)) : '';
    const allTxt = msgs.map(m => typeof m.content === 'string' ? m.content : '').join('\n');
    let out, toolCalls = null;
    if (j.response_format) { const pm = allTxt.match(/@@plan=(\{.*\})/); out = pm ? pm[1] : '{"route":"chat","query":"","task":""}'; }
    else if (/Reply with only: pong/i.test(lastTxt)) out = 'pong';
    else if (j.tools && j.tools.length) {
      const nPrior = msgs.filter(m => m && m.role === 'assistant' && Array.isArray(m.tool_calls)).length;
      const loopM = allTxt.match(/@@loop=([a-z0-9_]+)/i);
      const stepM = allTxt.match(new RegExp('@@step' + nPrior + '=(\\[.*?\\])(?=\\s*@@|\\s*$)'));
      const sayAll = [...allTxt.matchAll(/@@say=([^@\n]+)/g)]; const sayM = sayAll.length ? sayAll[sayAll.length - 1] : null; // latest turn wins: earlier turns' markers survive in chat history
      const mk = (name, args, i) => ({ id: 'tc_' + nPrior + '_' + i, type: 'function', function: { name, arguments: JSON.stringify(args || {}) } });
      if (loopM) { toolCalls = [0, 1, 2].map(i => mk(loopM[1], {}, i)); out = null; } // 3 calls per reply: exercises the 10-run cap as well as the 6-call cap
      else if (stepM) { try { toolCalls = JSON.parse(stepM[1]).map((s, i) => mk(s.name, s.args, i)); } catch { toolCalls = null; } out = null; }
      else out = (sayM ? sayM[1].trim() : 'DONE');
    }
    else out = 'ECHO ' + msgs.filter(m => m.role === 'system').map(m => String(m.content)).join(' || ');
    if (!j.stream) { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ choices: [{ index: 0, message: { role: 'assistant', content: out, ...(toolCalls ? { tool_calls: toolCalls } : {}) }, finish_reason: toolCalls ? 'tool_calls' : 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } })); }
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    for (let i = 0; i < out.length; i += 40) res.write('data: ' + JSON.stringify({ choices: [{ index: 0, delta: { content: out.slice(i, i + 40) } }] }) + '\n\n');
    res.write('data: ' + JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }) + '\n\n'); res.end('data: [DONE]\n\n');
  });
}

// Boot a server. SRC = a directory holding the server files with numeric prefixes already stripped (see build-local.sh),
// or, when TEST_BASE_URL is set, the tests run against that URL and nothing is booted.
// opts: env (value undefined/null deletes a var), preStart(dataDir) runs before the server starts (seed files),
//       redisSeed {key: string}, redisDelay(cmdArray) -> ms to hold a Redis reply, srcDir overrides SRC.
async function boot(opts = {}) {
  const calls = [];
  if (process.env.TEST_BASE_URL) return { base: process.env.TEST_BASE_URL, calls, live: true, stop: async () => {} };
  const src = opts.srcDir || process.env.SRC; if (!src) throw new Error('Set SRC (built source dir) or TEST_BASE_URL');
  const rs = opts.redisServer || await fakeRedis({ delay: opts.redisDelay, fail: opts.redisFail }), ls = await fakeLlm(calls);
  const data = opts.dataDir || fs.mkdtempSync(path.join(os.tmpdir(), 'dax-test-'));
  const port = 20000 + Math.floor(Math.random() * 20000);
  const blockLog = path.join(data, 'blocked-hosts.log');
  for (const [k, v] of Object.entries(opts.redisSeed || {})) rs.kv.set(k, v);
  if (opts.preStart) opts.preStart(data);
  const env = { ...process.env, PORT: String(port), DATA_DIR: data, UPSTASH_REDIS_REST_URL: 'http://127.0.0.1:' + rs.address().port, DAX_REDIS_RETRY_BASE_MS: '100', UPSTASH_REDIS_REST_TOKEN: 'test-redis', GROQ_API_KEY: 'test-groq', OPENROUTER_API_KEY: 'test-or', TOKEN_KEY: 'test-only-key-0123456789', TEST_FAKE_LLM_URL: 'http://127.0.0.1:' + ls.address().port, TEST_BLOCK_LOG: blockLog, NODE_OPTIONS: '--require ' + path.join(__dirname, 'preload.js') };
  for (const [k, v] of Object.entries(opts.env || {})) { if (v === undefined || v === null) delete env[k]; else env[k] = v; }
  const p = spawn('node', ['server.js'], { cwd: src, env, stdio: ['ignore', 'pipe', 'pipe'] }); let log = ''; p.stdout.on('data', d => log += d); p.stderr.on('data', d => log += d);
  const base = 'http://127.0.0.1:' + port;
  for (let i = 0; i < 60; i++) { try { const r = await fetch(base + '/api/app/version'); if (r.status) break; } catch {} await new Promise(r => setTimeout(r, 250)); }
  return { base, calls, live: false, redis: rs, dataDir: data, log: () => log, blocked: () => { try { return fs.readFileSync(blockLog, 'utf8').split('\n').filter(Boolean); } catch { return []; } }, stop: async () => { p.kill(); if (!opts.redisServer) rs.close(); ls.close(); } };
}

// Parse an /api/chat SSE body into frames
async function chat(base, payload, headers = {}) {
  const r = await fetch(base + '/api/chat', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(payload) });
  const t = await r.text(); const frames = []; let text = '';
  for (const line of t.split('\n')) { if (!line.startsWith('data:')) continue; const d = line.slice(5).trim(); if (d === '[DONE]') continue; try { const j = JSON.parse(d); frames.push(j); const c = j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content; if (c) text += c; } catch {} }
  return { status: r.status, text, frames, raw: t };
}
module.exports = { boot, chat, listen, body, fakeRedis };
