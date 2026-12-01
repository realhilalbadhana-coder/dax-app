// DAX native app auth bridge.
// Web OAuth flows are untouched. With ?native=1 on the start URL, the success
// callback ends on a fallback page that auto-opens dax://auth?code=<one-time code>
// (login) or dax://auth?connected=<service> (connector OAuth) and shows an
// "Open DAX" button; the app trades the code at POST /api/auth/native/exchange
// for the same JSON as /api/auth/login plus the dax_auth cookie.
const crypto = require('crypto');
let rc = null, AU = null, GH = null, effSid = null;
const J = (res, code, o, extra) => { res.writeHead(code, Object.assign({ 'content-type': 'application/json' }, extra || {})); res.end(JSON.stringify(o)); };
const NATIVE_RE = /[?&]native=1(?:&|$)/;
const DEEPLINK = 'dax://auth';
const ST_RE = /^[A-Za-z0-9_=.-]{8,600}$/;
const ckey = c => crypto.createHash('sha1').update(String(c)).digest('hex').slice(0, 24);

async function markNative(st, via) { if (ST_RE.test(st || '')) try { await rc(['SET', 'nst:' + st, via, 'EX', 1800]) } catch {} }
async function nativeVia(st) { if (!ST_RE.test(st || '')) return null; try { return await rc(['GET', 'nst:' + st]) } catch { return null } }

// Fallback page: tries to open the app at once, keeps an "Open DAX" button if it stays.
function fallbackPage(link, title, sub) {
  return '<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><body style="font-family:Georgia,serif;background:#faf9f5;color:#1c1b19;text-align:center;padding:60px 24px">'
    + '<h2>' + title + '</h2><p>' + (sub || '') + '</p>'
    + '<p><a href="' + link + '" style="display:inline-block;background:#c15f3c;color:#fff;padding:14px 28px;border-radius:10px;text-decoration:none">Open DAX</a></p>'
    + '<script>setTimeout(function(){location.href=' + JSON.stringify(link) + '},60)</script>';
}
const bodyOf = ea => Buffer.concat(ea.filter(a => a != null && typeof a !== 'function').map(a => Buffer.isBuffer(a) ? a : Buffer.from(String(a)))).toString();

function setCookiesOf(res, hdrs) {
  let sc = [];
  if (hdrs['set-cookie']) sc = sc.concat(hdrs['set-cookie']);
  const cur = res.getHeader('set-cookie'); if (cur) sc = sc.concat(cur);
  return sc;
}

