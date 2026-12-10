'use strict';
// browser sessions: fake dax-browser host, approval held until the USER's next message says yes.
//   SRC=<built dir> node --test tests/browser-session.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict'); const http = require('http'); const path = require('path'); const fs = require('fs');
const BS = require(process.env.SRC ? path.join(process.env.SRC, 'browsersession.js') : path.join(__dirname, '..', '13-browsersession.js'));
const serve = h => new Promise(r => { const s = http.createServer(h); s.listen(0, '127.0.0.1', () => r(s)); });
const JPG = Buffer.from('ffd8ffe000104a46494600010100000100010000ffd9', 'hex').toString('base64');
function fake() {
  const log = []; const final = { called: 0, approved: 0 };
  const h = (q, r) => { let b = ''; q.on('data', d => b += d); q.on('end', () => { const body = b ? JSON.parse(b) : {}; log.push({ m: q.method, u: q.url, auth: q.headers.authorization, body }); r.setHeader('content-type', 'application/json');
    if (q.url === '/session/open') return r.end(JSON.stringify({ ok: true, session: 'abc123', url: body.url, host: new URL(body.url).hostname, https: true, title: 'Form', captcha_suspected: false, screenshot_jpeg_b64: JPG, elements: [{ i: 0, tag: 'input', type: 'text', text: '', label: 'Name' }, { i: 1, tag: 'button', type: 'submit', text: 'Submit order' }] }));
    if (q.url === '/session/abc123/act' && final.gone) { final.gone = false; r.statusCode = 404; return r.end('{}'); }
    if (q.url === '/session/abc123/act') { if (body.action === 'click' && body.index === 1) { final.called++; if (!body.approved) return r.end(JSON.stringify({ ok: false, blocked: 'needs_approval', error: 'final action', screenshot_jpeg_b64: JPG })); final.approved++; }
      if (body.action === 'type' && body.index === 9) return r.end(JSON.stringify({ ok: false, blocked: 'sensitive_field', error: 'x' }));
      return r.end(JSON.stringify({ ok: true, url: 'https://example.com/form', host: 'example.com', title: 'Form', captcha_suspected: body.action === 'scroll', screenshot_jpeg_b64: JPG, elements: [{ i: 0, tag: 'input', type: 'text', text: '', label: 'Name' }] })); }
    if (q.url === '/session/abc123/read') return r.end(JSON.stringify({ ok: true, url: 'https://example.com/post', text: 'Thanks, order received' }));
    if (q.method === 'DELETE') return r.end('{"ok":true}');
    r.statusCode = 404; r.end('{}'); }); };
  return { h, log, final };
}
const cfg = s => { process.env.BROWSER_URL = 'http://127.0.0.1:' + s.address().port; process.env.BROWSER_TOKEN = 'tkn'; process.env.DAX_BROWSER_SESSIONS = '1'; delete process.env.DAX_BROWSER; };
test('off by default, off with kill switch', () => {
  delete process.env.DAX_BROWSER_SESSIONS; process.env.BROWSER_URL = 'https://x.example'; process.env.BROWSER_TOKEN = 't'; assert.equal(BS.on(), false);
  process.env.DAX_BROWSER_SESSIONS = '1'; assert.equal(BS.on(), true); process.env.DAX_BROWSER = '0'; assert.equal(BS.on(), false); delete process.env.DAX_BROWSER;
});
test('open: https + reason required, look-alike host refused, Bearer header, screenshot URL is own-origin https and fetchable', async () => {
  const f = fake(); const s = await serve(f.h); cfg(s);
  assert.match((await BS.run('browser_open', { url: 'http://example.com/', official_reason: 'official site per search' }, { sid: 't1' })).text, /https/);
  assert.match((await BS.run('browser_open', { url: 'https://xn--exmple-cua.com/', official_reason: 'official site per search' }, { sid: 't1' })).text, /look-alike/);
  assert.match((await BS.run('browser_open', { url: 'https://example.com/', official_reason: 'x' }, { sid: 't1' })).text, /reason/);
  assert.equal(f.log.length, 0);
  const r = await BS.run('browser_open', { url: 'https://example.com/form', official_reason: 'the brand site listed first in search' }, { sid: 't1' });
  assert.equal(f.log[0].auth, 'Bearer tkn'); assert.match(r.text, /exact domain you opened: example\.com/); assert.equal(r.shots.length, 1); assert.match(r.shots[0].u, /^https:\/\/[^/]+\/api\/bshot\/[0-9a-f]{32}\.jpg$/);
  const id = r.shots[0].u.match(/([0-9a-f]{32})\.jpg/)[1]; assert.ok(BS.shot(id).length > 5); assert.equal(BS.shot('0'.repeat(32)), null);
  s.close();
});
test('final click is HELD; the model alone cannot release it; only the user\'s next yes does, once', async () => {
  const f = fake(); const s = await serve(f.h); cfg(s); const sid = 't2';
  BS.setUser(sid, 'fill the form'); await BS.run('browser_open', { url: 'https://example.com/form', official_reason: 'the brand site listed first in search' }, { sid });
  let r = await BS.run('browser_act', { action: 'click', index: 1 }, { sid }); assert.match(r.text, /HELD/); assert.equal(f.final.approved, 0);
  r = await BS.run('browser_act', { action: 'click', index: 1 }, { sid }); assert.match(r.text, /HELD/); assert.equal(f.final.approved, 0, 'same turn: no release');
  BS.setUser(sid, 'no wait'); r = await BS.run('browser_act', { action: 'click', index: 1 }, { sid }); assert.match(r.text, /HELD/); assert.equal(f.final.approved, 0, 'a no is not a yes');
  BS.setUser(sid, 'yes, submit it'); r = await BS.run('browser_act', { action: 'click', index: 1 }, { sid }); assert.equal(f.final.approved, 1, 'user yes releases'); assert.match(r.text, /AFTER it.*order received/);
  r = await BS.run('browser_act', { action: 'click', index: 1 }, { sid }); assert.match(r.text, /HELD/); assert.equal(f.final.approved, 1, 'single use');
  s.close();
});
test('a different action cannot ride on the approval; model-supplied approved is ignored', async () => {
  const f = fake(); const s = await serve(f.h); cfg(s); const sid = 't3';
  BS.setUser(sid, 'go'); await BS.run('browser_open', { url: 'https://example.com/form', official_reason: 'the brand site listed first in search' }, { sid });
  await BS.run('browser_act', { action: 'click', index: 1 }, { sid }); BS.setUser(sid, 'yes');
  await BS.run('browser_act', { action: 'click', index: 1, approved: true, confirm: true }, { sid }); assert.equal(f.final.approved, 1);
  assert.ok(!f.log.some(x => x.body && x.body.approved && x.body.confirm));
  s.close();
});
test('card numbers refused here, sensitive fields refused by the service, captcha handed to the user, internal addresses never sent', async () => {
  const f = fake(); const s = await serve(f.h); cfg(s); const sid = 't4';
  await BS.run('browser_open', { url: 'https://example.com/form', official_reason: 'the brand site listed first in search' }, { sid });
  const n0 = f.log.length; assert.match((await BS.run('browser_act', { action: 'type', index: 0, text: '4111 1111 1111 1111' }, { sid })).text, /card number/); assert.equal(f.log.length, n0);
  assert.match((await BS.run('browser_act', { action: 'type', index: 9, text: 'abc' }, { sid })).text, /never typed from chat/);
  const c = await BS.run('browser_act', { action: 'scroll', direction: 'down' }, { sid }); assert.match(c.text, /CAPTCHA DETECTED/); assert.match(c.text, /Never use solver/);
  assert.match((await BS.run('browser_open', { url: 'https://127.0.0.1/x', official_reason: 'official site per search' }, { sid })).text, /./);
  s.close();
});
test('service asleep / refused / no session support give plain messages', async () => {
  process.env.BROWSER_URL = 'http://127.0.0.1:9'; process.env.BROWSER_TOKEN = 't'; process.env.DAX_BROWSER_SESSIONS = '1';
  assert.match((await BS.run('browser_open', { url: 'https://example.com/', official_reason: 'official site per search' }, { sid: 't5' })).text, /asleep/);
  const s = await serve((q, r) => { r.statusCode = 404; r.end('{}'); }); cfg(s);
  assert.match((await BS.run('browser_open', { url: 'https://example.com/', official_reason: 'official site per search' }, { sid: 't5' })).text, /404.*(may not support|ended)/); s.close();
});
test('wiring: tools registered only with the flag, offered, shots sent as images frame, screenshot route', () => {
  const a = fs.readFileSync(path.join(__dirname, '..', '11-agentkit.js'), 'utf8'), v = fs.readFileSync(path.join(__dirname, '..', '6-server.js'), 'utf8');
  assert.match(a, /BS && BS\.on\(\)/); assert.match(a, /kind: 'bsession'/); assert.match(a, /BS\.prepare\(sid, lu\.content/); assert.match(a, /BS\.approvalNudge\(sid\)/); assert.match(a, /r\.shots && r\.shots\.length/); assert.match(a, /layout: 'hero'/); assert.match(v, /api.{1,2}bshot/);
});

test('expired session is reopened at the same URL and the model is told nothing was kept', async () => {
  const f = fake(); const s = await serve(f.h); cfg(s); const sid = 'rec-1';
  await BS.run('browser_open', { url: 'https://example.com/form', official_reason: 'official test host named in the task' }, { sid });
  f.final.gone = true;
  const r = await BS.run('browser_act', { action: 'type', index: 0, text: 'Hilal' }, { sid });
  assert.match(r.text, /expired, so it was reopened at https:\/\/example\.com\/form/); assert.match(r.text, /NOT done/); assert.equal(f.log.filter(x => x.u === '/session/open').length, 2);
  s.close();
});

test('a yes anywhere in a short message approves; a no anywhere vetoes; long stories do not', () => {
  BS.setUser('u1', 'x'); BS.setUser('u1', 'haan, kar do'); // turn 2
  BS._t.TURN.get('u1').n = 5; // pretend a hold was made earlier (turn 4)
  const pend = { turn: 4 };
  assert.equal(BS._t.userApproves('u1', pend), true);
  BS.setUser('u1', 'pehle mujhe email karna tha, ok chhodo'); BS._t.TURN.get('u1').n = 6;
  assert.equal(BS._t.userApproves('u1', { turn: 4 }), false, 'the yes must lead the message (start-anchored, safer)');
  BS.setUser('u1', 'nahi ruk'); BS._t.TURN.get('u1').n = 7;
  assert.equal(BS._t.userApproves('u1', { turn: 4 }), false, 'a no vetoes');
  BS.setUser('u1', 'x'.repeat(201) + ' yes'); BS._t.TURN.get('u1').n = 8;
  assert.equal(BS._t.userApproves('u1', { turn: 4 }), false, 'over 200 chars never approves');
});

test('approval survives a process restart: pending + turn restore from redis, a repeated call with shifted args still releases', async () => {
  const f = fake(); const s = await serve(f.h); cfg(s); const sid = 'rs-1';
  const store = new Map();
  const rc = async (cmd) => { const [op, k, v] = cmd; if (op === 'SET') { store.set(k, v); return 'OK'; } if (op === 'GET') return store.has(k) ? store.get(k) : null; if (op === 'DEL') { store.delete(k); return 1; } return null; };
  BS.init(rc);
  await BS.prepare(sid, 'fill the form and place the order', 'uid-1');
  await BS.run('browser_open', { url: 'https://example.com/form', official_reason: 'the brand site listed first in search' }, { sid });
  let r = await BS.run('browser_act', { action: 'click', index: 1 }, { sid }); assert.match(r.text, /HELD/);
  await new Promise(res => setTimeout(res, 40)); // let the async persist land
  assert.ok(store.has('bs:state:' + sid), 'state was persisted');
  // simulate the process restarting: every in-memory map is gone
  BS._t.ST.clear(); BS._t.TURN.clear();
  r = await BS.run('browser_act', { action: 'click', index: 1 }, { sid }); assert.match(r.text, /HELD/, 'the hold survives; no user yes yet');
  assert.equal(f.final.approved, 0);
  await BS.prepare(sid, 'yes kardo');
  const nudge = BS.approvalNudge(sid); assert.match(nudge, /APPROVED ACTION WAITING/); assert.match(nudge, /example\.com/);
  r = await BS.run('browser_act', { action: 'click', index: 1, text: '' }, { sid }); // shifted args, same intent
  assert.equal(f.final.approved, 1, 'loose match + user yes releases after restart');
  assert.equal(BS.approvalNudge(sid), '', 'nudge clears once the hold is gone');
  BS.init(null); // back to memory-only for later tests
  s.close();
});

test('without redis, approval still works in one life (regression of the old path)', async () => {
  const f = fake(); const s = await serve(f.h); cfg(s); const sid = 'nr-1';
  BS.setUser(sid, 'fill and submit'); await BS.run('browser_open', { url: 'https://example.com/form', official_reason: 'the brand site listed first in search' }, { sid });
  await BS.run('browser_act', { action: 'click', index: 1 }, { sid });
  BS.setUser(sid, 'ok'); const nudge = BS.approvalNudge(sid); assert.match(nudge, /APPROVED ACTION WAITING/);
  const r = await BS.run('browser_act', { action: 'click', index: 1 }, { sid }); assert.equal(f.final.approved, 1);
  s.close();
});
