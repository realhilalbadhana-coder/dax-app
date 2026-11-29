// DAX accounts: username+password (scrypt), Redis sessions, HttpOnly cookie + Bearer, recovery codes.
const crypto = require('crypto');
let rc = null; const AUTHU = new Map();
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const scrypt = (p, salt) => new Promise((ok, no) => crypto.scrypt(p, salt, 64, { N: 16384, r: 8, p: 1 }, (e, k) => e ? no(e) : ok(k)));
const J = (res, code, o, extra) => { res.writeHead(code, Object.assign({ 'content-type': 'application/json' }, extra || {})); res.end(JSON.stringify(o)); };
const uname = u => String(u || '').trim().toLowerCase();
const okName = u => /^[a-z0-9_.-]{3,24}$/.test(u);
const SESS_TTL = 60 * 86400;
function tokenOf(req) { const a = req.headers.authorization || ''; if (/^Bearer /i.test(a)) return a.slice(7).trim(); const m = /(?:^|;\s*)dax_auth=([a-f0-9]{64})/.exec(req.headers.cookie || ''); return m ? m[1] : ''; }
async function sessUid(tok) { if (!tok || !/^[a-f0-9]{64}$/.test(tok)) return null; try { return await rc(['GET', 'sess:' + sha(tok)]) || null } catch { return null } }
async function newSess(uid) { const tok = crypto.randomBytes(32).toString('hex'); await rc(['SET', 'sess:' + sha(tok), uid, 'EX', SESS_TTL]); return tok; }
const cookie = tok => 'dax_auth=' + tok + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' + SESS_TTL;
async function limit(key, max, secs) { try { const n = await rc(['INCR', key]); if (n === 1) await rc(['EXPIRE', key, secs]); return n > max } catch { return false } }
function codes() { return Array.from({ length: 8 }, () => crypto.randomBytes(5).toString('hex')) }
async function mkUser(name, pw) {
  const salt = crypto.randomBytes(16).toString('hex'); const hash = (await scrypt(pw, salt)).toString('hex');
  const id = 'u' + crypto.randomBytes(8).toString('hex'); const rcodes = codes();
  const rec = { id, name, salt, hash, rec: rcodes.map(sha), created: Date.now() };
  const ok = await rc(['SETNX', 'user:' + name, JSON.stringify(rec)]); if (!ok) return null;
  await rc(['SET', 'uid:' + id, name]); return { rec, rcodes };
}
async function importGh(g, uid) {
  const src = 'gh:' + g; const done = { copied: [], skipped: [] };
  const keys = ['mem:' + src, 'chats:' + src, 'all:' + src]; let cur = '0';
  for (const pat of ['c:' + src + ':*', 'sum:' + src + ':*']) { cur = '0'; do { const r = await rc(['SCAN', cur, 'MATCH', pat, 'COUNT', 200]); cur = r[0]; keys.push(...r[1]) } while (cur !== '0') }
  for (const k of keys) {
    const dst = k.replace(src, uid); const had = await rc(['EXISTS', dst]);
    if (had) { done.skipped.push(k.split(':')[0]); continue }
    if (!(await rc(['EXISTS', k]))) continue;
    await rc(['COPY', k, 'bak:' + k]); const ok = await rc(['COPY', k, dst]); if (ok) done.copied.push(k.split(':')[0]);
  }
  return done;
}
// Sign in with a verified GitHub login: reuse the linked account, or create one and attach the old gh:<login> memory.
async function ghSignin(g) {
  let uid = await rc(['GET', 'ghlink:' + g]); let created = false, copied = 0;
  if (!uid) {
    uid = 'u' + crypto.randomBytes(8).toString('hex'); let nm = 'gh_' + String(g).toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 20);
    const mk = n => rc(['SETNX', 'user:' + n, JSON.stringify({ id: uid, name: n, github: true, created: Date.now() })]);
    if (!(await mk(nm))) { nm += crypto.randomBytes(2).toString('hex'); await mk(nm) }
    await rc(['SET', 'uid:' + uid, nm]); await rc(['SET', 'ghlink:' + g, uid]); created = true;
    try { copied = (await importGh(g, uid)).copied.length } catch (e) { console.log('gh import', e.message) }
  }
  const nm2 = await rc(['GET', 'uid:' + uid]); const tok = await newSess(uid);
  return { uid, name: nm2, tok, created, copied };
}
async function handle(req, res, body, ctx) {
  const u = req.url.split('?')[0]; const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  let j = {}; try { j = JSON.parse(body || '{}') } catch {}
  if (u === '/api/auth/me') { const uid = await sessUid(tokenOf(req)); if (!uid) return J(res, 200, { user: null }); const n = await rc(['GET', 'uid:' + uid]); return J(res, 200, { user: n ? { id: uid, name: n } : null }) }
  if (u === '/api/auth/logout') { const t = tokenOf(req); if (t) try { await rc(['DEL', 'sess:' + sha(t)]) } catch {} return J(res, 200, { ok: true }, { 'set-cookie': 'dax_auth=; Path=/; HttpOnly; Secure; Max-Age=0' }) }
  const GID = process.env.GOOGLE_CLIENT_ID, GSEC = process.env.GOOGLE_CLIENT_SECRET, GRU = 'https://dax-hilal.onrender.com/api/auth/google/callback';
  if (u === '/api/auth/google/start') {
    if (!GID || !GSEC) return J(res, 503, { error: 'Google sign-in not configured' });
    const st = crypto.randomBytes(16).toString('hex'); const cur = await sessUid(tokenOf(req));
    await rc(['SET', 'gst:' + st, cur || '-', 'EX', 600]);
    res.writeHead(302, { location: 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: GID, redirect_uri: GRU, response_type: 'code', scope: 'openid email profile', state: st, prompt: 'select_account' }) }); return res.end();
  }
  if (u === '/api/auth/google/callback') {
    const q = new URL(req.url, 'http://x').searchParams; const st = q.get('state') || '';
    const cur = /^[a-f0-9]{32}$/.test(st) ? await rc(['GET', 'gst:' + st]) : null; if (cur) await rc(['DEL', 'gst:' + st]);
    if (!cur || !q.get('code')) return J(res, 400, { error: 'Google sign-in failed or expired. Dobara try karo.' });
    try {
      const tr = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code: q.get('code'), client_id: GID, client_secret: GSEC, redirect_uri: GRU, grant_type: 'authorization_code' }), signal: AbortSignal.timeout(10000) });
      const tj = await tr.json(); if (!tj.id_token) throw new Error('no id_token');
      const pl = JSON.parse(Buffer.from(tj.id_token.split('.')[1], 'base64url').toString()); if (!pl.sub || pl.aud !== GID || pl.email_verified === false) throw new Error('bad token');
      let uid = await rc(['GET', 'glink:' + pl.sub]);
      if (cur !== '-') { if (uid && uid !== cur) return J(res, 409, { error: 'Ye Google account kisi aur account se linked hai' }); uid = cur; await rc(['SET', 'glink:' + pl.sub, uid]) }
      else if (!uid) {
        uid = 'u' + crypto.randomBytes(8).toString('hex'); let nm = 'g_' + String(pl.email || 'user').split('@')[0].toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 14);
        if (!(await rc(['SETNX', 'user:' + nm, JSON.stringify({ id: uid, name: nm, google: true, created: Date.now() })]))) nm += crypto.randomBytes(2).toString('hex');
        await rc(['SET', 'user:' + nm, JSON.stringify({ id: uid, name: nm, google: true, created: Date.now() }), 'NX']); await rc(['SET', 'uid:' + uid, nm]); await rc(['SET', 'glink:' + pl.sub, uid]);
      }
      const tok = await newSess(uid); res.writeHead(302, { location: '/', 'set-cookie': cookie(tok) }); return res.end();
    } catch (e) { console.log('google err', e.message); return J(res, 400, { error: 'Google sign-in failed' }) }
  }
  if (req.method !== 'POST') return J(res, 405, { error: 'POST only' });
  const name = uname(j.username), pw = String(j.password || '');
  if (u === '/api/auth/register') {
    if (await limit('rl:reg:' + ip, 10, 3600)) return J(res, 429, { error: 'Too many attempts, baad me try karo' });
    if (!okName(name)) return J(res, 400, { error: 'Username 3-24 chars: a-z, 0-9, _ . -' });
    if (pw.length < 8 || pw.length > 200) return J(res, 400, { error: 'Password kam se kam 8 characters ka ho' });
    const r = await mkUser(name, pw); if (!r) return J(res, 409, { error: 'Ye username le liya gaya hai' });
    const tok = await newSess(r.rec.id);
    return J(res, 200, { user: { id: r.rec.id, name }, token: tok, recoveryCodes: r.rcodes }, { 'set-cookie': cookie(tok) });
  }
  if (u === '/api/auth/login') {
    if (await limit('rl:log:' + ip, 20, 900) || await limit('rl:logu:' + name, 8, 900)) return J(res, 429, { error: 'Too many attempts, 15 min baad try karo' });
    const raw = await rc(['GET', 'user:' + name]); const rec = raw ? JSON.parse(raw) : null;
    const h = rec && rec.salt ? (await scrypt(pw, rec.salt)).toString('hex') : (await scrypt(pw, 'x')).toString('hex');
    if (!rec || !rec.hash || !crypto.timingSafeEqual(Buffer.from(h), Buffer.from(rec.hash))) return J(res, 401, { error: 'Username ya password galat hai' });
    const tok = await newSess(rec.id); return J(res, 200, { user: { id: rec.id, name }, token: tok }, { 'set-cookie': cookie(tok) });
  }
  if (u === '/api/auth/recover') {
    if (await limit('rl:rec:' + ip, 10, 3600) || await limit('rl:recu:' + name, 5, 3600)) return J(res, 429, { error: 'Too many attempts' });
    const raw = await rc(['GET', 'user:' + name]); const rec = raw ? JSON.parse(raw) : null; const c = sha(String(j.code || '').trim().toLowerCase());
    if (!rec || !rec.rec || !rec.rec.includes(c) || String(j.newPassword || '').length < 8) return J(res, 401, { error: 'Recovery code ya details galat hain (password 8+ chars)' });
    rec.rec = rec.rec.filter(x => x !== c); rec.salt = crypto.randomBytes(16).toString('hex'); rec.hash = (await scrypt(String(j.newPassword), rec.salt)).toString('hex');
    await rc(['SET', 'user:' + name, JSON.stringify(rec)]); const tok = await newSess(rec.id);
    return J(res, 200, { user: { id: rec.id, name }, token: tok, codesLeft: rec.rec.length }, { 'set-cookie': cookie(tok) });
  }
  if (u === '/api/auth/gh-login') { // sign in with GitHub: reuse the linked account or create one automatically
    const g = ctx && ctx.gh; if (!g) return J(res, 401, { error: 'GitHub not connected on this device', needConnect: true });
    if (await limit('rl:ghl:' + ip, 30, 900)) return J(res, 429, { error: 'Too many attempts' });
    const s = await ghSignin(g); return J(res, 200, { user: { id: s.uid, name: s.name }, token: s.tok, created: s.created, imported: s.copied }, { 'set-cookie': cookie(s.tok) });
  }
  if (u === '/api/auth/gh-link') { // logged-in user links current GitHub identity and copies its old data (backup kept)
    const uid = await sessUid(tokenOf(req)); if (!uid) return J(res, 401, { error: 'Pehle login karo' });
    const g = ctx && ctx.gh; if (!g) return J(res, 401, { error: 'Pehle GitHub connect karo (menu: GitHub)' });
    const ex = await rc(['GET', 'ghlink:' + g]); if (ex && ex !== uid) return J(res, 409, { error: 'Ye GitHub kisi aur account se linked hai' });
    const done = await importGh(g, uid);
    await rc(['SET', 'ghlink:' + g, uid]); return J(res, 200, { linked: g, copied: done.copied.length, skipped: done.skipped.length });
  }
  return J(res, 404, { error: 'not found' });
}
module.exports = { init: f => { rc = f }, ghSignin, cookie, handle, tokenOf, sessUid, AUTHU };
