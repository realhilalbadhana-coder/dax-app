'use strict';
// End to end through the real server, LEGACY chat path (AGENT_V2 unset): a write only produces a card; /api/akit/confirm executes it once.
// Rollback DAX_WRITE_GATE=0 is fail closed (boss, Dec 5): it disables legacy writes, it never restores direct unconfirmed writes.
//   SRC=<built dir> node --test tests/writegate-e2e.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict');
const crypto = require('crypto');
const { boot, chat } = require('./helpers');
const LOCAL = { skip: (!!process.env.TEST_BASE_URL || !process.env.SRC) && 'local only (needs SRC)' };
const sidN = () => crypto.randomBytes(32).toString('hex');
const todo = S => S.blocked().filter(h => h === 'OK:api.todoist.com').length;
const post = (S, sid, p, o) => fetch(S.base + p, { method: 'POST', headers: { 'content-type': 'application/json', cookie: 'pvsid=' + sid }, body: JSON.stringify(o) }).then(async r => ({ status: r.status, j: await r.json().catch(() => ({})) }));
const ask = (S, sid) => chat(S.base, { messages: [{ role: 'user', content: 'add a task to my todoist: buy milk tomorrow @@plan=' + JSON.stringify({ action: 'todoist_add_task', args: { content: 'buy milk', due: 'tomorrow' } }) }], model: 'groq:openai/gpt-oss-20b' }, { cookie: 'pvsid=' + sid });

for (const mode of [null, '1']) {
  test('legacy chat write (AGENT_V2=' + mode + '): card first, nothing sent, confirm executes once, replay and strangers refused', LOCAL, async () => {
    const env = { TEST_OK_HOSTS: 'api.todoist.com', TEST_MOCK_API_TODOIST_COM: '{"id":"77","url":"https://todoist.com/t/77"}', AGENT_V2: mode };
    const S = await boot({ env }); try {
      const sid = sidN(); assert.equal((await post(S, sid, '/api/conn/token', { service: 'todoist', token: crypto.randomBytes(20).toString('hex') })).status, 200);
      const base0 = todo(S);
      const r = await ask(S, sid);
      const card = r.frames.map(f => f.action).find(Boolean);
      if (mode === null) { assert.ok(card && /^ak_[a-f0-9]{18}$/.test(card.id), 'a Confirm card came back: ' + r.raw.slice(0, 300)); assert.ok(/Nothing has been done yet/.test(r.text)); }
      if (!card) return; // v2 mode: the scripted plan marker belongs to the legacy planner; the v2 path is covered in agent-v2.test.js
      assert.equal(todo(S), base0, 'nothing reached Todoist before the confirm');
      const stranger = await post(S, sidN(), '/api/akit/confirm', { id: card.id }); assert.equal(stranger.status, 403); assert.equal(todo(S), base0);
      const ok = await post(S, sid, '/api/akit/confirm', { id: card.id }); assert.equal(ok.status, 200); assert.equal(ok.j.ok, true, JSON.stringify(ok.j));
      assert.equal(todo(S), base0 + 2, 'exactly one Todoist write + its verification re-read after confirm (Phase 3)');
      assert.equal((await post(S, sid, '/api/akit/confirm', { id: card.id })).status, 404); assert.equal(todo(S), base0 + 2, 'replay sent nothing (still just the write + its re-read)');
    } finally { await S.stop(); }
  });
}

test('legacy chat write, rollback switch DAX_WRITE_GATE=0 DISABLES writes (fail closed, boss Dec 5): no card, nothing sent', LOCAL, async () => {
  const S = await boot({ env: { TEST_OK_HOSTS: 'api.todoist.com', TEST_MOCK_API_TODOIST_COM: '{"id":"77"}', AGENT_V2: null, DAX_WRITE_GATE: '0' } }); try {
    const sid = sidN(); await post(S, sid, '/api/conn/token', { service: 'todoist', token: crypto.randomBytes(20).toString('hex') });
    const b = todo(S); const r = await ask(S, sid);
    assert.ok(!r.frames.some(f => f.action), 'no card in rollback mode');
    assert.ok(/disabled/.test(r.text), 'the user is told writes are disabled: ' + r.text.slice(0, 200));
    assert.equal(todo(S), b, 'FAIL CLOSED: nothing reaches Todoist in rollback mode');
  } finally { await S.stop(); }
});
