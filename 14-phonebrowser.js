'use strict';
// Phone browser relay: the user's own phone app (in-app WebView, Indian IP) answers the same open/act/read calls as the
// browser service. Commands are queued per USER; only that user's authenticated app can poll them or post results.
//   POST /api/phonebrowser/poll    -> {cmd:{id,method,path,body}} or {}   (long poll up to 25 s; marks the phone online for 40 s)
//   POST /api/phonebrowser/result  {id, status?, result}                  (result = same JSON the browser service returns)
const crypto = require('crypto');
const POLL_MS = 25000, ONLINE_MS = 40000, CMD_TTL = 90000, MAX_Q = 4, MAX_RESULT = 8e6;
const U = new Map();      // uid -> { q: [cmd], waiter: {res, t} | null, seen: ms }
const P = new Map();      // cmd id -> { uid, resolve, timer }
function st(uid) { let s = U.get(uid); if (!s) { s = { q: [], waiter: null, seen: 0 }; U.set(uid, s); } return s; }
function online(uid) { const s = uid && U.get(String(uid)); return !!(s && Date.now() - s.seen < ONLINE_MS); }
function send(res, o) { try { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); } catch {} }
function deliver(s) { if (s.waiter && s.q.length) { const w = s.waiter; s.waiter = null; clearTimeout(w.t); s.seen = Date.now(); const c = s.q.shift(); send(w.res, { cmd: c }); } }
// Server side: ask the phone to run one browser call and wait for its answer. Resolves {ok:true,status,json} or {ok:false,why}.
function dispatch(uid, method, path, body, waitMs) {
  uid = String(uid || ''); if (!uid) return Promise.resolve({ ok: false, why: 'no user' });
  if (!online(uid)) return Promise.resolve({ ok: false, why: 'offline' });
  const s = st(uid); if (s.q.length >= MAX_Q) return Promise.resolve({ ok: false, why: 'busy' });
  const id = crypto.randomBytes(12).toString('hex');
  return new Promise(resolve => {
    const timer = setTimeout(() => { P.delete(id); const i = s.q.findIndex(c => c.id === id); if (i >= 0) s.q.splice(i, 1); resolve({ ok: false, why: 'timeout' }); }, Math.min(waitMs || 60000, CMD_TTL));
    P.set(id, { uid, resolve, timer });
    s.q.push({ id, method: String(method).toUpperCase(), path: String(path), body: body == null ? null : body });
    deliver(s);
  });
}
function poll(uid, res) {
  uid = String(uid); const s = st(uid); s.seen = Date.now();
  if (s.waiter) { const w = s.waiter; s.waiter = null; clearTimeout(w.t); send(w.res, {}); }   // a newer poll replaces the old one
  if (s.q.length) { const c = s.q.shift(); return send(res, { cmd: c }); }
  const w = { res, t: setTimeout(() => { if (s.waiter === w) s.waiter = null; s.seen = Date.now(); send(res, {}); }, POLL_MS) };
  s.waiter = w; try { res.on('close', () => { if (s.waiter === w) { s.waiter = null; clearTimeout(w.t); } }); } catch {}
}
function result(uid, id, status, json) {
  const p = P.get(String(id)); if (!p || p.uid !== String(uid)) return false;   // unknown id or ANOTHER user's command: ignored
  P.delete(String(id)); clearTimeout(p.timer); st(String(uid)).seen = Date.now();
  if (json && typeof json === 'object' && Number.isInteger(json.http)) { status = json.http; json = null; }   // the app reports a missing session as {http:404}
  p.resolve({ ok: true, status: Number.isInteger(status) && status >= 200 && status < 600 ? status : 200, json });
  return true;
}
function readBody(req, max) { return new Promise(r => { let b = '', over = false; req.on('data', c => { if (b.length + c.length > max) { over = true; return; } b += c; }); req.on('end', () => r(over ? null : b)); req.on('error', () => r(null)); }); }
// HTTP routes. ident(req,res) must return the authenticated user id or ''.
async function route(req, res, ident) {
  const u = String(req.url || '').split('?')[0];
  if (req.method !== 'POST' || (u !== '/api/phonebrowser/poll' && u !== '/api/phonebrowser/result')) return false;
  const j = (c, o) => { res.writeHead(c, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
  const uid = await ident(req, res); if (!uid) { j(401, { error: 'Please log in first' }); return true; }
  if (u === '/api/phonebrowser/poll') { await readBody(req, 2000); poll(uid, res); return true; }
  const raw = await readBody(req, MAX_RESULT); if (raw == null) { j(413, { error: 'too large' }); return true; }
  let o; try { o = JSON.parse(raw); } catch { j(400, { error: 'bad json' }); return true; }
  const ok = result(uid, o && o.id, o && o.status, o && o.result); j(ok ? 200 : 404, { ok });
  return true;
}
module.exports = { online, dispatch, poll, result, route, _t: { U, P } };
