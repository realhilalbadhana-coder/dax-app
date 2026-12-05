'use strict';
// Phase 10 part 2: /api/health uptime probe. Public, shape-stable, leaks nothing.
//   SRC=<built dir> node --test tests/health.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict');
const { boot } = require('./helpers');
const LOCAL = { skip: (!!process.env.TEST_BASE_URL || !process.env.SRC) && 'local only (needs SRC)' };

test('health: 200 JSON with ok, uptime, flag state and redis status; no secrets', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: '1' } }); try {
    const r = await fetch(S.base + '/api/health');
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /json/);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    const t = await r.text(); const j = JSON.parse(t);
    assert.deepEqual(Object.keys(j).sort(), ['agent_v2', 'ok', 'redis', 'uptime_s']);
    assert.equal(j.ok, true); assert.equal(j.agent_v2, true);
    assert.ok(Number.isInteger(j.uptime_s) && j.uptime_s >= 0);
    assert.ok(['up', 'down', 'unset'].includes(j.redis));
    for (const secret of ['test-redis', 'test-groq', 'test-or', 'test-only-key']) assert.ok(!t.includes(secret), 'no secret in body');
  } finally { await S.stop(); }
});
test('health: reports the flag off, and polling hits Redis at most once per 30s', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: '0' } }); try {
    const before = S.redis.log ? S.redis.log.length : 0;
    for (let i = 0; i < 5; i++) { const j = await (await fetch(S.base + '/api/health')).json(); assert.equal(j.agent_v2, false); }
    const pings = (S.redis.log || []).slice(before).filter(a => a.cmd === 'PING').length;
    assert.equal(pings, 1, 'one PING for 5 polls (cached), got ' + pings);
  } finally { await S.stop(); }
});
