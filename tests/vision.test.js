const test = require('node:test'); const assert = require('node:assert');
const path = require('path'); const SRC = process.env.SRC || path.join(__dirname, '..');
process.env.GROQ_API_KEY = 'x';
const V = require(path.join(SRC, 'vision.js'));
const mk = (txt, status = 200) => async () => ({ status, ok: status < 300, json: async () => ({ choices: [{ message: { content: txt } }] }) });
test('reads captcha chars', async () => { const r = await V.readCaptcha('AAAA', mk('CAPTCHA: a7Kx9')); assert.equal(r.chars, 'a7Kx9'); });
test('unsure and puzzle hand off', async () => { assert.equal((await V.readCaptcha('AAAA', mk('CAPTCHA: UNSURE'))).chars, null); assert.equal((await V.readCaptcha('AAAA', mk('CAPTCHA: NONE'))).chars, null); assert.equal((await V.readCaptcha('AAAA', mk('CAPTCHA: select all buses and cars'))).chars, null); });
test('rate limit is reported not invented', async () => { const r = await V.readCaptcha('AAAA', mk('', 429)); assert.equal(r.ok, false); assert.match(r.msg, /rate/); });
test('no image', async () => { assert.equal((await V.ask('', 'q', mk('x'))).ok, false); });
