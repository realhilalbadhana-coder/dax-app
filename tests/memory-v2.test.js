'use strict';
// Phase 7: explicit remember tool (user + chat scope), memory-off honored, dedupe, 40-fact cap, /api/mem round-trip.
//   SRC=<built dir> node --test tests/memory-v2.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict');
const crypto = require('crypto');
const { boot } = require('./helpers');
const LOCAL = { skip: (!!process.env.TEST_BASE_URL || !process.env.SRC) && 'local only (needs SRC)' };
const sid = () => crypto.randomBytes(32).toString('hex');

class Browser {
  constructor(s) { this.jar = new Map([['pvsid', s]]); }
  hdr() { return { 'content-type': 'application/json', cookie: [...this.jar].map(([k, v]) => k + '=' + v).join('; ') }; }
  eat(r) { for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'); const i = kv.indexOf('='); this.jar.set(kv.slice(0, i), kv.slice(i + 1)); } return r; }
  async chat(S, text, chatId) { const body = { model: 'groq:openai/gpt-oss-120b', messages: [{ role: 'user', content: text }] }; if (chatId) body.chatId = chatId; const r = this.eat(await fetch(S.base + '/api/chat', { method: 'POST', headers: this.hdr(), body: JSON.stringify(body) })); return { status: r.status, text: await r.text() }; }
  async mem(S, method, body) { const r = this.eat(await fetch(S.base + '/api/mem', { method, headers: this.hdr(), body: body ? JSON.stringify(body) : undefined })); return { status: r.status, j: await r.json().catch(() => ({})) }; }
}
const lastToolText = S => { const c = S.calls[S.calls.length - 1]; return (c.messages || []).filter(m => m.role === 'tool').map(m => m.content).join('\n') };
const lastSys = S => { const c = S.calls[S.calls.length - 1]; return (c.messages || []).filter(m => m.role === 'system').map(m => m.content).join('\n') };

test('remember saves a user fact and it is recalled in the next turn system prompt', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    const r = await B.chat(S, 'remember this @@step0=[{"name":"remember","args":{"fact":"I prefer aisle seats on flights"}}] @@say=saved');
    assert.equal(r.status, 200);
    assert.match(lastToolText(S), /Saved to long-term memory: "I prefer aisle seats on flights"/);
    assert.match(lastToolText(S), /Total facts now: 1/);
    await B.chat(S, 'what seats do I like? @@say=ok');
    assert.match(lastSys(S), /WHAT YOU REMEMBER ABOUT THIS USER/);
    assert.match(lastSys(S), /I prefer aisle seats on flights/);
  } finally { await S.stop(); }
});
test('dedupe: the same fact twice is not stored twice', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    await B.chat(S, 'a @@step0=[{"name":"remember","args":{"fact":"My club is Real Kashmir FC"}}] @@say=ok');
    assert.match(lastToolText(S), /Saved to long-term memory/);
    await B.chat(S, 'b @@step0=[{"name":"remember","args":{"fact":"my club is real kashmir fc"}}] @@say=ok');
    assert.match(lastToolText(S), /already saved in memory/);
    assert.match(lastToolText(S), /No change made/);
  } finally { await S.stop(); }
});
test('memory off: remember refuses honestly and saves nothing', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    const off = await B.mem(S, 'POST', { enabled: false });
    assert.equal(off.status, 200);
    assert.equal(off.j.enabled, false);
    await B.chat(S, 'remember @@step0=[{"name":"remember","args":{"fact":"should not be saved"}}] @@say=ok');
    assert.match(lastToolText(S), /Memory is turned off/);
    const g = await B.mem(S, 'GET');
    assert.deepEqual(g.j.facts, [], 'nothing stored while off');
    const on = await B.mem(S, 'POST', { enabled: true });
    assert.equal(on.j.enabled, true);
  } finally { await S.stop(); }
});
test('cap: at 40 facts the oldest is dropped and the tool says so', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    await B.chat(S, 'seed @@step0=[{"name":"remember","args":{"fact":"seed fact zero"}}] @@say=ok');
    const key = [...S.redis.kv.keys()].find(k => k.startsWith('mem:') && !k.includes('off') && !k.includes('clr') && !k.includes('sum'));
    assert.ok(key, 'mem key exists');
    S.redis.kv.set(key, JSON.stringify(Array.from({ length: 40 }, (_, i) => 'old fact number ' + i)));
    await B.chat(S, 'more @@step0=[{"name":"remember","args":{"fact":"one more fact"}}] @@say=ok');
    const tt = lastToolText(S);
    assert.match(tt, /Memory was full \(40 facts\)/);
    assert.match(tt, /oldest fact was removed/);
    assert.match(tt, /Total facts now: 40/);
    const after = JSON.parse(S.redis.kv.get(key));
    assert.equal(after.length, 40);
    assert.equal(after[39], 'one more fact');
    assert.equal(after[0], 'old fact number 1', 'oldest dropped');
  } finally { await S.stop(); }
});
test('chat scope: project memory shows in this chat only, not other chats or other users', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    await B.chat(S, 'proj @@step0=[{"name":"remember","args":{"fact":"Launch target is March 15","scope":"chat"}}] @@say=ok', 'projchat1');
    assert.match(lastToolText(S), /project memory/);
    await B.chat(S, 'q @@say=ok', 'projchat1');
    assert.match(lastSys(S), /CHAT-SCOPED|CONVERSATION\/PROJECT/i);
    assert.match(lastSys(S), /Launch target is March 15/);
    await B.chat(S, 'q2 @@say=ok', 'otherchat9');
    assert.ok(!/Launch target is March 15/.test(lastSys(S)), 'not in a different chat');
    const stranger = new Browser(sid());
    await stranger.chat(S, 'q3 @@say=ok', 'projchat1');
    assert.ok(!/Launch target is March 15/.test(lastSys(S)), 'not for another user with the same chatId');
  } finally { await S.stop(); }
});
test('/api/mem round-trip: saved fact is listed, remove deletes it, clear empties', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    await B.chat(S, 'r @@step0=[{"name":"remember","args":{"fact":"I take chai without sugar"}}] @@say=ok');
    const g = await B.mem(S, 'GET');
    assert.ok(g.j.enabled);
    assert.deepEqual(g.j.facts, ['I take chai without sugar']);
    await B.chat(S, 'r2 @@step0=[{"name":"remember","args":{"fact":"Second fact here"}}] @@say=ok');
    const rm = await B.mem(S, 'POST', { remove: 0 });
    assert.equal(rm.status, 200);
    const g2 = await B.mem(S, 'GET');
    assert.deepEqual(g2.j.facts, ['Second fact here']);
    await B.mem(S, 'POST', { clear: true });
    const g3 = await B.mem(S, 'GET');
    assert.deepEqual(g3.j.facts, []);
  } finally { await S.stop(); }
});
