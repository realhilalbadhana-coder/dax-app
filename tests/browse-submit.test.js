'use strict';
process.env.LIGHTFETCH_TEST = '1'; // loopback server allowed for this suite only
process.env.LIGHT_SUBMIT_HOSTS = '127.0.0.1'; // reviewed lookup hosts for this suite
// browse_submit: guarded form submit over plain HTTP, behind LIGHTFETCH. SRC=<built dir> node --test tests/browse-submit.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict'); const http = require('http'); const path = require('path');
const AK = require(process.env.SRC ? path.join(process.env.SRC, 'agentkit.js') : path.join(__dirname, '..', '11-agentkit.js'))._browse;
const serve = h => new Promise(r => { const s = http.createServer(h); s.listen(0, '127.0.0.1', () => r(s)); });

test('a credential or payment field is refused before anything is sent', async () => {
  process.env.LIGHTFETCH = '1';
  let hit = 0; const s = await serve((q, r) => { hit++; r.end('x'); });
  const u = 'http://127.0.0.1:' + s.address().port + '/login';
  const fs = [{ password: 'x' }, { pin: '1234' }, { cardno: '4111' }, { cvv: '123' }, { upi: 'a@b' }, { account_number: '1' }];
  for (let i = 0; i < fs.length; i++) {
    AK.noteRead('t1-' + i, u);
    const r = await AK.submitPage('t1-' + i, u, fs[i]);
    assert.equal(r.ok, false, JSON.stringify(fs[i]));
    assert.match(r.msg, /credential/i, 'sid ' + i + ' msg ' + r.msg);
  }
  assert.equal(hit, 0, 'nothing may be sent for a credential form');
  s.close(); delete process.env.LIGHTFETCH;
});

test('a submit needs a read of that host first in this turn', async () => {
  process.env.LIGHTFETCH = '1';
  let hit = 0; const s = await serve((q, r) => { hit++; r.end('ok'); });
  const u = 'http://127.0.0.1:' + s.address().port + '/blind';
  const r = await AK.submitPage('t2', u, { name: 'Asha' });
  assert.equal(r.ok, false); assert.match(r.msg, /Read that page/); assert.equal(hit, 0);
  s.close(); delete process.env.LIGHTFETCH;
});

test('after a read it submits once and returns the result text', async () => {
  process.env.LIGHTFETCH = '1';
  let n = 0; const s = await serve((q, r) => { n++; let b = ''; q.on('data', d => b += d); q.on('end', () => { r.setHeader('content-type', 'text/html'); r.end('<html><title>Result</title><body><p>' + 'Row one ' + 'text '.repeat(60) + '</p></body></html>'); }); });
  const u = 'http://127.0.0.1:' + s.address().port + '/Name-Results.aspx';
  AK.noteRead('t3', u);
  const r = await AK.submitPage('t3', u, { name: 'Hilal Ahmad Badana' });
  assert.equal(r.ok, true, r.msg || '');
  assert.equal(n, 1); assert.match(r.text, /Row one/); assert.equal(typeof r.ms, 'number');
  const again = await AK.submitPage('t3', u, { name: 'Hilal Ahmad Badana' });
  assert.equal(again.ok, false); assert.match(again.msg, /Already submitted/); assert.equal(n, 1, 'no retry');
  s.close(); delete process.env.LIGHTFETCH;
});

test('a failed submit falls back to the browser and never retries', async () => {
  process.env.LIGHTFETCH = '1';
  let n = 0; const s = await serve((q, r) => { n++; r.statusCode = 500; r.end('boom'); });
  const u = 'http://127.0.0.1:' + s.address().port + '/broken';
  AK.noteRead('t4', u);
  const r = await AK.submitPage('t4', u, { q: 'x' });
  assert.equal(r.ok, false); assert.match(r.msg, /did not complete/); assert.match(r.msg, /do not resubmit/i); assert.equal(n, 1);
  s.close(); delete process.env.LIGHTFETCH;
});

test('the tool and its guard are off unless LIGHTFETCH=1', async () => {
  delete process.env.LIGHTFETCH;
  const r = await AK.submitPage('t5', 'https://example.com/x', { a: 'b' });
  assert.equal(r.ok, false); assert.match(r.msg, /switched off/);
});

test('a host that is not on the reviewed lookup list cannot receive a submit', async () => {
  process.env.LIGHTFETCH = '1';
  let hit = 0; const s = await serve((q, r) => { hit++; r.end('x'); });
  const u = 'http://127.0.0.1:' + s.address().port + '/pay';
  AK.noteRead('t6', u);
  process.env.LIGHT_SUBMIT_HOSTS = 'indiaresults.com';
  const r = await AK.submitPage('t6', u, { amount: '10' });
  assert.equal(r.ok, false); assert.match(r.msg, /off for/); assert.equal(hit, 0);
  process.env.LIGHT_SUBMIT_HOSTS = '127.0.0.1';
  s.close(); delete process.env.LIGHTFETCH;
});

test('an ambiguous failure says do not submit again anywhere', async () => {
  process.env.LIGHTFETCH = '1';
  const u = 'http://127.0.0.1:1/Dead-Results.aspx'; // nothing listens: the send cannot be confirmed
  AK.noteRead('t7', u);
  const r = await AK.submitPage('t7', u, { name: 'Hilal' });
  assert.equal(r.ok, false);
  assert.match(r.msg, /may or may not have reached/i);
  assert.match(r.msg, /do NOT submit again anywhere/i);
  assert.doesNotMatch(r.msg, /ask for the browser path/);
  delete process.env.LIGHTFETCH;
});
