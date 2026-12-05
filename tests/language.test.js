'use strict';
// Language matching (boss decision Dec 5): DAX replies in the user's language. No English-only rule, no forced Hinglish.
//   SRC=<built dir> node --test tests/language.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict');
const fs = require('fs'); const path = require('path');
const { boot, chat } = require('./helpers');
const LOCAL = { skip: (!!process.env.TEST_BASE_URL || !process.env.SRC) && 'local only (needs SRC)' };
const OKH = { TEST_OK_HOSTS: 'api.todoist.com,en.wikipedia.org' };
const sysOf = c => ((c.messages || []).find(m => m.role === 'system') || {}).content || '';

for (const mode of [null, '1']) {
  test('system prompt carries the language-matching rule, AGENT_V2=' + mode, LOCAL, async () => {
    const S = await boot({ env: { ...OKH, AGENT_V2: mode } }); try {
      for (const msg of ['hello there', 'mera kal ka plan kya hai', '\u0928\u092e\u0938\u094d\u0924\u0947, \u0906\u091c \u0915\u093e \u092e\u094c\u0938\u092e \u0915\u0948\u0938\u093e \u0939\u0948']) {
        S.calls.length = 0;
        await chat(S.base, { model: 'groq:openai/gpt-oss-120b', messages: [{ role: 'user', content: msg }] }).catch(() => null);
        const withSys = S.calls.map(sysOf).filter(s => /helpful assistant made by Asterion/.test(s));
        assert.ok(withSys.length > 0, 'a DAX system prompt reached the model for: ' + msg);
        for (const s of withSys) {
          assert.ok(/LANGUAGE RULE/.test(s), 'language rule present');
          assert.ok(/Devanagari Hindi gets Devanagari/.test(s) && /English gets English/.test(s) && /Roman Hinglish gets Roman Hinglish/.test(s));
          assert.ok(!/English-only|only reply in English|always reply in English/i.test(s), 'no forced English');
          assert.ok(!/always (reply|answer|respond) in Hinglish/i.test(s), 'no forced Hinglish');
        }
      }
    } finally { await S.stop(); }
  });
}

test('connector write strings no longer force Hinglish or use Hinglish success words', { skip: !process.env.SRC && 'needs SRC' }, () => {
  const src = fs.readFileSync(path.join(process.env.SRC, 'connectors.js'), 'utf8') + fs.readFileSync(path.join(process.env.SRC, 'server.js'), 'utf8');
  assert.ok(!/in (short )?Hinglish|\(Hinglish\)|Hinglish (line|sentence)/.test(src), 'no instruction forces a Hinglish reply');
  assert.ok(!/ bana:| bana \(|ho gayi:|kar diya'/.test(src), 'no Hinglish success strings');
});
