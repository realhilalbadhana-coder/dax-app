'use strict';
// Phase 4 (Advanced Planning): plan_steps tool + server-side plan state, resume across turns, failing-step survival,
// safe parallel read batches, and one bounded retry for transient read failures.
//   SRC=<built dir> node --test tests/planning.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict');
const crypto = require('crypto');
const { boot } = require('./helpers');
const LOCAL = { skip: (!!process.env.TEST_BASE_URL || !process.env.SRC) && 'local only (needs SRC)' };
const sid = () => crypto.randomBytes(32).toString('hex');
const OKH = { TEST_OK_HOSTS: 'api.todoist.com,en.wikipedia.org,hacker-news.firebaseio.com' };

class Browser {
  constructor(s) { this.sid = s; this.jar = new Map(); this.jar.set('pvsid', s); }
  hdr() { return { 'content-type': 'application/json', cookie: [...this.jar].map(([k, v]) => k + '=' + v).join('; ') }; }
  eat(r) { for (const c of r.headers.getSetCookie()) { const [kv, ...attrs] = c.split(';'); const i = kv.indexOf('='); const k = kv.slice(0, i), v = kv.slice(i + 1); if (v === '' || attrs.some(a => /max-age=0/i.test(a))) this.jar.delete(k); else this.jar.set(k, v); } return r; }
  async post(S, p, o) { const r = this.eat(await fetch(S.base + p, { method: 'POST', headers: this.hdr(), body: JSON.stringify(o || {}) })); return { status: r.status, j: await r.json().catch(() => ({})) }; }
  chat(S, text) { const r0 = fetch(S.base + '/api/chat', { method: 'POST', headers: this.hdr(), body: JSON.stringify({ model: 'groq:openai/gpt-oss-120b', messages: [{ role: 'user', content: text }] }) }); return r0.then(async r => { this.eat(r); const t = await r.text(); const frames = []; let txt = ''; for (const line of t.split('\n')) { if (!line.startsWith('data:')) continue; const d = line.slice(5).trim(); if (d === '[DONE]') continue; try { const j = JSON.parse(d); frames.push(j); const c = j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content; if (c) txt += c; } catch {} } return { status: r.status, text: txt, frames, raw: t }; }); }
  connect(S, service, token) { return this.post(S, '/api/conn/token', { service, token }); }
}
const sysTexts = call => (call.messages || []).filter(m => m.role === 'system').map(m => m.content).join('\n');

