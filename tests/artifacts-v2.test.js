'use strict';
// Phase 8 part 1: artifact prompt in v2 (gated by artifacts:true), extraction from completed replies,
// version history, read API, isolation, malformed tags ignored.
//   SRC=<built dir> node --test tests/artifacts-v2.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict');
const crypto = require('crypto');
const { boot } = require('./helpers');
const LOCAL = { skip: (!!process.env.TEST_BASE_URL || !process.env.SRC) && 'local only (needs SRC)' };
const sid = () => crypto.randomBytes(32).toString('hex');
const sleep = ms => new Promise(r => setTimeout(r, ms));

class Browser {
  constructor(s) { this.jar = new Map([['pvsid', s]]); }
  hdr() { return { 'content-type': 'application/json', cookie: [...this.jar].map(([k, v]) => k + '=' + v).join('; ') }; }
  eat(r) { for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'); const i = kv.indexOf('='); this.jar.set(kv.slice(0, i), kv.slice(i + 1)); } return r; }
  async chat(S, text, chatId, artifacts) { const body = { model: 'groq:openai/gpt-oss-120b', messages: [{ role: 'user', content: text }] }; if (chatId) body.chatId = chatId; if (artifacts) body.artifacts = true; const r = this.eat(await fetch(S.base + '/api/chat', { method: 'POST', headers: this.hdr(), body: JSON.stringify(body) })); return { status: r.status, text: await r.text() }; }
  async art(S, q) { const r = this.eat(await fetch(S.base + '/api/artifacts?' + q, { headers: this.hdr() })); return { status: r.status, j: await r.json().catch(() => ({})) }; }
}
const lastSys = S => { const c = S.calls[S.calls.length - 1]; return (c.messages || []).filter(m => m.role === 'system').map(m => m.content).join('\n') };
async function until(fn, ms = 4000) { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) return null; await sleep(100); } }

test('v2: artifact protocol reaches the model only when the app asks for it', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    await B.chat(S, 'plain @@say=ok', 'chatp1');
    assert.ok(!/ARTIFACTS\./.test(lastSys(S)), 'no artifact prompt without the flag');
    await B.chat(S, 'with art @@say=ok', 'chatp1', true);
    assert.match(lastSys(S), /ARTIFACTS\./);
    assert.match(lastSys(S), /dax-artifact/);
  } finally { await S.stop(); }
});
test('extraction: a completed reply with a tag is stored and listed', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    await B.chat(S, 'make it @@say=Here you go. <dax-artifact id="demo-page" type="html" title="Demo page" version="1"><p>hello artifact</p></dax-artifact>', 'chata1', true);
    const got = await until(async () => { const r = await B.art(S, 'chatId=chata1'); return r.j.items && r.j.items.length ? r : null; });
    assert.ok(got, 'artifact stored');
    assert.equal(got.status, 200);
    const it = got.j.items[0];
    assert.equal(it.id, 'demo-page');
    assert.equal(it.type, 'html');
    assert.equal(it.title, 'Demo page');
    assert.equal(it.latest, 1);
    assert.deepEqual(it.versions, [1]);
    assert.equal(it.content, '<p>hello artifact</p>');
  } finally { await S.stop(); }
});
test('versions: a higher version becomes latest, old versions stay fetchable, stale repeats ignored', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    await B.chat(S, 'v1 @@say=<dax-artifact id="doc" type="markdown" title="Doc" version="1">first body</dax-artifact>', 'chatb1', true);
    await until(async () => { const r = await B.art(S, 'chatId=chatb1'); return r.j.items && r.j.items.length ? r : null; });
    await B.chat(S, 'v2 @@say=<dax-artifact id="doc" type="markdown" title="Doc" version="2">second body</dax-artifact>', 'chatb1', true);
    await until(async () => { const r = await B.art(S, 'chatId=chatb1&id=doc'); return r.j.latest === 2 ? r : null; });
    let r = await B.art(S, 'chatId=chatb1&id=doc');
    assert.equal(r.j.latest, 2);
    assert.deepEqual(r.j.versions, [1, 2]);
    assert.equal(r.j.content, 'second body');
    r = await B.art(S, 'chatId=chatb1&id=doc&v=1');
    assert.equal(r.j.version, 1);
    assert.equal(r.j.content, 'first body', 'old version still fetchable');
    await B.chat(S, 'v1again @@say=<dax-artifact id="doc" type="markdown" title="Doc" version="1">first body again</dax-artifact>', 'chatb1', true);
    await sleep(400);
    r = await B.art(S, 'chatId=chatb1&id=doc');
    assert.equal(r.j.latest, 2, 'stale repeat did not roll back');
    r = await B.art(S, 'chatId=chatb1&id=doc&v=9');
    assert.equal(r.status, 404, 'unknown version 404');
  } finally { await S.stop(); }
});
test('malformed tags are ignored', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    await B.chat(S, 'bad @@say=<dax-artifact id="x1" type="exe" version="1">no</dax-artifact> and <dax-artifact id="Bad Id" type="code" version="1">no</dax-artifact> and <dax-artifact id="open" type="code" version="1">unclosed', 'chatc1', true);
    await sleep(500);
    const r = await B.art(S, 'chatId=chatc1');
    assert.equal(r.status, 200);
    assert.deepEqual(r.j.items, [], 'nothing stored from bad type, bad id or unclosed tag');
  } finally { await S.stop(); }
});
test('isolation and validation: other users see nothing, chatId required', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    await B.chat(S, 'mine @@say=<dax-artifact id="secret-plan" type="code" language="python" title="Plan" version="1">print(1)</dax-artifact>', 'chatd1', true);
    await until(async () => { const r = await B.art(S, 'chatId=chatd1'); return r.j.items && r.j.items.length ? r : null; });
    const one = await B.art(S, 'chatId=chatd1&id=secret-plan');
    assert.equal(one.j.language, 'python');
    const stranger = new Browser(sid());
    const r = await stranger.art(S, 'chatId=chatd1');
    assert.deepEqual(r.j.items, [], 'other user gets an empty list');
    const r2 = await stranger.art(S, 'chatId=chatd1&id=secret-plan');
    assert.equal(r2.status, 404);
    const r3 = await B.art(S, '');
    assert.equal(r3.status, 400);
  } finally { await S.stop(); }
});
