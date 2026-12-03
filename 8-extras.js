// DAX: small public endpoints: app version, crash reports, image generation.
const LIM = require('./lim');
const VERSION = { versionCode: 72, versionName: '5.9.17-native', apkUrl: 'https://github.com/realhilalbadhana-coder/dax-app/releases/download/v5.9.17-native/DAX-native-5.9.17.apk' };
let rc = null;
function init(r) { rc = r; }
function J(res, code, o) { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); }
const clip = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, n);
// --- image generation: Cloudflare Workers AI (klein-9b, klein-4b, schnell), Pollinations as last fallback; results cached in Redis 7 days
const CF_ACC = process.env.CF_ACCOUNT_ID || '', CF_TOK = process.env.CF_API_TOKEN || '';
const IMGSIZES = { '1024x1024': [1024, 1024], '768x768': [768, 768], '512x512': [512, 512], '1024x576': [1024, 576], '576x1024': [576, 1024] };
const imgId = (p, s) => require('crypto').createHash('sha1').update(p + '|' + s).digest('hex').slice(0, 16);
async function cfRun(model, prompt, w, h, multipart) {
  const url = 'https://api.cloudflare.com/client/v4/accounts/' + CF_ACC + '/ai/run/' + model;
  const opt = { method: 'POST', headers: { authorization: 'Bearer ' + CF_TOK }, signal: AbortSignal.timeout(60000) };
  if (multipart) { const f = new FormData(); f.append('prompt', prompt); f.append('width', String(w)); f.append('height', String(h)); opt.body = f; }
  else { opt.headers['content-type'] = 'application/json'; opt.body = JSON.stringify({ prompt, width: w, height: h }); }
  const r = await fetch(url, opt);
  if (!r.ok) { const t = await r.text().catch(() => ''); throw new Error(model.split('/').pop() + ' ' + r.status + ' ' + t.slice(0, 100)); }
  const j = await r.json();
  if (!j.result || !j.result.image) throw new Error(model.split('/').pop() + ' no image');
  return j.result.image;
}
async function pollinations(prompt, w, h) {
  const u = 'https://image.pollinations.ai/prompt/' + encodeURIComponent(prompt.slice(0, 300)) + '?width=' + w + '&height=' + h + '&nologo=true';
  const r = await fetch(u, { signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error('pollinations ' + r.status);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 2000) throw new Error('pollinations tiny response');
  return buf.toString('base64');
}
async function imageGen(promptRaw, sizeRaw, uid) {
  const prompt = String(promptRaw || '').replace(/[<>"]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 400);
  if (prompt.length < 3) return { error: 'Describe the image you want in a few words.' };
  if (!uid) return { error: 'Please sign in to create images.', auth: true };
  const size = IMGSIZES[sizeRaw] ? sizeRaw : '1024x1024'; const wh = IMGSIZES[size];
  const id = imgId(prompt, size);
  const own = async () => { try { if (rc && uid) { await rc(['SADD', 'imgown:' + id, uid]); await rc(['EXPIRE', 'imgown:' + id, 7 * 86400]); } } catch { } };
  try { if (rc) { const hit = await rc(['GET', 'img:' + id]); if (hit) { await own(); return { ok: true, id, url: '/api/image/get?id=' + id, model: 'cache', cached: true, size }; } } } catch { }
  if (LIM.hit('img-u:' + uid, 10, 86400e3)) return { error: 'You have reached your daily image limit (10 per account). Please try again tomorrow.' };
  if (LIM.day('img', 150)) return { error: 'Daily free image limit reached. Please try again tomorrow.' };
  let b64 = '', model = '';
  if (CF_ACC && CF_TOK) {
    for (const [m, mp] of [['@cf/black-forest-labs/flux-2-klein-9b', true], ['@cf/black-forest-labs/flux-2-klein-4b', true], ['@cf/black-forest-labs/flux-1-schnell', false]]) {
      try { b64 = await cfRun(m, prompt, wh[0], wh[1], mp); model = m.split('/').pop(); break; } catch (e) { console.log('imagegen', e.message); }
    }
  }
  if (!b64) { try { b64 = await pollinations(prompt, wh[0], wh[1]); model = 'pollinations'; } catch (e) { console.log('imagegen', e.message); } }
  if (!b64) return { error: 'Image generation is unavailable right now. Please try again in a minute.' };
  try { if (rc) { await rc(['SET', 'img:' + id, 'data:image/jpeg;base64,' + b64]); await rc(['EXPIRE', 'img:' + id, 7 * 86400]); } } catch { }
  await own();
  return { ok: true, id, url: '/api/image/get?id=' + id, model, cached: false, size };
}
// --- TEMP one-time Redis copy (old Upstash -> new Upstash); DELETE after migration
async function copyops(req, res) {
  const K = process.env.COPYOPS_KEY || '';
  const NU = process.env.UPSTASH_NEW_URL || '', NT = process.env.UPSTASH_NEW_TOKEN || '';
  const OU = process.env.UPSTASH_REDIS_REST_URL || '', OT = process.env.UPSTASH_REDIS_REST_TOKEN || '';
  const hdr = req.headers['x-copyops-key'] || '';
  if (!K || hdr !== K || !NU || !NT || !OU || !OT) { J(res, 404, { error: 'not found' }); return; }
  if (req.method !== 'POST') { J(res, 405, { error: 'method' }); return; }
  let b = ''; req.on('data', c => { b += c; if (b.length > 4000) req.destroy(); });
  req.on('end', async () => {
    let body = {}; try { body = JSON.parse(b || '{}'); } catch { }
    const cmd = async (base, tok, arr) => { const r = await fetch(base.replace(/\/+$/, '') + '/' + arr.map(encodeURIComponent).join('/'), { headers: { authorization: 'Bearer ' + tok }, signal: AbortSignal.timeout(20000) }); const j = await r.json().catch(() => null); if (!r.ok || (j && j.error)) throw new Error('redis ' + r.status + ' ' + ((j && j.error) || '')); return j && j.result; };
    const pipe = async (base, tok, cmds) => { const r = await fetch(base.replace(/\/+$/, '') + '/pipeline', { method: 'POST', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, body: JSON.stringify(cmds), signal: AbortSignal.timeout(25000) }); const j = await r.json().catch(() => null); if (!r.ok || !Array.isArray(j)) throw new Error('pipe ' + r.status); return j.map(x => (x && x.error) ? { __err: String(x.error) } : x.result); };
    try {
      if (body.action === 'count') {
        const oldN = await cmd(OU, OT, ['DBSIZE']), newN = await cmd(NU, NT, ['DBSIZE']);
        J(res, 200, { ok: true, old: oldN, new: newN }); return;
      }
      const batch = Math.min(Math.max(body.count || 100, 1), 200);
      const scan = await cmd(OU, OT, ['SCAN', String(body.cursor || '0'), 'COUNT', String(batch)]);
      const next = String(scan[0]); const keys = scan[1] || [];
      let copied = 0, skipped = 0, errs = [];
      if (keys.length) {
        const meta = await pipe(OU, OT, keys.flatMap(k => [['TYPE', k], ['PTTL', k]]));
        const reads = [];
        for (let i = 0; i < keys.length; i++) { const t = meta[i * 2]; reads.push(t === 'hash' ? ['HGETALL', keys[i]] : t === 'list' ? ['LRANGE', keys[i], '0', '-1'] : t === 'set' ? ['SMEMBERS', keys[i]] : t === 'zset' ? ['ZRANGE', keys[i], '0', '-1', 'WITHSCORES'] : ['GET', keys[i]]); }
        const vals = await pipe(OU, OT, reads);
        const writes = [];
        for (let i = 0; i < keys.length; i++) {
          const t = meta[i * 2], pttl = meta[i * 2 + 1], v = vals[i], k = keys[i];
          const bad = (x) => x && typeof x === 'object' && x.__err;
          if (bad(t) || bad(pttl) || bad(v)) { errs.push(k); continue; }
          if (t === 'string') { if (v == null) { skipped++; continue; } writes.push(['SET', k, String(v)]); }
          else if (t === 'hash') { if (!v || !v.length) { skipped++; continue; } writes.push(['HSET', k, ...v.map(String)]); }
          else if (t === 'list') { if (!v || !v.length) { skipped++; continue; } writes.push(['RPUSH', k, ...v.map(String)]); }
          else if (t === 'set') { if (!v || !v.length) { skipped++; continue; } writes.push(['SADD', k, ...v.map(String)]); }
          else if (t === 'zset') { if (!v || !v.length) { skipped++; continue; } const zz = []; for (let q = 0; q + 1 < v.length; q += 2) zz.push(String(v[q + 1]), String(v[q])); writes.push(['ZADD', k, ...zz]); }
          else { skipped++; continue; }
          if (typeof pttl === 'number' && pttl > 0) writes.push(['PEXPIRE', k, String(pttl)]);
          copied++;
        }
        for (let off = 0; off < writes.length; off += 150) await pipe(NU, NT, writes.slice(off, off + 150));
      }
      J(res, 200, { ok: true, next, scanned: keys.length, copied, skipped, errs: errs.slice(0, 5) });
    } catch (e) { J(res, 500, { ok: false, error: String((e && e.message) || e).slice(0, 200) }); }
  });
}
async function handle(req, res, ip, uid) {
  const u = req.url.split('?')[0];
  if (u === '/api/copyops') { await copyops(req, res); return true; }
  if (req.method === 'GET' && u === '/api/app/version') { J(res, 200, VERSION); return true; }
  if (req.method === 'POST' && u === '/api/tts') {
    if (LIM.hit('tts-ip:' + ip, 20, 3600e3)) { J(res, 429, { error: 'Too many requests. Please try again shortly.' }); return true; }
    let b = '', big = false;
    req.on('data', c => { b += c; if (b.length > 12000) { big = true; req.destroy(); } });
    req.on('end', async () => {
      if (big) return;
      let j = {};
      try { j = JSON.parse(b || '{}'); } catch { J(res, 400, { error: 'Bad request.' }); return; }
      if (!uid) { J(res, 401, { error: 'Please sign in to use read aloud.' }); return; }
      const text = String(j.text == null ? '' : j.text).replace(/\s+/g, ' ').trim();
      if (text.length < 1 || text.length > 1500) { J(res, 400, { error: 'Text must be 1-1500 characters.' }); return; }
      const voice = String(j.voice || 'en-US-EmmaMultilingualNeural');
      if (TTS_VOICES.indexOf(voice) < 0) { J(res, 400, { error: 'Unknown voice.' }); return; }
      let rate = String(j.rate || '+0%');
      if (!/^[+-]([0-9]|[1-4][0-9]|50)%$/.test(rate)) rate = '+0%';
      if (LIM.hit('tts-u:' + uid, 30, 86400e3)) { J(res, 429, { error: 'You have reached your daily read-aloud limit (30 per account). Please try again tomorrow.' }); return; }
      if (LIM.day('tts', 400)) { J(res, 429, { error: 'Daily free read-aloud limit reached. Please try again tomorrow.' }); return; }
      try {
        const r = await synthTts(text, voice, rate, 25000);
        res.writeHead(200, { 'content-type': 'audio/mpeg', 'cache-control': 'no-store', 'content-length': r.buf.length });
        res.end(r.buf);
      } catch (e) {
        J(res, 502, { error: 'Read aloud is unavailable right now. Please try again.' });
      }
    });
    return true;
  }
  if (req.method === 'GET' && u === '/api/image/get') {
    const id = (String(req.url).match(/[?&]id=([a-f0-9]{16})/) || [])[1];
    if (!id) { J(res, 400, { error: 'bad id' }); return true; }
    let d = null, owners = null; try { if (rc) { d = await rc(['GET', 'img:' + id]); owners = await rc(['SMEMBERS', 'imgown:' + id]); } } catch { }
    if (!d) { J(res, 404, { error: 'Image not found or expired' }); return true; }
    if (owners && owners.length && (!uid || owners.indexOf(uid) < 0)) { J(res, uid ? 404 : 401, { error: uid ? 'Image not found or expired' : 'Sign in to view this image.' }); return true; }
    if (!owners || !owners.length) { J(res, 404, { error: 'Image not found or expired' }); return true; }
    const b64 = String(d).replace(/^data:image\/[a-z]+;base64,/, '');
    const buf = Buffer.from(b64, 'base64');
    res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=604800', 'content-length': buf.length });
    res.end(buf); return true;
  }
  if (req.method === 'POST' && u === '/api/image') {
    if (LIM.hit('img-ip:' + ip, 20, 3600e3)) { J(res, 429, { error: 'Too many images. Please try again shortly.' }); return true; }
    let b = '', big = false;
    req.on('data', c => { b += c; if (b.length > 4000) { big = true; req.destroy(); } });
    req.on('end', async () => {
      if (big) return;
      try { const j = JSON.parse(b || '{}'); const r = await imageGen(j.prompt, j.size, uid); J(res, r.ok ? 200 : (r.auth ? 401 : 502), r); }
      catch (e) { J(res, 400, { error: 'Bad request.' }); }
    });
    return true;
  }
  if (req.method === 'POST' && u === '/api/crash') {
    if (LIM.hit('crash-ip:' + ip, 20, 3600e3)) { J(res, 429, { error: 'Too many reports.' }); return true; }
    let b = '', big = false;
    req.on('data', c => { b += c; if (b.length > 14000) { big = true; req.destroy(); } });
    req.on('end', async () => {
      if (big) return;
      try {
        const j = JSON.parse(b || '{}');
        const rec = { at: Date.now(), stack: clip(j.stack || j.stacktrace, 8000), appVersion: clip(j.appVersion || j.version, 40), device: clip(j.device, 120), os: clip(j.os, 40), thread: clip(j.thread, 60) };
        if (!rec.stack) return J(res, 400, { error: 'stack is required' });
        console.log('CRASH', JSON.stringify(rec).slice(0, 3000));
        try { if (rc) { await rc(['LPUSH', 'crash:log', JSON.stringify(rec)]); await rc(['LTRIM', 'crash:log', 0, 199]); await rc(['EXPIRE', 'crash:log', 30 * 86400]); } } catch {}
        J(res, 200, { ok: true });
      } catch { J(res, 400, { error: 'Bad request.' }); }
    });
    return true;
  }
  return false;
}

const TTS_VOICES = [
  'hi-IN-SwaraNeural', 'hi-IN-MadhurNeural',
  'ur-PK-UzmaNeural', 'ur-PK-AsadNeural', 'ur-IN-GulNeural', 'ur-IN-SalmanNeural',
  'en-US-EmmaMultilingualNeural', 'en-US-AndrewMultilingualNeural', 'en-US-AvaMultilingualNeural', 'en-US-BrianMultilingualNeural',
  'en-IN-NeerjaNeural', 'en-IN-PrabhatNeural', 'en-GB-SoniaNeural',
];
// --- read-aloud TTS: free Edge neural voices endpoint (unofficial, may break; client falls back to on-device TTS)
const TTS_TLS = require('tls'), TTS_CRYPTO = require('crypto');
// Node port of edge_tts drm.py v2 Sec-MS-GEC token (BigInt transliteration).
const TTS_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const MASK = 0xFFFFFFFFn;
const U32 = (x) => x & MASK;

const SHA256_INITIAL = [0x6A09E667n,0xBB67AE85n,0x3C6EF372n,0xA54FF53An,0x510E527Fn,0x9B05688Cn,0x1F83D9ABn,0x5BE0CD19n];
const SHA256_STATE = [0xFD9FBEA2n,0x91243CE7n,0xBE499094n,0xCD2E1E0An,0x6C006F49n,0x04BD35ABn,0xFEB0A7E4n,0x03EFFBD2n];
const SHA256_SCHEDULE = [0xEB24BF9En,0x1558691Fn,0xA0C09EE2n,0x0CFA32BAn,0xA622EE8Cn,0xD1DD9491n,0xC0DD25A0n,0xF9E70AB6n,0xF0C31573n,0x7058CE4En,0x7188E606n,0x00E5AB33n,0xD258B060n,0x72766564n];
const SHA256_ROUND_CONSTANTS = [0x428A2F98n,0x71374491n,0xB5C0FBCFn,0xE9B5DBA5n,0x3956C25Bn,0x59F111F1n,0x923F82A4n,0xAB1C5ED5n,0xD807AA98n,0x12835B01n,0x243185BEn,0x550C7DC3n,0x72BE5D74n,0x80DEB1FEn,0x9BDC06A7n,0xC19BF174n,0xE49B69C1n,0xEFBE4786n,0x0FC19DC6n,0x240CA1CCn,0x2DE92C6Fn,0x4A7484AAn,0x5CB0A9DCn,0x76F988DAn,0x983E5152n,0xA831C66Dn,0xB00327C8n,0xBF597FC7n,0xC6E00BF3n,0xD5A79147n,0x06CA6351n,0x14292967n,0x27B70A85n,0x2E1B2138n,0x4D2C6DFCn,0x53380D13n,0x650A7354n,0x766A0ABBn,0x81C2C92En,0xA92722C5n];
// NOTE: corrected below from source list (index 47 onward)
const RC = [0x428A2F98n,0x71374491n,0xB5C0FBCFn,0xE9B5DBA5n,0x3956C25Bn,0x59F111F1n,0x923F82A4n,0xAB1C5ED5n,0xD807AA98n,0x12835B01n,0x243185BEn,0x550C7DC3n,0x72BE5D74n,0x80DEB1FEn,0x9BDC06A7n,0xC19BF174n,0xE49B69C1n,0xEFBE4786n,0x0FC19DC6n,0x240CA1CCn,0x2DE92C6Fn,0x4A7484AAn,0x5CB0A9DCn,0x76F988DAn,0x983E5152n,0xA831C66Dn,0xB00327C8n,0xBF597FC7n,0xC6E00BF3n,0xD5A79147n,0x06CA6351n,0x14292967n,0x27B70A85n,0x2E1B2138n,0x4D2C6DFCn,0x53380D13n,0x650A7354n,0x766A0ABBn,0x81C2C92En,0x92722C85n,0xA2BFE8A1n,0xA81A664Bn,0xC24B8B70n,0xC76C51A3n,0xD192E819n,0xD6990624n,0xF40E3585n,0x106AA070n,0x19A4C116n,0x1E376C08n,0x2748774Cn,0x34B0BCB5n,0x391C0CB3n,0x4ED8AA4An,0x5B9CCA4Fn,0x682E6FF3n,0x748F82EEn,0x78A5636Fn,0x84C87814n,0x8CC70208n,0x90BEFFFAn,0xA4506CEBn,0xBEF9A3F7n,0xC67178F2n];
const SHA256_ADJUSTMENT = 0xC9DC06A7n;
const SHA256_BLOCK_CONSTANTS = RC.slice(0, 14).concat([SHA256_ADJUSTMENT], RC.slice(15));
const SHA256_SIGMA0_ADJUSTMENT = 0x059C0B80n;
const SHA256_SIGMA1_ADJUSTMENT = 0x000B92C0n;

const CS64_COEFFICIENTS = [
  [0xE82E91B1n,0xB32700D0n],[0x44DE24C6n,0x88DFF51Dn],[0x3BEB65BCn,0x29514038n],[0xC89C5933n,0xB328CBDFn],
  [0x8D1EC211n,0xD405B4D5n],[0x314EF5D5n,0x26E55F3Cn],[0xE92491B1n,0x607801C6n],[0xF0A5B9D5n,0x82B2C1FBn],
  [0x06064CF3n,0xFA51A3DAn],[0xDA79FA60n,0x207CC464n],[0xBED20560n,0x3C3C74F3n],[0x89F9C9F8n,0xD2D14B61n],
  [0x35FA38C6n,0xBB04A2C1n],[0xCB49E3C6n,0xC5626167n]];
const CS64_FACTOR = 0x82893933n;
const CS64_ADJUSTMENT0 = 0xF2F90B1An;
const CS64_ADJUSTMENT1 = 0x0B1A0000n;

function rol16(v) { v &= MASK; return ((v << 16n) | (v >> 16n)) & MASK; }

function wordsLe4Even(buf) {
  const pad = (4 - (buf.length % 4)) % 4;
  const b = pad ? Buffer.concat([buf, Buffer.alloc(pad)]) : buf;
  if (!b.length) return [];
  const w = [];
  for (let i = 0; i < b.length; i += 4) w.push(BigInt(b.readUInt32LE(i)));
  if (w.length % 2) w.push(0n);
  return w;
}

function sigma0(v) { return U32((v >> 7n) ^ (v << 25n) ^ (v >> 18n) ^ (v << 14n) ^ (v >> 3n)); }
function sigma1(v) { return U32((v >> 17n) ^ (v << 15n) ^ (v >> 19n) ^ (v << 13n) ^ (v >> 10n)); }

function sha256Rounds(state, words, firstRound) {
  firstRound = firstRound || 0;
  let [a,b,c,d,e,f,g,h] = state;
  const constants = firstRound === 14 ? SHA256_BLOCK_CONSTANTS : RC;
  const aligned = Math.min(64, Math.floor((firstRound + 7) / 8) * 8);
  for (let i = firstRound; i < aligned; i++) {
    const rotE = e * 0x100000001n, rotA = a * 0x100000001n;
    const t1 = h + ((rotE >> 6n) ^ (rotE >> 11n) ^ (rotE >> 25n)) + (g ^ (e & (f ^ g))) + constants[i] + words[i];
    const t2 = ((rotA >> 2n) ^ (rotA >> 13n) ^ (rotA >> 22n)) + ((a & b) | (c & (a | b)));
    [a,b,c,d,e,f,g,h] = [U32(t1+t2), a, b, c, U32(d+t1), e, f, g];
  }
  for (let i = aligned; i < 64; i += 8) {
    let rotE = e * 0x100000001n, rotA = a * 0x100000001n;
    let t1 = h + ((rotE >> 6n) ^ (rotE >> 11n) ^ (rotE >> 25n)) + (g ^ (e & (f ^ g))) + constants[i] + words[i];
    d = U32(d + t1);
    h = U32(t1 + ((rotA >> 2n) ^ (rotA >> 13n) ^ (rotA >> 22n)) + ((a & b) | (c & (a | b))));
    rotE = d * 0x100000001n; rotA = h * 0x100000001n;
    t1 = g + ((rotE >> 6n) ^ (rotE >> 11n) ^ (rotE >> 25n)) + (f ^ (d & (e ^ f))) + constants[i+1] + words[i+1];
    c = U32(c + t1);
    g = U32(t1 + ((rotA >> 2n) ^ (rotA >> 13n) ^ (rotA >> 22n)) + ((h & a) | (b & (h | a))));
    rotE = c * 0x100000001n; rotA = g * 0x100000001n;
    t1 = f + ((rotE >> 6n) ^ (rotE >> 11n) ^ (rotE >> 25n)) + (e ^ (c & (d ^ e))) + constants[i+2] + words[i+2];
    b = U32(b + t1);
    f = U32(t1 + ((rotA >> 2n) ^ (rotA >> 13n) ^ (rotA >> 22n)) + ((g & h) | (a & (g | h))));
    rotE = b * 0x100000001n; rotA = f * 0x100000001n;
    t1 = e + ((rotE >> 6n) ^ (rotE >> 11n) ^ (rotE >> 25n)) + (d ^ (b & (c ^ d))) + constants[i+3] + words[i+3];
    a = U32(a + t1);
    e = U32(t1 + ((rotA >> 2n) ^ (rotA >> 13n) ^ (rotA >> 22n)) + ((f & g) | (h & (f | g))));
    rotE = a * 0x100000001n; rotA = e * 0x100000001n;
    t1 = d + ((rotE >> 6n) ^ (rotE >> 11n) ^ (rotE >> 25n)) + (c ^ (a & (b ^ c))) + constants[i+4] + words[i+4];
    h = U32(h + t1);
    d = U32(t1 + ((rotA >> 2n) ^ (rotA >> 13n) ^ (rotA >> 22n)) + ((e & f) | (g & (e | f))));
    rotE = h * 0x100000001n; rotA = d * 0x100000001n;
    t1 = c + ((rotE >> 6n) ^ (rotE >> 11n) ^ (rotE >> 25n)) + (b ^ (h & (a ^ b))) + constants[i+5] + words[i+5];
    g = U32(g + t1);
    c = U32(t1 + ((rotA >> 2n) ^ (rotA >> 13n) ^ (rotA >> 22n)) + ((d & e) | (f & (d | e))));
    rotE = g * 0x100000001n; rotA = c * 0x100000001n;
    t1 = b + ((rotE >> 6n) ^ (rotE >> 11n) ^ (rotE >> 25n)) + (a ^ (g & (h ^ a))) + constants[i+6] + words[i+6];
    f = U32(f + t1);
    b = U32(t1 + ((rotA >> 2n) ^ (rotA >> 13n) ^ (rotA >> 22n)) + ((c & d) | (e & (c | d))));
    rotE = f * 0x100000001n; rotA = b * 0x100000001n;
    t1 = a + ((rotE >> 6n) ^ (rotE >> 11n) ^ (rotE >> 25n)) + (h ^ (f & (g ^ h))) + constants[i+7] + words[i+7];
    e = U32(e + t1);
    a = U32(t1 + ((rotA >> 2n) ^ (rotA >> 13n) ^ (rotA >> 22n)) + ((b & c) | (d & (b | c))));
  }
  return [a,b,c,d,e,f,g,h];
}

function expandSchedule(words, firstWord) {
  firstWord = firstWord || 16;
  for (let i = firstWord; i < 64; i++) {
    const x = words[i-2], y = words[i-15];
    const s1 = (x >> 17n) ^ (x << 15n) ^ (x >> 19n) ^ (x << 13n) ^ (x >> 10n);
    const s0 = (y >> 7n) ^ (y << 25n) ^ (y >> 18n) ^ (y << 14n) ^ (y >> 3n);
    words.push(U32(s1 + words[i-7] + s0 + words[i-16]));
  }
}

function sha256Init(data) {
  // data: Buffer of first 7 bytes
  const words = new Array(14).fill(0n);
  words.push(BigInt(parseInt(data.slice(0,3).toString('hex'), 16)));
  words.push(BigInt(data.readUInt32BE(3)));
  for (let i = 16; i < 30; i++) {
    let value = SHA256_SCHEDULE[i - 16];
    if (i - 2 >= 14) value += (i === 16) ? (sigma1(words[i-2]) ^ SHA256_SIGMA1_ADJUSTMENT) : sigma1(words[i-2]);
    if (i - 7 >= 14) value += words[i-7];
    if (i - 15 >= 14) value += (i === 29) ? (sigma0(words[i-15]) ^ SHA256_SIGMA0_ADJUSTMENT) : sigma0(words[i-15]);
    words.push(U32(value));
  }
  words.push(U32(sigma1(words[28]) + words[23] + sigma0(words[15]) + words[14] + SHA256_ADJUSTMENT - RC[14]));
  expandSchedule(words, 31);
  const working = sha256Rounds(SHA256_STATE, words, 14);
  return SHA256_INITIAL.map((x, i) => U32(x + working[i]));
}

function sha256Digest(data) {
  // data: full token buffer (>= 7 bytes)
  const length = 57 + data.length;
  const zeroPad = ((55 - length) % 64 + 64) % 64;
  const lenBuf = Buffer.alloc(8); lenBuf.writeBigUInt64BE(BigInt(length * 8));
  const padded = Buffer.concat([data.slice(7), Buffer.from([0x80]), Buffer.alloc(zeroPad), lenBuf]);
  let state = sha256Init(data.slice(0, 7));
  for (let off = 0; off < padded.length; off += 64) {
    const words = [];
    for (let i = 0; i < 16; i++) words.push(BigInt(padded.readUInt32BE(off + i * 4)));
    expandSchedule(words);
    const working = sha256Rounds(state, words);
    state = state.map((x, i) => U32(x + working[i]));
  }
  const out = Buffer.alloc(32);
  state.forEach((x, i) => out.writeUInt32BE(Number(x), i * 4));
  return out;
}

function cs64Digest(data, digest) {
  let keyA = BigInt(digest.readUInt32LE(0)) | 1n;
  let keyB = BigInt(digest.readUInt32LE(4)) | 1n;
  const factors = [U32(keyA * CS64_FACTOR), U32(keyB * CS64_FACTOR)];
  const terms = CS64_COEFFICIENTS.map((c, i) => U32(c[0] * factors[i % 2]));
  const offsets = CS64_COEFFICIENTS.map(c => c[1]);
  const dataWords = wordsLe4Even(Buffer.concat([Buffer.from([0]), data]));
  dataWords.forEach((word, index) => {
    let term = word * (index % 2 === 0 ? keyA : keyB);
    let offset = rol16(word) * (index % 2 === 0 ? 0xEF0569FBn : 0xC31713DBn);
    if (index === 0) { term += CS64_ADJUSTMENT0 * factors[0]; offset += CS64_ADJUSTMENT1; }
    terms.push(U32(term));
    offsets.push(U32(offset));
  });
  let swapAcc = 0n, swapLast = 0n, state = 0n, acc = 0n;
  for (let i = 0; i < terms.length; i += 2) {
    const x = terms[i], y = terms[i+1];
    let t = rol16(U32(offsets[i] + x));
    let q = U32(t * 0x76F50F34n);
    swapAcc += U32(rol16(q) * 0xC3EFEA97n + q);
    t = rol16(U32(offsets[i+1] + y));
    q = U32(t * 0x1881CE3Cn);
    swapLast = U32(rol16(q) * 0x35BD1EC9n + q);
    swapAcc = U32(swapAcc + swapLast);

    state = U32(state * keyA + x);
    state = U32(rol16(state) * 0xCF98B111n);
    state = U32(rol16(state) * 0x87085B9Fn);
    state = U32(rol16(state) * 0x12CEB96Dn);
    state = U32(rol16(state) * 0x257E1D83n);
    acc += state;
    t = U32(state * keyB + y);
    t = U32(rol16(t) * 0xA27416F5n);
    t = U32(rol16(t) * 0xD38396FFn);
    state = U32(rol16(U32(rol16(t) * 0x7C932B89n)) * 0xBFA49F69n);
    acc = U32(acc + state);
  }
  return [swapLast ^ state, swapAcc ^ acc];
}

function tokenHash(data) {
  const digest = sha256Digest(data);
  const [c0, c1] = cs64Digest(data, digest);
  const cs64buf = Buffer.alloc(8);
  cs64buf.writeUInt32LE(Number(c0), 0); cs64buf.writeUInt32LE(Number(c1), 4);
  return [cs64buf.toString('hex').toUpperCase(), digest.toString('hex').toUpperCase()];
}

function secMsGec(unixTimestamp) {
  let ticks = unixTimestamp !== undefined ? unixTimestamp : Date.now() / 1000;
  ticks += 11644473600;
  ticks -= ticks % 300;
  ticks *= 1e7;
  const str = ticks.toFixed(0) + TTS_TOKEN;
  const [cs64, sha] = tokenHash(Buffer.from(str, 'ascii'));
  return cs64 + '-' + sha;
}

// Minimal Edge read-aloud TTS client over raw TLS. No dependencies.
'use strict';
const tls = require('tls');
const crypto = require('crypto');


const TTS_HOST = 'speech.platform.bing.com';
const CHROME_VER = '143.0.3650.75';

function hex(n) { return crypto.randomBytes(n).toString('hex'); }
function jsDate() { return new Date().toUTCString().replace('GMT', 'GMT+0000 (Coordinated Universal Time)'); }
function xmlEsc(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

// Encode one client WebSocket frame (masked, as required of clients).
function wsFrame(payload, opcode) {
  const mask = crypto.randomBytes(4);
  const len = payload.length;
  let head;
  if (len < 126) { head = Buffer.from([0x80 | opcode, 0x80 | len]); }
  else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | opcode; head[1] = 0x80 | 126; head.writeUInt16BE(len, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x80 | opcode; head[1] = 0x80 | 127; head.writeBigUInt64BE(BigInt(len), 2); }
  const masked = Buffer.from(payload);
  for (let i = 0; i < masked.length; i++) masked[i] ^= mask[i & 3];
  return Buffer.concat([head, mask, masked]);
}

// Incremental server-frame parser (server frames are unmasked).
function frameParser(onFrame) {
  let buf = Buffer.alloc(0);
  return (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    for (;;) {
      if (buf.length < 2) return;
      const fin = (buf[0] & 0x80) !== 0;
      const opcode = buf[0] & 0x0f;
      const masked = (buf[1] & 0x80) !== 0; // server must not mask
      let len = buf[1] & 0x7f, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      let maskKey = null;
      if (masked) { if (buf.length < off + 4) return; maskKey = buf.slice(off, off + 4); off += 4; }
      if (buf.length < off + len) return;
      let payload = buf.slice(off, off + len);
      if (maskKey) { payload = Buffer.from(payload); for (let i = 0; i < payload.length; i++) payload[i] ^= maskKey[i & 3]; }
      buf = buf.slice(off + len);
      onFrame({ fin, opcode, payload });
    }
  };
}

/**
 * Synthesize text to an mp3 Buffer. Returns { ok, buf, ms } or throws on failure.
 * voice: e.g. 'en-US-EmmaMultilingualNeural'. rate: e.g. '+0%'.
 */
function synthTts(text, voice, rate, timeoutMs) {
  rate = rate || '+0%';
  const deadline = Date.now() + (timeoutMs || 30000);
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const path = '/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken=' + TTS_TOKEN
      + '&ConnectionId=' + hex(16) + '&Sec-MS-GEC=' + secMsGec() + '&Sec-MS-GEC-Version=2-' + CHROME_VER;
    const key = crypto.randomBytes(16).toString('base64');
    const sock = tls.connect(443, TTS_HOST, { servername: TTS_HOST });
    const audio = [];
    let handshook = false, turnEnded = false, settled = false;
    let fragments = [];
    const fail = (msg) => { if (!settled) { settled = true; try { sock.destroy(); } catch {} reject(new Error(msg)); } };
    const timer = setInterval(() => {
      if (Date.now() > deadline) { clearInterval(timer); fail('tts timeout'); }
    }, 500);
    const succeed = () => {
      if (settled) return;
      settled = true; clearInterval(timer);
      try { sock.end(); } catch {}
      resolve({ ok: true, buf: Buffer.concat(audio), ms: Date.now() - t0 });
    };
    const parse = frameParser(({ fin, opcode, payload }) => {
      if (opcode === 0x8) { // close
        if (!turnEnded) fail('closed before turn.end'); else succeed();
        return;
      }
      if (opcode === 0x9) { try { sock.write(wsFrame(payload, 0xA)); } catch {} return; } // ping -> pong
      if (opcode === 0x1 || opcode === 0x2 || opcode === 0x0) {
        fragments.push(payload);
        if (!fin) return;
        const full = Buffer.concat(fragments); fragments = [];
        if (full.length >= 2 && full.readUInt16BE(0) <= full.length - 2) {
          // binary message: 2-byte header length, then headers, then body
          const hlen = full.readUInt16BE(0);
          const head = full.slice(2, 2 + hlen).toString('latin1');
          if (head.includes('Path:audio\r\n') || head.startsWith('Path:audio')) {
            const body = full.slice(2 + hlen);
            if (body.length) audio.push(body);
            return;
          }
        }
        const txt = full.toString('utf8');
        if (txt.includes('Path:turn.end')) { turnEnded = true; succeed(); }
        return;
      }
    });
    sock.on('connect', () => {
      const req = 'GET ' + path + ' HTTP/1.1\r\n'
        + 'Host: ' + TTS_HOST + '\r\n'
        + 'Connection: Upgrade\r\n'
        + 'Upgrade: websocket\r\n'
        + 'Sec-WebSocket-Version: 13\r\n'
        + 'Sec-WebSocket-Key: ' + key + '\r\n'
        + 'User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/' + CHROME_VER.split('.')[0] + '.0.0.0 Safari/537.36 Edg/' + CHROME_VER.split('.')[0] + '.0.0.0\r\n'
        + 'Origin: chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold\r\n'
        + 'Accept-Encoding: gzip, deflate, br, zstd\r\n'
        + 'Accept-Language: en-US,en;q=0.9\r\n'
        + 'Cookie: muid=' + hex(16).toUpperCase() + ';\r\n'
        + '\r\n';
      sock.write(req);
    });
    let hsBuf = '';
    sock.on('data', (chunk) => {
      if (!handshook) {
        hsBuf += chunk.toString('latin1');
        const idx = hsBuf.indexOf('\r\n\r\n');
        if (idx === -1) { if (hsBuf.length > 8192) fail('bad handshake'); return; }
        const head = hsBuf.slice(0, idx);
        handshook = true;
        if (!head.startsWith('HTTP/1.1 101')) { fail('handshake: ' + head.split('\r\n')[0]); return; }
        // send speech.config then ssml
        sock.write(wsFrame(Buffer.from(
          'X-Timestamp:' + jsDate() + '\r\n'
          + 'Content-Type:application/json; charset=utf-8\r\n'
          + 'Path:speech.config\r\n\r\n'
          + '{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"true","wordBoundaryEnabled":"false"},"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}\r\n', 'utf8'), 0x1));
        const ssml = '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-US"><voice name="' + voice + '"><prosody pitch="+0Hz" rate="' + rate + '" volume="+0%">' + xmlEsc(text) + '</prosody></voice></speak>';
        sock.write(wsFrame(Buffer.from(
          'X-RequestId:' + hex(16) + '\r\n'
          + 'Content-Type:application/ssml+xml\r\n'
          + 'X-Timestamp:' + jsDate() + 'Z\r\n'
          + 'Path:ssml\r\n\r\n' + ssml + '\r\n', 'utf8'), 0x1));
        const rest = Buffer.from(hsBuf.slice(idx + 4), 'latin1');
        if (rest.length) parse(rest);
        return;
      }
      parse(chunk);
    });
    sock.on('error', (e) => fail('socket: ' + e.message));
    sock.on('close', () => { if (!settled) { if (turnEnded) succeed(); else fail('closed early'); } });
  });
}


// --- end TTS block

module.exports = { init, handle, VERSION, imageGen };