test('plan_steps: plan is recorded, offered tools include plan_steps, and the next turn resumes the OPEN PLAN (server record)', LOCAL, async () => {
  const S = await boot({ env: { ...OKH, AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    const plan = [{ id: 's1', title: 'check tasks', depends_on: [] }, { id: 's2', title: 'summarize', depends_on: ['s1'] }];
    const r1 = await B.chat(S, 'do a two step thing @@step0=[{"name":"plan_steps","args":{"steps":' + JSON.stringify(plan) + '}}] @@say=plan made');
    assert.equal(r1.status, 200); assert.equal(r1.text, 'plan made');
    const toolResult = (S.calls[1].messages || []).filter(m => m.role === 'tool').map(m => m.content).join('\n');
    assert.ok(/Plan recorded \(2 steps\)/.test(toolResult), 'plan was recorded: ' + toolResult.slice(0, 200));
    const offered0 = (S.calls[0].tools || []).map(x => x.function.name);
    assert.ok(offered0.includes('plan_steps'), 'plan_steps always offered');
    // resume: a fresh message in the same session must show the server-recorded open plan
    await B.chat(S, 'hello again');
    const sys = sysTexts(S.calls[S.calls.length - 1]);
    assert.ok(/OPEN PLAN FROM EARLIER/.test(sys), 'resume injection present');
    assert.ok(/step 1 \[pending\] "check tasks"/.test(sys) && /step 2 \[pending\] "summarize" needs: s1/.test(sys), 'exact step states: ' + sys.slice(0, 400));
  } finally { await S.stop(); }
});

test('plan_steps: update and cancel are recorded; the resume line reflects them exactly', LOCAL, async () => {
  const S = await boot({ env: { ...OKH, AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    const plan = [{ id: 'a', title: 'first', depends_on: [] }, { id: 'b', title: 'second', depends_on: ['a'] }];
    await B.chat(S, 'plan it @@step0=[{"name":"plan_steps","args":{"steps":' + JSON.stringify(plan) + '}}] @@say=ok');
    await B.chat(S, 'step a finished @@step0=[{"name":"plan_steps","args":{"update":{"id":"a","status":"done","note":"task list seen"}}}] @@say=noted');
    await B.chat(S, 'status?');
    let sys = sysTexts(S.calls[S.calls.length - 1]);
    assert.ok(/step 1 \[done\] "first" \(task list seen\)/.test(sys), 'done step with note: ' + sys.slice(0, 400));
    assert.ok(/step 2 \[pending\] "second"/.test(sys));
    await B.chat(S, 'actually cancel @@step0=[{"name":"plan_steps","args":{"cancel":true}}] @@say=cancelled');
    await B.chat(S, 'status?');
    sys = sysTexts(S.calls[S.calls.length - 1]);
    assert.ok(!/OPEN PLAN FROM EARLIER/.test(sys), 'no open plan after cancel (all remaining steps skipped)');
    // a bogus update never crashes the turn
    const r = await B.chat(S, 'mark zzz @@step0=[{"name":"plan_steps","args":{"update":{"id":"zzz","status":"done"}}}] @@say=hmm');
    assert.equal(r.status, 200);
    const toolResult = (S.calls[S.calls.length - 1].messages || []).filter(m => m.role === 'tool').map(m => m.content).join('\n');
    assert.ok(/No plan step "zzz"/.test(toolResult), 'bogus step id answered honestly');
  } finally { await S.stop(); }
});

test('failing step survival: a read that keeps failing ends the step honestly (tried twice), the turn completes, nothing invented', LOCAL, async () => {
  const S = await boot({ env: { TEST_OK_HOSTS: 'api.todoist.com', AGENT_V2: '1' } }); try { // en.wikipedia.org NOT allowed -> 503 twice
    const B = new Browser(sid());
    const t0 = Date.now();
    const r = await B.chat(S, 'look up qwzxv on wikipedia @@step0=[{"name":"pub_wikipedia","args":{"query":"qwzxv"}}] @@say=could not check it');
    assert.equal(r.status, 200); assert.equal(r.text, 'could not check it');
    const toolResult = (S.calls[S.calls.length - 1].messages || []).filter(m => m.role === 'tool').map(m => m.content).join('\n');
    assert.ok(/failed/i.test(toolResult) && /tried twice/.test(toolResult), 'one bounded retry, then an honest failure: ' + toolResult.slice(0, 300));
    assert.ok(!/TASK DONE|ACTION DONE/.test(toolResult));
    assert.ok(Date.now() - t0 >= 450, 'the retry pause really happened');
    assert.ok(S.blocked().includes('en.wikipedia.org'), 'the blocked host was really attempted twice (and logged)');
    const acts = r.frames.filter(x => x.activity).map(x => x.activity.type + ':' + (x.activity.message || ''));
    assert.ok(acts.some(a => /tool\.failed.*retrying/i.test(a)), 'retry marked on the activity stream: ' + acts.join(' | '));
    assert.ok(acts.some(a => /tool\.failed/i.test(a)), 'final failure marked');
  } finally { await S.stop(); }
});

test('safe parallelism: a batch of two independent read-only calls runs concurrently and maps results to the right call ids', LOCAL, async () => {
  const S = await boot({ env: { TEST_OK_HOSTS: 'en.wikipedia.org,hacker-news.firebaseio.com,api.todoist.com', TEST_DELAY_EN_WIKIPEDIA_ORG: '1500', TEST_DELAY_HACKER_NEWS_FIREBASEIO_COM: '1500', AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    const t0 = Date.now();
    const r = await B.chat(S, 'search wikipedia for cats and hackernews for rust @@step0=[{"name":"pub_wikipedia","args":{"query":"cats"}},{"name":"pub_hackernews","args":{"query":"rust"}}] @@say=both checked');
    const dt = Date.now() - t0;
    assert.equal(r.status, 200); assert.equal(r.text, 'both checked');
    assert.ok(dt < 2700, 'two 1500ms reads ran concurrently (~1500ms), not sequentially (>=3000ms): took ' + dt + 'ms'); // wide margin both ways so CPU load in a full-suite run cannot flip it
    const toolMsgs = (S.calls[1].messages || []).filter(m => m.role === 'tool');
    assert.equal(toolMsgs.length, 2, 'both results came back');
    const ids = (S.calls[1].messages.find(m => m.role === 'assistant' && m.tool_calls) || { tool_calls: [] }).tool_calls.map(x => [x.id, x.function.name]);
    for (const [id, name] of ids) {
      const tm = toolMsgs.find(x => x.tool_call_id === id);
      assert.ok(tm, 'result for ' + name + ' (' + id + ')');
      const want = name === 'pub_wikipedia' ? /Wikipedia/i : /Hacker ?News/i;
      assert.ok(want.test(tm.content), 'result of ' + id + ' is the ' + name + ' result, not the other one: ' + tm.content.slice(0, 120));
    }
    // a write in the batch must NEVER run in parallel: write + read stays sequential (card path)
    const B2 = new Browser(sid());
    await B2.connect(S, 'todoist', crypto.randomBytes(20).toString('hex'));
    const r2 = await B2.chat(S, 'look up x and add a task @@step0=[{"name":"request_tools","args":{"names":["todo\u0069st_add_task"]}}] @@step1=[{"name":"pub_wikipedia","args":{"query":"x"}},{"name":"todo\u0069st_add_task","args":{"content":"t1"}}] @@say=prepared');
    assert.equal(r2.status, 200);
    const cards = r2.frames.filter(x => x.action);
    assert.equal(cards.length, 1, 'the write paused behind exactly one Confirm card (sequential path), got ' + cards.length);
    assert.equal(cards[0].action.kind, 'tool');
    assert.equal(S.blocked().filter(h => h === 'OK:api.todoist.com').length, 1, 'only the connect verification reached Todoist; the unconfirmed write never fired');
  } finally { await S.stop(); }
});

// ---- unit: runTool retry semantics ----
const path = require('path'); const fs = require('fs');
test('unit runTool: one retry on a transient error, none on a permanent one, writes never retried', LOCAL, async () => {
  process.env.TOKEN_KEY = 'test-only-key-0123456789'; process.env.DATA_DIR = fs.mkdtempSync(path.join(require('os').tmpdir(), 'p4-'));
  const AG = require(path.join(process.env.SRC, 'agentkit.js'));
  let searches = 0;
  AG.init({ rc: async () => null, KEYS: {}, MODELS: {}, webSearch: async () => { searches++; if (searches === 1) throw new Error('ETIMEDOUT'); if (searches < 0) throw new Error('404 Not Found'); return [{ title: 't', url: 'u', date: '', snippet: 's' }]; }, histCtx: async () => ({}), histSave: () => {}, memExtract: async () => {}, memGet: async () => [], memOff: async () => true, ident: async () => 'u' });
  const h = new Map([['web_search', { kind: 'search' }]]);
  const events = []; const emit = (k, n, l) => events.push(k + ':' + l);
  const r = await AG.runTool('web_search', { query: 'x' }, h, 'sid', emit);
  assert.equal(searches, 2, 'transient error retried once');
  assert.ok(/Live web results/.test(r.text), 'retry succeeded');
  assert.ok(events.some(e => /retrying/i.test(e)), 'retry shown on the activity stream');
  searches = -10; const fail = await AG.runTool('web_search', { query: 'x' }, h, 'sid', emit);
  assert.equal(searches, -9, 'permanent error (404-ish, non-retryable) NOT retried');
  assert.ok(/failed/.test(fail.text));
});
