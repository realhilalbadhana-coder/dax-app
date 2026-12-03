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

// Email via Brevo (transactional API). Key only from env BREVO_API_KEY.
const SENDER = () => process.env.BREVO_SENDER || 'realhilalbadhana@gmail.com';
function mailHtml(title, code, minutes) {
  const pre = 'Your DAX code is ' + code + ' - it works for ' + minutes + ' minutes.';
  return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + title + '</title></head>'
    + '<body style="margin:0;padding:0;background:#f3f4f8;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">'
    + '<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">' + pre + '</div>'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f8;padding:32px 12px;"><tr><td align="center">'
    + '<table role="presentation" width="480" cellpadding="0" cellspacing="0" style="max-width:480px;width:100%;background:#ffffff;border:1px solid #e5e7f0;border-radius:14px;overflow:hidden;">'
    + '<tr><td style="padding:22px 32px;border-bottom:1px solid #eef0f6;"><table role="presentation" cellpadding="0" cellspacing="0"><tr>'
    + '<td><img src="https://dax-hilal.onrender.com/logo.png" width="30" height="30" alt="DAX" style="display:block;border-radius:8px;"></td>'
    + '<td style="padding-left:10px;font-size:17px;font-weight:700;color:#0f172a;letter-spacing:.5px;">DAX</td></tr></table></td></tr>'
    + '<tr><td style="padding:28px 32px 6px;font-size:20px;font-weight:700;color:#0f172a;">' + title + '</td></tr>'
    + '<tr><td style="padding:4px 32px 0;font-size:14px;line-height:21px;color:#4b5563;">Use this code to continue. It works for <b>' + minutes + ' minutes</b>.</td></tr>'
    + '<tr><td align="center" style="padding:22px 32px 8px;"><div style="display:inline-block;background:#eef2ff;border:1px solid #e0e7ff;border-radius:10px;padding:14px 34px;font-size:30px;font-weight:700;letter-spacing:9px;color:#4338ca;font-family:SFMono-Regular,Menlo,Consolas,monospace;">' + code + '</div></td></tr>'
    + '<tr><td style="padding:18px 32px 6px;font-size:13px;line-height:20px;color:#6b7280;">If you did not ask for this code, you can ignore this email. Someone may have typed your address by mistake. Never share this code with anyone.</td></tr>'
    + '<tr><td style="padding:18px 32px 26px;font-size:12px;line-height:18px;color:#9ca3af;border-top:1px solid #eef0f6;">DAX - your AI assistant &middot; <a href="https://dax-hilal.onrender.com" style="color:#6366f1;text-decoration:none;">dax-hilal.onrender.com</a><br>This is an automated security message, replies are not monitored.</td></tr>'
    + '</table></td></tr></table></body></html>';
}
function mailText(title, code, minutes) {
  return title + '\n\nYour DAX code: ' + code + '\nIt works for ' + minutes + ' minutes.\n\nIf you did not ask for it, ignore this email and never share the code with anyone.\n\n- DAX (automated security message, replies are not monitored)';
}
async function sendMail(to, subject, title, code, minutes) {
  const k = process.env.BREVO_API_KEY; if (!k) throw new Error('mail not configured');
  const r = await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', headers: { 'api-key': k, 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ sender: { name: 'DAX', email: SENDER() }, to: [{ email: to }], subject, textContent: mailText(title, code, minutes), htmlContent: mailHtml(title, code, minutes), tags: ['auth-code'] }) });
  if (!r.ok) throw new Error('brevo ' + r.status);
}
const code6 = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');
const okMail = e => /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(e) && e.length <= 254;
async function handle(req, res, body, ctx) {
  const u = req.url.split('?')[0]; const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  let j = {}; try { j = JSON.parse(body || '{}') } catch {}
  if (u === '/api/auth/me') { const uid = await sessUid(tokenOf(req)); if (!uid) return J(res, 200, { user: null }); const n = await rc(['GET', 'uid:' + uid]); return J(res, 200, { user: n ? { id: uid, name: n } : null }) }
  if (u === '/api/auth/logout') { const t = tokenOf(req); if (t) try { await rc(['DEL', 'sess:' + sha(t)]) } catch {} return J(res, 200, { ok: true }, { 'set-cookie': 'dax_auth=; Path=/; HttpOnly; Secure; Max-Age=0' }) }
  if (u === '/api/auth/delete') { // logged-in user deletes their own account + its data
    const t = tokenOf(req); const uid = await sessUid(t); if (!uid) return J(res, 401, { error: 'Please log in first' });
    if (await limit('rl:del:' + uid, 5, 3600)) return J(res, 429, { error: 'Too many attempts' });
    const nm = await rc(['GET', 'uid:' + uid]); if (!nm) return J(res, 404, { error: 'not found' });
    try { const rawU = await rc(['GET', 'user:' + nm]); const recU = rawU ? JSON.parse(rawU) : null; if (recU && recU.email) await rc(['DEL', 'email:' + sha(recU.email)]) } catch {}
    try { const cj = await rc(['GET', 'dax:conn_tokens']); const all = cj ? JSON.parse(cj) : null;
      if (all && typeof all === 'object') { const pref = sha('au_' + uid) + ':'; let ch = false; for (const k of Object.keys(all)) if (k.startsWith(pref)) { delete all[k]; ch = true } if (ch) await rc(['SET', 'dax:conn_tokens', JSON.stringify(all)]) }
    } catch (e) { console.log('del conn', e.message) }
    try { // also remove the social layer's data so the handle frees up and the profile disappears
      const praw = await rc(['GET', 'prof:' + uid]); const prof = praw ? JSON.parse(praw) : null;
      const h = prof && prof.handle;
      const dmk = (a, b) => [String(a), String(b)].sort().join('_');
      const cons = (await rc(['SMEMBERS', 'scon:' + uid])) || [];
      const others = new Set(cons.concat((await rc(['SMEMBERS', 'sin:' + uid])) || [], (await rc(['SMEMBERS', 'sout:' + uid])) || []));
      for (const t of others) { for (const s of ['scon:', 'sin:', 'sout:']) await rc(['SREM', s + t, uid]) }
      for (const b of ((await rc(['SMEMBERS', 'sblkby:' + uid])) || [])) await rc(['SREM', 'sblk:' + b, uid]);
      await rc(['DEL', 'sblk:' + uid]); await rc(['DEL', 'sblkby:' + uid]);
      for (const t of cons) { const ck = dmk(uid, t); for (const oid of ((await rc(['ZRANGE', 'dmz:' + ck, '0', '-1'])) || [])) { await rc(['DEL', 'dmi:' + ck + ':' + oid]); await rc(['DEL', 'dma:' + ck + ':' + oid]) } await rc(['DEL', 'dmh:' + ck]); await rc(['DEL', 'dmz:' + ck]); await rc(['DEL', 'dmv:' + ck]); await rc(['DEL', 'dmu:' + uid + ':' + ck]); await rc(['DEL', 'dmu:' + t + ':' + ck]) }
      await rc(['DEL', 'scon:' + uid]); await rc(['DEL', 'sin:' + uid]); await rc(['DEL', 'sout:' + uid]);
      try { const dg = prof && prof.phone ? String(prof.phone).replace(/\D/g, '') : ''; if (dg.length >= 8) await rc(['SREM', 'phx:' + sha('dax-contacts-v1:' + dg.slice(-10)), uid]) } catch {}
      await rc(['DEL', 'cimeta:' + uid]); for (const t of cons) await rc(['HDEL', 'dmf:' + t, uid]); await rc(['DEL', 'dmf:' + uid]);
      await rc(['DEL', 'prof:' + uid]); await rc(['DEL', 'dpimg:' + uid]); await rc(['DEL', 'lacc:' + uid]);
      await rc(['DEL', 'mem:' + uid]); await rc(['DEL', 'memoff:' + uid]); await rc(['DEL', 'memsum:' + uid]); await rc(['DEL', 'memsumg:' + uid]); await rc(['DEL', 'memclr:' + uid]); await rc(['DEL', 'chats:' + uid]); await rc(['DEL', 'all:' + uid]);
      for (const pat of ['c:' + uid + ':*', 'sum:' + uid + ':*']) { let cur2 = '0'; do { const rr = await rc(['SCAN', cur2, 'MATCH', pat, 'COUNT', 200]); cur2 = rr[0]; for (const k of rr[1]) await rc(['DEL', k]) } while (cur2 !== '0') }
      if (h && (await rc(['GET', 'handle:' + h])) === uid) await rc(['DEL', 'handle:' + h]);
    } catch (e) { console.log('del social', e.message) }
    await rc(['DEL', 'user:' + nm]); await rc(['DEL', 'uid:' + uid]); await rc(['DEL', 'ev:' + uid]); await rc(['DEL', 'rs:' + nm]);
    try { await rc(['DEL', 'sess:' + sha(t)]) } catch {}
    return J(res, 200, { ok: true, deleted: nm }, { 'set-cookie': 'dax_auth=; Path=/; HttpOnly; Secure; Max-Age=0' });
  }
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
    if (!cur || !q.get('code')) return J(res, 400, { error: 'Google sign-in failed or expired. Please try again.' });
    try {
      const tr = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code: q.get('code'), client_id: GID, client_secret: GSEC, redirect_uri: GRU, grant_type: 'authorization_code' }), signal: AbortSignal.timeout(10000) });
      const tj = await tr.json(); if (!tj.id_token) throw new Error('no id_token');
      const pl = JSON.parse(Buffer.from(tj.id_token.split('.')[1], 'base64url').toString()); if (!pl.sub || pl.aud !== GID || pl.email_verified === false) throw new Error('bad token');
      let uid = await rc(['GET', 'glink:' + pl.sub]);
      if (cur !== '-') { if (uid && uid !== cur) return J(res, 409, { error: 'This Google account is linked to another account' }); uid = cur; await rc(['SET', 'glink:' + pl.sub, uid]) }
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
    if (await limit('rl:reg:' + ip, 10, 3600)) return J(res, 429, { error: 'Too many attempts. Please try again later.' });
    if (!okName(name)) return J(res, 400, { error: 'Username 3-24 chars: a-z, 0-9, _ . -' });
    if (pw.length < 8 || pw.length > 200) return J(res, 400, { error: 'Password must be at least 8 characters' });
    const r = await mkUser(name, pw); if (!r) return J(res, 409, { error: 'This username is already taken' });
    const tok = await newSess(r.rec.id);
    return J(res, 200, { user: { id: r.rec.id, name }, token: tok, recoveryCodes: r.rcodes }, { 'set-cookie': cookie(tok) });
  }
  if (u === '/api/auth/login') {
    if (await limit('rl:log:' + ip, 20, 900) || await limit('rl:logu:' + name, 8, 900)) return J(res, 429, { error: 'Too many attempts. Please try again in 15 minutes.' });
    const raw = await rc(['GET', 'user:' + name]); const rec = raw ? JSON.parse(raw) : null;
    const h = rec && rec.salt ? (await scrypt(pw, rec.salt)).toString('hex') : (await scrypt(pw, 'x')).toString('hex');
    if (!rec || !rec.hash || !crypto.timingSafeEqual(Buffer.from(h), Buffer.from(rec.hash))) return J(res, 401, { error: 'Wrong username or password.' });
    const tok = await newSess(rec.id); return J(res, 200, { user: { id: rec.id, name }, token: tok }, { 'set-cookie': cookie(tok) });
  }
  if (u === '/api/auth/email/start') { // logged-in user adds an email: a 6-digit code is mailed to confirm it
    const uid = await sessUid(tokenOf(req)); if (!uid) return J(res, 401, { error: 'Please log in first' });
    const em = String(j.email || '').trim().toLowerCase(); if (!okMail(em)) return J(res, 400, { error: 'Enter a valid email address' });
    if (await limit('rl:em:' + uid, 5, 3600) || await limit('rl:emi:' + ip, 15, 3600)) return J(res, 429, { error: 'Too many attempts' });
    const c = code6(); await rc(['SET', 'ev:' + uid, JSON.stringify({ em, h: sha(c), n: 0 }), 'EX', 600]);
    try { await sendMail(em, c + ' is your DAX verification code', 'Your verification code', c, 10) } catch (e) { console.log('mail err', e.message); return J(res, 502, { error: 'Could not send the email. Please try again.' }) }
    return J(res, 200, { sent: true });
  }
  if (u === '/api/auth/email/verify') {
    const uid = await sessUid(tokenOf(req)); if (!uid) return J(res, 401, { error: 'Please log in first' });
    const raw = await rc(['GET', 'ev:' + uid]); const ev = raw ? JSON.parse(raw) : null;
    if (!ev || ev.n >= 5) return J(res, 400, { error: 'The code has expired. Please request a new one.' });
    if (sha(String(j.code || '').trim()) !== ev.h) { ev.n++; await rc(['SET', 'ev:' + uid, JSON.stringify(ev), 'EX', 600]); return J(res, 401, { error: 'Incorrect code' }) }
    const nm = await rc(['GET', 'uid:' + uid]); const ur = await rc(['GET', 'user:' + nm]); if (!ur) return J(res, 404, { error: 'not found' });
    const rec = JSON.parse(ur); rec.email = ev.em; await rc(['SET', 'user:' + nm, JSON.stringify(rec)]); await rc(['SET', 'email:' + sha(ev.em), nm]); await rc(['DEL', 'ev:' + uid]);
    return J(res, 200, { email: ev.em });
  }
  if (u === '/api/auth/email/remove') { // logged-in user removes their own recovery email
    const uid = await sessUid(tokenOf(req)); if (!uid) return J(res, 401, { error: 'Please log in first' });
    const nm = await rc(['GET', 'uid:' + uid]); const ur = nm ? await rc(['GET', 'user:' + nm]) : null; if (!ur) return J(res, 404, { error: 'not found' });
    const rec = JSON.parse(ur); if (rec.email) { const k = 'email:' + sha(rec.email); if ((await rc(['GET', k])) === nm) await rc(['DEL', k]); delete rec.email; await rc(['SET', 'user:' + nm, JSON.stringify(rec)]) }
    return J(res, 200, { removed: true });
  }
  if (u === '/api/auth/forgot') { // always the same answer, so it cannot be used to find who has an account
    if (await limit('rl:fg:' + ip, 10, 3600) || await limit('rl:fgu:' + name, 3, 3600)) return J(res, 429, { error: 'Too many attempts' });
    let nm = name; if (String(j.username || '').includes('@')) nm = (await rc(['GET', 'email:' + sha(String(j.username).trim().toLowerCase())])) || '';
    const raw = nm ? await rc(['GET', 'user:' + nm]) : null; const rec = raw ? JSON.parse(raw) : null;
    if (rec && rec.email) { const c = code6(); await rc(['SET', 'rs:' + nm, JSON.stringify({ h: sha(c), n: 0 }), 'EX', 900]); try { await sendMail(rec.email, c + ' is your DAX password reset code', 'Your password reset code', c, 15) } catch (e) { console.log('mail err', e.message) } }
    return J(res, 200, { ok: true, msg: 'If the account has a verified email, a code has been sent.' });
  }
  if (u === '/api/auth/reset') {
    if (await limit('rl:rs:' + ip, 10, 3600)) return J(res, 429, { error: 'Too many attempts' });
    let nm = name; if (String(j.username || '').includes('@')) nm = (await rc(['GET', 'email:' + sha(String(j.username).trim().toLowerCase())])) || '';
    const bad = () => J(res, 401, { error: 'The code or details are incorrect (password must be at least 8 characters)' });
    const raw = nm ? await rc(['GET', 'rs:' + nm]) : null; const rs = raw ? JSON.parse(raw) : null; const np = String(j.newPassword || '');
    if (!rs || rs.n >= 5 || np.length < 8 || np.length > 200) return bad();
    if (sha(String(j.code || '').trim()) !== rs.h) { rs.n++; await rc(['SET', 'rs:' + nm, JSON.stringify(rs), 'EX', 900]); return bad() }
    const ur = await rc(['GET', 'user:' + nm]); if (!ur) return bad(); const rec = JSON.parse(ur);
    rec.salt = crypto.randomBytes(16).toString('hex'); rec.hash = (await scrypt(np, rec.salt)).toString('hex');
    await rc(['SET', 'user:' + nm, JSON.stringify(rec)]); await rc(['DEL', 'rs:' + nm]); const tok = await newSess(rec.id);
    return J(res, 200, { user: { id: rec.id, name: nm }, token: tok }, { 'set-cookie': cookie(tok) });
  }
  if (u === '/api/auth/recover') {
    if (await limit('rl:rec:' + ip, 10, 3600) || await limit('rl:recu:' + name, 5, 3600)) return J(res, 429, { error: 'Too many attempts' });
    const raw = await rc(['GET', 'user:' + name]); const rec = raw ? JSON.parse(raw) : null; const c = sha(String(j.code || '').trim().toLowerCase());
    if (!rec || !rec.rec || !rec.rec.includes(c) || String(j.newPassword || '').length < 8) return J(res, 401, { error: 'The recovery code or details are incorrect (password must be at least 8 characters)' });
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
    const uid = await sessUid(tokenOf(req)); if (!uid) return J(res, 401, { error: 'Please log in first' });
    const g = ctx && ctx.gh; if (!g) return J(res, 401, { error: 'Connect GitHub first (menu: GitHub)' });
    const ex = await rc(['GET', 'ghlink:' + g]); if (ex && ex !== uid) return J(res, 409, { error: 'This GitHub account is linked to another account' });
    const done = await importGh(g, uid);
    await rc(['SET', 'ghlink:' + g, uid]); return J(res, 200, { linked: g, copied: done.copied.length, skipped: done.skipped.length });
  }
  return J(res, 404, { error: 'not found' });
}
module.exports = { init: f => { rc = f }, ghSignin, cookie, handle, tokenOf, sessUid, AUTHU };
