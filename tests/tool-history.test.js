'use strict';
// Tool-history accuracy (real finding Dec 5: after 3 todoist_read calls the model recapped "2"). The server records every executed
// tool call per conversation and gives the model the exact counts on later turns.
//   SRC=<built dir> node --test tests/tool-history.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict');
const crypto = require('crypto');
const { boot } = require('./helpers');
const LOCAL = { skip: (!!process.env.TEST_BASE_URL || !process.env.SRC) && 'local only (needs SRC)' };
const OKH = { TEST_OK_HOSTS: 'api.todoist.com,en.wikipedia.org' };
const sidN = () => crypto.randomBytes(32).toString('hex');
const post = (S, sid, p, o) => fetch(S.base + p, { method: 'POST', headers: { 'content-type': 'application/json', cookie: 'pvsid=' + sid }, body: JSON.stringify(o) });
const say = (S, sid, msgs, chatId) => post(S, sid, '/api/chat', { model: 'groq:openai/gpt-oss-120b', messages: msgs, ...(chatId ? { chatId } : {}) }).then(r => r.text());
const hist = S => S.calls.map(c => (c.messages || []).filter(m => m.role === 'system' && /^TOOL HISTORY/.test(m.content)).map(m => m.content)).flat();

test('tool history: after turns with 1, 1 and 1 todoist_read calls, the next turn is told "todoist_read x3" and the exact per-turn counts', LOCAL, async () => {
  const S = await boot({ env: { ...OKH, AGENT_V2: '1' } }); try {
    const sid = sidN(); await post(S, sid, '/api/conn/token', { service: 'todoist', token: crypto.randomBytes(20).toString('hex') });
    const msgs = [];
    for (const u of ['what is due today @@step0=[{"name":"todoist_read","args":{}}] @@say=A1', 'how many projects @@step0=[{"name":"todoist_read","args":{}}] @@say=A2', 'and today again @@step0=[{"name":"todoist_read","args":{}}] @@say=A3']) {
      msgs.push({ role: 'user', content: u }); const t = await say(S, sid, msgs); assert.ok(/data:/.test(t)); msgs.push({ role: 'assistant', content: 'A' });
    }
    S.calls.length = 0;
    msgs.push({ role: 'user', content: 'explain which tools you used and how many times @@say=recap' });
    await say(S, sid, msgs);
    const h = hist(S); assert.ok(h.length > 0, 'the model received a TOOL HISTORY system message');
    assert.ok(/3 tool calls in total: todoist_read x3/.test(h[0]), h[0]);
    assert.ok(/turn 1: todoist_read x1; turn 2: todoist_read x1; turn 3: todoist_read x1/.test(h[0]), h[0]);
    assert.ok(/Never guess or round/.test(h[0]));
  } finally { await S.stop(); }
});

test('tool history: counts follow reality (two calls in one turn), and a new conversation starts with no history', LOCAL, async () => {
  const S = await boot({ env: { ...OKH, AGENT_V2: '1' } }); try {
    const sid = sidN(); await post(S, sid, '/api/conn/token', { service: 'todoist', token: crypto.randomBytes(20).toString('hex') });
    let msgs = [{ role: 'user', content: 'check @@step0=[{"name":"todoist_read","args":{}}] @@step1=[{"name":"pub_wikipedia","args":{"query":"DAX"}}] @@say=done' }];
    await say(S, sid, msgs); msgs.push({ role: 'assistant', content: 'done' }); S.calls.length = 0;
    msgs.push({ role: 'user', content: 'what did you use? @@say=ok' }); await say(S, sid, msgs);
    const h = hist(S); assert.ok(/2 tool calls in total/.test(h[0]) && /todoist_read x1/.test(h[0]) && /pub_wikipedia x1/.test(h[0]), h[0]);
    S.calls.length = 0; await say(S, sid, [{ role: 'user', content: 'new conversation, hello @@say=hi' }]);
    assert.equal(hist(S).length, 0, 'a one-message conversation starts with no tool history');
  } finally { await S.stop(); }
});

test('tool history: another user never sees this conversation ledger, and plain chats carry no history message', LOCAL, async () => {
  const S = await boot({ env: { ...OKH, AGENT_V2: '1' } }); try {
    const a = sidN(), b = sidN();
    for (const s of [a, b]) await post(S, s, '/api/conn/token', { service: 'todoist', token: crypto.randomBytes(20).toString('hex') });
    const m1 = [{ role: 'user', content: 'check @@step0=[{"name":"todoist_read","args":{}}] @@say=done' }]; await say(S, a, m1);
    S.calls.length = 0;
    await say(S, b, [{ role: 'user', content: 'hi @@say=x' }, { role: 'assistant', content: 'x' }, { role: 'user', content: 'what tools did you use? @@say=y' }]);
    assert.equal(hist(S).length, 0, 'user B has no ledger of user A');
  } finally { await S.stop(); }
});
