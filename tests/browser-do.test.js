'use strict';
// browser_do: batch of actions through the same single-action gates. SRC=<built dir> node --test tests/browser-do.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict'); const http = require('http'); const path = require('path');
const BS = require(process.env.SRC ? path.join(process.env.SRC, 'browsersession.js') : path.join(__dirname, '..', '13-browsersession.js'));
const JPG = Buffer.from('ffd8ffe000104a46494600010100000100010000ffd9', 'hex').toString('base64');
const EL = [{ i: 0, tag: 'input', type: 'text', text: 'Name', label: 'Name', required: true }, { i: 1, tag: 'input', type: 'checkbox', text: 'Bacon', label: 'Bacon', checked: false }, { i: 2, tag: 'select', type: '', text: 'Size', options: ['S', 'M'], value: 'S' }, { i: 3, tag: 'button', type: 'submit', text: 'Submit order' }, { i: 4, tag: 'a', type: '', text: 'Next page' }, { i: 5, tag: 'input', type: 'password', text: 'pw', name: 'password' }];
function fake() {
  const log = []; let page = 1;
  const h = (q, r) => { let b = ''; q.on('data', d => b += d); q.on('end', () => { const body = b ? JSON.parse(b) : {}; log.push({ u: q.url, body }); r.setHeader('content-type', 'application/json');
    const snap = () => ({ ok: true, url: 'https://example.com/p' + page, host: 'example.com', title: 'T', screenshot_jpeg_b64: JPG, page_text: 'Order a pizza', headings: 'Pizza', elements: page === 1 ? EL : EL.slice(0, 2) });
    if (q.url === '/session/open') return r.end(JSON.stringify({ ...snap(), session: 'S1' }));
    if (q.url === '/session/S1/act') {
      if (body.action === 'click' && body.index === 3) return r.end(JSON.stringify(body.approved ? snap() : { ok: false, blocked: 'needs_approval', error: 'final action' }));
      if (body.action === 'type' && body.index === 5) return r.end(JSON.stringify({ ok: false, blocked: 'sensitive_field', error: 'x' }));
      if (body.action === 'click' && body.index === 4) { page = 2; return r.end(JSON.stringify(snap())); }
      if (body.action === 'select' && body.index === 2 && body.text === 'XL') return r.end(JSON.stringify({ ok: false, error: "no option matching 'XL'. Options: S; M" }));
      return r.end(JSON.stringify(snap()));
    }
    r.statusCode = 404; r.end('{}'); }); };
  return { h, log };
}
const serve = h => new Promise(r => { const s = http.createServer(h); s.listen(0, '127.0.0.1', () => r(s)); });
const cfg = s => { process.env.BROWSER_URL = 'http://127.0.0.1:' + s.address().port; process.env.BROWSER_TOKEN = 'tkn'; process.env.DAX_BROWSER_SESSIONS = '1'; delete process.env.DAX_BROWSER; };
async function open(sid) { return BS.run('browser_open', { url: 'https://example.com/', official_reason: 'official site per search' }, { sid }); }
test('batch runs all actions in one call, one page list at the end', async () => {
  const f = fake(); const s = await serve(f.h); cfg(s); BS.setUser('d1', 'fill the form');
  const o = await open('d1'); assert.match(o.text, /\[x\]|\[ \]/); assert.match(o.text, /\*required/); assert.match(o.text, /\{S\|M\}/);
  const r = await BS.run('browser_do', { actions: [{ action: 'type', index: 0, text: 'Asha' }, { action: 'check', index: 1 }, { action: 'select', index: 2, text: 'M' }] }, { sid: 'd1' });
  assert.match(r.text, /1\. type #0 "Asha" -> ok/); assert.match(r.text, /3\. select #2 "M" -> ok/); assert.equal((r.text.match(/Elements \(use/g) || []).length, 1);
  assert.equal(f.log.filter(x => x.u.endsWith('/act')).length, 3); s.close();
});
test('batch stops at the final action and holds it; nothing after it runs', async () => {
  const f = fake(); const s = await serve(f.h); cfg(s); BS.setUser('d2', 'fill and submit');
  await open('d2');
  const r = await BS.run('browser_do', { actions: [{ action: 'type', index: 0, text: 'A' }, { action: 'click', index: 3 }, { action: 'type', index: 0, text: 'B' }] }, { sid: 'd2' });
  assert.match(r.text, /2\. click #3 -> HELD/); assert.doesNotMatch(r.text, /3\. type/);
  assert.equal(f.log.filter(x => x.u.endsWith('/act') && x.body.approved).length, 0);
  // the model cannot approve itself: same call again without a new user message stays held
  const r2 = await BS.run('browser_act', { action: 'click', index: 3 }, { sid: 'd2' }); assert.match(r2.text, /HELD/); assert.equal(f.log.filter(x => x.body.approved).length, 0);
  BS.setUser('d2', 'yes'); const r3 = await BS.run('browser_act', { action: 'click', index: 3 }, { sid: 'd2' }); assert.equal(f.log.filter(x => x.body.approved).length, 1); assert.doesNotMatch(r3.text, /HELD/); s.close();
});
test('batch stops when the page changed; sensitive field and failures stop it too', async () => {
  const f = fake(); const s = await serve(f.h); cfg(s); BS.setUser('d3', 'go');
  await open('d3');
  let r = await BS.run('browser_do', { actions: [{ action: 'click', index: 4 }, { action: 'type', index: 0, text: 'x' }] }, { sid: 'd3' });
  assert.match(r.text, /Page changed after step 1/); assert.equal(f.log.filter(x => x.u.endsWith('/act')).length, 1);
  await s.close(); const f2 = fake(); const s2 = await serve(f2.h); cfg(s2); await open('d4');
  r = await BS.run('browser_do', { actions: [{ action: 'type', index: 5, text: 'secret' }, { action: 'type', index: 0, text: 'x' }] }, { sid: 'd4' });
  assert.match(r.text, /1\. type #5 .* -> REFUSED/); assert.equal(f2.log.filter(x => x.u.endsWith('/act')).length, 1);
  r = await BS.run('browser_do', { actions: [{ action: 'select', index: 2, text: 'XL' }, { action: 'type', index: 0, text: 'x' }] }, { sid: 'd4' });
  assert.match(r.text, /-> FAILED.*Options: S; M/); assert.match(r.text, /Do not claim it worked/); s2.close();
});
test('goto stays on the same site; card numbers and empty batches refused', async () => {
  const f = fake(); const s = await serve(f.h); cfg(s); BS.setUser('d5', 'go'); await open('d5');
  let r = await BS.run('browser_act', { action: 'goto', url: 'https://evil.example/x' }, { sid: 'd5' }); assert.match(r.text, /same site/);
  r = await BS.run('browser_act', { action: 'goto', url: 'http://example.com/x' }, { sid: 'd5' }); assert.match(r.text, /https/);
  r = await BS.run('browser_act', { action: 'type', index: 0, text: '4111 1111 1111 1111' }, { sid: 'd5' }); assert.match(r.text, /card number/);
  r = await BS.run('browser_do', { actions: [] }, { sid: 'd5' }); assert.match(r.text, /needs an actions list/);
  r = await BS.run('browser_act', { action: 'goto', url: 'https://www.example.com/y' }, { sid: 'd5' }); assert.doesNotMatch(r.text, /same site/); s.close();
});
