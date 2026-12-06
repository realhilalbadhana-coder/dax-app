'use strict';
// Central write gateway: every connector write previews, parks behind a card, and runs only after an owner confirm.
// Uses the REAL writers from connectors.js with a mocked network (no provider is ever contacted).
//   SRC=<built dir> node --test tests/writegate.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict');
const path = require('path');
const SKIP = { skip: !process.env.SRC && 'needs SRC' };

// ---- mock network ----
const log = []; let routes = [];
const J = (o, st) => new Response(JSON.stringify(o), { status: st || 200, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input.url; const method = String((init && init.method) || 'GET').toUpperCase(); const body = init && typeof init.body === 'string' ? init.body : '';
  const r = routes.find(x => x.re.test(url) && (!x.method || x.method === method) && (!x.body || x.body.test(body)));
  log.push({ method, url, body, kind: r ? (r.mutate ? 'mutate' : 'read') : 'UNMATCHED' });
  if (!r) return J({ error: 'unmatched in test' }, 404);
  return J(typeof r.json === 'function' ? r.json() : r.json);
};
const R = (re, json, o) => ({ re, json, ...(o || {}) });
const M = (re, json, o) => ({ re, json, mutate: true, method: (o && o.method) || 'POST', ...(o || {}) });
const muts = () => log.filter(x => x.kind === 'mutate');

// ---- in-memory redis ----
const kv = new Map(); const lists = new Map();
const rc = async c => { const [op, k, ...r] = c; switch (op) {
  case 'SET': { if (r.includes('NX') && kv.has(k)) return null; kv.set(k, r[0]); return 'OK'; }
  case 'GET': return kv.has(k) ? kv.get(k) : null;
  case 'DEL': return kv.delete(k) ? 1 : 0;
  case 'RPUSH': { const a = lists.get(k) || []; a.push(r[0]); lists.set(k, a); return a.length; }
  case 'LTRIM': case 'EXPIRE': return 1;
  default: throw new Error('unsupported ' + op); } };
const auditKinds = uid => (lists.get('agentkit:audit:' + uid) || []).map(s => JSON.parse(s));

let CN, G, ready = false;
function setup(extraBlocked) {
  if (ready) return; ready = true;
  process.env.TOKEN_KEY = 'test-only-key-0123456789'; process.env.DATA_DIR = require('fs').mkdtempSync(path.join(require('os').tmpdir(), 'wg-'));
  CN = require(path.join(process.env.SRC, 'connectors.js')); G = require(path.join(process.env.SRC, 'writegate.js'));
  const X = CN.internal;
  G.init({ rc, ident: async s => 'u_' + s, I: () => ({ WA: X.WA, WSVC: X.WSVC, BLOCKED_WRITES: X.BLOCKED_WRITES, services: X.services, tok: () => ({ access: 'tkn', label: 'Sentry' }), refresh: async (s, v, t) => t }) });
}

const CASES = [
  { a: 'todoist_add_task', args: { content: 'Buy milk', due: 'tomorrow' }, tier: 1, routes: [M(/api\.todoist\.com\/rest\/v2\/tasks/, { id: '1', url: 'https://t/1' })], mut: /todoist\.com\/rest\/v2\/tasks/, sum: 'Buy milk' },
  { a: 'raindrop_save_bookmark', args: { url: 'https://example.com', title: 'Ex' }, tier: 1, routes: [M(/raindrop\.io\/rest\/v1\/raindrop/, { item: { _id: 5, title: 'Ex' } })], mut: /raindrop/, sum: 'example.com' },
  { a: 'trello_create_card', args: { name: 'Card', list: 'Doing' }, tier: 1, routes: [R(/members\/me\/boards/, [{ id: 'b1abc', name: 'Board One' }]), R(/boards\/b1abc\/lists/, [{ id: 'l2abc', name: 'To Do' }, { id: 'l1abc', name: 'Doing' }]), M(/trello\.com\/1\/cards\?/, { name: 'Card', url: 'u' })], mut: /idList=l1abc/, label: 'Doing [l1abc]' },
  { a: 'trello_move_card', args: { card: 'Card', list: 'Done' }, tier: 1, routes: [R(/members\/me\/boards/, [{ id: 'b1abc', name: 'Board One' }]), R(/boards\/b1abc\/lists/, [{ id: 'ldone1', name: 'Done' }]), R(/boards\/b1abc\/cards/, [{ id: 'c1xyz9', name: 'Card A' }]), M(/cards\/c1xyz9/, {}, { method: 'PUT' })], mut: /cards\/c1xyz9\?idList=ldone1/, label: 'Card A [c1xyz9]' },
  { a: 'asana_create_task', args: { name: 'T' }, tier: 1, routes: [R(/users\/me/, { data: { workspaces: [{ gid: 'ws12345', name: 'Acme WS' }] } }), M(/asana\.com\/api\/1\.0\/tasks/, { data: { name: 'T', permalink_url: 'u' } })], mut: /asana\.com/, label: 'Acme WS [ws12345]' },
  { a: 'linear_create_issue', args: { title: 'T' }, tier: 1, routes: [R(/api\.linear\.app\/graphql/, { data: { teams: { nodes: [{ id: 'team-abc-1', name: 'Core' }] } } }, { body: /teams\(first/ }), M(/api\.linear\.app\/graphql/, { data: { issueCreate: { success: true, issue: { identifier: 'C-1', url: 'u', title: 'T' } } } }, { body: /mutation/ })], mut: /graphql/, label: 'Core [team-abc-1]' },
  { a: 'clickup_create_task', args: { name: 'T', list: 'Inbox' }, tier: 1, routes: [R(/api\/v2\/team$/, { teams: [{ id: 't1abc', name: 'Team' }] }), R(/team\/t1abc\/space/, { spaces: [{ id: 's1abc', name: 'Space' }] }), R(/space\/s1abc\/list/, { lists: [{ id: 'li1abc', name: 'Inbox' }] }), R(/space\/s1abc\/folder/, { folders: [] }), M(/list\/li1abc\/task/, { id: 'x', name: 'T', url: 'u' })], mut: /list\/li1abc\/task/, label: 'Inbox [li1abc]' },
  { a: 'monday_create_item', args: { name: 'Item', board: 'Main' }, tier: 1, routes: [R(/api\.monday\.com\/v2/, { data: { boards: [{ id: '12345678', name: 'Main' }] } }, { body: /boards\(limit/ }), M(/api\.monday\.com\/v2/, { data: { create_item: { id: '9', name: 'Item', url: 'u' } } }, { body: /create_item/ })], mut: /monday/, label: 'Main [12345678]' },
  { a: 'airtable_create_record', args: { name: 'Rec' }, tier: 1, routes: [R(/meta\/bases$/, { bases: [{ id: 'app1abc', name: 'Base' }] }), R(/meta\/bases\/app1abc\/tables/, { tables: [{ id: 'tbl1abc', name: 'Table', fields: [{ name: 'Name' }] }] }), M(/api\.airtable\.com\/v0\/app1abc\/tbl1abc/, { id: 'rec1' })], mut: /app1abc\/tbl1abc/, label: 'Base [app1abc]' },
  { a: 'gitlab_create_issue', args: { title: 'Bug' }, tier: 1, routes: [R(/gitlab\.com\/api\/v4\/projects\?/, [{ id: 4242, path_with_namespace: 'me/proj' }]), M(/projects\/4242\/issues/, { web_url: 'u', iid: 1, title: 'Bug' })], mut: /projects\/4242\/issues/, label: 'me/proj [4242]' },
  { a: 'jira_create_issue', args: { title: 'Bug' }, tier: 1, routes: [R(/accessible-resources/, [{ id: 'cloud-1abc', url: 'https://x.atlassian.net' }]), R(/project\/search/, { values: [{ key: 'PRJ', name: 'Project' }] }), M(/cloud-1abc\/rest\/api\/3\/issue/, { key: 'PRJ-1' })], mut: /cloud-1abc/, label: 'Project [PRJ]' },
  { a: 'dropbox_upload', args: { name: 'n.txt', text: 'hi' }, tier: 2, routes: [M(/content\.dropboxapi\.com\/2\/files\/upload/, { name: 'n.txt' })], mut: /dropbox/, sum: 'n.txt' },
  { a: 'canva_create_design', args: { title: 'D', type: 'doc' }, tier: 2, routes: [M(/api\.canva\.com\/rest\/v1\/designs/, { design: { title: 'D', urls: { edit_url: 'u' } } })], mut: /canva/, sum: 'D' },
  { a: 'miro_create_board', args: { name: 'B' }, tier: 2, routes: [M(/api\.miro\.com\/v2\/boards/, { id: 'b', name: 'B', viewLink: 'u' })], mut: /miro/, sum: 'B' },
  { a: 'bitbucket_create_repo', args: { name: 'repo' }, tier: 2, routes: [R(/user\/workspaces/, { values: [{ workspace: { slug: 'wsx' } }] }), M(/repositories\/wsx\/repo/, { full_name: 'wsx/repo', links: { html: { href: 'u' } } })], mut: /repositories\/wsx\/repo/, sum: 'repo' },
  { a: 'sentry_create_project', args: { name: 'Proj' }, tier: 2, routes: [R(/api\/0\/organizations\/$/, [{ slug: 'myorg' }]), R(/organizations\/myorg\/teams/, [{ slug: 'myteam' }]), M(/teams\/myorg\/myteam\/projects/, { slug: 'proj', name: 'Proj' })], mut: /teams\/myorg\/myteam\/projects/, sum: 'Proj' },
  { a: 'vercel_create_project', args: { name: 'proj' }, tier: 2, routes: [M(/api\.vercel\.com\/v11\/projects/, { name: 'proj' })], mut: /vercel/, sum: 'proj' },
];
let n = 0; const ids = () => ({ uid: 'u_s' + (++n), sid: 's' + n });

for (const c of CASES) {
  test('gateway: ' + c.a + ' (tier ' + c.tier + '): preview sends nothing, confirm sends exactly the previewed request once', SKIP, async () => {
    setup(); log.length = 0; routes = c.routes; const { uid, sid } = ids();
    const p = await G.propose({ uid, sid, action: c.a, args: c.args, source: 'test' });
    assert.ok(p.ok, 'proposed: ' + JSON.stringify(p));
    assert.equal(muts().length, 0, 'NO mutating request before confirm');
    assert.equal(log.filter(x => x.kind === 'UNMATCHED').length, 0, 'no unexpected request: ' + JSON.stringify(log.filter(x => x.kind === 'UNMATCHED')));
    assert.ok(/^ak_[a-f0-9]{18}$/.test(p.card.id) && p.card.kind === 'tool');
    if (c.label) assert.ok(p.card.summary.includes(c.label) && p.card.preview.includes(c.label.split(' [')[0]), 'card shows the resolved target: ' + p.card.summary);
    if (c.sum) assert.ok(p.card.summary.includes(c.sum));
    assert.ok(!/tkn/.test(JSON.stringify(p.card)), 'no token on the card');
    const res = await G.confirm(uid, sid, p.id);
    assert.equal(res.status, 200); assert.equal(res.body.ok, true, JSON.stringify(res.body));
    assert.equal(muts().length, 1, 'exactly one mutating request'); assert.ok(c.mut.test(muts()[0].url), 'it targets the previewed resource: ' + muts()[0].url);
    const again = await G.confirm(uid, sid, p.id); assert.equal(again.status, 404, 'replay refused');
    assert.equal(muts().length, 1, 'replay sent nothing');
    const kinds = auditKinds(uid).map(r => r.kind + (r.ok ? ':' + r.ok : '') + (r.code ? ':' + r.code : ''));
    assert.deepEqual(kinds, ['propose', 'approve', 'confirm:executed', 'expired']);
  });
}

test('gateway: wrong session or user gets 403 and cannot consume the card; the owner can still confirm', SKIP, async () => {
  setup(); log.length = 0; routes = CASES[0].routes; const { uid, sid } = ids();
  const p = await G.propose({ uid, sid, action: 'todoist_add_task', args: { content: 'x' } });
  assert.equal((await G.confirm(uid, 'other-sid', p.id)).status, 403);
  assert.equal((await G.confirm('u_other', sid, p.id)).status, 403);
  assert.equal((await G.cancel('u_other', sid, p.id)).status, 403);
  assert.equal(muts().length, 0);
  assert.equal((await G.confirm(uid, sid, p.id)).body.ok, true); assert.equal(muts().length, 1);
  assert.ok(auditKinds('u_other').some(r => r.code === 'ownership'));
});

test('gateway: cancel rejects the card, later confirm does nothing, audited', SKIP, async () => {
  setup(); log.length = 0; routes = CASES[0].routes; const { uid, sid } = ids();
  const p = await G.propose({ uid, sid, action: 'todoist_add_task', args: { content: 'x' } });
  assert.equal((await G.cancel(uid, sid, p.id)).status, 200);
  assert.equal((await G.confirm(uid, sid, p.id)).status, 404); assert.equal(muts().length, 0);
  assert.ok(auditKinds(uid).some(r => r.code === 'user_cancel'));
});

test('gateway: an expired card (older than 15 min) is refused, deleted and audited', SKIP, async () => {
  setup(); log.length = 0; routes = CASES[0].routes; const { uid, sid } = ids();
  const p = await G.propose({ uid, sid, action: 'todoist_add_task', args: { content: 'x' } });
  const k = 'agentkit:prop:' + p.id; const rec = JSON.parse(kv.get(k)); rec.at -= 16 * 60 * 1000; kv.set(k, JSON.stringify(rec));
  assert.equal((await G.confirm(uid, sid, p.id)).status, 404); assert.equal(muts().length, 0); assert.equal(kv.has(k), false);
  assert.ok(auditKinds(uid).some(r => r.kind === 'expired'));
});

test('gateway: blocked actions (slack, telegram, discord, notion) are refused at propose, with no network call', SKIP, async () => {
  setup(); log.length = 0; routes = [];
  for (const a of ['slack_post_message', 'telegram_send_message', 'discord_post_message', 'notion_create_page']) {
    const { uid, sid } = ids(); const p = await G.propose({ uid, sid, action: a, args: { text: 'hi', title: 'x' } });
    assert.equal(p.ok, false); assert.equal(p.code, 'blocked'); assert.ok(auditKinds(uid).some(r => r.code === 'blocked'));
  }
  assert.equal(log.length, 0, 'not one request left the server');
});

test('gateway: blocked again AFTER confirm (list changed while the card was open)', SKIP, async () => {
  setup(); log.length = 0; routes = CASES[0].routes; const { uid, sid } = ids();
  const p = await G.propose({ uid, sid, action: 'todoist_add_task', args: { content: 'x' } });
  CN.internal.BLOCKED_WRITES.add('todoist_add_task');
  try { const r = await G.confirm(uid, sid, p.id); assert.equal(r.status, 403); assert.equal(muts().length, 0); assert.ok(auditKinds(uid).some(x => x.ok === 'blocked')); }
  finally { CN.internal.BLOCKED_WRITES.delete('todoist_add_task'); }
});

test('gateway: unknown and unclassified actions fail closed', SKIP, async () => {
  setup(); log.length = 0; routes = [];
  const a = ids(); assert.equal((await G.propose({ ...a, action: 'delete_everything', args: {} })).ok, false);
  const t = G.TIER; const WA = CN.internal.WA; WA.zz_new_write = async () => 'x'; CN.internal.WSVC.zz_new_write = 'todoist';
  try { const b = ids(); const r = await G.propose({ ...b, action: 'zz_new_write', args: {} }); assert.equal(r.ok, false); assert.equal(r.code, 'unclassified'); } finally { delete WA.zz_new_write; delete CN.internal.WSVC.zz_new_write; }
  assert.equal(log.length, 0); assert.ok(Object.keys(t).length === 29);
});

test('gateway: if the resolved target changes between card and confirm, nothing is sent', SKIP, async () => {
  setup(); log.length = 0; const proj = [{ id: 4242, path_with_namespace: 'me/proj' }];
  routes = [R(/gitlab\.com\/api\/v4\/projects\?/, () => proj), M(/projects\/\d+\/issues/, { web_url: 'u', iid: 1, title: 'Bug' })];
  const { uid, sid } = ids(); const p = await G.propose({ uid, sid, action: 'gitlab_create_issue', args: { title: 'Bug' } });
  assert.ok(p.summary.includes('me/proj [4242]'));
  proj[0] = { id: 9999, path_with_namespace: 'other/place' }; // most recent project changed in the meantime
  const r = await G.confirm(uid, sid, p.id);
  assert.equal(r.body.ok, false); assert.ok(/changed since the card/.test(r.body.error)); assert.equal(muts().length, 0, 'the changed request was never sent');
  assert.ok(auditKinds(uid).some(x => x.ok === 'failed' && x.mismatch));
});

test('gateway: a writer that fails its own validation produces no card', SKIP, async () => {
  setup(); log.length = 0; routes = [];
  const { uid, sid } = ids(); const p = await G.propose({ uid, sid, action: 'raindrop_save_bookmark', args: { url: 'not-a-url' } });
  assert.equal(p.ok, false); assert.equal(p.code, 'preview_failed'); assert.equal(log.length, 0);
});
