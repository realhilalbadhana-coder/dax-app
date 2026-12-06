'use strict';
// Gateway hardening (boss review, Dec 5):
//  1. ONE mutating provider request per confirmation - a writer that repeats the IDENTICAL mutation is stopped.
//  2. No writer can mutate through an alternate HTTP client (raw http/https/undici) inside a gateway run:
//     stopped at runtime, and refused at preview when that is its only mutation.
//  3. Static: the writer code (connectors.js, conn2.js) uses no client other than the intercepted global fetch,
//     and every writer action is classified in the gateway TIER table.
// Uses the same mocked network + in-memory redis style as writegate.test.js; no provider is ever contacted.
//   SRC=<built dir> node --test tests/writegate-hardening.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict');
const path = require('path'); const fs = require('fs');
const SKIP = { skip: !process.env.SRC && 'needs SRC' };

// ---- mock network ----
const log = []; let routes = [];
const J = (o, st) => new Response(JSON.stringify(o), { status: st || 200, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input.url; const method = String((init && init.method) || 'GET').toUpperCase();
  const r = routes.find(x => x.re.test(url) && (!x.method || x.method === method));
  log.push({ method, url, kind: r && r.mutate ? 'mutate' : 'read' });
  if (!r) return J({ error: 'unmatched in test' }, 404);
  return J(typeof r.json === 'function' ? r.json() : r.json);
};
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

let CN, G, ready = false;
function setup() {
  if (ready) return; ready = true;
  process.env.TOKEN_KEY = 'test-only-key-0123456789'; process.env.DATA_DIR = fs.mkdtempSync(path.join(require('os').tmpdir(), 'wgh-'));
  CN = require(path.join(process.env.SRC, 'connectors.js')); G = require(path.join(process.env.SRC, 'writegate.js'));
  const X = CN.internal;
  const WA = { ...X.WA }, WSVC = { ...X.WSVC };
  const postTask = (t, a) => fetch('https://api.todoist.com/rest/v2/tasks', { method: 'POST', headers: { authorization: 'Bearer ' + t.access, 'content-type': 'application/json' }, body: JSON.stringify({ content: a.content }) }).then(r => r.json());
  // writer 1: sends the SAME identical mutation twice (a retry bug under one approval)
  WA.test_double_write = async (t, a) => { await postTask(t, a); await postTask(t, a); return 'done'; };
  // writer 2: sends the approved fetch request, then tries a second mutation through raw https
  WA.test_altclient_write = async (t, a) => {
    await postTask(t, a);
    await new Promise((res, rej) => { const q = require('https').request({ method: 'POST', host: 'api.todoist.com', path: '/rest/v2/tasks' }, res); q.on('error', rej); q.end('{}'); });
    return 'done';
  };
  // writer 3: its ONLY mutation goes through raw http
  WA.test_altclient_only = async () => {
    await new Promise((res, rej) => { const q = require('http').request({ method: 'PUT', host: 'api.todoist.com', path: '/rest/v2/tasks/1' }, res); q.on('error', rej); q.end('{}'); });
    return 'done';
  };
  WSVC.test_double_write = 'todoist'; WSVC.test_altclient_write = 'todoist'; WSVC.test_altclient_only = 'todoist';
  G.TIER.test_double_write = 1; G.TIER.test_altclient_write = 1; G.TIER.test_altclient_only = 1;
  G.init({ rc, ident: async s => 'u_' + s, I: () => ({ WA, WSVC, BLOCKED_WRITES: X.BLOCKED_WRITES, services: X.services, tok: () => ({ access: 'tkn', label: 'T' }), refresh: async (s, v, t) => t }) });
}
const TODOIST_ROUTE = () => [{ re: /api\.todoist\.com\/rest\/v2\/tasks/, json: { id: '1', url: 'https://t/1' }, mutate: true, method: 'POST' }];

test('one approval = exactly one mutating request; an identical repeat by the writer is stopped', SKIP, async () => {
  setup(); log.length = 0; routes = TODOIST_ROUTE();
  const p = await G.propose({ uid: 'u1', sid: 's1', action: 'test_double_write', args: { content: 'x' }, source: 'test' });
  assert.ok(p.ok, 'proposed: ' + JSON.stringify(p));
  assert.equal(muts().length, 0, 'preview sent nothing');
  const res = await G.confirm('u1', 's1', p.id);
  assert.equal(res.status, 200); assert.equal(res.body.ok, false, 'the writer fails honestly when its repeat is stopped: ' + JSON.stringify(res.body));
  assert.ok(/exactly one request/.test(res.body.error), 'the stop reason is the one-request rule: ' + res.body.error);
  assert.equal(muts().length, 1, 'EXACTLY ONE provider mutation under one approval, never two');
});

test('a writer cannot add a mutation through raw https after the approved fetch request', SKIP, async () => {
  setup(); log.length = 0; routes = TODOIST_ROUTE();
  const p = await G.propose({ uid: 'u2', sid: 's2', action: 'test_altclient_write', args: { content: 'x' }, source: 'test' });
  assert.ok(p.ok, 'proposed: ' + JSON.stringify(p));
  const res = await G.confirm('u2', 's2', p.id);
  assert.equal(res.body.ok, false); assert.ok(/raw http\/https\/undici/.test(res.body.error), 'stopped by the alternate-client guard: ' + res.body.error);
  assert.equal(muts().length, 1, 'only the approved fetch request reached the provider');
});

test('a writer whose only mutation uses a raw http client cannot even be previewed; nothing is sent', SKIP, async () => {
  setup(); log.length = 0; routes = [];
  const p = await G.propose({ uid: 'u3', sid: 's3', action: 'test_altclient_only', args: {}, source: 'test' });
  assert.equal(p.ok, false, 'refused: ' + JSON.stringify(p)); assert.equal(p.code, 'preview_failed');
  assert.equal(muts().length, 0, 'no mutation happened');
});

test('static: writer code uses no HTTP client other than the intercepted global fetch', SKIP, () => {
  const dir = process.env.SRC;
  const ALT = [/require\(['"]https?['"]\)/, /require\(['"]axios['"]\)/, /require\(['"]node-fetch['"]\)/, /require\(['"]undici['"]\)/, /XMLHttpRequest/, /\bnet\.connect\s*\(/, /\btls\.connect\s*\(/, /\bhttps?\.request\s*\(/, /\bhttps?\.get\s*\(/];
  for (const f of ['connectors.js', 'conn2.js']) {
    const s = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const rx of ALT) assert.equal(rx.test(s), false, f + ' must not use an alternate client matching ' + rx);
  }
});

test('static: every writer action is classified in the gateway TIER table, and vice versa', SKIP, () => {
  setup();
  const wa = Object.keys(CN.internal.WA).sort();
  const tier = Object.keys(G.TIER).filter(k => !k.startsWith('test_')).sort();
  assert.deepEqual(tier, wa, 'TIER and WA must classify exactly the same write actions');
  assert.equal(wa.length, 29, 'the 29 known write actions');
});
