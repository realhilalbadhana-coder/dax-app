'use strict';
// phone browser relay: per-user queue, no cross-user leaks, server gates still apply on the phone route.
//   SRC=<built dir> node --test tests/phonebrowser.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict'); const path = require('path'); const { EventEmitter } = require('events');
const dir = process.env.SRC || path.join(__dirname, '..');
const PB = require(process.env.SRC ? path.join(dir, 'phonebrowser.js') : path.join(dir, '14-phonebrowser.js'));
const BS = require(process.env.SRC ? path.join(dir, 'browsersession.js') : path.join(dir, '13-browsersession.js'));
const mkres = () => { const r = new EventEmitter(); r.out = null; r.code = 0; r.writeHead = c => { r.code = c; }; r.end = b => { r.out = b ? JSON.parse(b) : null; r.ended = true; }; return r; };
const tick = ms => new Promise(r => setTimeout(r, ms));
const JPG = Buffer.from('ffd8ffe000104a46494600010100000100010000ffd9', 'hex').toString('base64');

test('offline until the phone polls; then a command reaches only that user and the result resolves it', async () => {
  assert.equal(PB.online('uA'), false); assert.equal((await PB.dispatch('uA', 'POST', '/session/open', { url: 'https://x.in/' }, 200)).why, 'offline');
  const rA = mkres(); PB.poll('uA', rA); assert.equal(PB.online('uA'), true); assert.equal(PB.online('uB'), false);
  const p = PB.dispatch('uA', 'POST', '/session/open', { url: 'https://x.in/' }, 3000); await tick(10);
  assert.ok(rA.out && rA.out.cmd && rA.out.cmd.path === '/session/open'); const id = rA.out.cmd.id;
  const rB = mkres(); PB.poll('uB', rB); await tick(10); assert.equal(rB.out, null, 'user B gets nothing of user A');
  assert.equal(PB.result('uB', id, 200, { ok: true, session: 'evil' }), false, 'another user cannot answer A\'s command');
  assert.equal(PB.result('uA', id, 200, { ok: true, session: 's1' }), true);
  const d = await p; assert.equal(d.ok, true); assert.equal(d.json.session, 's1');
  assert.equal(PB.result('uA', id, 200, { ok: true }), false, 'one answer only');
});
test('no answer in time gives a timeout, queue is cleaned', async () => {
  const r = mkres(); PB.poll('uC', r); const d = await PB.dispatch('uC', 'GET', '/session/s/read', null, 60); assert.equal(d.why, 'timeout');
  const r2 = mkres(); PB.poll('uC', r2); await tick(10); assert.equal(r2.out, null, 'stale command not delivered later');
});
test('http route needs a real login and bounded bodies; result route only for the owner', async () => {
  const mk = (url, body) => { const q = new EventEmitter(); q.method = 'POST'; q.url = url; process.nextTick(() => { if (body) q.emit('data', body); q.emit('end'); }); return q; };
  const none = async () => ''; let r = mkres(); assert.equal(await PB.route(mk('/api/phonebrowser/poll', ''), r, none), true); assert.equal(r.code, 401);
  r = mkres(); assert.equal(await PB.route(mk('/api/other', ''), r, none), false);
  r = mkres(); await PB.route(mk('/api/phonebrowser/result', '{bad'), r, async () => 'uD'); assert.equal(r.code, 400);
  r = mkres(); await PB.route(mk('/api/phonebrowser/result', JSON.stringify({ id: 'nope', result: {} })), r, async () => 'uD'); assert.equal(r.code, 404);
  r = mkres(); await PB.route(mk('/api/phonebrowser/result', 'x'.repeat(9e6)), r, async () => 'uD'); assert.equal(r.code, 413);
});
// A fake phone that answers like the browser service and records what it was asked to do.
function phone(uid, log) {
  let on = true; (async function loop() { while (on) { const r = mkres(); PB.poll(uid, r); while (!r.ended) await tick(5); const c = r.out && r.out.cmd; if (!c) continue; log.push(c);
    let res = { ok: true, url: 'https://results.example.in/form', host: 'results.example.in', title: 'Form', screenshot_jpeg_b64: JPG, elements: [{ i: 0, tag: 'input', type: 'text', text: '', label: 'Name', name: 'n', auto: '' }, { i: 1, tag: 'input', type: 'password', text: '', label: 'Pass', name: 'p', auto: '' }, { i: 2, tag: 'button', type: 'submit', text: 'Get result', inForm: true, label: '', name: '', auto: '' }], session: 'ph1' };
    PB.result(uid, c.id, 200, res); } })(); return () => { on = false; };
}
test('browser_open routes .in sites to the user\'s phone; submit and secrets stay gated server-side; the yes releases it', async () => {
  process.env.DAX_BROWSER_SESSIONS = '1'; process.env.BROWSER_URL = 'http://127.0.0.1:1'; process.env.BROWSER_TOKEN = 't'; delete process.env.DAX_BROWSER;
  const log = []; const stop = phone('uP', log); await tick(30); const sid = 'sess-p'; BS.setUid(sid, 'uP');
  let r = await BS.run('browser_open', { url: 'https://results.example.in/', official_reason: 'official board result portal named by the user' }, { sid });
  assert.match(r.text, /opened on the user's own phone/); assert.equal(log[0].path, '/session/open');
  const n = log.length; BS.setUser(sid, 'fill it');
  r = await BS.run('browser_act', { action: 'type', index: 1, text: 'secret' }, { sid }); assert.match(r.text, /never typed from chat/); assert.equal(log.length, n, 'password never sent to the phone');
  r = await BS.run('browser_act', { action: 'type', index: 0, text: 'Hilal' }, { sid }); assert.equal(log.at(-1).body.text, 'Hilal');
  const m = log.length; r = await BS.run('browser_act', { action: 'click', index: 2 }, { sid }); assert.match(r.text, /HELD/); assert.equal(log.length, m, 'submit not sent to the phone before the yes');
  r = await BS.run('browser_act', { action: 'click', index: 2, approved: true }, { sid }); assert.equal(log.length, m, 'model-supplied approved is ignored');
  BS.setUser(sid, 'yes, submit it'); r = await BS.run('browser_act', { action: 'click', index: 2 }, { sid }); assert.equal(log.filter(c => c.path.endsWith('/act')).at(-1).body.approved, true);
  stop(); await tick(30);
});
test('phone offline: via=phone refuses, auto on a .in site falls back to the server browser with a note', async () => {
  const sid = 'sess-off'; BS.setUid(sid, 'uZ');
  let r = await BS.run('browser_open', { url: 'https://results.example.in/', official_reason: 'official board result portal named by the user', via: 'phone' }, { sid }); assert.match(r.text, /phone browser is not online/);
  r = await BS.run('browser_open', { url: 'https://results.example.in/', official_reason: 'official board result portal named by the user' }, { sid }); assert.match(r.text, /unreachable|asleep/);
});
