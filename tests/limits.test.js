'use strict';
// Limit handling (Hilal, Dec 6): a limit must not end the task while there is a free way to continue.
//   1. a busy Groq model -> same turn continues on the next free Groq model (honest activity line)
//   2. every Groq model busy -> still an honest failure, nothing invented
//   3. spent step budget with real progress -> next segment continues, task finishes
//   4. repeats / no progress -> still stops honestly (no runaway loop)
//   SRC=<built dir> node --test tests/limits.test.js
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
const env = { AGENT_V2: '1', AGENTKIT_GAP_MS: '0', AGENTKIT_BACKOFF_MS: '30', TEST_OK_HOSTS: 'api.trello.com', TEST_MOCK_API_TRELLO_COM: '[{"id":"l1","name":"To Do"},{"id":"b1","name":"Board"}]' };
const chat = async (S, text) => { const r = await fetch(S.base + '/api/chat', { method: 'POST', headers: { 'content-type': 'application/json', cookie: 'pvsid=' + sid }, body: JSON.stringify({ model: 'groq:openai/gpt-oss-120b', messages: [{ role: 'user', content: text }] }) }); const raw = await r.text(); let t = ''; const acts = []; for (const l of raw.split('\n')) { if (!l.startsWith('data:')) continue; try { const j = JSON.parse(l.slice(5)); const c = j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content; if (c) t += c; if (j.activity) acts.push(j.activity); } catch {} } return { status: r.status, text: t, acts, raw }; };
const rd = i => '[{"name":"trello_read","args":{"q":"' + i + '"}}]';
const steps = n => Array.from({ length: n }, (_, i) => ' @@step' + i + '=' + rd(i)).join('');

test('busy primary model: the turn switches to a backup Groq model and finishes, with an honest activity line', LOCAL, async () => {
  const S = await boot({ env, preStart: seed }); try {
    const r = await chat(S, 'my trello boards @@step0=' + rd('x') + ' @@modelbusy=gpt-oss-120b @@say=Backup answered.');
    assert.equal(r.status, 200);
    assert.ok(r.text.includes('Backup answered.'), 'real answer, got: ' + r.text.slice(0, 200));
    const models = S.calls.filter(c => c.tools).map(c => c.model);
    assert.ok(models.includes('openai/gpt-oss-120b') && models.some(m => m !== 'openai/gpt-oss-120b'), 'tried primary then another model: ' + models);
    assert.ok(r.acts.some(a => /backup model/i.test(a.message)), 'activity says a backup model is used');
    assert.ok(!r.acts.some(a => a.type === 'task.failed'), 'task did not fail');
  } finally { await S.stop(); }
});

test('every Groq model busy mid-task: honest failure, nothing invented', LOCAL, async () => {
  const S = await boot({ env, preStart: seed }); try {
    const r = await chat(S, 'my trello boards @@step0=' + rd('x') + ' @@groq429after=1 @@say=SHOULD_NOT_APPEAR');
    assert.ok(/failed mid-task/.test(r.text) && !/SHOULD_NOT_APPEAR/.test(r.text), r.text.slice(0, 200));
  } finally { await S.stop(); }
});

test('8 distinct reads exceed one 6-step budget: the turn continues in part 2 and finishes', LOCAL, async () => {
  const S = await boot({ env, preStart: seed }); try {
    const r = await chat(S, 'read my trello eight ways' + steps(8) + ' @@say=All eight done.');
    assert.equal(r.status, 200);
    assert.ok(r.text.includes('All eight done.'), 'finished, got: ' + r.text.slice(0, 200));
    assert.ok(!/step limit/.test(r.text), 'no step-limit stop');
    assert.ok(r.acts.some(a => /Continuing the task \(part 2\)/.test(a.message)), 'part 2 announced');
    assert.equal(S.calls.filter(c => c.tools).length, 9, '8 tool steps + 1 final answer');
    const last = S.calls[S.calls.length - 1];
    assert.ok((last.messages || []).some(m => m.role === 'system' && /CHECKPOINT/.test(m.content)), 'checkpoint note sent to the model');
  } finally { await S.stop(); }
});

test('segments are capped: 30 distinct reads stop after 3 parts with an honest "continue" message', LOCAL, async () => {
  const S = await boot({ env, preStart: seed }); try {
    const r = await chat(S, 'read forever' + steps(30) + ' @@say=never');
    assert.ok(/step limit/.test(r.text) && /continue/.test(r.text), r.text.slice(0, 220));
    assert.equal(S.calls.filter(c => c.tools).length, 18, '3 parts x 6 steps');
  } finally { await S.stop(); }
});

test('AGENTKIT_SEGMENTS=1 restores the old single-budget stop', LOCAL, async () => {
  const S = await boot({ env: { ...env, AGENTKIT_SEGMENTS: '1' }, preStart: seed }); try {
    const r = await chat(S, 'read' + steps(8) + ' @@say=x');
    assert.ok(/step limit/.test(r.text));
    assert.equal(S.calls.filter(c => c.tools).length, 6);
  } finally { await S.stop(); }
});
