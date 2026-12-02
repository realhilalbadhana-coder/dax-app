// DAX: small public endpoints: app version, crash reports.
const LIM = require('./lim');
const VERSION = { versionCode: 48, versionName: '5.9-beta2-native', apkUrl: 'https://github.com/realhilalbadhana-coder/dax-app/releases/download/v5.9-beta2-native/DAX-native-5.9-beta2.apk' };
let rc = null;
function init(r) { rc = r; }
function J(res, code, o) { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); }
const clip = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, n);
async function handle(req, res, ip) {
  const u = req.url.split('?')[0];
  if (req.method === 'GET' && u === '/api/app/version') { J(res, 200, VERSION); return true; }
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
module.exports = { init, handle, VERSION };
