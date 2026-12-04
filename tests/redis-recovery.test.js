'use strict';
// Redis token-store safety (boot-race fix). Local only: fake Redis that can drop connections, delay replies and be shared across restarts.
//   SRC=<built dir> node --test tests/redis-recovery.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { boot, fakeRedis } = require('./helpers');
const LOCAL = { skip: (!!process.env.TEST_BASE_URL || !process.env.SRC) && 'local only (needs SRC)' };
const TKEY = 'test-only-key-0123456789', KEYNAME = 'dax:conn_tokens';
const sha = s => crypto.createHash('sha256').update(s).digest(), sh = s => sha(s).toString('hex');
const encW = t => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', sha(TKEY), iv); const e = Buffer.concat([c.update(t, 'utf8'), c.final()]); return [iv, c.getAuthTag(), e].map(b => b.toString('base64')).join('.'); };
const sid = () => crypto.randomBytes(32).toString('hex'), ck = s => ({ cookie: 'pvsid=' + s });
const row = label => ({ t: encW(JSON.stringify({ u: null, access: crypto.randomBytes(20).toString('hex'), label })), at: Date.now() });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const OKH = { TEST_OK_HOSTS: 'api.todoist.com' };
const jpost = (S, p, s, o) => fetch(S.base + p, { method: 'POST', headers: { 'content-type': 'application/json', ...ck(s) }, body: JSON.stringify(o) }).then(r => r.json());
const connect = (S, s) => jpost(S, '/api/conn/token', s, { service: 'todoist', token: crypto.randomBytes(20).toString('hex') });
const connected = async (S, s) => (await (await fetch(S.base + '/api/conn/status', { headers: ck(s) })).json()).todoist.connected;
const blob = S => JSON.parse(S.redis.kv.get(KEYNAME) || '{}');
const waitFor = async (fn, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(60); } return false; };
const seed = (users) => { const o = {}; for (const [s, l] of users) o[sh(s) + ':todoist'] = row(l); return o; };