// Buffer writeHead/end so a native OAuth result can be rewritten to the deep link.
// Anything that is not a marked-native flow is forwarded byte-identical.
function wrap(req, res) {
  const url = req.url || '';
  const path = url.split('?')[0];
  const isGStart = url.startsWith('/api/auth/google/start') && NATIVE_RE.test(url);
  const isGHStart = url.startsWith('/api/auth/gh/start') && NATIVE_RE.test(url);
  const isGCB = url.startsWith('/api/auth/google/callback');
  const isGHCB = url.startsWith('/api/gh/callback');
  const isConnHand = url.startsWith('/api/conn/handoff') && NATIVE_RE.test(url);
  const isConnStart = (/^\/auth\/[\w-]+\/start$/.test(path) || path === '/api/gh/oauth/start') && /[?&]c=/.test(url);
  const isConnCB = /^\/auth\/[\w-]+\/callback$/.test(path);
  if (!isGStart && !isGHStart && !isGCB && !isGHCB && !isConnHand && !isConnStart && !isConnCB) return;
  const _writeHead = res.writeHead.bind(res), _end = res.end.bind(res);
  let wh = null;
  res.writeHead = (...a) => { wh = a; return res };
  res.end = (...a) => { finish(a) };
  async function finish(ea) {
    try {
      if (!wh) { _end(...ea); return }
      const status = typeof wh[0] === 'number' ? wh[0] : 200;
      const last = wh[wh.length - 1];
      const hdrs = (last && typeof last === 'object' && !Array.isArray(last)) ? Object.assign({}, last) : {};
      if (isGStart || isGHStart) {
        const st = (String(hdrs.location || '').match(/[?&]state=([^&]+)/) || [])[1];
        if (status === 302 && st) await markNative(decodeURIComponent(st), isGStart ? 'g' : 'gh');
        _writeHead(...wh); _end(...ea); return;
      }
      if (isConnHand) { // native connector flow: remember the one-time handoff blob -> service
        try {
          const o = JSON.parse(bodyOf(ea)); const c = new URLSearchParams(String(o.url || '').split('?')[1] || '').get('c');
          const svc = new URLSearchParams(url.split('?')[1] || '').get('svc') || '';
          if (o.url && c && svc) await rc(['SET', 'ncb:' + ckey(c), svc, 'EX', 1800]);
        } catch {}
        _writeHead(...wh); _end(...ea); return;
      }
      if (isConnStart) { // the OAuth start for a marked handoff: tag its state with the service
        try {
          const c = (url.match(/[?&]c=([^&]+)/) || [])[1] || '';
          const svc = c ? await rc(['GET', 'ncb:' + ckey(c)]) : null;
          if (svc) { try { await rc(['DEL', 'ncb:' + ckey(c)]) } catch {} }
          const st = (String(hdrs.location || '').match(/[?&]state=([^&]+)/) || [])[1];
          if (svc && status === 302 && st) await markNative(decodeURIComponent(st), 'conn:' + svc);
        } catch {}
        _writeHead(...wh); _end(...ea); return;
      }
      const st = new URLSearchParams(url.split('?')[1] || '').get('state') || '';
      const via = await nativeVia(st);
      if (!via) { _writeHead(...wh); _end(...ea); return } // web flow: untouched
      try { await rc(['DEL', 'nst:' + st]) } catch {}
      if (via.startsWith('conn:')) { // connector OAuth done: bounce to the app with the service
        const svc = via.slice(5);
        const okc = status === 200 && /\bconnected\b/i.test(bodyOf(ea)) && !/failed|timed out|said no/i.test(bodyOf(ea));
        const nh = { 'content-type': 'text/html; charset=utf-8' }; if (hdrs['set-cookie']) nh['set-cookie'] = hdrs['set-cookie'];
        const link = okc ? DEEPLINK + '?connected=' + encodeURIComponent(svc) : DEEPLINK + '?error=connect_failed';
        _writeHead(200, nh); _end(fallbackPage(link, okc ? 'Connected' : 'Connection failed', okc ? 'You can return to the app.' : 'Go back and try again.')); return;
      }
      const sc = setCookiesOf(res, hdrs);
      const tokC = sc.find(c => /^dax_auth=[a-f0-9]{64}/.test(c));
      if (status === 302 && tokC) {
        const code = crypto.randomBytes(16).toString('hex');
        try { await rc(['SET', 'ncd:' + code, tokC.slice(9, 73), 'EX', 120, 'NX']) } catch {}
        const keep = sc.filter(c => !/^dax_auth=/.test(c) && !/^dxg=/.test(c));
        res.removeHeader('set-cookie');
        const nh = { 'content-type': 'text/html; charset=utf-8' }; if (keep.length) nh['set-cookie'] = keep;
        _writeHead(200, nh); _end(fallbackPage(DEEPLINK + '?code=' + code, 'Signed in', 'You can return to the app.')); return;
      }
      // Marked-native flow failed upstream: bounce the app back with an error.
      const err = status === 409 ? 'linked_other' : (via === 'g' ? 'google_failed' : 'github_failed');
      res.removeHeader('set-cookie');
      _writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); _end(fallbackPage(DEEPLINK + '?error=' + err, 'Sign-in failed', 'Go back and try again.'));
    } catch (e) { try { if (wh) _writeHead(...wh); _end(...ea) } catch {} }
  }
}

async function handle(req, res, body) {
  const u = (req.url || '').split('?')[0];
  if (u === '/api/auth/native/exchange') {
    if (req.method !== 'POST') return J(res, 405, { error: 'POST only' });
    let code = ''; try { code = String((JSON.parse(body || '{}') || {}).code || '') } catch {}
    if (!/^[a-f0-9]{32}$/.test(code)) return J(res, 400, { error: 'invalid code' });
    let tok = null;
    try { tok = await rc(['GETDEL', 'ncd:' + code]) } catch { try { tok = await rc(['GET', 'ncd:' + code]); if (tok) await rc(['DEL', 'ncd:' + code]) } catch {} }
    tok = String(tok || '');
    if (!/^[a-f0-9]{64}$/.test(tok)) return J(res, 400, { error: 'code expired or already used' });
    const uid = await AU.sessUid(tok);
    if (!uid) return J(res, 400, { error: 'code expired or already used' });
    let name = null; try { name = await rc(['GET', 'uid:' + uid]) } catch {}
    if (!name) return J(res, 400, { error: 'account missing' });
    return J(res, 200, { user: { id: uid, name }, token: tok }, { 'set-cookie': AU.cookie(tok) });
  }
  if (u === '/api/auth/gh/start') {
    if (!NATIVE_RE.test(req.url || '')) return J(res, 400, { error: 'add ?native=1 (web GitHub sign-in uses /api/gh/oauth/start)' });
    wrap(req, res); // capture the state GitHub's OAuth start issues
    const sid = effSid ? await effSid(req, res) : GH.getSid(req, res);
    req.url = '/api/gh/oauth/start?login=1';
    return GH.handle(req, res, sid, '');
  }
  return J(res, 404, { error: 'not found' });
}

module.exports = { init: (f, a, g, e) => { rc = f; AU = a; GH = g; effSid = e }, wrap, handle };
