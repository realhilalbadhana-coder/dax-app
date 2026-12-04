'use strict';
// Durable disconnects: a disconnect made while Redis is down must survive a server restart (and a wiped disk), and must not bring the token back.
//   SRC=<built dir> node --test tests/tombstone.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { boot, fakeRedis } = require('./helpers');
const LOCAL = { skip: (!!process.env.TEST_BASE_URL || !process.env.SRC) && 'local only (needs SRC)' };
const KEYNAME = 'dax:conn_tokens', sid = () => crypto.randomBytes(32).toString('hex'), sh = s => crypto.createHash('sha256').update(s).digest('hex');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const OKH = { TEST_OK_HOSTS: 'api.todoist.com' };
const waitFor = async (fn, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(60); } return false; };
// a tiny browser: keeps cookies across requests and across server restarts
class Browser {
  constructor(s) { this.sid = s; this.jar = new Map(); this.jar.set('pvsid', s); }
  hdr() { return { 'content-type': 'application/json', cookie: [...this.jar].map(([k, v]) => k + '=' + v).join('; ') }; }
  eat(r) { for (const c of r.headers.getSetCookie()) { const [kv, ...attrs] = c.split(';'); const i = kv.indexOf('='); const k = kv.slice(0, i), v = kv.slice(i + 1); if (v === '' || attrs.some(a => /max-age=0/i.test(a))) this.jar.delete(k); else this.jar.set(k, v); } return r; }
  async post(S, p, o) { const r = this.eat(await fetch(S.base + p, { method: 'POST', headers: this.hdr(), body: JSON.stringify(o) })); return r.json(); }
  async connectedOn(S) { const r = this.eat(await fetch(S.base + '/api/conn/status', { headers: this.hdr() })); return (await r.json()).todoist.connected; }
  connect(S) { return this.post(S, '/api/conn/token', { service: 'todoist', token: crypto.randomBytes(20).toString('hex') }); }
  disconnect(S) { return this.post(S, '/api/conn/disconnect', { service: 'todoist' }); }
  forgetTokenCookies() { for (const k of [...this.jar.keys()]) if (k.startsWith('dxt_')) this.jar.delete(k); } // as if the cookie copy were gone: only Redis holds the token
}
const blob = rs => JSON.parse(rs.kv.get(KEYNAME) || '{}');
const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'dax-tomb-'));

// Common setup: X connects (Redis up) -> Redis goes down -> X disconnects -> server stops.  Returns what the next boot needs.
async function scenario({ keepDisk }) {
  const ctl = { down: false }; const rs = await fakeRedis({ fail: () => ctl.down }); const X = new Browser(sid()), Y = new Browser(sid()); const dir = tmpDir();
  let S = await boot({ env: OKH, redisServer: rs, dataDir: dir });
  await sleep(300); await X.connect(S); await Y.connect(S); assert.ok(await waitFor(() => Object.keys(blob(rs)).length === 2), 'both tokens stored in Redis');
  const staleLocal = fs.readFileSync(path.join(dir, 'conn_tokens.json'), 'utf8'); // local file while X was still connected
  ctl.down = true; await X.disconnect(S); assert.equal(await X.connectedOn(S), false, 'disconnected locally');
  assert.ok(blob(rs)[sh(X.sid) + ':todoist'], 'Redis still holds the old X token (it could not be told)');
  await S.stop(); X.forgetTokenCookies();
  return { ctl, rs, X, Y, staleLocal, dir: keepDisk ? dir : tmpDir(), cleanup: () => rs.close() };
}

