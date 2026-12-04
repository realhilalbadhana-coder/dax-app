'use strict';
// DAX regression suite (Phase 0). Run:  SRC=<built dir> node --test tests/regression.test.js   (local, fake upstreams, no quota)
//                                       TEST_BASE_URL=https://dax-hilal.onrender.com node --test tests/regression.test.js   (live, read-only subset)
const { test, before, after } = require('node:test'); const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { boot, chat } = require('./helpers');
let S; before(async () => { S = await boot({ env: { AGENT_V2: null } }); }); after(async () => { if (S) await S.stop(); }); // this suite pins the legacy path; agent-v2.test.js owns the flagged path
const PONG = { messages: [{ role: 'user', content: 'Reply with only: pong' }], model: 'groq:openai/gpt-oss-20b' };
const localOnly = { skip: !!process.env.TEST_BASE_URL && 'local only (creates data or needs source)' };

test('plain chat: 200, answer, zero activity frames', async () => {
  const r = await chat(S.base, PONG);
  assert.equal(r.status, 200); assert.match(r.text, /pong/i);
  assert.equal(r.frames.filter(f => f.activity || f.type === 'activity').length, 0, 'plain chat must not emit activity frames');
});
test('plain chat: legacy path sends NO tools/tool_choice to the model (baseline before AGENT_V2)', localOnly, async () => {
  S.calls.length = 0; await chat(S.base, PONG);
  assert.ok(S.calls.length >= 1);
  for (const c of S.calls) { assert.equal(c.tools, undefined); assert.equal(c.tool_choice, undefined); }
});
test('AGENT_V2 is off by default: agent:true behaves exactly like plain chat', async () => {
  const r = await chat(S.base, { ...PONG, agent: true });
  assert.equal(r.status, 200); assert.match(r.text, /pong/i);
  assert.equal(r.frames.filter(f => f.plan || f.approval || f.job).length, 0, 'no agent frames while flag is off');
});
test('stream is OpenAI-style SSE and ends with [DONE]', async () => {
  const r = await chat(S.base, PONG); assert.match(r.raw, /data: \[DONE\]/); assert.ok(r.frames.some(f => f.choices));
});
test('/api/app/version shape (native app contract)', async () => {
  const j = await (await fetch(S.base + '/api/app/version')).json();
  assert.equal(typeof j.versionCode === 'number' || typeof j.code === 'number' || typeof j.build === 'number', true, JSON.stringify(Object.keys(j)));
  assert.ok(Object.values(j).some(v => typeof v === 'string' && /apk|https?:/.test(v)), 'has a download url');
});
test('/api/app/conn-meta shape (native app contract)', async () => {
  const r = await fetch(S.base + '/api/app/conn-meta'); assert.equal(r.status, 200); const j = await r.json();
  const list = Array.isArray(j) ? j : Array.isArray(j.plugins) ? j.plugins : Object.values(j.plugins || j);
  assert.ok(list.length >= 40, 'at least 40 plugins, got ' + list.length);
});
test('/api/conn/status shape', async () => {
  const j = await (await fetch(S.base + '/api/conn/status')).json(); const ks = Object.keys(j.status || j);
  assert.ok(ks.length >= 20, 'many connectors listed'); const one = (j.status || j)[ks[0]]; assert.ok('connected' in one && 'configured' in one);
});
test('auth: register, me, wrong password 401, login, delete, login 401 afterwards', localOnly, async () => {
  const name = 'rt_' + Date.now().toString(36), pw = 'Test-pass-12345', J = (b, h = {}) => ({ method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(b) });
  const reg = await fetch(S.base + '/api/auth/register', J({ username: name, name, password: pw, pw })); const rj = await reg.json();
  assert.equal(reg.status, 200, JSON.stringify(rj)); const tok = rj.token; assert.ok(tok);
  const me = await (await fetch(S.base + '/api/auth/me', { headers: { cookie: 'dax_auth=' + tok } })).json(); assert.equal(me.user.name, name);
  assert.equal((await fetch(S.base + '/api/auth/login', J({ username: name, name, password: 'wrong-password-1', pw: 'wrong-password-1' }))).status, 401);
  assert.equal((await fetch(S.base + '/api/auth/login', J({ username: name, name, password: pw, pw }))).status, 200);
  const del = await fetch(S.base + '/api/auth/delete', J({ password: pw, pw }, { cookie: 'dax_auth=' + tok })); assert.ok(del.status < 300, 'delete status ' + del.status);
  assert.equal((await fetch(S.base + '/api/auth/login', J({ username: name, name, password: pw, pw }))).status, 401);
});
test('attachments: a small PDF is accepted', localOnly, async () => {
  const pdf = '%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 100]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length 44>>stream\nBT /F1 12 Tf 20 50 Td (hello audit) Tj ET\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n';
  const r = await fetch(S.base + '/api/chat/attach', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 't.pdf', data: Buffer.from(pdf).toString('base64') }) });
  assert.equal(r.status, 200); assert.ok((await r.json()).id);
});

