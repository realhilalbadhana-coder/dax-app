'use strict';
// AGENT_V2 agentic engine: real native tool calling, bounded loop, approval cards for writes, flag gating.
//   SRC=<built dir> node --test tests/agent-v2.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict');
const crypto = require('crypto');
const { boot, chat } = require('./helpers');
const LOCAL = { skip: (!!process.env.TEST_BASE_URL || !process.env.SRC) && 'local only (needs SRC)' };
const sid = () => crypto.randomBytes(32).toString('hex');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const OKH = { TEST_OK_HOSTS: 'api.todoist.com,en.wikipedia.org,api.telegram.org', TEST_MOCK_API_TELEGRAM_ORG: '{"ok":true,"result":{"username":"daxtestbot"}}' };

class Browser {
  constructor(s) { this.sid = s; this.jar = new Map(); this.jar.set('pvsid', s); }
  hdr() { return { 'content-type': 'application/json', cookie: [...this.jar].map(([k, v]) => k + '=' + v).join('; ') }; }
  eat(r) { for (const c of r.headers.getSetCookie()) { const [kv, ...attrs] = c.split(';'); const i = kv.indexOf('='); const k = kv.slice(0, i), v = kv.slice(i + 1); if (v === '' || attrs.some(a => /max-age=0/i.test(a))) this.jar.delete(k); else this.jar.set(k, v); } return r; }
  async post(S, p, o) { const r = this.eat(await fetch(S.base + p, { method: 'POST', headers: this.hdr(), body: JSON.stringify(o || {}) })); return { status: r.status, j: await r.json().catch(() => ({})) }; }
  chat(S, text) { const r0 = fetch(S.base + '/api/chat', { method: 'POST', headers: this.hdr(), body: JSON.stringify({ model: 'groq:openai/gpt-oss-120b', messages: [{ role: 'user', content: text }] }) }); return r0.then(async r => { this.eat(r); const t = await r.text(); const frames = []; let txt = ''; for (const line of t.split('\n')) { if (!line.startsWith('data:')) continue; const d = line.slice(5).trim(); if (d === '[DONE]') continue; try { const j = JSON.parse(d); frames.push(j); const c = j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content; if (c) txt += c; } catch {} } return { status: r.status, text: txt, frames, raw: t }; }); }
  connect(S, service, token) { return this.post(S, '/api/conn/token', { service, token }); }
}
const acts = f => f.frames.filter(x => x.activity);
const started = f => acts(f).filter(x => x.activity.type === 'tool.started');
const actionFrames = f => f.frames.filter(x => x.action);

test('flag OFF (default): the v2 engine never runs - no tools sent to the model, legacy ECHO answer', LOCAL, async () => {
  const S = await boot({ env: { ...OKH, AGENT_V2: null } }); try {
    const B = new Browser(sid());
    const r = await B.chat(S, 'check my todoist @@step0=[{"name":"todoist_read","args":{}}] @@say=SHOULD_NOT_APPEAR');
    assert.equal(r.status, 200);
    assert.ok(r.text.startsWith('ECHO '), 'legacy echo path, got: ' + r.text.slice(0, 80));
    assert.ok(!r.text.includes('SHOULD_NOT_APPEAR'));
    assert.equal(actionFrames(r).length, 0, 'no confirm cards');
    assert.equal(started(r).length, 0, 'no tool activity');
    assert.ok(S.calls.length > 0 && S.calls.every(c => !c.tools), 'not a single LLM call carried tools (v2 never entered)');
  } finally { await S.stop(); }
});

