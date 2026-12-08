'use strict';
// Free image vision via Groq (qwen/qwen3.8-27b, multimodal, existing GROQ_API_KEY). llama-4-scout was shut down by Groq on 2026-07-17 (console.groq.com/docs/deprecations). Reads screenshots and simple visible-text captchas only.
const MODEL = process.env.VISION_MODEL || 'qwen/qwen3.8-27b';
let last = 0;
function on() { return !!process.env.GROQ_API_KEY && process.env.DAX_VISION !== '0'; }
async function ask(b64, prompt, F) {
  if (!on()) return { ok: false, msg: 'vision off' };
  if (!b64 || String(b64).length > 5.2e6) return { ok: false, msg: 'no image or image too large' };
  const wait = 2100 - (Date.now() - last); if (wait > 0) await new Promise(r => setTimeout(r, wait)); last = Date.now();
  let r; try { r = await (F || fetch)('https://api.groq.com/openai/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + process.env.GROQ_API_KEY }, signal: AbortSignal.timeout(30000), body: JSON.stringify({ model: MODEL, temperature: 0, max_tokens: 300, messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + b64 } }] }] }) }); } catch { return { ok: false, msg: 'vision unreachable' }; }
  if (r.status === 429) return { ok: false, msg: 'vision rate-limited' };
  if (!r.ok) return { ok: false, msg: 'vision HTTP ' + r.status };
  let j; try { j = await r.json(); } catch { return { ok: false, msg: 'vision unreadable' }; }
  const t = String(j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content || '').trim();
  return t ? { ok: true, text: t.slice(0, 1200) } : { ok: false, msg: 'vision empty' };
}
const CAP = 'This is a screenshot of a web page that has a simple text captcha (distorted letters or digits in an image). Read ONLY the captcha characters. Reply with exactly: CAPTCHA: <characters> or CAPTCHA: UNSURE if you cannot read them clearly, or CAPTCHA: NONE if the captcha is a puzzle, picture grid, checkbox or slider.';
async function readCaptcha(b64, F) {
  const a = await ask(b64, CAP, F); if (!a.ok) return a;
  const m = /CAPTCHA:\s*([^\n]+)/i.exec(a.text); const v = m ? m[1].trim().replace(/^["'`]+|["'`.]+$/g, '') : '';
  if (!v || /^(unsure|none)$/i.test(v) || v.length > 12 || /\s/.test(v)) return { ok: true, chars: null, text: a.text };
  return { ok: true, chars: v, text: a.text };
}
async function describe(b64, q, F) { return ask(b64, 'Describe what this web page screenshot shows in at most 6 short lines, and answer this question if given: ' + String(q || 'what is on the page?').slice(0, 200) + '. Only report what is visible; say if unsure.', F); }
module.exports = { on, ask, readCaptcha, describe };
