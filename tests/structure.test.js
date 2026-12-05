'use strict';
// Structure matching (Dec 5): when the user asks for a specific output shape (N steps, a list, a table),
// the answer must match it. Added after a prod chat where "5-step study plan, then explain each step"
// got a 4-week table instead. The rule lives in the shared base of both system prompts (legacy server.js
// and agentkit v2), so this asserts it in both modes.
//   SRC=<built dir> node --test tests/structure.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict');
const { boot, chat } = require('./helpers');
const LOCAL = { skip: (!!process.env.TEST_BASE_URL || !process.env.SRC) && 'local only (needs SRC)' };
const OKH = { TEST_OK_HOSTS: 'api.todoist.com,en.wikipedia.org' };
const sysOf = c => ((c.messages || []).find(m => m.role === 'system') || {}).content || '';

for (const mode of [null, '1']) {
  test('system prompt carries the structure-matching rule, AGENT_V2=' + mode, LOCAL, async () => {
    const S = await boot({ env: { ...OKH, AGENT_V2: mode } }); try {
      await chat(S.base, { model: 'groq:openai/gpt-oss-120b', messages: [{ role: 'user', content: 'give me a 5 step study plan, then explain each step' }] }).catch(() => null);
      const withSys = S.calls.map(sysOf).filter(s => /helpful assistant made by Asterion/.test(s));
      assert.ok(withSys.length > 0, 'a DAX system prompt reached the model');
      for (const s of withSys) {
        assert.ok(/STRUCTURE RULE/.test(s), 'structure rule present');
        assert.ok(/exactly that many, numbered/.test(s), 'exact-count wording present');
        assert.ok(/Never change the count or swap the format/.test(s), 'no-swap wording present');
      }
    } finally { await S.stop(); }
  });
}
