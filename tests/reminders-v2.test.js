'use strict';
// Phase 7 part 2: reminder tool (add/list/cancel), due surfacing in SYS, cap, per-user isolation. No push, by design.
//   SRC=<built dir> node --test tests/reminders-v2.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict');
const crypto = require('crypto');
const { boot } = require('./helpers');
const LOCAL = { skip: (!!process.env.TEST_BASE_URL || !process.env.SRC) && 'local only (needs SRC)' };
const sid = () => crypto.randomBytes(32).toString('hex');

class Browser {
  constructor(s) { this.jar = new Map([['pvsid', s]]); }
  hdr() { return { 'content-type': 'application/json', cookie: [...this.jar].map(([k, v]) => k + '=' + v).join('; ') }; }
  eat(r) { for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'); const i = kv.indexOf('='); this.jar.set(kv.slice(0, i), kv.slice(i + 1)); } return r; }
  async chat(S, text) { const r = this.eat(await fetch(S.base + '/api/chat', { method: 'POST', headers: this.hdr(), body: JSON.stringify({ model: 'groq:openai/gpt-oss-120b', messages: [{ role: 'user', content: text }] }) })); return { status: r.status, text: await r.text() }; }
}
const lastToolText = S => { const c = S.calls[S.calls.length - 1]; return (c.messages || []).filter(m => m.role === 'tool').map(m => m.content).join('\n') };
const lastSys = S => { const c = S.calls[S.calls.length - 1]; return (c.messages || []).filter(m => m.role === 'system').map(m => m.content).join('\n') };
const remKey = S => [...S.redis.kv.keys()].find(k => k.startsWith('rem:'));

test('add: reminder saved with due time and the no-push disclosure', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    const r = await B.chat(S, 'remind me @@step0=[{"name":"reminder","args":{"action":"add","text":"Check the oven","in_minutes":20}}] @@say=ok');
    assert.equal(r.status, 200);
    const tt = lastToolText(S);
    assert.match(tt, /Reminder [a-f0-9]{8} saved: "Check the oven"/);
    assert.match(tt, /due \d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC/);
    assert.match(tt, /no push notifications/);
    assert.match(tt, /Pending now: 1/);
  } finally { await S.stop(); }
});
test('due reminders surface at the start of the next message and are marked done', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    await B.chat(S, 'a @@step0=[{"name":"reminder","args":{"action":"add","text":"Call Ammi","in_minutes":30}}] @@say=ok');
    const k = remKey(S); assert.ok(k);
    const items = JSON.parse(S.redis.kv.get(k));
    items[0].dueAt = Date.now() - 1000; // make it due
    S.redis.kv.set(k, JSON.stringify(items));
    await B.chat(S, 'hello again @@say=ok');
    assert.match(lastSys(S), /DUE REMINDERS/);
    assert.match(lastSys(S), /Call Ammi/);
    const after = JSON.parse(S.redis.kv.get(k));
    assert.equal(after[0].done, true, 'marked delivered');
    assert.ok(after[0].deliveredAt);
    await B.chat(S, 'and again @@say=ok');
    assert.ok(!/DUE REMINDERS/.test(lastSys(S)), 'does not repeat once delivered');
  } finally { await S.stop(); }
});
test('list and cancel', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    await B.chat(S, 'a @@step0=[{"name":"reminder","args":{"action":"add","text":"First thing","in_minutes":10}}] @@say=ok');
    await B.chat(S, 'b @@step0=[{"name":"reminder","args":{"action":"add","text":"Second thing","in_minutes":60}}] @@say=ok');
    await B.chat(S, 'l @@step0=[{"name":"reminder","args":{"action":"list"}}] @@say=ok');
    const lt = lastToolText(S);
    assert.match(lt, /First thing/); assert.match(lt, /Second thing/);
    const id = /\[([a-f0-9]{8})\] "First thing"/.exec(lt)[1];
    await B.chat(S, 'c @@step0=[{"name":"reminder","args":{"action":"cancel","id":"' + id + '"}}] @@say=ok');
    assert.match(lastToolText(S), new RegExp('Cancelled reminder ' + id));
    const k = remKey(S);
    const items = JSON.parse(S.redis.kv.get(k));
    assert.equal(items.find(x => x.id === id).cancelled, true);
    await B.chat(S, 'c2 @@step0=[{"name":"reminder","args":{"action":"cancel","id":"' + id + '"}}] @@say=ok');
    assert.match(lastToolText(S), /No pending reminder with that id/);
  } finally { await S.stop(); }
});
test('validation: bad action args get corrections', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    await B.chat(S, 'a @@step0=[{"name":"reminder","args":{"action":"add","text":"x"}}] @@say=ok');
    assert.match(lastToolText(S), /in_minutes must be|Add needs in_minutes or at|too short/);
    await B.chat(S, 'b @@step0=[{"name":"reminder","args":{"action":"add","text":"past thing","at":"2020-01-01T00:00:00Z"}}] @@say=ok');
    assert.match(lastToolText(S), /in the past/);
  } finally { await S.stop(); }
});
test('cap: 25 pending reminders, the 26th is refused', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    await B.chat(S, 'a @@step0=[{"name":"reminder","args":{"action":"add","text":"seed","in_minutes":5}}] @@say=ok');
    const k = remKey(S); assert.ok(k);
    S.redis.kv.set(k, JSON.stringify(Array.from({ length: 25 }, (_, i) => ({ id: 'f' + i.toString(16).padStart(7, '0'), text: 'pending ' + i, dueAt: Date.now() + 60000 * (i + 1), done: false }))));
    await B.chat(S, 'b @@step0=[{"name":"reminder","args":{"action":"add","text":"one too many","in_minutes":5}}] @@say=ok');
    assert.match(lastToolText(S), /25 pending reminders \(the cap\)/);
  } finally { await S.stop(); }
});
test('isolation: another user never sees the due reminder', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    await B.chat(S, 'a @@step0=[{"name":"reminder","args":{"action":"add","text":"Private reminder","in_minutes":10}}] @@say=ok');
    const k = remKey(S);
    const items = JSON.parse(S.redis.kv.get(k)); items[0].dueAt = Date.now() - 1000; S.redis.kv.set(k, JSON.stringify(items));
    const stranger = new Browser(sid());
    await stranger.chat(S, 'hi @@say=ok');
    assert.ok(!/Private reminder/.test(lastSys(S)));
    assert.ok(!/DUE REMINDERS/.test(lastSys(S)));
  } finally { await S.stop(); }
});
'use strict';
// Phase 7 part 2: reminder tool (add/list/cancel), due surfacing in SYS, cap, per-user isolation. No push, by design.
//   SRC=<built dir> node --test tests/reminders-v2.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict');
const crypto = require('crypto');
const { boot } = require('./helpers');
const LOCAL = { skip: (!!process.env.TEST_BASE_URL || !process.env.SRC) && 'local only (needs SRC)' };
const sid = () => crypto.randomBytes(32).toString('hex');