test('REPRODUCTION (disk wiped, browser returns after recovery): disconnect during outage + restart + recovery must NOT restore the token', LOCAL, async () => {
  const { ctl, rs, X, Y, dir, cleanup } = await scenario({ keepDisk: false }); try {
    const S = await boot({ env: OKH, redisServer: rs, dataDir: dir }); // restart while Redis is still down: memory tombstone is gone
    try {
      await sleep(400); ctl.down = false; assert.ok(await waitFor(async () => (await (await fetch(S.base + '/api/conn/health')).json()).tokenStoreLoaded), 'hydration succeeds after recovery');
      await X.connectedOn(S); await X.connectedOn(S); // the browser comes back (its disconnect cookie travels with it)
      assert.equal(await X.connectedOn(S), false, 'X must stay disconnected');
      assert.ok(await waitFor(() => !blob(rs)[sh(X.sid) + ':todoist'], 4000), 'and the token must be gone from Redis too');
      assert.ok(blob(rs)[sh(Y.sid) + ':todoist'], 'other user untouched'); assert.equal(await Y.connectedOn(S), true);
    } finally { await S.stop(); }
  } finally { cleanup(); }
});
test('disk survives the restart (browser never returns): the durable local record stops the token coming back', LOCAL, async () => {
  const { ctl, rs, X, Y, dir, cleanup } = await scenario({ keepDisk: true }); try {
    const S = await boot({ env: OKH, redisServer: rs, dataDir: dir });
    try {
      await sleep(300); ctl.down = false; assert.ok(await waitFor(() => !blob(rs)[sh(X.sid) + ':todoist'], 6000), 'X token removed from Redis without any browser request');
      assert.ok(blob(rs)[sh(Y.sid) + ':todoist']); assert.equal(await (new Browser(X.sid)).connectedOn(S), false);
    } finally { await S.stop(); }
  } finally { cleanup(); }
});
test('LIMIT (documented): disk wiped AND the browser never comes back before the token is restored -> Redis still has it until the user disconnects again', LOCAL, async () => {
  const { ctl, rs, X, dir, cleanup } = await scenario({ keepDisk: false }); try {
    const S = await boot({ env: OKH, redisServer: rs, dataDir: dir });
    try {
      await sleep(300); ctl.down = false; await waitFor(async () => (await (await fetch(S.base + '/api/conn/health')).json()).tokenStoreLoaded); await sleep(300);
      assert.ok(blob(rs)[sh(X.sid) + ':todoist'], 'this case cannot be recovered: nothing durable remembers the deletion');
      // the user simply disconnects again and it sticks
      await X.disconnect(S); assert.ok(await waitFor(() => !blob(rs)[sh(X.sid) + ':todoist'])); 
    } finally { await S.stop(); }
  } finally { cleanup(); }
});
test('STALE LOCAL FILE (local write failed): Redis outage -> disconnect -> stale local token -> restart -> recovery: token stays disconnected', LOCAL, async () => {
  const { ctl, rs, X, Y, staleLocal, dir, cleanup } = await scenario({ keepDisk: true }); try {
    fs.writeFileSync(path.join(dir, 'conn_tokens.json'), staleLocal); // the disconnect never reached the local file: X's old token is still there
    assert.ok(fs.existsSync(path.join(dir, 'conn_tombs.json')), 'the deletion record was written');
    const S = await boot({ env: OKH, redisServer: rs, dataDir: dir });
    try {
      assert.equal(await (new Browser(X.sid)).connectedOn(S), false, 'stale local token must not be usable even before Redis is back');
      await sleep(300); ctl.down = false; assert.ok(await waitFor(() => !blob(rs)[sh(X.sid) + ':todoist'], 6000), 'stale token must not be pushed to / left in Redis');
      await sleep(300); assert.equal(await (new Browser(X.sid)).connectedOn(S), false); assert.ok(blob(rs)[sh(Y.sid) + ':todoist']);
      assert.ok(!JSON.parse(fs.readFileSync(path.join(dir, 'conn_tokens.json'), 'utf8'))[sh(X.sid) + ':todoist'], 'and it is gone from the local file too');
    } finally { await S.stop(); }
  } finally { cleanup(); }
});
test('STALE LOCAL FILE + deletion record file lost: the browser cookie still removes the token on its first request', LOCAL, async () => {
  const { ctl, rs, X, Y, staleLocal, dir, cleanup } = await scenario({ keepDisk: true }); try {
    fs.writeFileSync(path.join(dir, 'conn_tokens.json'), staleLocal); fs.rmSync(path.join(dir, 'conn_tombs.json'), { force: true });
    const S = await boot({ env: OKH, redisServer: rs, dataDir: dir });
    try {
      await sleep(300); ctl.down = false; await waitFor(async () => (await (await fetch(S.base + '/api/conn/health')).json()).tokenStoreLoaded); X.forgetTokenCookies();
      await X.connectedOn(S); assert.equal(await X.connectedOn(S), false);
      assert.ok(await waitFor(() => !blob(rs)[sh(X.sid) + ':todoist'], 4000)); assert.ok(blob(rs)[sh(Y.sid) + ':todoist']);
    } finally { await S.stop(); }
  } finally { cleanup(); }
});
test('reconnect after a disconnect is NOT undone by the old deletion record or cookie', LOCAL, async () => {
  const { ctl, rs, X, dir, cleanup } = await scenario({ keepDisk: true }); try {
    const S = await boot({ env: OKH, redisServer: rs, dataDir: dir });
    try {
      await sleep(300); ctl.down = false; assert.ok(await waitFor(() => !blob(rs)[sh(X.sid) + ':todoist'], 6000));
      await sleep(30); assert.equal((await X.connect(S)).ok, true); // newer token
      assert.ok(await waitFor(() => !!blob(rs)[sh(X.sid) + ':todoist'])); await X.connectedOn(S); await X.connectedOn(S); await sleep(300);
      assert.equal(await X.connectedOn(S), true, 'new connection must survive the stale deletion cookie'); assert.ok(blob(rs)[sh(X.sid) + ':todoist']);
    } finally { await S.stop(); }
  } finally { cleanup(); }
});
test('SAME MILLISECOND: a disconnect and a reconnect in the same millisecond never lose the newer connection', LOCAL, async () => {
  const FIXED = { ...OKH, DAX_TEST_NOW_MS: '1700000000000' }; // test-only fixed clock: every event below shares one "millisecond"
  const ctl = { down: false }; const rs = await fakeRedis({ fail: () => ctl.down }); const X = new Browser(sid()); const dir = tmpDir();
  try {
    let S = await boot({ env: FIXED, redisServer: rs, dataDir: dir });
    await sleep(300); await X.connect(S); assert.ok(await waitFor(() => blob(rs)[sh(X.sid) + ':todoist']), 'first token stored in Redis');
    ctl.down = true; // Redis outage
    await X.disconnect(S); assert.equal(await X.connectedOn(S), false, 'disconnected');
    assert.equal((await X.connect(S)).ok, true, 'reconnect in the SAME millisecond'); assert.equal(await X.connectedOn(S), true);
    const t3 = JSON.parse(fs.readFileSync(path.join(dir, 'conn_tokens.json'), 'utf8'))[sh(X.sid) + ':todoist'].t; // the reconnected token
    await S.stop(); X.forgetTokenCookies();
    const S2 = await boot({ env: FIXED, redisServer: rs, dataDir: dir }); // restart while Redis is still down
    try {
      assert.equal(await X.connectedOn(S2), true, 'still connected after the restart (old deletion record + cookie must not eat the reconnect)');
      await sleep(300); ctl.down = false; assert.ok(await waitFor(async () => (await (await fetch(S2.base + '/api/conn/health')).json()).tokenStoreLoaded), 'hydration after recovery');
      assert.ok(await waitFor(() => { const r = blob(rs)[sh(X.sid) + ':todoist']; return r && r.t === t3; }, 6000), 'after recovery Redis holds the RECONNECTED token, not the pre-disconnect one');
      assert.equal(await X.connectedOn(S2), true, 'the same-millisecond reconnect survives the whole cycle');
    } finally { await S2.stop(); }
  } finally { rs.close(); }
});
test('MERGE ORDER: a newer token in Redis is never overwritten or deleted by a stale local file', LOCAL, async () => {
  const rs = await fakeRedis(); const X = new Browser(sid()), Y = new Browser(sid()); const dir = tmpDir();
  try {
    let S = await boot({ env: OKH, redisServer: rs, dataDir: dir });
    await sleep(300); await X.connect(S); assert.ok(await waitFor(() => blob(rs)[sh(X.sid) + ':todoist']));
    const t1 = blob(rs)[sh(X.sid) + ':todoist'].t, staleLocal = fs.readFileSync(path.join(dir, 'conn_tokens.json'), 'utf8'); // state after the FIRST connect
    await sleep(30); assert.equal((await X.connect(S)).ok, true, 'reconnect with a newer token');
    assert.ok(await waitFor(() => blob(rs)[sh(X.sid) + ':todoist'].t !== t1), 'newer token pushed to Redis');
    const t2 = blob(rs)[sh(X.sid) + ':todoist'].t;
    await S.stop();
    fs.writeFileSync(path.join(dir, 'conn_tokens.json'), staleLocal); // the second connect never reached the local file: it is stale
    const S2 = await boot({ env: OKH, redisServer: rs, dataDir: dir });
    try {
      assert.ok(await waitFor(async () => (await (await fetch(S2.base + '/api/conn/health')).json()).tokenStoreLoaded), 'hydration');
      assert.equal(await X.connectedOn(S2), true, 'still connected');
      assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'conn_tokens.json'), 'utf8'))[sh(X.sid) + ':todoist'].t, t2, 'the stale local file is repaired from the newer Redis data');
      await Y.connect(S2); assert.ok(await waitFor(() => blob(rs)[sh(Y.sid) + ':todoist'])); // force another save -> Redis write
      assert.equal(blob(rs)[sh(X.sid) + ':todoist'].t, t2, 'the NEWER Redis token won the merge and survives later saves');
    } finally { await S2.stop(); }
  } finally { rs.close(); }
});
test('COMPAT: old deletion-record files (key -> time) and tokens without a version still compare by time alone', LOCAL, async () => {
  const NOR = { ...OKH, UPSTASH_REDIS_REST_URL: undefined, UPSTASH_REDIS_REST_TOKEN: undefined }; // no Redis: pure local-file comparison
  const X = new Browser(sid()), Y = new Browser(sid()); const dir = tmpDir();
  let S = await boot({ env: NOR, dataDir: dir });
  await sleep(300); await X.connect(S); await Y.connect(S);
  assert.ok(await waitFor(() => { try { return Object.keys(JSON.parse(fs.readFileSync(path.join(dir, 'conn_tokens.json'), 'utf8'))).length === 2; } catch { return false; } }), 'both tokens in the local file');
  const f = JSON.parse(fs.readFileSync(path.join(dir, 'conn_tokens.json'), 'utf8')), kx = sh(X.sid) + ':todoist', ky = sh(Y.sid) + ':todoist';
  delete f[kx].v; delete f[ky].v; // as stored by the version before this change
  const T = Date.now(); f[kx].at = T + 60000; f[ky].at = T - 60000; // X is NEWER than the deletion, Y is older
  await S.stop();
  fs.writeFileSync(path.join(dir, 'conn_tokens.json'), JSON.stringify(f));
  fs.writeFileSync(path.join(dir, 'conn_tombs.json'), JSON.stringify({ [kx]: T, [ky]: T })); // old number format
  const S2 = await boot({ env: NOR, dataDir: dir });
  try {
    await sleep(300);
    assert.equal(await (new Browser(X.sid)).connectedOn(S2), true, 'a token newer than an old-format deletion record survives');
    assert.equal(await (new Browser(Y.sid)).connectedOn(S2), false, 'a token older than an old-format deletion record is still removed');
  } finally { await S2.stop(); }
});
test('a forged or foreign deletion cookie cannot disconnect someone else', LOCAL, async () => {
  const rs = await fakeRedis(); const A = new Browser(sid()), B = new Browser(sid()); try {
    const S = await boot({ env: OKH, redisServer: rs });
    try {
      await sleep(300); await A.connect(S); await B.connect(S);
      const evil = new Browser(B.sid); evil.jar.set('dxd_todoist', 'AAAA.BBBB.CCCC'); await evil.connectedOn(S); // garbage cookie
      const spy = new Browser(A.sid); spy.jar.set('dxd_todoist', 'x'); await spy.connectedOn(S);
      assert.equal(await A.connectedOn(S), true); assert.equal(await B.connectedOn(S), true);
    } finally { await S.stop(); }
  } finally { rs.close(); }
});
test('sensitive writes stay blocked while all this happens', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: null } }); try { // legacy write-block path
    const r = await fetch(S.base + '/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'user', content: 'post to slack channel general: hello team @@plan=' + JSON.stringify({ action: 'slack_post_message', args: { text: 'x' } }) }], model: 'groq:openai/gpt-oss-20b' }) });
    assert.match(await r.text(), /switched off for now/);
  } finally { await S.stop(); }
});
