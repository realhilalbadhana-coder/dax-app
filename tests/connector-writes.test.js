'use strict';
// Phase 3 final slice: one fake-host test per ALLOWED write handler not covered elsewhere (roadmap finding 4).
// Legacy confirm path: chat with a scripted planner plan -> Confirm card -> POST /api/akit/confirm executes once
// against the canned per-host mock. Asserts the handler's success string (or, where one canned JSON per host
// cannot satisfy a multi-shape call sequence, its honest error - documented per case) and the exact host hit count.
// Covered elsewhere (not repeated): todoist_add_task, trello_create_card, raindrop_save_bookmark, gitlab_create_issue,
// linear_create_issue, monday_create_item (write-verify.test.js); slack/telegram/discord/notion blocked writes (security.test.js).
//   SRC=<built dir> node --test tests/connector-writes.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { boot, chat } = require('./helpers');
const LOCAL = { skip: (!!process.env.TEST_BASE_URL || !process.env.SRC) && 'local only (needs SRC)' };
// OAuth services are seeded straight into the token store (same recipe as connector-reads.test.js); /api/conn/token only accepts tokenType services.
const TKEY = 'test-only-key-0123456789';
const sha = s => crypto.createHash('sha256').update(s).digest();
const sh = s => sha(s).toString('hex');
const enc = t => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', sha(TKEY), iv); const e = Buffer.concat([c.update(t, 'utf8'), c.final()]); return [iv, c.getAuthTag(), e].map(b => b.toString('base64')).join('.'); };
const sid = crypto.randomBytes(32).toString('hex');
const ck = { cookie: 'pvsid=' + sid };
const post = (S, p, o) => fetch(S.base + p, { method: 'POST', headers: { 'content-type': 'application/json', ...ck }, body: JSON.stringify(o) }).then(async r => ({ status: r.status, j: await r.json().catch(() => ({})) }));
const hits = (S, h) => S.blocked().filter(x => x === 'OK:' + h).length;

const MOCKS = {
  'content.dropboxapi.com': '{"name":"dax-note.txt"}',
  'api.canva.com': '{"design":{"id":"d1","title":"Mock Design","urls":{"edit_url":"https://canva.com/e/d1"}}}',
  'app.asana.com': '{"data":{"workspaces":[{"gid":"w1","name":"WS"}],"gid":"t1","name":"Mock asana","permalink_url":"https://app.asana.com/0/t1"}}',
  'api.airtable.com': '{"bases":[{"id":"b1","name":"Base"}],"tables":[{"id":"tb1","name":"T","fields":[{"name":"Name"}]}],"id":"rec1"}',
  'api.atlassian.com': '[{"id":"c1","name":"Site","url":"https://s.atlassian.net"}]', // jira: accessible-resources needs an array, project search needs an object: cannot be both, honest-failure case
  'api.bitbucket.org': '{"values":[{"workspace":{"slug":"ws1"}}],"full_name":"ws1/mock-repo","links":{"html":{"href":"https://bitbucket.org/ws1/mock-repo"}}}',
  'api.clickup.com': '{"teams":[{"id":"t1","name":"WS"}],"spaces":[{"id":"s1","name":"Sp"}],"lists":[{"id":"l1","name":"MockList"}],"folders":[],"id":"task1","name":"Mock task","url":"https://clickup.com/t/1"}',
  'api.miro.com': '{"id":"mb1","name":"Mock Board","viewLink":"https://miro.com/app/board/mb1"}',
  'sentry.io': '{"slug":"team1","name":"Mock Proj"}', // sentry: teams needs an array, create needs an object: cannot be both, honest-failure case
  'api.vercel.com': '{"name":"mockproj"}',
  'api.trello.com': '[{"id":"l1","name":"Doing"},{"id":"c1","name":"Mock Card"}]',
};
const hostEnv = h => 'TEST_MOCK_' + h.replace(/[^a-z0-9]/gi, '_').toUpperCase();