class Browser {
  constructor(s) { this.jar = new Map([['pvsid', s]]); }
  hdr() { return { 'content-type': 'application/json', cookie: [...this.jar].map(([k, v]) => k + '=' + v).join('; ') }; }
  eat(r) { for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'); const i = kv.indexOf('='); this.jar.set(kv.slice(0, i), kv.slice(i + 1)); } return r; }
  async chat(S, text) { const r = this.eat(await fetch(S.base + '/api/chat', { method: 'POST', headers: this.hdr(), body: JSON.stringify({ model: 'groq:openai/gpt-oss-120b', messages: [{ role: 'user', content: text }] }) })); return { status: r.status, text: await r.text() }; }
}
const lastToolText = S => { const c = S.calls[S.calls.length - 1]; return (c.messages || []).filter(m => m.role === 'tool').map(m => m.content).join('\n') };
const lastSys = S => { const c = S.calls[S.calls.length - 1]; return (c.messages || []).filter(m => m.role === 'system').map(m => m.content).join('\n') };
const remKey = S => [...S.redis.kv.keys()].find(k => k.startsWith('rem:'));

test('add: reminder saved with due time and the no-push disclosure', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    const r = await B.chat(S, 'remind me @@step0=[{"name":"reminder","args":{"action":"add","text":"Check the oven","in_minutes":20}}] @@say=ok');
    assert.equal(r.status, 200);
    const tt = lastToolText(S);
    assert.match(tt, /Reminder [a-f0-9]{8} saved: "Check the oven"/);
    assert.match(tt, /due \d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC/);
    assert.match(tt, /no push notifications/);
    assert.match(tt, /Pending now: 1/);
  } finally { await S.stop(); }
});
test('due reminders surface at the start of the next message and are marked done', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    await B.chat(S, 'a @@step0=[{"name":"reminder","args":{"action":"add","text":"Call Ammi","in_minutes":30}}] @@say=ok');
    const k = remKey(S); assert.ok(k);
    const items = JSON.parse(S.redis.kv.get(k));
    items[0].dueAt = Date.now() - 1000; // make it due
    S.redis.kv.set(k, JSON.stringify(items));
    await B.chat(S, 'hello again @@say=ok');
    assert.match(lastSys(S), /DUE REMINDERS/);
    assert.match(lastSys(S), /Call Ammi/);
    const after = JSON.parse(S.redis.kv.get(k));
    assert.equal(after[0].done, true, 'marked delivered');
    assert.ok(after[0].deliveredAt);
    await B.chat(S, 'and again @@say=ok');
    assert.ok(!/DUE REMINDERS/.test(lastSys(S)), 'does not repeat once delivered');
  } finally { await S.stop(); }
});
test('list and cancel', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    await B.chat(S, 'a @@step0=[{"name":"reminder","args":{"action":"add","text":"First thing","in_minutes":10}}] @@say=ok');
    await B.chat(S, 'b @@step0=[{"name":"reminder","args":{"action":"add","text":"Second thing","in_minutes":60}}] @@say=ok');
    await B.chat(S, 'l @@step0=[{"name":"reminder","args":{"action":"list"}}] @@say=ok');
    const lt = lastToolText(S);
    assert.match(lt, /First thing/); assert.match(lt, /Second thing/);
    const id = /\[([a-f0-9]{8})\] "First thing"/.exec(lt)[1];
    await B.chat(S, 'c @@step0=[{"name":"reminder","args":{"action":"cancel","id":"' + id + '"}}] @@say=ok');
    assert.match(lastToolText(S), new RegExp('Cancelled reminder ' + id));
    const k = remKey(S);
    const items = JSON.parse(S.redis.kv.get(k));
    assert.equal(items.find(x => x.id === id).cancelled, true);
    await B.chat(S, 'c2 @@step0=[{"name":"reminder","args":{"action":"cancel","id":"' + id + '"}}] @@say=ok');
    assert.match(lastToolText(S), /No pending reminder with that id/);
  } finally { await S.stop(); }
});
test('validation: bad action args get corrections', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    await B.chat(S, 'a @@step0=[{"name":"reminder","args":{"action":"add","text":"x"}}] @@say=ok');
    assert.match(lastToolText(S), /in_minutes must be|Add needs in_minutes or at|too short/);
    await B.chat(S, 'b @@step0=[{"name":"reminder","args":{"action":"add","text":"past thing","at":"2020-01-01T00:00:00Z"}}] @@say=ok');
    assert.match(lastToolText(S), /in the past/);
  } finally { await S.stop(); }
});
test('cap: 25 pending reminders, the 26th is refused', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    await B.chat(S, 'a @@step0=[{"name":"reminder","args":{"action":"add","text":"seed","in_minutes":5}}] @@say=ok');
    const k = remKey(S); assert.ok(k);
    S.redis.kv.set(k, JSON.stringify(Array.from({ length: 25 }, (_, i) => ({ id: 'f' + i.toString(16).padStart(7, '0'), text: 'pending ' + i, dueAt: Date.now() + 60000 * (i + 1), done: false }))));
    await B.chat(S, 'b @@step0=[{"name":"reminder","args":{"action":"add","text":"one too many","in_minutes":5}}] @@say=ok');
    assert.match(lastToolText(S), /25 pending reminders \(the cap\)/);
  } finally { await S.stop(); }
});
test('isolation: another user never sees the due reminder', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    await B.chat(S, 'a @@step0=[{"name":"reminder","args":{"action":"add","text":"Private reminder","in_minutes":10}}] @@say=ok');
    const k = remKey(S);
    const items = JSON.parse(S.redis.kv.get(k)); items[0].dueAt = Date.now() - 1000; S.redis.kv.set(k, JSON.stringify(items));
    const stranger = new Browser(sid());
    await stranger.chat(S, 'hi @@say=ok');
    assert.ok(!/Private reminder/.test(lastSys(S)));
    assert.ok(!/DUE REMINDERS/.test(lastSys(S)));
  } finally { await S.stop(); }
});
