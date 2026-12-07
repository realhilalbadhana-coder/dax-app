'use strict';
// Phase 3 part 3: one fake-host test per connector READ handler (roadmap finding 4).
// Every connector read runs against a canned per-host mock (TEST_OK_HOSTS + TEST_MOCK_<HOST>), seeded tokens,
// legacy chat path (CN.context). The v2 engine calls the SAME READ map through its tools, so this covers both.
// Asserts: handler completes (activity "Read <Name>"), no "lookup failed", and the mock's marker reaches the reply.
// Where one canned JSON cannot satisfy every call a handler makes (documented per case), the bar is: completes
// without throwing. SRC=<built dir> node --test tests/connector-reads.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { boot, chat } = require('./helpers');
const LOCAL = { skip: (!!process.env.TEST_BASE_URL || !process.env.SRC) && 'local only (needs SRC)' };
const TKEY = 'test-only-key-0123456789';
const sha = s => crypto.createHash('sha256').update(s).digest();
const sh = s => sha(s).toString('hex');
const enc = t => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', sha(TKEY), iv); const e = Buffer.concat([c.update(t, 'utf8'), c.final()]); return [iv, c.getAuthTag(), e].map(b => b.toString('base64')).join('.'); };
const sid = crypto.randomBytes(32).toString('hex');
const ck = { cookie: 'pvsid=' + sid };

