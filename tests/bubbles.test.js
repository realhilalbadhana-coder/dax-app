'use strict';
// Short replies: system prompt carries the length + bubble rules; "[[msg]]" in a v2 answer becomes {bubble:true} frames, history stays plain.
//   SRC=<built dir> node --test tests/bubbles.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict'); const crypto = require('crypto');
const { boot } = require('./helpers');
const LOCAL = { skip: (!!process.env.TEST_BASE_URL || !process.env.SRC) && 'local only (needs SRC)' };
const ask = async (S, text) => { const sid = crypto.randomBytes(32).toString('hex'); const r = await fetch(S.base + '/api/chat', { method: 'POST', headers: { 'content-type': 'application/json', cookie: 'pvsid=' + sid }, body: JSON.stringify({ model: 'groq:openai/gpt-oss-120b', messages: [{ role: 'user', content: text }] }) }); const raw = await r.text(); const frames = raw.split('\n').filter(l => l.startsWith('data:') && !l.includes('[DONE]')).map(l => { try { return JSON.parse(l.slice(5)) } catch { return {} } }); return { raw, frames }; };
test('v2: [[msg]] becomes bubble frames, text has no marker', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: '1' } }); try {
    const r = await ask(S, 'hi @@say=First point. [[msg]] Second point. [[msg]] Third.');
    assert.equal(r.frames.filter(f => f.bubble === true).length, 2);
    const txt = r.frames.map(f => f.choices && f.choices[0].delta.content || '').join(''); assert.ok(!txt.includes('[[msg]]')); assert.match(txt, /First point\.\n\nSecond point\.\n\nThird\./);
    const sys = S.calls.map(c => (c.messages || []).filter(m => m.role === 'system').map(m => m.content).join('\n')).join('\n'); assert.match(sys, /REPLY LENGTH RULE/); assert.match(sys, /BUBBLE RULE/);
    const p = await ask(S, 'hi @@say=Just one answer.'); assert.equal(p.frames.filter(f => f.bubble).length, 0);
  } finally { await S.stop(); }
});