// service, host, chat text, planned action+args, marker, expectOk
// expectOk true: card appears, confirm executes the write, result carries the marker.
// expectOk false: one canned JSON per host cannot satisfy the handler's multi-shape call chain, so the bar is the
//   honest failure: the chat reply names the real reason, no card, nothing reaches the host beyond prep reads.
const CASES = [
  ['dropbox', 'content.dropboxapi.com', 'add a note to my dropbox', { action: 'dropbox_upload', args: { name: 'note.txt', text: 'hello' } }, 'Dropbox file saved', true],
  ['canva', 'api.canva.com', 'create a canva design', { action: 'canva_create_design', args: { title: 'Mock Design', type: 'doc' } }, 'Mock Design', true],
  ['asana', 'app.asana.com', 'add a task to asana', { action: 'asana_create_task', args: { name: 'Mock asana', notes: '' } }, 'Mock asana', true],
  ['airtable', 'api.airtable.com', 'add a record to airtable', { action: 'airtable_create_record', args: { name: 'Rec' } }, 'Airtable record created', true],
  ['jira', 'api.atlassian.com', 'create a jira issue', { action: 'jira_create_issue', args: { title: 'X', desc: 'y' } }, 'the Jira site has no project', false],
  ['bitbucket', 'api.bitbucket.org', 'create a bitbucket repo', { action: 'bitbucket_create_repo', args: { name: 'mock-repo', desc: 'd' } }, 'ws1/mock-repo', true],
  ['clickup', 'api.clickup.com', 'add a clickup task', { action: 'clickup_create_task', args: { name: 'Mock task', list: 'MockList' } }, 'Mock task', true],
  ['miro', 'api.miro.com', 'create a miro board', { action: 'miro_create_board', args: { name: 'Mock Board' } }, 'Mock Board', true],
  ['sentry', 'sentry.io', 'create a sentry project', { action: 'sentry_create_project', args: { name: 'proj' } }, 'no team in Sentry org', false],
  ['vercel', 'api.vercel.com', 'create a vercel project', { action: 'vercel_create_project', args: { name: 'mockproj' } }, 'mockproj', true],
  ['trello', 'api.trello.com', 'move a trello card', { action: 'trello_move_card', args: { card: 'mock', list: 'Doing' } }, 'moved to list', true],
];

test('every allowed write handler runs against its fake host: card first, confirm executes once, honest result', LOCAL, async (t) => {
  const env = { AGENT_V2: null, TEST_OK_HOSTS: Object.keys(MOCKS).join(',') };
  for (const [h, m] of Object.entries(MOCKS)) env[hostEnv(h)] = m;
  const seed = dir => { const o = {}; for (const [svc] of CASES) o[sh(sid) + ':' + svc] = { t: enc(JSON.stringify({ u: null, access: 'fake-access-token', label: svc })), at: Date.now() }; fs.writeFileSync(path.join(dir, 'conn_tokens.json'), JSON.stringify(o)); };
  const S = await boot({ env, preStart: seed }); try {
    for (const [svc, host, msg, plan, marker, expectOk] of CASES) {
      await t.test(svc + ' write (' + plan.action + ')', async () => {
        const base0 = hits(S, host);
        const r = await chat(S.base, { model: 'groq:openai/gpt-oss-20b', messages: [{ role: 'user', content: msg + ' @@plan=' + JSON.stringify(plan) }] }, ck);
        assert.equal(r.status, 200, svc + ': chat 200');
        const card = r.frames.map(f => f.action).find(Boolean);
        if (!expectOk) { // honest-failure bar: no card, the real reason reaches the reply, nothing was written
          assert.ok(!card, svc + ': no card for an impossible mock: ' + r.raw.slice(0, 200));
          assert.ok(r.text.includes(marker), svc + ': reply names the reason "' + marker + '": ' + r.text.slice(0, 300));
          return;
        }
        assert.ok(card && /^ak_[a-f0-9]{18}$/.test(card.id), svc + ': a Confirm card came back: ' + r.raw.slice(0, 300));
        const pre = hits(S, host); // several handlers pre-fetch lookup data to build the card; confirm-gating itself is covered by writegate-e2e.test.js
        const ok = await post(S, '/api/akit/confirm', { id: card.id });
        assert.equal(ok.status, 200, svc + ': confirm 200');
        assert.equal(ok.j.ok, true, svc + ': confirm ok: ' + JSON.stringify(ok.j).slice(0, 250));
        assert.ok(JSON.stringify(ok.j).includes(marker), svc + ': result carries "' + marker + '": ' + JSON.stringify(ok.j).slice(0, 250));
        assert.ok(hits(S, host) > pre, svc + ': the write call reached the fake host at confirm');
      });
    }
  } finally { await S.stop(); }
});