// host -> canned JSON (single response reused for every call to that host)
const MOCKS = {
  'api.todoist.com': '[{"content":"Mock task alpha","due":{"date":"2026-12-06"},"url":"https://todoist.com/t/1","name":"Inbox"}]',
  'api.trello.com': '[{"id":"b1","name":"BoardX","url":"https://trello.com/b1","dateLastActivity":"2026-12-01T00:00:00Z"}]',
  'api.notion.com': '{"results":[{"url":"https://notion.so/p1","last_edited_time":"2026-12-01T00:00:00Z","properties":{"Name":{"type":"title","title":[{"plain_text":"MockPage"}]}}}]}',
  'api.dropboxapi.com': '{"entries":[{"name":"mockfile.txt",".tag":"file","server_modified":"2026-12-01T00:00:00Z"}]}',
  'api.canva.com': '{"items":[{"title":"MockDesign","urls":{"view_url":"https://canva.com/d1"},"updated_at":1764547200}]}',
  'api.linear.app': '{"data":{"issues":{"nodes":[{"identifier":"MOCK-1","title":"Fake issue","url":"https://linear.app/x","updatedAt":"2026-12-01T00:00:00Z","state":{"name":"Todo"}}]}}}',
  'slack.com': '{"ok":true,"channels":[{"id":"C1","name":"general"}],"messages":[{"text":"mock slack hello"}]}',
  'app.asana.com': '{"data":[{"gid":"w1","name":"WS1"}]}',
  'api.airtable.com': '{"bases":[{"id":"b1","name":"Base One"}],"tables":[{"id":"tb1","name":"Table A","fields":[{"name":"Name"}]}],"records":[{"fields":{"Name":"Rec1"}}]}',
  'gitlab.com': '[{"username":"mockuser","web_url":"https://gitlab.com/mockuser","path_with_namespace":"mock/proj","open_issues_count":2,"last_activity_at":"2026-12-01T00:00:00Z"}]',
  'api.atlassian.com': '[{"id":"c1","name":"MockSite","url":"https://mock.atlassian.net","scopes":["jira"]}]',
  'api.bitbucket.org': '{"display_name":"Mock BB","values":[{"workspace":{"slug":"ws1"},"full_name":"ws1/repo1","links":{"html":{"href":"https://bitbucket.org/ws1/repo1"}},"updated_on":"2026-12-01T00:00:00Z"}]}',
  'api.monday.com': '{"data":{"boards":[{"id":"1","name":"MockBoard","url":"https://monday.com/b/1","items_page":{"items":[{"id":"i1","name":"MockItem","url":"https://monday.com/i/1"}]}}]}}',
  'api.miro.com': '{"data":[{"name":"MockMiro","viewLink":"https://miro.com/b/1"}]}',
  'api.clickup.com': '{"teams":[{"id":"t1","name":"MockWS"}],"tasks":[{"name":"MockTask","status":{"status":"open"},"list":{"name":"L1"},"url":"https://clickup.com/t/1"}]}',
  'api.raindrop.io': '{"items":[{"_id":"1","title":"MockCol","count":3}]}',
  'sentry.io': '[{"slug":"mockorg","name":"MockProj","title":"MockIssue"}]',
  'api.vercel.com': '{"projects":[{"name":"MockV","link":{"type":"github"}}],"deployments":[{"name":"mockdep","state":"READY","url":"dep.example.com"}]}',
  'huggingface.co': '[{"id":"mock/model1","lastModified":"2026-12-01T00:00:00Z"}]',
  'api.cloudflare.com': '{"result":[{"name":"mockzone.com","status":"active","modified_on":"2026-12-01T00:00:00Z"}],"email":"m@x.com","id":"u1"}',
  'www.googleapis.com': '{"files":[{"name":"MockDoc","webViewLink":"https://drive.google.com/mock","modifiedTime":"2026-12-01T00:00:00Z"}],"items":[{"summary":"MockEvent","start":{"dateTime":"2026-12-06T10:00:00Z"},"htmlLink":"https://cal.google/mock"}]}',
  'gmail.googleapis.com': '{"messages":[{"id":"m1"}],"payload":{"headers":[{"name":"From","value":"mock@example.com"},{"name":"Subject","value":"Mock Subject"}]}}',
  'api.telegram.org': '{"ok":true,"result":{"username":"mockbot"}}',
  'discord.com': '{"name":"MockHook","channel_id":"123","guild_id":"g1"}',
  'calendar.google.com': 'BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:MockMeeting\nDTSTART:20361206T100000Z\nDTEND:20361206T110000Z\nEND:VEVENT\nEND:VCALENDAR',
  'api.render.com': '[{"service":{"name":"mocksvc","type":"web_service","serviceDetails":{"url":"https://mock.onrender.com"}}}]',
  'api.netlify.com': '[{"name":"mocksite","ssl_url":"https://mocksite.netlify.app","admin_url":"https://app.netlify.com/sites/mocksite","updated_at":"2026-12-01T00:00:00Z"}]',
  'api.figma.com': '{"handle":"mockfig","email":"m@x.com"}',
  'api.stripe.com': '{"available":[{"amount":12345,"currency":"usd"}],"pending":[]}',
};
const hostEnv = h => 'TEST_MOCK_' + h.replace(/[^a-z0-9]/gi, '_').toUpperCase();