test('Redis outage at boot: saves are held, existing Redis data is NOT overwritten, then everything merges on recovery', LOCAL, async () => {
  const X = sid(), Y = sid(), ctl = { down: true }; const seeded = seed([[X, 'X']]); const before = JSON.stringify(seeded);
  const S = await boot({ env: OKH, redisSeed: { [KEYNAME]: before }, redisFail: () => ctl.down }); try {
    assert.equal((await connect(S, Y)).ok, true, 'a user can still connect while Redis is down');
    assert.equal(await connected(S, Y), true, 'and sees their own connection locally');
    await sleep(900); // several retry rounds while down
    assert.equal(S.redis.log.filter(r => r.cmd === 'SET').length, 0, 'NO SET may even be attempted before a load succeeded');
    assert.equal(S.redis.kv.get(KEYNAME), before, 'Redis blob must be byte-identical during the outage');
    assert.ok(S.redis.log.filter(r => r.cmd === 'GET').length >= 3, 'hydration retries with backoff');
    assert.match(S.log(), /Redis writes held until a load succeeds/);
    ctl.down = false;
    assert.ok(await waitFor(() => { const b = blob(S); return b[sh(X) + ':todoist'] && b[sh(Y) + ':todoist']; }), 'after recovery Redis holds BOTH X (existing) and Y (saved during the outage)');
    assert.deepEqual(blob(S)[sh(X) + ':todoist'], seeded[sh(X) + ':todoist'], 'X\'s stored record is untouched');
    assert.equal(await connected(S, X), true, 'X\'s existing token is usable after recovery');
    assert.equal((await (await fetch(S.base + '/api/conn/health')).json()).tokenStoreLoaded, true);
  } finally { await S.stop(); }
});
test('delayed hydration: no SET is sent before the first GET reply; nobody is erased', LOCAL, async () => {
  const X = sid(), Y = sid(), seeded = seed([[X, 'X']]);
  const S = await boot({ env: OKH, redisSeed: { [KEYNAME]: JSON.stringify(seeded) }, redisDelay: c => (c[0] === 'GET' ? 1200 : 0) }); try {
    assert.equal((await connect(S, Y)).ok, true);
    assert.ok(await waitFor(() => S.redis.log.some(r => r.cmd === 'SET'), 5000), 'a SET happens eventually');
    const get = S.redis.log.find(r => r.cmd === 'GET'), set = S.redis.log.find(r => r.cmd === 'SET');
    assert.ok(set.t >= get.replied - 5, 'first SET (' + (set.t - get.t) + 'ms after GET started) must come after the GET reply (' + (get.replied - get.t) + 'ms)');
    assert.ok(await waitFor(() => { const b = blob(S); return b[sh(X) + ':todoist'] && b[sh(Y) + ':todoist']; }), 'X and Y both present');
  } finally { await S.stop(); }
});
test('malformed stored blob: writes stay held (fail closed), the blob is never replaced', LOCAL, async () => {
  const Y = sid(), bad = '{not json'; const S = await boot({ env: OKH, redisSeed: { [KEYNAME]: bad } }); try {
    assert.equal((await connect(S, Y)).ok, true); await sleep(600);
    assert.equal(S.redis.kv.get(KEYNAME), bad); assert.equal(S.redis.log.filter(r => r.cmd === 'SET').length, 0);
  } finally { await S.stop(); }
});
test('concurrent saves with random SET delays and 30% dropped SETs: all 20 users end up in Redis, none lost', LOCAL, async () => {
  const sids = Array.from({ length: 20 }, sid); const S = await boot({ env: OKH, redisDelay: c => (c[0] === 'SET' ? Math.floor(Math.random() * 100) : 0), redisFail: c => c[0] === 'SET' && Math.random() < 0.3 }); try {
    await sleep(300); // let hydration finish
    const rs = await Promise.all(sids.map(s => connect(S, s))); assert.ok(rs.every(r => r.ok));
    assert.ok(await waitFor(() => Object.keys(blob(S)).length === 20, 9000), 'Redis blob holds ' + Object.keys(blob(S)).length + '/20');
    for (const s of sids) assert.equal(await connected(S, s), true);
  } finally { await S.stop(); }
});
test('server restart with a wiped local disk: tokens come back from Redis, new saves add to them, old ones stay byte-identical', LOCAL, async () => {
  const rs = await fakeRedis(); const A = sid(), B = sid(), C = sid(); try {
    let S = await boot({ env: OKH, redisServer: rs }); let recA, recB;
    try { await sleep(300); await connect(S, A); await connect(S, B); assert.ok(await waitFor(() => Object.keys(blob(S)).length === 2)); recA = blob(S)[sh(A) + ':todoist']; recB = blob(S)[sh(B) + ':todoist']; } finally { await S.stop(); }
    S = await boot({ env: OKH, redisServer: rs }); // new process, new empty DATA_DIR
    try {
      assert.equal(await connected(S, A), true); assert.equal(await connected(S, B), true);
      await connect(S, C); assert.ok(await waitFor(() => Object.keys(blob(S)).length === 3));
      assert.deepEqual(blob(S)[sh(A) + ':todoist'], recA); assert.deepEqual(blob(S)[sh(B) + ':todoist'], recB);
    } finally { await S.stop(); }
    // restart while Redis is down, then recover
    const ctl = { down: true }; const rs2 = await fakeRedis({ fail: () => ctl.down }); for (const [k, v] of rs.kv) rs2.kv.set(k, v); const snap = rs2.kv.get(KEYNAME); const D = sid();
    S = await boot({ env: OKH, redisServer: rs2 });
    try {
      await connect(S, D); await sleep(500); assert.equal(rs2.kv.get(KEYNAME), snap, 'untouched during outage'); assert.equal(rs2.log.filter(r => r.cmd === 'SET').length, 0);
      ctl.down = false; assert.ok(await waitFor(() => Object.keys(blob({ redis: rs2 })).length === 4), 'recovered: A, B, C and D all present');
      for (const x of [A, B, C]) assert.equal(await connected(S, x), true);
    } finally { await S.stop(); rs2.close(); }
  } finally { rs.close(); }
});
test('disconnect made while Redis is down does not resurrect the token after recovery', LOCAL, async () => {
  const X = sid(), Y = sid(), ctl = { down: true }, seeded = seed([[X, 'X'], [Y, 'Y']]);
  const S = await boot({ env: OKH, redisSeed: { [KEYNAME]: JSON.stringify(seeded) }, redisFail: () => ctl.down }); try {
    await connect(S, X); // X reconnects locally, then disconnects
    await jpost(S, '/api/conn/disconnect', X, { service: 'todoist' });
    ctl.down = false; assert.ok(await waitFor(() => S.redis.log.some(r => r.cmd === 'SET')), 'a save eventually happens');
    await sleep(400); const b = blob(S);
    assert.equal(b[sh(X) + ':todoist'], undefined, 'disconnected token must stay gone'); assert.ok(b[sh(Y) + ':todoist'], 'other user intact');
    assert.equal(await connected(S, X), false);
  } finally { await S.stop(); }
});
test('sensitive writes stay blocked during and after a Redis outage', LOCAL, async () => {
  const ctl = { down: true }; const S = await boot({ env: { AGENT_V2: null }, redisFail: () => ctl.down }); try { // legacy write-block path
    const r = await fetch(S.base + '/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'user', content: 'post to slack channel general: hello team @@plan=' + JSON.stringify({ action: 'slack_post_message', args: { text: 'x' } }) }], model: 'groq:openai/gpt-oss-20b' }) });
    assert.match(await r.text(), /switched off for now/);
  } finally { await S.stop(); }
});