// ---- connector trigger regexes (Phase 0 bug: double backslash in gdrive/gmail/gcal/gdocs/gsheets) ----
function triggers() {
  const src = fs.readFileSync(path.join(process.env.SRC, 'connectors.js'), 'utf8'); const out = {};
  for (const blk of src.split(/^\s{2}(?=[a-z0-9]+: +\{)/m)) {
    const k = (blk.match(/^([a-z0-9]+): +\{/) || [])[1]; if (!k) continue;
    const m = blk.match(/\bre: (\/(?:\\.|[^\/\\\n])+\/[a-z]*)/); if (m && /name: '/.test(blk.slice(0, 200))) out[k] = m[1];
  }
  return out;
}
test('connector regexes: no literal double-backslash escapes (they never match real text)', localOnly, () => {
  const t = triggers(); assert.ok(Object.keys(t).length >= 30 && 'notion' in t && 'gmail' in t, 'found ' + Object.keys(t).length + ' trigger regexes');
  const bad = Object.entries(t).filter(([, re]) => /\\\\[bdswBDSW]/.test(re)).map(([k]) => k);
  assert.deepEqual(bad, [], 'broken trigger regexes: ' + bad.join(','));
});
test('connector regexes: natural phrases trigger the right service', localOnly, () => {
  const t = triggers(); const R = k => eval(t[k]);
  const cases = { gdrive: ['show my google drive files', 'list my drive files', 'what is in my google drive', 'open gdrive'], gmail: ['show my gmail inbox', 'check my gmail', 'any unread emails', 'read my emails', 'is there a new mail in G-mail'], gcal: ['my google calendar meetings', 'what is on my calendar today', 'show my calendar events', 'what is my schedule tomorrow'], gdocs: ['open my google docs', 'find it in gdocs'], gsheets: ['read my google sheets', 'open the spreadsheet', 'gsheets budget'], notion: ['show my latest Notion pages'], trello: ['my trello cards'], slack: ['post to slack'] };
  for (const [k, ps] of Object.entries(cases)) for (const p of ps) assert.ok(R(k).test(p), k + ' should match: ' + p);
  assert.equal(R('gmail').test('hello world'), false); assert.equal(R('notion').test('what is the weather'), false);
  // generic words must NOT hijack normal chat (the connector path would tell unconnected users to connect something)
  for (const p of ['write an email to my boss', 'email', 'send an email to hr', 'email id format', 'is inbox zero a good habit', 'what is the schedule for the exam', 'schedule a meeting with the team', 'meeting notes template', 'calendar year 2024 holidays', 'documents needed for a visa', 'drive safely at night', 'driveway design', 'what is the agenda of a meeting', 'google search tips', 'how to share a doc'])
    for (const k of ['gdrive', 'gmail', 'gcal', 'gdocs', 'gsheets']) assert.equal(R(k).test(p), false, k + ' must not match: ' + p);
});
test('anonymous "show my gmail inbox" reaches the connector path (server tells the model Gmail is not connected)', localOnly, async () => {
  const r = await chat(S.base, { messages: [{ role: 'user', content: 'show my gmail inbox' }], model: 'groq:openai/gpt-oss-20b' });
  assert.equal(r.status, 200); assert.match(r.text, /User mentioned Gmail but has not connected it/i);
});
test('tests never reach real providers (all non-local hosts blocked)', localOnly, async () => {
  await chat(S.base, PONG); const b = S.blocked ? S.blocked() : []; assert.deepEqual(b.filter(h => !/^(api.groq.com|openrouter.ai)$/.test(h)), [], 'unexpected outbound hosts: ' + b.join(','));
});

test('ordinary "email" requests do not enter the connector path (no "not connected" note)', localOnly, async () => {
  for (const m of ['write an email to my boss asking for leave', 'draft a mail about the schedule', 'send an email']) {
    const r = await chat(S.base, { messages: [{ role: 'user', content: m }], model: 'groq:openai/gpt-oss-20b' });
    assert.equal(r.status, 200); assert.doesNotMatch(r.text, /User mentioned (Gmail|Google)/i, m);
  }
});
// ---- Phase 0 safety: writes that post/send/create without a confirm card are switched off ----
const planMsg = (text, plan) => text + ' @@plan=' + JSON.stringify(plan);
test('legacy path: Slack/Telegram/Discord/Notion writes are blocked with a clear message (even if the helper model extracts them)', localOnly, async () => {
  const cases = [
    ['post to slack channel general: hello team', { action: 'slack_post_message', args: { channel: 'general', text: 'hello team' } }, 'Slack'],
    ['send a telegram message to my chat: hello', { action: 'telegram_send_message', args: { text: 'hello' } }, 'Telegram'],
    ['post to discord: hello', { action: 'discord_post_message', args: { text: 'hello' } }, 'Discord'],
    ['create a notion page called "Plan"', { action: 'notion_create_page', args: { title: 'Plan', text: 'x' } }, 'Notion'] ];
  for (const [m, plan, name] of cases) {
    const r = await chat(S.base, { messages: [{ role: 'user', content: planMsg(m, plan) }], model: 'groq:openai/gpt-oss-20b' });
    assert.equal(r.status, 200); assert.match(r.text, new RegExp(name + '( bot| webhook)? actions that post, send or create from chat are switched off'), m);
    assert.match(r.text, /Nothing was sent or created/);
  }
});
test('legacy path: other writes still reach the normal (not-connected) path, so the block is narrow', localOnly, async () => {
  const r = await chat(S.base, { messages: [{ role: 'user', content: planMsg('add a todoist task: buy milk', { action: 'todoist_add_task', args: { content: 'buy milk' } }) }], model: 'groq:openai/gpt-oss-20b' });
  assert.equal(r.status, 200); assert.match(r.text, /Todoist is not connected/); assert.doesNotMatch(r.text, /actions that post, send or create from chat are switched off/);
});
