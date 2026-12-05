'use strict';
// DAX security suite (follow-up to Phase 0). Local only (needs SRC = built source dir). Fake Redis, fake LLM, no real accounts or quota.
//   SRC=/tmp/lb/build node --test tests/security.test.js
//   GH_SRC=<build dir with the proposed 2-github.js fail-closed patch>  makes the 2-github test run against the patched file.
// Tests marked `todo` document KNOWN DEFECTS in current code: they run and print, but do not fail the suite.
const { test } = require('node:test'); const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { boot, chat } = require('./helpers');
const LOCAL = { skip: (!!process.env.TEST_BASE_URL || !process.env.SRC) && 'local only (needs SRC)' };
const TKEY = 'test-only-key-0123456789';
const sha = s => crypto.createHash('sha256').update(s).digest();
const sh = s => sha(s).toString('hex');
const encWith = (key, t) => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', sha(key), iv); const e = Buffer.concat([c.update(t, 'utf8'), c.final()]); return [iv, c.getAuthTag(), e].map(b => b.toString('base64')).join('.'); };
const newSid = () => crypto.randomBytes(32).toString('hex');
const ck = sid => ({ cookie: 'pvsid=' + sid });
const jpost = (S, p, sid, o) => fetch(S.base + p, { method: 'POST', headers: { 'content-type': 'application/json', ...ck(sid) }, body: JSON.stringify(o) });
const connBlob = (rows, key) => { const o = {}; for (const [sid, svc, rec] of rows) o[sh(sid) + ':' + svc] = { t: encWith(key, JSON.stringify(rec)), at: Date.now() }; return o; };
const seedFile = rows => dir => fs.writeFileSync(path.join(dir, 'conn_tokens.json'), JSON.stringify(connBlob(rows, TKEY)));
const hex40 = () => crypto.randomBytes(20).toString('hex');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const status = async (S, sid) => (await fetch(S.base + '/api/conn/status', { headers: ck(sid) })).json();
const PONG = { messages: [{ role: 'user', content: 'Reply with only: pong' }], model: 'groq:openai/gpt-oss-20b' };

// ---------- 1. fail closed when TOKEN_KEY is missing (5-connectors.js) ----------
for (const [label, val] of [['unset', undefined], ['the old default "dev-only-key"', 'dev-only-key'], ['too short', 'short']]) {
  test('fail closed (connectors): TOKEN_KEY ' + label + ' -> connections refuse to store, chat still works', LOCAL, async () => {
    const S = await boot({ env: { TOKEN_KEY: val } }); try {
      const sid = newSid();
      const r = await chat(S.base, PONG, ck(sid)); assert.equal(r.status, 200); assert.match(r.text, /pong/i);
      const h = await (await fetch(S.base + '/api/conn/health')).json(); assert.equal(h.tokenKey, false);
      const t = await jpost(S, '/api/conn/token', sid, { service: 'todoist', token: hex40() }); assert.equal(t.status, 503);
      assert.equal(fs.existsSync(path.join(S.dataDir, 'conn_tokens.json')), false, 'no token file may be written');
      assert.equal([...S.redis.kv.keys()].some(k => k === 'dax:conn_tokens'), false, 'nothing written to the shared Redis key');
      assert.match(S.log(), /TOKEN_KEY is missing or too short/);
    } finally { await S.stop(); }
  });
}
test('fail closed (connectors): tokens encrypted with the OLD default key can no longer be read', LOCAL, async () => {
  const sid = newSid(), rec = { u: null, access: hex40(), label: 'Todoist' };
  const rows = [[sid, 'todoist', rec]];
  const mk = key => dir => fs.writeFileSync(path.join(dir, 'conn_tokens.json'), JSON.stringify(connBlob(rows, key)));
  let S = await boot({ env: { TOKEN_KEY: undefined }, preStart: mk('dev-only-key') }); try {
    assert.equal((await status(S, sid)).todoist.connected, false, 'default-key blob must not decrypt');
  } finally { await S.stop(); }
  S = await boot({ preStart: mk(TKEY) }); try { // control: with the real key the same shape is readable, so the seed itself is valid
    assert.equal((await status(S, sid)).todoist.connected, true);
  } finally { await S.stop(); }
});
test('fail closed (2-github.js): tokens encrypted with the old default key are NOT readable when TOKEN_KEY is missing', { ...LOCAL, todo: process.env.GH_SRC ? false : 'KNOWN DEFECT: 2-github.js still falls back to dev-only-key (not my file; patch proposed). Set GH_SRC to a build with the patch.' }, async () => {
  const sid = newSid();
  const S = await boot({ srcDir: process.env.GH_SRC || process.env.SRC, env: { TOKEN_KEY: undefined }, preStart: dir => fs.writeFileSync(path.join(dir, 'gh_tokens.json'), JSON.stringify({ [sh(sid)]: { t: encWith('dev-only-key', 'gho_fake_token_for_test'), login: 'someone', scope: 'read:user' } })) }); try {
    const r = await chat(S.base, PONG, ck(sid)); assert.equal(r.status, 200); assert.match(r.text, /pong/i); // chat unaffected either way
    const j = await (await fetch(S.base + '/api/gh/status', { headers: ck(sid) })).json();
    assert.equal(j.connected, false, 'a token stored under the public default key must not be usable');
  } finally { await S.stop(); }
});

