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
async function handle(req, res, body, ctx) {
  const u = req.url.split('?')[0]; const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  let j = {}; try { j = JSON.parse(body || '{}') } catch {}
  if (u === '/api/auth/me') { const uid = await sessUid(tokenOf(req)); if (!uid) return J(res, 200, { user: null }); const n = await rc(['GET', 'uid:' + uid]); return J(res, 200, { user: n ? { id: uid, name: n } : null }) }
  if (u === '/api/auth/logout') { const t = tokenOf(req); if (t) try { await rc(['DEL', 'sess:' + sha(t)]) } catch {} return J(res, 200, { ok: true }, { 'set-cookie': 'dax_auth=; Path=/; HttpOnly; Secure; Max-Age=0' }) }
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
    const h = rec ? (await scrypt(pw, rec.salt)).toString('hex') : (await scrypt(pw, 'x')).toString('hex');
    if (!rec || !crypto.timingSafeEqual(Buffer.from(h), Buffer.from(rec.hash))) return J(res, 401, { error: 'Username ya password galat hai' });
    const tok = await newSess(rec.id); return J(res, 200, { user: { id: rec.id, name }, token: tok }, { 'set-cookie': cookie(tok) });
  }
  if (u === '/api/auth/recover') {
    if (await limit('rl:rec:' + ip, 10, 3600) || await limit('rl:recu:' + name, 5, 3600)) return J(res, 429, { error: 'Too many attempts' });
    const raw = await rc(['GET', 'user:' + name]); const rec = raw ? JSON.parse(raw) : null; const c = sha(String(j.code || '').trim().toLowerCase());
    if (!rec || !rec.rec.includes(c) || String(j.newPassword || '').length < 8) return J(res, 401, { error: 'Recovery code ya details galat hain (password 8+ chars)' });
    rec.rec = rec.rec.filter(x => x !== c); rec.salt = crypto.randomBytes(16).toString('hex'); rec.hash = (await scrypt(String(j.newPassword), rec.salt)).toString('hex');
    await rc(['SET', 'user:' + name, JSON.stringify(rec)]); const tok = await newSess(rec.id);
    return J(res, 200, { user: { id: rec.id, name }, token: tok, codesLeft: rec.rec.length }, { 'set-cookie': cookie(tok) });
  }
  if (u === '/api/auth/gh-login') { // sign in with GitHub: only works for a GitHub identity already linked to an account
    const g = ctx && ctx.gh; if (!g) return J(res, 401, { error: 'Pehle GitHub connect karo (menu: GitHub)' });
    const uid = await rc(['GET', 'ghlink:' + g]); if (!uid) return J(res, 404, { error: 'Is GitHub se koi account linked nahi hai. Pehle login karke link karo.' });
    const n = await rc(['GET', 'uid:' + uid]); const tok = await newSess(uid); return J(res, 200, { user: { id: uid, name: n }, token: tok }, { 'set-cookie': cookie(tok) });
  }
  if (u === '/api/auth/gh-link') { // logged-in user links current GitHub identity and copies its old data (backup kept)
    const uid = await sessUid(tokenOf(req)); if (!uid) return J(res, 401, { error: 'Pehle login karo' });
    const g = ctx && ctx.gh; if (!g) return J(res, 401, { error: 'Pehle GitHub connect karo (menu: GitHub)' });
    const ex = await rc(['GET', 'ghlink:' + g]); if (ex && ex !== uid) return J(res, 409, { error: 'Ye GitHub kisi aur account se linked hai' });
    const src = 'gh:' + g; const done = { copied: [], skipped: [] };
    const keys = ['mem:' + src, 'chats:' + src, 'all:' + src]; let cur = '0';
    for (const pat of ['c:' + src + ':*', 'sum:' + src + ':*']) { cur = '0'; do { const r = await rc(['SCAN', cur, 'MATCH', pat, 'COUNT', 200]); cur = r[0]; keys.push(...r[1]) } while (cur !== '0') }
    for (const k of keys) {
      const dst = k.replace(src, uid); const had = await rc(['EXISTS', dst]);
      if (had) { done.skipped.push(k.split(':')[0]); continue }
      await rc(['COPY', k, 'bak:' + k]); const ok = await rc(['COPY', k, dst]); if (ok) done.copied.push(k.split(':')[0]);
    }
    await rc(['SET', 'ghlink:' + g, uid]); return J(res, 200, { linked: g, copied: done.copied.length, skipped: done.skipped.length });
  }
  return J(res, 404, { error: 'not found' });
}
module.exports = { init: f => { rc = f }, handle, tokenOf, sessUid, AUTHU };