// service -> [chat message, marker in reply, name for the completed-activity label]
const CASES = [
  ['todoist', 'what is on my todoist?', 'Mock task alpha', 'Todoist'],
  ['trello', 'what is on my trello?', 'BoardX', 'Trello'],
  ['notion', 'what is in my notion?', 'MockPage', 'Notion'],
  ['dropbox', 'what is in my dropbox?', 'mockfile.txt', 'Dropbox'],
  ['canva', 'show my canva designs', 'MockDesign', 'Canva'],
  ['linear', 'what is on my linear?', 'MOCK-1', 'Linear'],
  ['slack', 'what is happening in my slack?', 'mock slack hello', 'Slack'],
  ['asana', 'what is on my asana?', null, 'Asana'], // one mock cannot be both users/me (object) and tasks (array): bar is no-crash
  ['airtable', 'what is in my airtable?', 'Rec1', 'Airtable'],
  ['gitlab', 'what is on my gitlab?', 'mock/proj', 'GitLab'],
  ['jira', 'what is on my jira?', 'MockSite', 'Jira'],
  ['bitbucket', 'what is on my bitbucket?', 'ws1/repo1', 'Bitbucket'],
  ['monday', 'what is on my monday?', 'MockBoard', 'Monday'],
  ['miro', 'what is on my miro?', 'MockMiro', 'Miro'],
  ['clickup', 'what is on my clickup?', 'MockTask', 'ClickUp'],
  ['raindrop', 'what is on my raindrop?', 'MockCol', 'Raindrop'],
  ['sentry', 'what is on my sentry?', 'MockProj', 'Sentry'],
  ['vercel', 'what is on my vercel?', 'MockV', 'Vercel'],
  ['huggingface', 'what is on my huggingface?', 'mock/model1', 'Hugging Face'],
  ['cloudflare', 'what is on my cloudflare?', 'mockzone.com', 'Cloudflare'],
  ['gdrive', 'show my drive files', 'MockDoc', 'Google Drive'],
  ['gmail', 'what is in my inbox?', 'Mock Subject', 'Gmail'],
  ['gcal', 'what is on my calendar?', 'MockEvent', 'Google Calendar'],
  ['gdocs', 'show my google docs', 'MockDoc', 'Google Docs'],
  ['gsheets', 'show my google sheets', 'MockDoc', 'Google Sheets'],
  ['telegram', 'is my telegram connected?', 'mockbot', 'Telegram bot'],
  ['discord', 'is my discord connected?', 'MockHook', 'Discord webhook'],
  ['ics', 'show my ics feed', 'MockMeeting', 'Calendar (private ICS link)'],
  ['render', 'show my render services', 'mocksvc', 'Render'],
  ['netlify', 'what is on my netlify?', 'mocksite', 'Netlify'],
  ['figma', 'what is on my figma?', 'mockfig', 'Figma'],
  ['stripe', 'what is my stripe balance?', '123.45 USD', 'Stripe'],
];

test('every connector read handler runs against its fake host without crashing and returns the mocked data', LOCAL, async (t) => {
  const env = { AGENT_V2: null, TEST_OK_HOSTS: Object.keys(MOCKS).join(',') };
  for (const [h, m] of Object.entries(MOCKS)) env[hostEnv(h)] = m;
  const rows = CASES.map(([svc]) => [sid, svc, svc === 'discord' ? { u: null, access: 'https://discord.com/api/webhooks/1/abc', label: 'Discord webhook' }
    : svc === 'ics' ? { u: null, access: 'https://calendar.google.com/ics/basic.ics', label: 'Calendar (private ICS link)' }
    : svc === 'telegram' ? { u: null, access: 'fake-token 777', label: 'Telegram bot' }
    : { u: null, access: 'fake-access-token', label: svc }]);
  const seed = dir => { const o = {}; for (const [s, svc, rec] of rows) o[sh(s) + ':' + svc] = { t: enc(JSON.stringify(rec)), at: Date.now() }; fs.writeFileSync(path.join(dir, 'conn_tokens.json'), JSON.stringify(o)); };
  const S = await boot({ env, preStart: seed }); try {
    for (const [svc, msg, marker, name] of CASES) {
      await t.test(svc + ' read', async () => {
        const r = await chat(S.base, { model: 'groq:openai/gpt-oss-20b', messages: [{ role: 'user', content: msg }] }, ck);
        assert.equal(r.status, 200, svc + ': chat 200');
        assert.ok(!r.text.includes('lookup failed'), svc + ': handler did not throw: ' + r.text.slice(0, 200));
        assert.ok(!r.text.includes('not available right now'), svc + ': not the unavailable path');
        assert.ok(r.text.includes('Read ' + name) || r.text.includes('just fetched'), svc + ': read completed (activity or direct reply)');
        if (marker) assert.ok(r.text.includes(marker), svc + ': mocked marker "' + marker + '" reached the reply: ' + r.text.slice(0, 300));
      });
    }
  } finally { await S.stop(); }
});
