'use strict';
// Phase 3 (Connector Intelligence), part 1: a JSON schema per write action instead of one generic WRITE_SCHEMA.
// The model sees exactly the fields each action's handler reads, with required[] where the handler hard-fails.
//   SRC=<built dir> node --test tests/write-schemas.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict');
const crypto = require('crypto'); const path = require('path'); const fs = require('fs');
const { boot } = require('./helpers');
const LOCAL = { skip: (!!process.env.TEST_BASE_URL || !process.env.SRC) && 'local only (needs SRC)' };
const sid = () => crypto.randomBytes(32).toString('hex');

const ACTIONS_ALL = ['airtable_create_record', 'asana_create_task', 'bitbucket_create_repo', 'canva_create_design', 'clickup_create_task', 'discord_post_message', 'dropbox_upload', 'gitlab_create_issue', 'jira_create_issue', 'linear_create_issue', 'miro_create_board', 'monday_create_item', 'notion_create_page', 'raindrop_save_bookmark', 'sentry_create_project', 'slack_post_message', 'telegram_send_message', 'todoist_add_task', 'trello_create_card', 'trello_move_card', 'vercel_create_project', 'brevo_create_contact', 'toggl_start_timer', 'bitly_shorten', 'devtoaccount_create_draft', 'gtasks_create_task', 'hubspot_create_contact', 'ticktick_create_task', 'spotify_create_playlist'].sort();

test('unit: every one of the 29 write actions has its own schema; required fields exist in properties; known mismatches fixed', LOCAL, () => {
  process.env.TOKEN_KEY = 'test-only-key-0123456789'; process.env.DATA_DIR = fs.mkdtempSync(path.join(require('os').tmpdir(), 'p3-'));
  const AG = require(path.join(process.env.SRC, 'agentkit.js'));
  const S = AG.WRITE_SCHEMAS;
  assert.ok(S && typeof S === 'object', 'WRITE_SCHEMAS exported');
  assert.deepEqual(Object.keys(S).sort(), ACTIONS_ALL, 'one schema per write action, no more no less');
  for (const [action, sch] of Object.entries(S)) {
    assert.equal(sch.type, 'object', action + ' is an object schema');
    assert.ok(sch.properties && Object.keys(sch.properties).length >= 1, action + ' lists at least one field');
    for (const r of sch.required || []) assert.ok(sch.properties[r], action + ' requires "' + r + '" but does not declare it');
    for (const [k, v] of Object.entries(sch.properties)) assert.equal(v.type, 'string', action + '.' + k + ' is a string field');
  }
  // the audit's named examples
  assert.deepEqual(S.raindrop_save_bookmark.required, ['url'], 'raindrop needs url');
  assert.deepEqual(S.monday_create_item.required.sort(), ['board', 'name'], 'monday needs name+board');
  assert.deepEqual(S.trello_move_card.required.sort(), ['card', 'list'], 'trello_move_card needs card+list');
  assert.deepEqual(S.todoist_add_task.required, ['content'], 'todoist needs content');
  // the real mismatch the generic schema hid: miro reads args.description, the generic schema only had desc
  assert.ok(S.miro_create_board.properties.description, 'miro exposes description');
  assert.ok(!S.miro_create_board.properties.desc, 'miro does not expose the unused desc');
  // no schema exposes fields the action never reads
  assert.ok(!S.todoist_add_task.properties.channel && !S.todoist_add_task.properties.url && !S.todoist_add_task.properties.board, 'todoist schema is not the generic bag');
});

class Browser {
  constructor(s) { this.sid = s; this.jar = new Map(); this.jar.set('pvsid', s); }
  hdr() { return { 'content-type': 'application/json', cookie: [...this.jar].map(([k, v]) => k + '=' + v).join('; ') }; }
  eat(r) { for (const c of r.headers.getSetCookie()) { const [kv, ...attrs] = c.split(';'); const i = kv.indexOf('='); const k = kv.slice(0, i), v = kv.slice(i + 1); if (v === '' || attrs.some(a => /max-age=0/i.test(a))) this.jar.delete(k); else this.jar.set(k, v); } return r; }
  async post(S, p, o) { const r = this.eat(await fetch(S.base + p, { method: 'POST', headers: this.hdr(), body: JSON.stringify(o || {}) })); return { status: r.status, j: await r.json().catch(() => ({})) }; }
  chat(S, text) { const r0 = fetch(S.base + '/api/chat', { method: 'POST', headers: this.hdr(), body: JSON.stringify({ model: 'groq:openai/gpt-oss-120b', messages: [{ role: 'user', content: text }] }) }); return r0.then(async r => { this.eat(r); const t = await r.text(); let txt = ''; for (const line of t.split('\n')) { if (!line.startsWith('data:')) continue; const d = line.slice(5).trim(); if (d === '[DONE]') continue; try { const j = JSON.parse(d); const c = j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content; if (c) txt += c; } catch {} } return { status: r.status, text: txt }; }); }
  connect(S, service, token) { return this.post(S, '/api/conn/token', { service, token }); }
}

test('e2e: the offered todoist_add_task tool carries the per-action schema (content+due only), not the generic one', LOCAL, async () => {
  const S = await boot({ env: { TEST_OK_HOSTS: 'api.todoist.com', AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    await B.connect(S, 'todoist', crypto.randomBytes(20).toString('hex'));
    const r = await B.chat(S, 'add a todoist task to buy milk');
    assert.equal(r.status, 200);
    const tool = (S.calls[0].tools || []).map(x => x.function).find(f => f.name === 'todoist_add_task');
    assert.ok(tool, 'todoist_add_task offered: ' + (S.calls[0].tools || []).map(x => x.function.name).join(','));
    assert.deepEqual(Object.keys(tool.parameters.properties).sort(), ['content', 'due'], 'exact per-action fields');
    assert.deepEqual(tool.parameters.required, ['content']);
    assert.ok(/confirmation card/i.test(tool.description), 'card notice kept');
  } finally { await S.stop(); }
});
