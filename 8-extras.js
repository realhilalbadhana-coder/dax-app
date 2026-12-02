// DAX: small public endpoints: app version, crash reports, image generation.
const LIM = require('./lim');
const VERSION = { versionCode: 65, versionName: '5.9.10-native', apkUrl: 'https://github.com/realhilalbadhana-coder/dax-app/releases/download/v5.9.10-native/DAX-native-5.9.10.apk' };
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
async function handle(req, res, ip, uid) {
  const u = req.url.split('?')[0];
  if (req.method === 'GET' && u === '/api/app/version') { J(res, 200, VERSION); return true; }
  if (req.method === 'GET' && u === '/api/image/get') {
    const id = (String(req.url).match(/[?&]id=([a-f0-9]{16})/) || [])[1];
    if (!id) { J(res, 400, { error: 'bad id' }); return true; }
    let d = null, owners = null; try { if (rc) { d = await rc(['GET', 'img:' + id]); owners = await rc(['SMEMBERS', 'imgown:' + id]); } } catch { }
    if (!d) { J(res, 404, { error: 'Image not found or expired' }); return true; }
    if (owners && owners.length && (!uid || owners.indexOf(uid) < 0)) { J(res, uid ? 404 : 401, { error: uid ? 'Image not found or expired' : 'Sign in to view this image.' }); return true; }
    if ((!owners || !owners.length) && !uid) { J(res, 401, { error: 'Sign in to view images.' }); return true; }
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
module.exports = { init, handle, VERSION, imageGen };