// ---------- 2. DAX_BLOCK_WRITES cannot be bypassed from a legacy route ----------
const WRITE_CASES = [
  ['slack_post_message', 'slack', 'post to slack channel general: hello team', { channel: 'general', text: 'hello team' }, /slack\.com/],
  ['telegram_send_message', 'telegram', 'send a telegram message: hello', { text: 'hello' }, /telegram\.org/],
  ['discord_post_message', 'discord', 'post a message to discord: hello', { text: 'hello' }, /discord/],
  ['notion_create_page', 'notion', 'create a notion page called Plan', { title: 'Plan', text: 'x' }, /notion\.com/]
];
const connected = sid => [[sid, 'slack', { u: null, access: 'xoxb-fake', label: 'Slack' }], [sid, 'notion', { u: null, access: 'secret_fake', label: 'Notion' }],
  [sid, 'telegram', { u: null, access: '123456789:' + 'a'.repeat(35), label: 'Bot' }], [sid, 'discord', { u: null, access: 'https://discord.com/api/webhooks/123456789012345678/' + 'b'.repeat(30), label: 'Hook' }]];
const callsTo = (S, rx) => S.blocked().filter(h => rx.test(h));
for (const [action, svc, msg, args, host] of WRITE_CASES) {
  test('write block (connected account, real code path): ' + action + ' never reaches the provider, through every chat entry shape', LOCAL, async () => {
    const sid = newSid(); const S = await boot({ env: { AGENT_V2: null }, preStart: seedFile(connected(sid)) }); try { // write-block semantics are the legacy path's; v2 has its own gating tests try {
      assert.equal((await status(S, sid))[svc].connected, true, 'precondition: the account is connected');
      const text = msg + ' @@plan=' + JSON.stringify({ action, args });
      const shapes = [
        { messages: [{ role: 'user', content: text }], model: 'groq:openai/gpt-oss-20b' },
        { messages: [{ role: 'user', content: text }], model: 'or:nvidia/nemotron-3-ultra-550b-a55b:free' },
        { messages: [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'hello' }, { role: 'user', content: text }], model: 'groq:openai/gpt-oss-20b' },
        { messages: [{ role: 'user', content: text }], model: 'groq:openai/gpt-oss-20b', agent: true },
        { messages: [{ role: 'user', content: [{ type: 'text', text }] }], model: 'groq:openai/gpt-oss-20b' }
      ];
      let locked = 0;
      for (const sh1 of shapes) { const r = await chat(S.base, sh1, ck(sid)); assert.equal(r.status, 200, 'shape ' + JSON.stringify(sh1).slice(0, 90) + ' -> ' + r.raw.slice(0, 80)); if (/switched off for now/.test(r.text)) locked++; }
      assert.ok(locked >= 4, 'the string-content shapes must show the lock message, got ' + locked + '/5 (the array-content shape never reaches the write path)');
      assert.deepEqual(callsTo(S, host), [], 'NO outbound call to the provider may happen: ' + callsTo(S, host).join(','));
    } finally { await S.stop(); }
  });
}
test('write block control: with DAX_BLOCK_WRITES empty, a CONFIRMED Slack write DOES reach slack.com exactly once (so the tests above can detect a bypass)', LOCAL, async () => {
  const sid = newSid(); const S = await boot({ env: { DAX_BLOCK_WRITES: '', AGENT_V2: null, TEST_OK_HOSTS: 'slack.com', TEST_MOCK_SLACK_COM: '{"ok":true,"ts":"1"}' }, preStart: seedFile(connected(sid)) }); try {
    const r = await chat(S.base, { messages: [{ role: 'user', content: 'post to slack channel general: hello team @@plan=' + JSON.stringify({ action: 'slack_post_message', args: { channel: 'general', text: 'hello team' } }) }], model: 'groq:openai/gpt-oss-20b' }, ck(sid));
    const card = r.frames.map(f => f.action).find(Boolean);
    assert.ok(card && /^ak_/.test(card.id), 'a Confirm card came back: ' + r.raw.slice(0, 200));
    assert.equal(callsTo(S, /slack\.com/).length, 0, 'nothing reaches slack.com before the confirm');
    const res = await jpost(S, '/api/akit/confirm', sid, { id: card.id }); assert.equal(res.status, 200);
    assert.equal(callsTo(S, /slack\.com/).length, 1, 'control must show exactly one attempt after the confirm');
  } finally { await S.stop(); }
});
test('rollback switch is fail closed (boss, Dec 5): DAX_WRITE_GATE=0 DISABLES legacy writes, no card, nothing sent', LOCAL, async () => {
  const sid = newSid(); const S = await boot({ env: { DAX_BLOCK_WRITES: '', AGENT_V2: null, DAX_WRITE_GATE: '0', TEST_OK_HOSTS: 'slack.com', TEST_MOCK_SLACK_COM: '{"ok":true}' }, preStart: seedFile(connected(sid)) }); try {
    const r = await chat(S.base, { messages: [{ role: 'user', content: 'post to slack channel general: hello team @@plan=' + JSON.stringify({ action: 'slack_post_message', args: { channel: 'general', text: 'hello team' } }) }], model: 'groq:openai/gpt-oss-20b' }, ck(sid));
    assert.ok(!r.frames.some(f => f.action), 'no card in rollback mode');
    assert.ok(/disabled/.test(r.text), 'the user is told writes are disabled: ' + r.text.slice(0, 200));
    assert.equal(callsTo(S, /slack\.com/).length, 0, 'FAIL CLOSED: nothing reaches slack.com in rollback mode');
    const res = await jpost(S, '/api/akit/confirm', sid, { id: 'ak_000000000000000000' }); assert.equal(res.status, 404, 'no confirm endpoint in legacy rollback mode');
  } finally { await S.stop(); }
});
test('write gateway (default ON): with DAX_BLOCK_WRITES empty the same Slack request only produces a Confirm card, nothing reaches slack.com', LOCAL, async () => {
  const sid = newSid(); const S = await boot({ env: { DAX_BLOCK_WRITES: '', AGENT_V2: null }, preStart: seedFile(connected(sid)) }); try {
    const r = await chat(S.base, { messages: [{ role: 'user', content: 'post to slack channel general: hello team @@plan=' + JSON.stringify({ action: 'slack_post_message', args: { channel: 'general', text: 'hello team' } }) }], model: 'groq:openai/gpt-oss-20b' }, ck(sid));
    assert.equal(callsTo(S, /slack\.com/).length, 0, 'nothing may reach slack.com before a confirm');
    assert.ok(/Confirm Slack action/.test(JSON.stringify(r)) && /ak_[a-f0-9]{18}/.test(JSON.stringify(r)), 'a Confirm card was produced: ' + JSON.stringify(r).slice(0, 300));
  } finally { await S.stop(); }
});
test('write block (static): provider write endpoints exist only inside the WA table, and WA[...] runs once, after the block check', LOCAL, () => {
  const dir = process.env.SRC; const files = fs.readdirSync(dir).filter(f => f.endsWith('.js'));
  const WRITE_RX = /chat\.postMessage|\/sendMessage|api\.notion\.com\/v1\/pages|webhooks\//;
  const src = fs.readFileSync(path.join(dir, 'connectors.js'), 'utf8');
  const a = src.indexOf('const WA = {'), b = src.indexOf('const BLOCKED_WRITES'); assert.ok(a > 0 && b > a);
  for (const f of files) {
    const t = fs.readFileSync(path.join(dir, f), 'utf8');
    if (f !== 'connectors.js') { assert.equal(WRITE_RX.test(t.replace(/CONN_META[^\n]*/g, '')), false, f + ' must not contain provider write endpoints'); continue; }
    for (const m of t.matchAll(new RegExp(WRITE_RX, 'g'))) {
      if (m.index >= a && m.index < b) continue; // inside the WA table
      const ln = t.slice(0, m.index).split('\n').length, line = t.split('\n')[ln - 1];
      assert.match(line, /re\.test|\.test\(/, 'write endpoint outside WA at line ' + ln); // allowed: validation of a webhook url (a regex), never a call
    }
  }
  const calls = [...src.matchAll(/WA\[[^\]]+\]\s*\(/g)]; assert.equal(calls.length, 0, 'connectors.js never invokes a writer directly (boss, Dec 5); only writegate.js may, once for preview and once for the confirmed execute');
  const fn = src.slice(src.indexOf('async function writeContext')); assert.ok(fn.indexOf('BLOCKED_WRITES.has') > 0 && fn.indexOf('BLOCKED_WRITES.has') < fn.indexOf('GATE.propose'), 'block check must precede the gateway proposal');
  assert.ok(fn.indexOf("DAX_WRITE_GATE === '0'") > 0 && fn.indexOf("DAX_WRITE_GATE === '0'") < fn.indexOf('GATE.propose'), 'fail-closed rollback check must precede the gateway proposal');
  assert.equal((src.match(/WA\[plan\.action\]/g) || []).length, 1);
  const wg = fs.readFileSync(path.join(dir, 'writegate.js'), 'utf8');
  assert.equal((wg.match(/X\.WA\[[^\]]+\]\(/g) || []).length, 2, 'writegate.js invokes the writer exactly twice: preview and confirmed execute');
});

// ---------- 3. Redis per-user migration tests (tests only; nothing migrated) ----------
test('isolation: user A never sees B\'s connection, label or token; a fresh visitor sees none', LOCAL, async () => {
  const A = newSid(), B = newSid(), C = newSid();
  const S = await boot({ preStart: seedFile([[A, 'todoist', { u: null, access: 'A'.repeat(40), label: 'Todoist-of-A' }], [B, 'todoist', { u: null, access: 'B'.repeat(40), label: 'Todoist-of-B' }]]) }); try {
    const sa = await status(S, A), sb = await status(S, B), sc = await status(S, C);
    assert.equal(sa.todoist.label, 'Todoist-of-A'); assert.equal(sb.todoist.label, 'Todoist-of-B'); assert.equal(sc.todoist.connected, false);
    for (const [who, s, other] of [['A', sa, 'Todoist-of-B'], ['B', sb, 'Todoist-of-A'], ['C', sc, 'Todoist-of']]) assert.ok(!JSON.stringify(s).includes(other), who + ' sees someone else\'s data');
    const A2 = await fetch(S.base + '/api/conn/refresh-test?svc=todoist', { headers: ck(C) }); assert.ok(!(await A2.text()).includes('Todoist-of'));
  } finally { await S.stop(); }
});
test('storage: tokens in Redis are encrypted (no plaintext token in the stored value)', LOCAL, async () => {
  const sid = newSid(), tk = hex40(); const S = await boot({ env: { TEST_OK_HOSTS: 'api.todoist.com' } }); try {
    const r = await (await jpost(S, '/api/conn/token', sid, { service: 'todoist', token: tk })).json(); assert.equal(r.ok, true);
    await sleep(300); const v = S.redis.kv.get('dax:conn_tokens'); assert.ok(v, 'blob written'); assert.ok(!v.includes(tk), 'plaintext token must not be in Redis');
    assert.ok(!fs.readFileSync(path.join(S.dataDir, 'conn_tokens.json'), 'utf8').includes(tk), 'nor in the local file');
  } finally { await S.stop(); }
});
test('concurrent saves (local map): 20 users connect at once, all 20 are kept in memory and in the file', LOCAL, async () => {
  const sids = Array.from({ length: 20 }, newSid); const S = await boot({ env: { TEST_OK_HOSTS: 'api.todoist.com' } }); try {
    const rs = await Promise.all(sids.map(s => jpost(S, '/api/conn/token', s, { service: 'todoist', token: hex40() }).then(r => r.json())));
    assert.ok(rs.every(r => r.ok)); for (const s of sids) assert.equal((await status(S, s)).todoist.connected, true);
    assert.equal(Object.keys(JSON.parse(fs.readFileSync(path.join(S.dataDir, 'conn_tokens.json'), 'utf8'))).length, 20);
  } finally { await S.stop(); }
});
test('concurrent saves (Redis): after 20 concurrent connects with reordered Redis replies, Redis holds all 20', LOCAL, async () => {
  const sids = Array.from({ length: 20 }, newSid); const S = await boot({ env: { TEST_OK_HOSTS: 'api.todoist.com' }, redisDelay: c => (c[0] === 'SET' ? Math.floor(Math.random() * 120) : 0) }); try {
    await Promise.all(sids.map(s => jpost(S, '/api/conn/token', s, { service: 'todoist', token: hex40() }))); await sleep(600);
    const n = Object.keys(JSON.parse(S.redis.kv.get('dax:conn_tokens') || '{}')).length; assert.equal(n, 20, 'Redis blob kept ' + n + '/20 users');
  } finally { await S.stop(); }
});
test('boot race: a save that happens before the first Redis load finishes must not erase other users already in Redis', LOCAL, async () => {
  const X = newSid(), Y = newSid(); const seed = JSON.stringify(connBlob([[X, 'todoist', { u: null, access: hex40(), label: 'X-todoist' }]], TKEY));
  const S = await boot({ env: { TEST_OK_HOSTS: 'api.todoist.com' }, redisSeed: { 'dax:conn_tokens': seed }, redisDelay: c => (c[0] === 'GET' ? 1500 : 0) }); try {
    const r = await (await jpost(S, '/api/conn/token', Y, { service: 'todoist', token: hex40() })).json(); assert.equal(r.ok, true);
    await sleep(2500); const n = Object.keys(JSON.parse(S.redis.kv.get('dax:conn_tokens') || '{}'));
    assert.ok(n.includes(sh(X) + ':todoist'), 'user X was erased from the shared Redis blob (keys now: ' + n.length + ')');
  } finally { await S.stop(); }
});
test('per-user layout (FUTURE, not implemented): no single Redis key may hold more than one user\'s tokens', { ...LOCAL, todo: 'NOT IMPLEMENTED: this is the target layout of the migration plan (tok:v2:<uid>:<svc>)' }, async () => {
  const A = newSid(), B = newSid(); const S = await boot({ env: { TEST_OK_HOSTS: 'api.todoist.com' } }); try {
    await jpost(S, '/api/conn/token', A, { service: 'todoist', token: hex40() }); await jpost(S, '/api/conn/token', B, { service: 'todoist', token: hex40() }); await sleep(300);
    for (const [k, v] of S.redis.kv) if (typeof v === 'string' && /conn_tokens|tok:/.test(k)) { let o; try { o = JSON.parse(v); } catch { continue; } assert.ok(Object.keys(o).length <= 1, k + ' holds ' + Object.keys(o).length + ' entries'); }
  } finally { await S.stop(); }
});