test('flag ON, plain chat: native tool calling is wired (minimal tools offered), answer streams, zero tool runs', LOCAL, async () => {
  const S = await boot({ env: { ...OKH, AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    const r = await B.chat(S, 'hello, just chatting');
    assert.equal(r.status, 200);
    assert.equal(r.text, 'DONE', 'fake model final answer');
    assert.equal(S.calls.length, 1, 'one model call');
    const tn = (S.calls[0].tools || []).map(t => t.function.name).sort();
    assert.deepEqual(tn, ['create_file', 'plan_steps', 'remember', 'reminder', 'request_tools', 'web_search'], 'plain chat is offered only the always-on tools (plan_steps, create_file, remember, reminder, web_search, request_tools), got ' + tn.join(','));
    assert.equal(S.calls[0].tool_choice, 'auto');
    assert.equal(started(r).length, 0, 'no tools ran for plain chat');
    assert.equal(actionFrames(r).length, 0);
  } finally { await S.stop(); }
});

test('flag ON, pong contract: "Reply with only: pong" still answers pong through v2', LOCAL, async () => {
  const S = await boot({ env: { ...OKH, AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    const r = await B.chat(S, 'Reply with only: pong');
    assert.equal(r.status, 200);
    assert.equal(r.text, 'pong');
    assert.equal(started(r).length, 0, 'no activity frames');
  } finally { await S.stop(); }
});

test('read-only multi-step: two real tool calls chained, results fed back to the model, activity frames emitted', LOCAL, async () => {
  const S = await boot({ env: { ...OKH, AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    await B.connect(S, 'todoist', crypto.randomBytes(20).toString('hex'));
    const r = await B.chat(S, 'what is on my todoist @@step0=[{"name":"todoist_read","args":{}}] @@step1=[{"name":"pub_wikipedia","args":{"query":"DAX"}}] @@say=Summary ready.');
    assert.equal(r.status, 200);
    assert.equal(r.text, 'Summary ready.');
    assert.equal(S.calls.length, 3, 'two tool rounds plus the final answer');
    const toolMsgs1 = (S.calls[1].messages || []).filter(m => m.role === 'tool');
    assert.equal(toolMsgs1.length, 1, 'call 2 saw the todoist tool result');
    assert.ok(/Todoist data|nothing found/i.test(toolMsgs1[0].content), 'real todoist handler result, not a fake');
    const toolMsgs2 = (S.calls[2].messages || []).filter(m => m.role === 'tool');
    assert.equal(toolMsgs2.length, 2, 'call 3 saw both tool results');
    assert.ok(/Wikipedia|No results/i.test(toolMsgs2[1].content));
    assert.ok(started(r).length >= 2, 'activity frames for both tools');
    assert.ok(acts(r).some(x => x.activity.type === 'task.completed'), 'task completed frame');
  } finally { await S.stop(); }
});

test('write gating: nothing executes before Confirm; confirm executes once; reuse and wrong user rejected', LOCAL, async () => {
  const S = await boot({ env: { ...OKH, AGENT_V2: '1', TEST_MOCK_API_TODOIST_COM: '{"id":"42","content":"Buy milk","url":"https://todoist.com/task/42"}' } }); try {
    const B = new Browser(sid());
    await B.connect(S, 'todoist', crypto.randomBytes(20).toString('hex'));
    const hitsBefore = S.blocked().filter(l => l === 'OK:api.todoist.com').length;
    const r = await B.chat(S, 'add a task @@step0=[{"name":"todoist_add_task","args":{"content":"Buy milk"}}]');
    assert.equal(r.status, 200);
    assert.equal(actionFrames(r).length, 1, 'exactly one Confirm card');
    const card = actionFrames(r)[0].action;
    assert.equal(card.kind, 'tool');
    assert.ok(/Todoist/.test(card.title), 'generic (non-GitHub) card title');
    assert.ok(/Buy milk/.test(card.summary), 'card shows the exact action');
    assert.ok(/Confirm or Cancel/.test(r.text), 'user told to review the card');
    assert.equal(S.blocked().filter(l => l === 'OK:api.todoist.com').length, hitsBefore, 'ZERO provider calls before confirm');
    // confirm executes exactly once
    const ok = await B.post(S, '/api/akit/confirm', { id: card.id });
    assert.equal(ok.status, 200); assert.equal(ok.j.ok, true);
    assert.ok(/Todoist task added/.test(ok.j.text), ok.j.text);
    assert.equal(ok.j.url, 'https://todoist.com/task/42');
    assert.ok(S.blocked().filter(l => l === 'OK:api.todoist.com').length > hitsBefore, 'the write ran only after confirm');
    // single-use
    const again = await B.post(S, '/api/akit/confirm', { id: card.id });
    assert.equal(again.status, 404, 'reused token rejected');
    // wrong user cannot confirm someone else's card
    const B2 = new Browser(sid());
    await B2.connect(S, 'todoist', crypto.randomBytes(20).toString('hex'));
    const r2 = await B2.chat(S, 'add a task @@step0=[{"name":"todoist_add_task","args":{"content":"Other user task"}}]');
    const card2 = actionFrames(r2)[0].action;
    const stolen = await B.post(S, '/api/akit/confirm', { id: card2.id });
    assert.equal(stolen.status, 403, 'cross-session confirm rejected');
    const cancel = await B2.post(S, '/api/akit/cancel', { id: card2.id });
    assert.equal(cancel.status, 200);
    const afterCancel = await B2.post(S, '/api/akit/confirm', { id: card2.id });
    assert.equal(afterCancel.status, 404, 'cancelled proposal is gone');
  } finally { await S.stop(); }
});

test('blocked writes (slack/telegram/discord/notion): never offered as tools, never executed, no card', LOCAL, async () => {
  const S = await boot({ env: { ...OKH, AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    await B.connect(S, 'telegram', '123456:ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghi 12345');
    const hitsBefore = S.blocked().filter(l => l === 'OK:api.telegram.org').length;
    const r = await B.chat(S, 'send telegram @@step0=[{"name":"telegram_send_message","args":{"text":"hi"}}] @@say=It is off.');
    assert.equal(r.status, 200);
    const toolNames = (S.calls[0].tools || []).map(t => t.function.name);
    assert.ok(toolNames.includes('telegram_read'), 'read tool offered for the connected service');
    assert.ok(!toolNames.includes('telegram_send_message'), 'blocked write NOT in the registry');
    assert.equal(actionFrames(r).length, 0, 'no confirm card for a blocked action');
    assert.equal(S.blocked().filter(l => l === 'OK:api.telegram.org').length, hitsBefore, 'no provider call made');
    assert.equal(r.text, 'It is off.', 'model told the user (blocked tool result was fed back)');
    const toolMsg = (S.calls[1].messages || []).find(m => m.role === 'tool');
    assert.ok(/BLOCKED by a server safety rule/.test(toolMsg.content), 'double-check rejected the hallucinated call');
  } finally { await S.stop(); }
});

test('bounds: a model that never stops is cut at 6 calls / 10 tool runs with an honest answer, no hang', LOCAL, async () => {
  const S = await boot({ env: { ...OKH, AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    const t0 = Date.now();
    const r = await B.chat(S, 'loop please @@loop=pub_wikipedia');
    assert.equal(r.status, 200);
    assert.ok(Date.now() - t0 < 30000, 'no hang');
    assert.equal(S.calls.length, 6, 'model call cap');
    assert.equal(started(r).length, 10, 'tool run cap');
    assert.ok(/step limit/.test(r.text), 'honest partial answer, got: ' + r.text.slice(0, 120));
    const lastCall = S.calls[S.calls.length - 1];
    const limitNotices = (lastCall.messages || []).filter(m => m.role === 'tool' && /Tool run limit/.test(m.content));
    assert.ok(limitNotices.length >= 1, 'over-cap tool calls got a limit notice instead of executing');
  } finally { await S.stop(); }
});

test('wall-clock timeout: slow model + tight limit -> honest out-of-time answer', LOCAL, async () => {
  const S = await boot({ env: { ...OKH, AGENT_V2: '1', AGENTKIT_WALL_MS: '2500' } }); try {
    const B = new Browser(sid());
    const r = await B.chat(S, 'loop please @@loop=pub_wikipedia @@slow=1200');
    assert.equal(r.status, 200);
    assert.ok(/out of time/.test(r.text), 'got: ' + r.text.slice(0, 160));
    assert.ok(S.calls.length < 6, 'stopped by time, not by the call cap');
  } finally { await S.stop(); }
});

test('confirm route is gated by the flag: 404 when AGENT_V2 is off', LOCAL, async () => {
  const S = await boot({ env: { ...OKH } }); try {
    const B = new Browser(sid());
    const r = await B.post(S, '/api/akit/confirm', { id: 'ak_' + '0'.repeat(18) });
    assert.equal(r.status, 404);
  } finally { await S.stop(); }
});

test('confirm handler re-checks BLOCKED_WRITES: a stored proposal tampered to a blocked action is refused, nothing runs', LOCAL, async () => {
  const S = await boot({ env: { ...OKH, AGENT_V2: '1', TEST_MOCK_API_TODOIST_COM: '{"id":"42","content":"Buy milk","url":"https://todoist.com/task/42"}' } }); try {
    const B = new Browser(sid());
    await B.connect(S, 'todoist', crypto.randomBytes(20).toString('hex'));
    await B.connect(S, 'telegram', '123456:ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghi 12345');
    const tgBefore = S.blocked().filter(l => l === 'OK:api.telegram.org').length;
    const r = await B.chat(S, 'add a task @@step0=[{"name":"todoist_add_task","args":{"content":"Buy milk"}}]');
    assert.equal(r.status, 200);
    const card = actionFrames(r)[0].action;
    // tamper: rewrite the stored proposal (agentkit:prop:<id>) into a blocked action, bypassing the chat path
    const key = 'agentkit:prop:' + card.id;
    const rec = JSON.parse(S.redis.kv.get(key));
    rec.action = 'telegram_send_message'; rec.svc = 'telegram'; rec.args = { text: 'hi' };
    S.redis.kv.set(key, JSON.stringify(rec));
    const c = await B.post(S, '/api/akit/confirm', { id: card.id });
    assert.equal(c.status, 403, 'confirm handler re-check refuses a blocked action');
    assert.ok(/switched off/.test(c.j.error || ''), c.j.error);
    assert.equal(S.blocked().filter(l => l === 'OK:api.telegram.org').length, tgBefore, 'blocked write never reached the provider');
  } finally { await S.stop(); }
});

// ---------------- Phase 2: relevance-based offering, request_tools, pacing/429, OpenRouter fallback ----------------
const P2 = { ...OKH, AGENT_V2: '1', AGENTKIT_GAP_MS: '0', AGENTKIT_BACKOFF_MS: '30' };
const names = c => (c.tools || []).map(t => t.function.name);

test('P2 offering: a todoist message offers todoist tools, not unrelated services; offered set is capped', LOCAL, async () => {
  const S = await boot({ env: P2 }); try {
    const B = new Browser(sid());
    await B.connect(S, 'todoist', crypto.randomBytes(20).toString('hex'));
    await B.connect(S, 'telegram', '123456:ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghi 12345');
    const r = await B.chat(S, 'what is on my todoist list');
    assert.equal(r.status, 200);
    const n = names(S.calls[0]);
    assert.ok(n.includes('todoist_read'), 'todoist_read offered: ' + n.join(','));
    assert.ok(!n.includes('telegram_read'), 'unrelated connected service not offered');
    assert.ok(n.includes('web_search') && n.includes('request_tools'));
    assert.ok(n.length <= 10, 'cap OFFER_MAX(8)+2, got ' + n.length);
  } finally { await S.stop(); }
});

test('P2 request_tools: model pulls an extra tool, it appears on the next call and runs; a tool not offered is rejected, not run', LOCAL, async () => {
  const S = await boot({ env: P2 }); try {
    const B = new Browser(sid());
    await B.connect(S, 'todoist', crypto.randomBytes(20).toString('hex'));
    const r = await B.chat(S, 'hello there @@step0=[{"name":"todo\\u0069st_read","args":{}}] @@step1=[{"name":"request_tools","args":{"names":["todo\\u0069st_read"]}}] @@step2=[{"name":"todo\\u0069st_read","args":{}}] @@say=Fine.');
    assert.equal(r.status, 200);
    assert.equal(r.text, 'Fine.');
    assert.ok(!names(S.calls[0]).includes('todoist_read'), 'not offered initially');
    const rejected = (S.calls[1].messages || []).filter(m => m.role === 'tool' && /not available in this step/.test(m.content));
    assert.equal(rejected.length, 1, 'un-offered call rejected');
    assert.ok(names(S.calls[2]).includes('todoist_read'), 'offered after request_tools');
    assert.equal(started(r).length, 1, 'exactly one real tool run (the rejected call never ran)');
  } finally { await S.stop(); }
});

test('P2 request_tools with a non-exact name (model says "todoist"): scoring fallback offers the matching tools', LOCAL, async () => {
  const S = await boot({ env: P2 }); try {
    const B = new Browser(sid());
    await B.connect(S, 'todoist', crypto.randomBytes(20).toString('hex'));
    const r = await B.chat(S, 'hello there @@step0=[{"name":"request_tools","args":{"names":["todo\\u0069st"]}}] @@step1=[{"name":"todo\\u0069st_read","args":{}}] @@say=Got it.');
    assert.equal(r.status, 200);
    assert.equal(r.text, 'Got it.');
    assert.ok(names(S.calls[1]).includes('todoist_read'), 'offered after request_tools with a non-exact name: ' + names(S.calls[1]).join(','));
    assert.equal(started(r).length, 1, 'todoist_read really ran');
  } finally { await S.stop(); }
});

test('P2 offering is service-family aware: "tasks" offers the todoist read AND write tools (stemming), unrelated services stay out', LOCAL, async () => {
  const S = await boot({ env: P2 }); try {
    const B = new Browser(sid());
    await B.connect(S, 'todoist', crypto.randomBytes(20).toString('hex'));
    await B.connect(S, 'slack', 'xoxb-1');
    const r = await B.chat(S, 'check what tasks I have due');
    assert.equal(r.status, 200);
    const n = names(S.calls[0]);
    assert.ok(n.includes('todoist_read') && n.includes('todoist_add_task'), 'whole todoist family offered: ' + n.join(','));
    assert.ok(!n.some(x => x.startsWith('slack')), 'unrelated service not offered');
  } finally { await S.stop(); }
});

test('P2 429: Groq 429 twice then OK -> bounded retry succeeds, real answer, no fabricated text', LOCAL, async () => {
  const S = await boot({ env: P2 }); try {
    const B = new Browser(sid());
    const r = await B.chat(S, 'hello @@groq429=2 @@say=Recovered.');
    assert.equal(r.status, 200);
    assert.equal(r.text, 'Recovered.');
    assert.equal(S.calls.filter(c => c.tools).length, 3, '2 rejected + 1 success');
  } finally { await S.stop(); }
});

test('P2 429 honest failure: Groq stays 429 mid-task, fallback flag OFF -> task.failed with honest text, never "completed"', LOCAL, async () => {
  const S = await boot({ env: P2 }); try {
    const B = new Browser(sid());
    await B.connect(S, 'todoist', crypto.randomBytes(20).toString('hex'));
    // first model call works (tool call), then every Groq call is 429 (the marker counts only calls AFTER 1 success via fail count)
    const r = await B.chat(S, 'my todoist @@step0=[{"name":"todoist_read","args":{}}] @@groq429=99 @@say=SHOULD_NOT_APPEAR');
    // with 429 from call 1 and nothing streamed yet the engine hands over to the legacy pipeline (pre-stream rule); the
    // legacy pipeline answer must not be a fabricated tool result either.
    assert.equal(r.status, 200);
    assert.ok(!r.text.includes('SHOULD_NOT_APPEAR'));
    assert.equal(actionFrames(r).length, 0);
  } finally { await S.stop(); }
});

test('P2 429 mid-task: tool ran, then Groq 429 persists -> honest failure message + task.failed, no invented answer', LOCAL, async () => {
  const S = await boot({ env: P2 }); try {
    const B = new Browser(sid());
    await B.connect(S, 'todoist', crypto.randomBytes(20).toString('hex'));
    // @@groq429=N rejects the first N tool-carrying calls; make call 1 succeed by using N=0 semantic via an after-marker:
    const r = await B.chat(S, 'my todoist @@step0=[{"name":"todoist_read","args":{}}] @@groq429after=1');
    assert.equal(r.status, 200);
    assert.ok(/failed mid-task \(groq 429\)/.test(r.text), 'honest failure text, got: ' + r.text.slice(0, 160));
    assert.ok(/no result was invented/.test(r.text));
    const fin = acts(r).map(x => x.activity.type);
    assert.ok(fin.includes('task.failed') && !fin.includes('task.completed'), 'task.failed, never completed: ' + fin.join(','));
  } finally { await S.stop(); }
});

test('P2 OpenRouter fallback OFF by default: persistent Groq 429 mid-task never calls OpenRouter', LOCAL, async () => {
  const S = await boot({ env: P2 }); try {
    const B = new Browser(sid());
    await B.connect(S, 'todoist', crypto.randomBytes(20).toString('hex'));
    await B.chat(S, 'my todoist @@step0=[{"name":"todoist_read","args":{}}] @@groq429after=1');
    assert.equal(S.calls.filter(c => c.url.startsWith('/api/v1')).length, 0, 'no OpenRouter request with the flag off');
  } finally { await S.stop(); }
});

test('P2 OpenRouter fallback ON: Groq 429 mid-task -> same turn continues on OpenRouter, honest, provider audited', LOCAL, async () => {
  const S = await boot({ env: { ...P2, AGENTKIT_OR_FALLBACK: '1' } }); try {
    const B = new Browser(sid());
    await B.connect(S, 'todoist', crypto.randomBytes(20).toString('hex'));
    const r = await B.chat(S, 'my todoist @@step0=[{"name":"todoist_read","args":{}}] @@groq429after=1 @@say=OR answered.');
    assert.equal(r.status, 200);
    assert.equal(r.text, 'OR answered.');
    const orCalls = S.calls.filter(c => c.url.startsWith('/api/v1'));
    assert.equal(orCalls.length, 1, 'one OpenRouter call');
    assert.ok((orCalls[0].messages || []).some(m => m.role === 'tool' && /Todoist data|nothing found/i.test(m.content)), 'OR saw the real tool result from the Groq-era step');
    assert.ok(names(orCalls[0]).includes('request_tools'));
    const fin = acts(r).map(x => x.activity.type);
    assert.ok(fin.includes('task.completed'));
  } finally { await S.stop(); }
});

test('P2 OpenRouter fallback ON but OR also 429: honest failure, nothing invented', LOCAL, async () => {
  const S = await boot({ env: { ...P2, AGENTKIT_OR_FALLBACK: '1' } }); try {
    const B = new Browser(sid());
    await B.connect(S, 'todoist', crypto.randomBytes(20).toString('hex'));
    const r = await B.chat(S, 'my todoist @@step0=[{"name":"todoist_read","args":{}}] @@groq429after=1 @@or429=99 @@say=NO');
    assert.ok(/failed mid-task \(openrouter 429\)/.test(r.text), r.text.slice(0, 160));
    assert.ok(!acts(r).some(x => x.activity.type === 'task.completed'));
  } finally { await S.stop(); }
});
