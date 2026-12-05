'use strict';
// Regression, real prod finding (Dec 5): a one-card Trello write on v2 died at the 6-model-step limit before its
// Confirm card, because bookkeeping iterations (plan_steps / request_tools) and extra reads each cost a full model
// step. Fix: bookkeeping-only iterations count half a step. A pure bookkeeping loop still stops, at 12 iterations.
//   SRC=<built dir> node --test tests/agent-v2-write-budget.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { boot } = require('./helpers');
const LOCAL = { skip: (!!process.env.TEST_BASE_URL || !process.env.SRC) && 'local only (needs SRC)' };
const TKEY = 'test-only-key-0123456789';
const sha = s => crypto.createHash('sha256').update(s).digest();
const sh = s => sha(s).toString('hex');
const enc = t => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', sha(TKEY), iv); const e = Buffer.concat([c.update(t, 'utf8'), c.final()]); return [iv, c.getAuthTag(), e].map(b => b.toString('base64')).join('.'); };
const sid = crypto.randomBytes(32).toString('hex');
const seed = dir => fs.writeFileSync(path.join(dir, 'conn_tokens.json'), JSON.stringify({ [sh(sid) + ':trello']: { t: enc(JSON.stringify({ u: null, access: 'fake-access-token', label: 'trello' })), at: Date.now() } }));
const env = { AGENT_V2: '1', TEST_OK_HOSTS: 'api.trello.com', TEST_MOCK_API_TRELLO_COM: '[{"id":"l1","name":"To Do"},{"id":"b1","name":"Board"}]' };
const upd = (id, st) => JSON.stringify([{ name: 'plan_steps', args: { update: { id, status: st } } }]);

test('a write after 6 bookkeeping iterations still gets its Confirm card (was: step limit, no card)', LOCAL, async () => {
  const S = await boot({ env, preStart: seed }); try {
    const msg = 'create a trello card named DAX test in my To Do list'
      + ' @@step0=[{"name":"plan_steps","args":{"steps":[{"id":"s1","title":"make the card"}]}}]'
      + ' @@step1=' + upd('s1', 'pending') + ' @@step2=' + upd('s1', 'pending') + ' @@step3=' + upd('s1', 'pending')
      + ' @@step4=' + upd('s1', 'pending') + ' @@step5=' + upd('s1', 'pending')
      + ' @@step6=[{"name":"trello_create_card","args":{"name":"DAX test","list":"To Do"}}] @@say=done.';
    const r = await fetch(S.base + '/api/chat', { method: 'POST', headers: { 'content-type': 'application/json', cookie: 'pvsid=' + sid }, body: JSON.stringify({ model: 'groq:openai/gpt-oss-120b', messages: [{ role: 'user', content: msg }] }) });
    const raw = await r.text();
    assert.equal(r.status, 200);
    const card = raw.split('\n').map(l => { try { return JSON.parse(l.replace(/^data: /, '')); } catch { return null; } }).find(f => f && f.action);
    assert.ok(card && /^ak_[a-f0-9]{18}$/.test(card.action.id), 'the Confirm card appeared: ' + raw.slice(0, 300));
    assert.ok(raw.includes('Nothing has been done yet'), 'honest pending-write reply');
    assert.ok(!/step limit/.test(raw), 'no step-limit stop before the write');
    assert.equal(S.calls.filter(c => c.tools).length, 7, '6 bookkeeping + 1 write = 7 model calls got through');
  } finally { await S.stop(); }
});

test('a pure bookkeeping loop still stops honestly (12 half-weight iterations), no hang', LOCAL, async () => {
  const S = await boot({ env, preStart: seed }); try {
    const t0 = Date.now();
    const r = await fetch(S.base + '/api/chat', { method: 'POST', headers: { 'content-type': 'application/json', cookie: 'pvsid=' + sid }, body: JSON.stringify({ model: 'groq:openai/gpt-oss-120b', messages: [{ role: 'user', content: 'loop @@loop=plan_steps @@say=done' }] }) });
    const raw = await r.text();
    assert.equal(r.status, 200);
    assert.ok(Date.now() - t0 < 30000, 'no hang');
    assert.equal(S.calls.filter(c => c.tools).length, 12, 'bookkeeping loop cut at 12 half-weight model calls');
    assert.ok(/step limit/.test(raw), 'honest step-limit answer');
  } finally { await S.stop(); }
});
