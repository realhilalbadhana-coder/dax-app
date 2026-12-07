'use strict';
// SearXNG sidecar manager. Runs a local SearXNG (installed at /opt/sx by the Dockerfile) as a child process of the DAX server.
// Active only when SEARXNG_SIDECAR=1 and the install exists. It sets process.env.SEARXNG_URL only while SearXNG answers /healthz, and removes it when
// SearXNG is down or the container is short on memory, so search v2 drops to the old providers by itself. Never throws into the server.
const fs = require('fs'), path = require('path'), http = require('http'), cp = require('child_process'), crypto = require('crypto');
const ROOT = process.env.SX_ROOT || '/opt/sx';
const PORT = +process.env.SX_PORT || 8888;
const URLB = 'http://127.0.0.1:' + PORT;
const st = { state: 'off', restarts: 0, startedAt: 0, lastExit: '', ready: false, guard: '' };
let child = null, timer = null, ready = false, stopped = false, exits = [];
const log = (...a) => console.log('[sx]', ...a);
const mb = n => Math.round(n / 1048576);
function readNum(f) { try { const t = fs.readFileSync(f, 'utf8').trim(); return t === 'max' ? Infinity : +t; } catch { return NaN; } }
function rssOf(pid) { try { const m = fs.readFileSync('/proc/' + pid + '/status', 'utf8').match(/VmRSS:\s+(\d+) kB/); return m ? +m[1] * 1024 : 0; } catch { return 0; } }
function cg() { const used = readNum('/sys/fs/cgroup/memory.current'), max = readNum('/sys/fs/cgroup/memory.max'); if (!isNaN(used)) return { used, max }; const u1 = readNum('/sys/fs/cgroup/memory/memory.usage_in_bytes'), m1 = readNum('/sys/fs/cgroup/memory/memory.limit_in_bytes'); return { used: u1, max: m1 > 1e12 ? Infinity : m1 }; }
function available() { return process.env.SEARXNG_SIDECAR === '1' && fs.existsSync(path.join(ROOT, 'venv/bin/python')) && fs.existsSync(path.join(ROOT, 'src/searx/webapp.py')); }
function probe() { return new Promise(r => { const q = http.get(URLB + '/healthz', { timeout: 1500 }, res => { res.resume(); r(res.statusCode === 200); }); q.on('error', () => r(false)); q.on('timeout', () => { q.destroy(); r(false); }); }); }
function setReady(v) { if (v === ready) return; ready = st.ready = v; if (v) { if (!process.env.SEARXNG_URL || process.env.SEARXNG_URL === URLB) process.env.SEARXNG_URL = URLB; } else if (process.env.SEARXNG_URL === URLB) delete process.env.SEARXNG_URL; log('ready=' + v); }
function spawnOne() {
  if (stopped || child) return;
  const env = Object.assign({}, process.env, { SEARXNG_SETTINGS_PATH: process.env.SX_SETTINGS || path.join(__dirname, 'sx-settings.yml'), PYTHONPATH: path.join(ROOT, 'src'), SEARXNG_SECRET: crypto.randomBytes(24).toString('hex'), SEARXNG_BIND_ADDRESS: '127.0.0.1', SEARXNG_PORT: String(PORT), PYTHONDONTWRITEBYTECODE: '1', MALLOC_ARENA_MAX: '2' });
  st.state = 'starting'; st.startedAt = Date.now();
  child = cp.spawn(path.join(ROOT, 'venv/bin/python'), ['-m', 'searx.webapp'], { env, cwd: path.join(ROOT, 'src'), stdio: ['ignore', 'ignore', 'pipe'] });
  let errTail = ''; child.stderr.on('data', d => { errTail = (errTail + d).slice(-400); });
  child.on('error', e => { st.lastExit = 'spawn error ' + e.message; });
  child.on('exit', (code, sig) => {
    child = null; setReady(false); st.state = 'down'; st.lastExit = 'code ' + code + ' sig ' + sig + ' ' + errTail.replace(/\s+/g, ' ').slice(-120); log('exited', st.lastExit);
    if (stopped) return;
    const now = Date.now(); exits = exits.filter(t => now - t < 600000); exits.push(now);
    if (exits.length > 5) { st.state = 'gave_up'; log('too many restarts, giving up (search falls back to the old providers)'); return; }
    st.restarts++; setTimeout(spawnOne, +process.env.SX_RESTART_MS || Math.min(60000, 3000 * exits.length * exits.length));
  });
}
async function tick() {
  try {
    if (stopped) return;
    if (child) {
      const rss = rssOf(child.pid), c = cg(), cap = (+process.env.SX_MAX_RSS_MB || 260) * 1048576;
      const hot = isFinite(c.max) && c.used / c.max > (+process.env.SX_CG_STOP || 0.92);
      if (rss > cap) { st.guard = 'rss ' + mb(rss) + ' MB over cap, restarting'; log(st.guard); try { child.kill('SIGKILL'); } catch {} return; }
      if (hot) { st.guard = 'container memory ' + mb(c.used) + '/' + mb(c.max) + ' MB over limit, stopping SearXNG'; log(st.guard); stopped = true; setReady(false); st.state = 'stopped_low_memory'; try { child.kill('SIGKILL'); } catch {} return; }
      setReady(await probe());
      if (ready) st.state = 'ready';
    }
  } catch (e) { log('tick error', e.message); }
}
function start() {
  if (!available()) { st.state = process.env.SEARXNG_SIDECAR === '1' ? 'not_installed' : 'off'; return st; }
  const dv = process.env.SX_START_DELAY_MS; const delay = dv !== undefined && dv !== '' && +dv >= 0 ? +dv : 15000;
  st.state = 'waiting'; setTimeout(() => { spawnOne(); }, delay).unref();
  timer = setInterval(tick, +process.env.SX_TICK_MS || 5000); timer.unref();
  process.on('exit', () => { try { if (child) child.kill('SIGKILL'); } catch {} });
  return st;
}
function stop() { stopped = true; if (timer) clearInterval(timer); setReady(false); try { if (child) child.kill('SIGKILL'); } catch {} }
function status() {
  const c = cg(), m = process.memoryUsage();
  return { sidecar: st.state, ready: st.ready, restarts: st.restarts, uptime_s: st.startedAt && st.ready ? Math.round((Date.now() - st.startedAt) / 1000) : 0, last_exit: st.lastExit, guard: st.guard, search_v2: process.env.SEARCH_V2 === '1' && process.env.SEARCH_V2_OFF !== '1',
    mem_mb: { sidecar_rss: child ? mb(rssOf(child.pid)) : 0, node_rss: mb(m.rss), container_used: isNaN(c.used) ? null : mb(c.used), container_limit: isFinite(c.max) ? mb(c.max) : null } };
}
module.exports = { start, stop, status, available };
