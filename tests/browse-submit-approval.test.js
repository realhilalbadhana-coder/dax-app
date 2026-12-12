'use strict';
// A light form submit is a write: it sends only after the owner confirms a card that shows the exact destination and
// the exact values, and the approval covers one destination, one payload, one send. SRC=<built dir> node --test
process.env.LIGHTFETCH_TEST = '1'; // loopback server allowed for this suite only
process.env.LIGHT_SUBMIT_HOSTS = '127.0.0.1'; // reviewed lookup hosts for this suite
process.env.LIGHTFETCH = '1';
const { test } = require('node:test'); const assert = require('node:assert/strict');
const http = require('http'); const path = require('path');
const SRC = process.env.SRC || path.join(__dirname, '..');
const AK = require(path.join(SRC, 'agentkit.js')); const G = require(path.join(SRC, 'writegate.js'));

// in-memory redis (only what the gateway uses)
const kv = new Map(); const lists = new Map();
const rc = async c => { const [op, k, ...r] = c; switch (op) {
  case 'SET': { if (r.includes('NX') && kv.has(k)) return null; kv.set(k, r[0]); return 'OK'; }
  case 'GET': return kv.has(k) ? kv.get(k) : null;
  case 'DEL': return kv.delete(k) ? 1 : 0;
  case 'RPUSH': { const a = lists.get(k) || []; a.push(r[0]); lists.set(k, a); return a.length; }
  case 'LTRIM': case 'EXPIRE': return 1;
  default: throw new Error('unsupported ' + op); } };
AK.init({ rc, ident: async s => 'u_' + s }); // wires the approved runner, exactly as production does
const B = AK._browse;

const serve = h => new Promise(r => { const s = http.createServer(h); s.listen(0, '127.0.0.1', () => r(s)); });
const post = (q, r) => { let b = ''; q.on('data', d => b += d); q.on('end', () => { r.setHeader('content-type', 'text/html'); r.end('<html><title>Result</title><body><p>' + 'Row one ' + 'text '.repeat(60) + '</p></body></html>'); }); };

test('a submit is prepared, not sent, and the card shows destination and values', async () => {
  let hits = 0; const s = await serve((q, r) => { hits++; post(q, r); });
  const u = 'http://127.0.0.1:' + s.address().port + '/Name-Results.aspx';
  B.noteRead('p1', u);
  const prep = B.submitPrepare('p1', u, { name: 'Hilal Ahmad Badana', roll: '127048100' });
  assert.equal(prep.ok, true, prep.msg);
  const p = await G.proposeWeb({ uid: 'u_p1', sid: 'p1', url: prep.url, fields: prep.fields });
  assert.equal(p.ok, true, p.message);
  assert.match(p.card.preview, /127\.0\.0\.1:\d+\/Name-Results\.aspx/, 'destination on the card');
  assert.match(p.card.preview, /name: Hilal Ahmad Badana/, 'value on the card, not only the field name');
  assert.match(p.card.preview, /roll: 127048100/);
  assert.match(p.card.summary, /This sends a form to/);
  assert.equal(hits, 0, 'nothing may be sent before the approval');
  s.close();
});

test('confirming sends exactly the shown payload, once', async () => {
  const got = []; const s = await serve((q, r) => { let b = ''; q.on('data', d => b += d); q.on('end', () => { got.push(b); r.setHeader('content-type', 'text/html'); r.end('<html><title>Result</title><body><p>Row one ' + 'text '.repeat(60) + '</p></body></html>'); }); });
  const u = 'http://127.0.0.1:' + s.address().port + '/Name-Results.aspx';
  B.noteRead('p2', u);
  const prep = B.submitPrepare('p2', u, { name: 'Hilal Ahmad Badana' });
  const p = await G.proposeWeb({ uid: 'u_p2', sid: 'p2', url: prep.url, fields: prep.fields });
  const c = await G.confirm('u_p2', 'p2', p.id);
  assert.equal(c.status, 200, JSON.stringify(c.body));
  assert.equal(c.body.ok, true, JSON.stringify(c.body).slice(0,300));
  assert.match(c.body.cont, /already been sent/, 'the app is told to continue the same conversation');
  assert.match(c.body.cont, /do not submit it again/);
  assert.equal(got[0], 'name=Hilal+Ahmad+Badana', 'the value that was on the card is the value sent');
  const again = await G.confirm('u_p2', 'p2', p.id);
  assert.equal(again.status, 404, 'one approval, one send');
  assert.equal(got.length, 1);
  s.close();
});

