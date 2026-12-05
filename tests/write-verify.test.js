'use strict';
// Phase 3 (Connector Intelligence), part 2: post-write result verification (boss rule 12).
// After a write handler succeeds, it re-reads the created object where the provider API allows it and
// appends "Verified: <fact>"; a failed or empty re-read is reported honestly and never breaks the write result.
//   SRC=<built dir> node --test tests/write-verify.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict');
const crypto = require('crypto'); const path = require('path'); const fs = require('fs');
const { boot } = require('./helpers');
const LOCAL = { skip: (!!process.env.TEST_BASE_URL || !process.env.SRC) && 'local only (needs SRC)' };
const sid = () => crypto.randomBytes(32).toString('hex');
const actionFrames = f => f.frames.filter(x => x.action);

class Browser {
  constructor(s) { this.sid = s; this.jar = new Map(); this.jar.set('pvsid', s); }
  hdr() { return { 'content-type': 'application/json', cookie: [...this.jar].map(([k, v]) => k + '=' + v).join('; ') }; }
  eat(r) { for (const c of r.headers.getSetCookie()) { const [kv, ...attrs] = c.split(';'); const i = kv.indexOf('='); const k = kv.slice(0, i), v = kv.slice(i + 1); if (v === '' || attrs.some(a => /max-age=0/i.test(a))) this.jar.delete(k); else this.jar.set(k, v); } return r; }
  async post(S, p, o) { const r = this.eat(await fetch(S.base + p, { method: 'POST', headers: this.hdr(), body: JSON.stringify(o || {}) })); return { status: r.status, j: await r.json().catch(() => ({})) }; }
  chat(S, text) { const r0 = fetch(S.base + '/api/chat', { method: 'POST', headers: this.hdr(), body: JSON.stringify({ model: 'groq:openai/gpt-oss-120b', messages: [{ role: 'user', content: text }] }) }); return r0.then(async r => { this.eat(r); const t = await r.text(); const frames = []; let txt = ''; for (const line of t.split('\n')) { if (!line.startsWith('data:')) continue; const d = line.slice(5).trim(); if (d === '[DONE]') continue; try { const j = JSON.parse(d); frames.push(j); const c = j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content; if (c) txt += c; } catch {} } return { status: r.status, text: txt, frames, raw: t }; }); }
  connect(S, service, token) { return this.post(S, '/api/conn/token', { service, token }); }
}

test('unit vfy: success, empty and throwing re-reads are all reported, never thrown', LOCAL, async () => {
  process.env.TOKEN_KEY = 'test-only-key-0123456789'; process.env.DATA_DIR = fs.mkdtempSync(path.join(require('os').tmpdir(), 'p3v-'));
  const CN = require(path.join(process.env.SRC, 'connectors.js'));
  const vfy = CN.internal.vfy;
  assert.ok(typeof vfy === 'function', 'vfy exported for tests');
  assert.equal(await vfy(async () => 're-read confirms task "x"'), ' Verified: re-read confirms task "x".');
  assert.equal(await vfy(async () => null), ' (verification re-read returned nothing)');
  const failed = await vfy(async () => { throw new Error('404'); });
  assert.ok(/verification re-read failed: 404/.test(failed), failed);
});

test('e2e: a confirmed todoist write is re-read; the result carries the verified fact; exactly one write + one re-read ran', LOCAL, async () => {
  const S = await boot({ env: { TEST_OK_HOSTS: 'api.todoist.com', AGENT_V2: '1', TEST_MOCK_API_TODOIST_COM: '{"id":"42","content":"Buy milk","url":"https://todoist.com/task/42"}' } }); try {
    const B = new Browser(sid());
    await B.connect(S, 'todoist', crypto.randomBytes(20).toString('hex'));
    const hitsAfterConnect = S.blocked().filter(l => l === 'OK:api.todoist.com').length;
    const r = await B.chat(S, 'add a task @@step0=[{"name":"todoist_add_task","args":{"content":"Buy milk"}}]');
    assert.equal(r.status, 200);
    assert.equal(actionFrames(r).length, 1, 'exactly one Confirm card');
    assert.equal(S.blocked().filter(l => l === 'OK:api.todoist.com').length, hitsAfterConnect, 'no provider call before Confirm (preview stopped at the mutation, re-read not run)');
    const ok = await B.post(S, '/api/akit/confirm', { id: actionFrames(r)[0].action.id });
    assert.equal(ok.status, 200); assert.equal(ok.j.ok, true);
    assert.ok(/Todoist task added/.test(ok.j.text), ok.j.text);
    assert.ok(/Verified: re-read confirms task "Buy milk"/.test(ok.j.text), 'verified fact from the re-read: ' + ok.j.text);
    assert.equal(ok.j.url, 'https://todoist.com/task/42', 'link extraction unaffected by the appended verification');
    assert.equal(S.blocked().filter(l => l === 'OK:api.todoist.com').length, hitsAfterConnect + 2, 'exactly the write POST + the verification GET ran, no more');
  } finally { await S.stop(); }
});