test('a revoked allowlist entry voids the approval and nothing is sent', async () => {
  let hits = 0; const s = await serve((q, r) => { hits++; post(q, r); });
  const u = 'http://127.0.0.1:' + s.address().port + '/Name-Results.aspx';
  B.noteRead('p3', u);
  const p = await G.proposeWeb({ uid: 'u_p3', sid: 'p3', url: u, fields: { name: 'Hilal' } });
  assert.equal(p.ok, true, p.message);
  const keep = process.env.LIGHT_SUBMIT_HOSTS;
  process.env.LIGHT_SUBMIT_HOSTS = 'example.com';
  const c = await G.confirm('u_p3', 'p3', p.id);
  process.env.LIGHT_SUBMIT_HOSTS = keep;
  assert.equal(c.status, 403);
  assert.equal(hits, 0);
  s.close();
});

test('an expired approval is a refusal, and a credential field never gets a card', async () => {
  let hits = 0; const s = await serve((q, r) => { hits++; post(q, r); });
  const u = 'http://127.0.0.1:' + s.address().port + '/Name-Results.aspx';
  B.noteRead('p4', u);
  const p = await G.proposeWeb({ uid: 'u_p4', sid: 'p4', url: u, fields: { name: 'Hilal' } });
  const rec = JSON.parse(kv.get('agentkit:prop:' + p.id)); rec.at -= 1000 * 1000; kv.set('agentkit:prop:' + p.id, JSON.stringify(rec));
  const c = await G.confirm('u_p4', 'p4', p.id);
  assert.equal(c.status, 404); assert.match(c.body.error, /expired/i);
  const bad = await G.proposeWeb({ uid: 'u_p4', sid: 'p4', url: u, fields: { password: 'x' } });
  assert.equal(bad.ok, false); assert.match(bad.message, /credential/i);
  assert.equal(hits, 0);
  s.close();
});

test('another session cannot run this approval', async () => {
  let hits = 0; const s = await serve((q, r) => { hits++; post(q, r); });
  const u = 'http://127.0.0.1:' + s.address().port + '/Name-Results.aspx';
  B.noteRead('p5', u);
  const p = await G.proposeWeb({ uid: 'u_p5', sid: 'p5', url: u, fields: { name: 'Hilal' } });
  const c = await G.confirm('u_other', 'other', p.id);
  assert.equal(c.status, 403);
  assert.equal(hits, 0);
  s.close();
});

test("'*' opens every host, and the card is still required", async () => {
  const keep = process.env.LIGHT_SUBMIT_HOSTS;
  process.env.LIGHT_SUBMIT_HOSTS = '*';
  B.noteRead('p8', 'https://example.com/lookup?q=1');
  const anyHost = B.submitGuard('p8', 'https://example.com/lookup?q=1', { name: 'Hilal' });
  assert.equal(anyHost.ok, true, anyHost.msg); // a host that is on no list at all
  let hits = 0; const s = await serve((q, r) => { hits++; post(q, r); });
  const u = 'http://127.0.0.1:' + s.address().port + '/Name-Results.aspx?year=2025';
  B.noteRead('p9', u);
  const p = await G.proposeWeb({ uid: 'u_p9', sid: 'p9', url: u, fields: { name: 'Hilal' } });
  assert.equal(p.ok, true, p.message);
  assert.match(p.card.preview, /http:\/\/127\.0\.0\.1:\d+\/Name-Results\.aspx\?year=2025/, 'the card shows the full URL with its query');
  assert.equal(hits, 0, 'still nothing sent before the card is confirmed');
  const c = await G.confirm('u_p9', 'p9', p.id);
  assert.equal(c.body.ok, true, JSON.stringify(c.body).slice(0, 200));
  assert.equal(hits, 1);
  process.env.LIGHT_SUBMIT_HOSTS = keep;
  s.close();
});

test("'*' still refuses a credential field before any card exists", async () => {
  const keep = process.env.LIGHT_SUBMIT_HOSTS;
  process.env.LIGHT_SUBMIT_HOSTS = '*';
  B.noteRead('p10', 'https://example.com/login');
  const g = B.submitGuard('p10', 'https://example.com/login', { password: 'x' });
  assert.equal(g.ok, false); assert.match(g.msg, /credential/i);
  const p = await G.proposeWeb({ uid: 'u_p10', sid: 'p10', url: 'https://example.com/login', fields: { card_number: '4111' } });
  assert.equal(p.ok, false); assert.match(p.message, /credential/i);
  process.env.LIGHT_SUBMIT_HOSTS = keep;
});
