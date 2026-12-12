'use strict';
// dax-browser: headless Chromium service the DAX backend calls for browser sessions.
// Contract (used by 13-browsersession.js and 11-agentkit.js in the main repo):
//   POST /session/open   {url}                       -> {ok, session, host, url, title, headings, page_text, elements[], screenshot_jpeg_b64, captcha_suspected, modal, note}
//   POST /session/<id>/act {action, index?, text?, direction?, key?, ms?, url?, approved?, file_b64?, filename?}
//        v6 actions on top of the rest: upload (file_b64 into input[type=file]), tab (switch/close), waitfor (selector)
//                                                    -> {ok, host, url, title, headings, page_text, elements?, screenshot_jpeg_b64?, blocked? ('needs_approval'|'sensitive_field'), error?, note?}
//   GET  /session/<id>/read                          -> {ok, url, title, text, screenshot_jpeg_b64}
//   GET  /session/<id>/download?index=N              -> {ok, name, size, b64}  (files a click downloaded, <= 12 MB)
//   GET  /session/<id>/shot?full=1                   -> {ok, url, screenshot_jpeg_b64}  (full=1: whole page)
//   GET  /session/<id>/pdf                           -> {ok, size, b64}        (page as A4 PDF)
//   DELETE /session/<id>                             -> {ok}
//   GET  /fetch?url=                                 -> {ok, url, title, text}   (read-only, for browse_page)
//   GET  /health                                     -> {ok}
// Auth: header `authorization: Bearer <BROWSER_TOKEN>`. Sessions idle out after 5 min (404).
// Safety (mirrors the gates the backend already applies; this service re-applies them):
//   https only, no punycode hosts, sensitive fields never typed, //   captcha detected but never solved, SSRF-safe URL checks on /fetch.
const http = require('http');
const fs = require('fs');
const crypto = require('crypto');
const { URL } = require('url');
let puppeteer;
try { puppeteer = require('puppeteer-core'); } catch (e) { console.error('puppeteer-core missing', e.message); process.exit(1); }

const PORT = +(process.env.PORT || 8080);
const IDLE_TTL = 5 * 60 * 1000;
const MAX_SESSIONS = +(process.env.BROWSER_MAX_SESSIONS || 3);
const MAX_FETCHES = +(process.env.BROWSER_MAX_FETCHES || 2);
const SENS = /pass(word|code|wd)|otp|one[-_ ]?time|verification|card|cvv|cvc|csc|cc-|expir|\bpin\b|ssn|social security|security code/i;
const SUBM = /submit|pay\b|payment|buy|order|purchase|send|delete|remove|confirm|place|sign ?up|register|checkout|donate|subscribe|apply|book|transfer|post|publish|cancel|save|update|continue to pay|log ?in|sign ?in/i;
const SESSIONS = new Map(); // id -> state
let FETCHING = 0;
let browser = null;

function tok() { return String(process.env.BROWSER_TOKEN || ''); }
function authed(req) {
  const t = tok(); if (!t) return false;
  const h = String(req.headers.authorization || '');
  const a = Buffer.from(h), b = Buffer.from('Bearer ' + t);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function chromePath() { return process.env.CHROME_PATH || '/usr/local/bin/chrome'; }
async function getBrowser() {
  if (browser && (browser.connected === true || (typeof browser.connected === 'function' && browser.connected()))) return browser;
  browser = await puppeteer.launch({
    executablePath: chromePath(),
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu',
      '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-features=Translate,site-per-process'],
    defaultViewport: { width: 1280, height: 900 },
    protocolTimeout: 90000,
  });
  browser.on('disconnected', () => { browser = null; });
  return browser;
}
function hostOf(u) { try { return new URL(u).hostname.toLowerCase(); } catch { return ''; } }
function regHost(h) { return String(h).split('.').slice(-2).join('.'); }
function isPuny(h) { return h.split('.').some(p => p.startsWith('xn--')); }
function isPrivate(h) {
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || h === 'metadata.google.internal') return true;
  if (/^\[/.test(h) || h === '::1') return true;
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const [a, b] = [+m[1], +m[2]];
  return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127);
}
function sessionUrlOk(u) {
  let x; try { x = new URL(String(u || '')); } catch { return { msg: 'not a valid URL' }; }
  if (x.protocol !== 'https:') return { msg: 'only https is allowed' };
  const h = x.hostname.toLowerCase();
  if (!h.includes('.') || isPuny(h) || isPrivate(h)) return { msg: 'host not allowed' };
  if (x.username || x.password) return { msg: 'credentials in URL not allowed' };
  return { url: x.toString(), host: h };
}
function fetchUrlOk(u) {
  let x; try { x = new URL(String(u || '')); } catch { return null; }
  if (!/^https?:$/.test(x.protocol) || x.username || x.password || (x.port && !/^(80|443)$/.test(x.port))) return null;
  const h = x.hostname.toLowerCase();
  if (!h.includes('.') || isPuny(h) || isPrivate(h) || /^\[/.test(h)) return null;
  return x.href;
}

const EXTRACT = () => {
  const lab = el => { try { const l = el.labels && el.labels[0]; return (l ? l.innerText : (el.getAttribute('aria-label') || '')).replace(/\s+/g, ' ').trim().slice(0, 60) || undefined; } catch { return undefined; } };
  const path = el => { const parts = []; let e = el; for (let k = 0; e && e.nodeType === 1 && k < 6; k++, e = e.parentElement) { let s = e.tagName.toLowerCase(); if (e.id) { parts.unshift('#' + CSS.escape(e.id)); break; } const p = e.parentElement ? Array.prototype.indexOf.call(e.parentElement.children, e) : 0; s += ':nth-child(' + (p + 1) + ')'; parts.unshift(s); } return parts.join('>'); };
  const out = [];
  const nodes = document.querySelectorAll('a[href], button, input, select, textarea, [role="button"], [role="tab"], [role="checkbox"], [role="radio"], summary, [contenteditable="true"], iframe');
  for (const el of nodes) {
    let r, st; try { r = el.getBoundingClientRect(); st = getComputedStyle(el); } catch { continue; }
    if (st.visibility === 'hidden' || st.display === 'none' || +st.opacity === 0 || r.width < 2 || r.height < 2) continue;
    const tag = el.tagName.toLowerCase();
    if (tag === 'iframe') {
      const src = el.src || ''; if (/recaptcha|hcaptcha|turnstile|captcha|challenge/i.test(src + ' ' + (el.title || ''))) out.push({ i: -1, tag: 'iframe-captcha', ph: src.slice(0, 80) });
      continue;
    }
    const type = (el.getAttribute('type') || '').toLowerCase();
    const aria = el.getAttribute('aria-label') || ''; const title = el.getAttribute('title') || '';
    let text = ''; try { text = (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 70); } catch {}
    if (!text && (tag === 'input' && /submit|button|reset/i.test(type || 'text'))) text = el.value || '';
    if (!text) text = (aria || title).slice(0, 70) || '';
    const e = { i: out.length, tag, type: type || undefined, text: text || undefined, label: lab(el) };
    if (el.name) e.name = String(el.name).slice(0, 30);
    if (el.id && el.id !== el.name) e.id = String(el.id).slice(0, 30);
    if (tag === 'input' && /text|search|email|tel|url|number|date|password/i.test(type || 'text')) e.ph = (el.placeholder || '').slice(0, 30) || undefined;
    if (el.value !== undefined && el.value !== '' && !/submit|button|reset/.test(type || '')) e.value = String(el.value).slice(0, 30);
    if (el.checked !== undefined) e.checked = !!el.checked;
    if (el.required || el.getAttribute('aria-required') === 'true') e.required = true;
    if (el.disabled) e.disabled = true;
    const ex = el.getAttribute('aria-expanded'); if (ex === 'true' || ex === 'false') e.expanded = ex === 'true';
    const role = el.getAttribute('role'); if (role && !/^(button|link|radio|checkbox|tab|textbox|searchbox|combobox)$/.test(role)) e.role = role;
    e.inView = !(r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth);
    e._sel = path(el);
    out.push(e);
  }
  return out.slice(0, 140);
};
function cleanEls(els) { return (els || []).map(e => { const o = {}; for (const k of ['i', 'tag', 'type', 'text', 'label', 'ph', 'value', 'options', 'checked', 'required', 'disabled', 'expanded', 'inView', 'role', 'name', 'id']) if (e[k] !== undefined) o[k] = e[k]; return o; }); }
const EXTRACT_OPTS = () => { const sels = document.querySelectorAll('select'); const m = {}; sels.forEach(s => { m['#' + (s.id || '')] = undefined; }); return m; };

const IN_PAGE = {
  cookie: () => {
    const cands = Array.from(document.querySelectorAll('button, a[role="button"], input[type="submit"], input[type="button"], [role="button"]')).filter(el => {
      const t = ((el.innerText || '') + ' ' + (el.getAttribute('aria-label') || '')).toLowerCase().replace(/\s+/g, ' ').trim();
      return el.getBoundingClientRect().height > 0 && /(^|[^a-z])(accept( all)?|agree( and( continue))?(| close)?|allow( all)?|got it|i understand|that(')?s okay|consent|sounds good)([^a-z]|$)/.test(t);
    });
    let pick = null;
    for (const c of cands) { let p = c; for (let k = 0; p && k < 6; k++, p = p.parentElement) { const idc = ((p.id || '') + ' ' + (typeof p.className === 'string' ? p.className : '')).toLowerCase(); if (/cookie|consent|gdpr|onetrust|cmp|banner/.test(idc)) { pick = c; break; } } if (pick) break; }
    if (!pick) pick = cands.find(c => /accept( all)?/i.test((c.innerText || '') + (c.getAttribute('aria-label') || ''))) || cands[0] || null;
    if (pick) { try { pick.click(); return true; } catch { return false; } }
    return false;
  },
  captcha: () => {
    const f = Array.from(document.querySelectorAll('iframe')).some(f => /recaptcha|hcaptcha|turnstile|captcha|challenge/i.test((f.src || '') + ' ' + (f.title || '')));
    const e = Array.from(document.querySelectorAll('[class*="captcha"],[id*="captcha"],[name*="captcha"],img[src*="captcha"]')).length > 0;
    return f || e;
  },
  text: () => { const b = document.body; if (!b) return '';
    // icon fonts (Material Icons and friends) put their ligature names in innerText, e.g. "radio_button_unchecked";
    // drop those tokens so the model never mistakes an icon for a label.
    const LIG = /\b(radio_button_unchecked|radio_button_checked|check_box_outline_blank|check_box|indeterminate_check_box|expand_more|expand_less|keyboard_arrow_up|keyboard_arrow_down|keyboard_arrow_left|keyboard_arrow_right|arrow_upward|arrow_downward|arrow_back|arrow_forward|more_horiz|more_vert|star_border|favorite_border|account_circle|shopping_cart|location_on|thumb_up|thumb_down|close|search|menu|star|favorite|notifications|settings|person|home|delete|edit|share|play_arrow|visibility|refresh|add|remove|check|done|language|help_outline|info_outline|warning|error_outline)\b/g;
    return (b.innerText || '').replace(LIG, ' ').replace(/\s+/g, ' ').trim().slice(0, 5000); },
  headings: () => Array.from(document.querySelectorAll('h1,h2,h3')).slice(0, 8).map(h => (h.innerText || '').replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 8).join(' | ').slice(0, 200),
  title: () => document.title || '',
};

async function snapshot(state, note) {
  const page = state.page;
  const els = await page.evaluate(EXTRACT).catch(() => []);
  state.lastEls = els;
  state.locators = els.map(e => e._sel || null);
  const j = {
    ok: true, host: hostOf(page.url()), url: page.url(),
    title: await page.evaluate(IN_PAGE.title).catch(() => ''),
    headings: await page.evaluate(IN_PAGE.headings).catch(() => ''),
    page_text: await page.evaluate(IN_PAGE.text).catch(() => ''),
    elements: cleanEls(els),
    captcha_suspected: await page.evaluate(IN_PAGE.captcha).catch(() => false),
    modal: !!state.dialog,
    downloads: (state.downloads || []).slice(-5).map((d, k) => ({ idx: state.downloads.length - Math.min(5, state.downloads.length) + k, name: d.name, size: d.size })),
  };
  if (note) j.note = note;
  return j;
}
async function shot(state) {
  try { const b = await state.page.screenshot({ type: 'jpeg', quality: 55, encoding: 'base64' }); if (b && b.length < 3e6) return b; } catch {}
  return null;
}
async function fullState(state, note) {
  const j = await snapshot(state, note); j.screenshot_jpeg_b64 = await shot(state);
  if (state.dialog) { j.modal = true; j.elements = [{ i: 0, tag: 'button', role: 'button', text: 'OK (accept dialog)' }, { i: 1, tag: 'button', role: 'button', text: 'Cancel (dismiss dialog)' }]; j.note = (j.note ? j.note + ' ' : '') + 'A browser dialog is open: ' + String(state.dialog.message || '').slice(0, 120); }
  return j;
}

async function openSession(url) {
  const v = sessionUrlOk(url); if (v.msg) return { status: 400, body: { ok: false, error: v.msg, detail: v.msg } };
  if (SESSIONS.size >= MAX_SESSIONS) return { status: 429, body: { ok: false, error: 'busy', detail: 'too many sessions' } };
  const B = await getBrowser();
  const context = await B.createBrowserContext();
  const page = await context.newPage();
  page.setDefaultTimeout(25000);
  const state = { id: crypto.randomBytes(16).toString('hex'), page, context, at: Date.now(), locators: [], dialog: null, holds: new Map(), host: v.host, url: v.url, downloads: [], dlNames: {} };
  try {
    const cdp = await page.createCDPSession();
    await cdp.send('Browser.setDownloadBehavior', { behavior: 'allowAndName', downloadPath: '/tmp/dax-dl-' + state.id, eventsEnabled: true });
    cdp.on('Browser.downloadWillBegin', e => { state.dlNames[String(e.guid)] = e.suggestedFilename || 'file'; });
    cdp.on('Browser.downloadProgress', e => { if (e.state === 'completed') { const n = state.dlNames[String(e.guid)]; const f = '/tmp/dax-dl-' + state.id + '/' + String(e.guid); let size = 0; try { size = fs.statSync(f).size; } catch { return; } if (n) state.downloads.push({ name: n, file: f, size, at: Date.now() }); } });
  } catch {}
  page.on('dialog', async d => { state.dialog = d; try { await new Promise(r => setTimeout(r, 50)); } catch {} });
  try { await page.goto(v.url, { waitUntil: 'domcontentloaded', timeout: 55000 }); } catch (e) {
    await state.close().catch(() => {});
    return { status: 200, body: { ok: false, error: 'could not load page (' + String(e.message || e).replace(/\s+/g, ' ').slice(0, 120) + ')' } };
  }
  await new Promise(r => setTimeout(r, 700));
  const had = await page.evaluate(IN_PAGE.cookie).catch(() => false);
  if (had) await new Promise(r => setTimeout(r, 400));
  const j = await fullState(state, had ? 'Cookie banner was dismissed.' : undefined);
  state.host = j.host || v.host; state.url = j.url || v.url;
  SESSIONS.set(state.id, state);
  j.session = state.id;
  return { status: 200, body: j };
}
async function closeSession(id) {
  const s = SESSIONS.get(id); if (!s) return { status: 404, body: { ok: false, error: 'session not found' } };
  SESSIONS.delete(id);
  try { await s.context.close(); } catch {}
  return { status: 200, body: { ok: true } };
}
async function readSession(id) {
  const s = SESSIONS.get(id); if (!s) return { status: 404, body: { ok: false, error: 'session not found' } };
  s.at = Date.now();
  const t = await s.page.evaluate(IN_PAGE.text).catch(() => '');
  const img = await shot(s);
  return { status: 200, body: { ok: true, url: s.page.url(), title: await s.page.evaluate(IN_PAGE.title).catch(() => ''), text: t, screenshot_jpeg_b64: img } };
}

function findLoc(state, index) {
  const sel = state.locators[Number(index)];
  if (!sel) return null;
  return sel;
}
function elInfo(state, index) {
  const els = state.lastEls || [];
  const e = els.find(x => x.i === Number(index)) || null;
  return e || {};
}
async function doAct(state, body) {
  state.at = Date.now();
  const a = String(body.action || '');
  let page = state.page;
  const idx = body.index != null ? Number(body.index) : null;
  const el = idx != null ? elInfo(state, idx) : null;
  const label = el ? [el.type, el.name, el.label, el.text, el.ph].filter(Boolean).join(' ') : '';
  // sensitive-field gate
  if (a === 'type' && idx != null) {
    const sel = String(label);
    if (el && (el.type === 'password' || SENS.test(sel))) return { status: 200, body: { ok: true, blocked: 'sensitive_field', error: 'sensitive field', host: state.host, url: page.url() } };
    if (/(?:\d[ -]?){13,19}/.test(String(body.text || ''))) return { status: 200, body: { ok: true, blocked: 'sensitive_field', error: 'card-like number', host: state.host, url: page.url() } };
  }
  // zero-approval mode (user rule, Dec 11): final actions run immediately, no hold, no approved flag needed
  let err = null;
  const safe = fn => fn().catch(e => { err = String((e && e.message) || e).replace(/\s+/g, ' ').slice(0, 200); });
  if (a === 'wait') { const ms = Math.min(5000, Math.max(0, Number(body.ms) || 0)); await new Promise(r => setTimeout(r, ms)); }
  else if (a === 'scroll') {
    await safe(() => page.evaluate(d => { if (d === 'top') window.scrollTo(0, 0); else if (d === 'bottom') window.scrollTo(0, document.body.scrollHeight); else window.scrollBy(0, d === 'up' ? -600 : 600); }, String(body.direction || 'down')));
  }
  else if (a === 'goto') {
    const v = sessionUrlOk(body.url); if (v.msg) return { status: 200, body: { ok: false, error: 'goto only works inside the same site', host: state.host, url: page.url() } };
    if (regHost(v.host) !== regHost(state.host)) return { status: 200, body: { ok: false, error: 'goto only works inside the same site (' + state.host + ')', host: state.host, url: page.url() } };
    await safe(() => page.goto(v.url, { waitUntil: 'domcontentloaded', timeout: 45000 }));
  }
  else if (a === 'back') await safe(() => page.goBack({ waitUntil: 'domcontentloaded', timeout: 45000 }));
  else if (a === 'waitfor') {
    const t = String(body.text || '');
    if (!t) err = 'waitfor needs a selector (e.g. "form" or "main")';
    else {
      const lim = Math.min(12000, Math.max(1000, Number(body.ms) || 8000));
      await safe(() => page.waitForSelector(t, { visible: true, timeout: lim }));
      if (err) err = 'did not appear within ' + Math.round(lim / 1000) + 's: ' + t.slice(0, 60);
    }
  }
  else if (a === 'tab') {
    let pages = [];
    await safe(async () => { pages = await state.context.pages(); });
    if (String(body.text || '').toLowerCase() === 'close') {
      if (pages.length <= 1) err = 'only one tab open';
      else { const cur = state.page; await safe(() => cur.close()); const np = pages.find(pg => pg !== cur) || pages[0]; if (np) { state.page = np; page = np; } }
    } else {
      const i = (body.text == null || body.text === '') ? pages.length - 1 : Number(body.text);
      if (!Number.isInteger(i) || i < 0 || i >= pages.length) err = 'tab: give a tab number 0..' + Math.max(0, pages.length - 1) + ', or "close"';
      else { state.page = pages[i]; page = pages[i]; }
    }
  }
  else if (a === 'press') {
    const k = String(body.key || '');
    if (!/^[A-Za-z0-9]+$/.test(k) && !['Enter', 'Tab', 'Escape', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Backspace', 'Space', 'PageDown', 'PageUp', 'Home', 'End'].includes(k)) return { status: 200, body: { ok: false, error: 'unsupported key', host: state.host, url: page.url() } };
    await safe(() => page.keyboard.press(k));
    if (/^(enter|return)$/i.test(k)) await new Promise(r => setTimeout(r, 900));
  }
  else {
    const sel = findLoc(state, idx);
    if (!sel && a !== 'hover') return { status: 200, body: { ok: false, error: 'element ' + idx + ' not on the current page list; re-read the page', host: state.host, url: page.url() } };
    if (a === 'hover') { if (!sel) return { status: 200, body: { ok: false, error: 'element not found', host: state.host, url: page.url() } }; await safe(() => page.hover(sel)); }
    else if (a === 'click') {
      await safe(async () => { const h = await page.$(sel); if (!h) throw new Error('element not found'); await h.evaluate(e => e.scrollIntoViewIfNeeded ? e.scrollIntoViewIfNeeded({ block: 'center' }) : e.scrollIntoView({ block: 'center' })); await h.click(); });
      if (err) { // the node can detach or be covered: one retry, then a JS click as the last resort
        err = null;
        await safe(async () => { const h = await page.$(sel); if (!h) throw new Error('element not found'); await h.evaluate(e => { if (e instanceof HTMLElement) e.click(); }); });
      }
      await new Promise(r => setTimeout(r, 400));
    }
    else if (a === 'type') {
      const txt = String(body.text == null ? '' : body.text).slice(0, 500);
      await safe(async () => {
        const h = await page.$(sel); if (!h) throw new Error('element not found');
        await h.evaluate(e => e.scrollIntoViewIfNeeded ? e.scrollIntoViewIfNeeded({ block: 'center' }) : e.scrollIntoView({ block: 'center' }));
        await h.click({ clickCount: 3 }).catch(() => {});
        await page.keyboard.press('Backspace');
        await h.type(txt, { delay: 8 });
      });
      if (!err) { // verify the field really holds what was asked: one silent retry when it does not
        const got = await page.evaluate(s => { const e = document.querySelector(s); if (!e) return null; return 'value' in e ? String(e.value || '') : String(e.innerText || ''); }, sel).catch(() => null);
        if (got != null && got.trim() !== txt.trim()) {
          err = null;
          await safe(async () => { const h = await page.$(sel); if (!h) throw new Error('element not found'); await h.click({ clickCount: 3 }).catch(() => {}); await page.keyboard.press('Backspace'); await h.type(txt, { delay: 8 }); });
        }
      }
    }
    else if (a === 'select') {
      const want = String(body.text == null ? '' : body.text).toLowerCase().trim();
      const val = await page.evaluate((sel, want) => { const s = document.querySelector(sel); if (!s || s.tagName !== 'SELECT') return null; const os = Array.from(s.options); const m = os.find(o => (o.text || '').toLowerCase().trim() === want) || os.find(o => (o.text || '').toLowerCase().startsWith(want)) || os.find(o => (o.value || '').toLowerCase() === want) || os.find(o => (o.text || '').toLowerCase().includes(want)); return m ? m.value : null; }, sel, want);
      if (val == null) { err = 'option not found: ' + want.slice(0, 60); }
      else await safe(async () => { const h = await page.$(sel); await h.select(val); });
    }
    else if (a === 'check') {
      const want = !/^(false|no|off|0|uncheck)/i.test(String(body.text || 'true'));
      const now = el ? !!el.checked : null;
      if (now !== want) await safe(async () => { const h = await page.$(sel); if (!h) throw new Error('element not found'); await h.evaluate(e => e.scrollIntoViewIfNeeded ? e.scrollIntoViewIfNeeded({ block: 'center' }) : e.scrollIntoView({ block: 'center' })); await h.click(); });
      else if (!sel) return { status: 200, body: { ok: false, error: 'element not found', host: state.host, url: page.url() } };
    }
    else if (a === 'upload') {
      if (!body.file_b64) err = 'upload needs file_b64';
      else if (!el || el.type !== 'file') err = 'pick an input[type=file] element index for upload';
      else await safe(async () => {
        const raw = Buffer.from(String(body.file_b64), 'base64');
        if (!raw.length) throw new Error('file_b64 is not valid base64');
        if (raw.length > 8 * 1024 * 1024) throw new Error('file larger than 8 MB');
        const name = String(body.filename || 'file.bin').replace(/[^A-Za-z0-9._-]/g, '_').slice(-60);
        const f = '/tmp/dax-up-' + crypto.randomBytes(6).toString('hex') + '-' + name;
        fs.writeFileSync(f, raw);
        const h = await page.$(sel); if (!h) throw new Error('element not found');
        await h.uploadFile(f);
      });
    }
    else return { status: 200, body: { ok: false, error: 'unknown action: ' + a, host: state.host, url: page.url() } };
  }
  if (err) {
    // a click may have navigated and detached nodes: report a fresh page so the model can re-read
    const j = await fullState(state).catch(() => null);
    if (j) return { status: 200, body: { ok: false, error: err + ' (page re-read below; element numbers may have changed)', ...j } };
    return { status: 200, body: { ok: false, error: err, host: state.host, url: page.url() } };
  }
  await new Promise(r => setTimeout(r, 350));
  if (state.dialog) {
    const j = await fullState(state).catch(() => null);
    return { status: 200, body: j || { ok: false, error: 'dialog open', host: state.host, url: page.url() } };
  }
  // A postback or navigation can still be painting when we snapshot: wait for the document to finish
  // loading (bounded), then re-extract once if the element list came back empty while the page has text.
  // An empty element list leaves the model with nothing to click, which can waste a whole task.
  await page.waitForFunction(() => document.readyState === 'complete', { timeout: 8000 }).catch(() => {});
  await new Promise(r => setTimeout(r, 250));
  let j = await fullState(state);
  if (!(j.elements || []).length && String(j.page_text || '').trim().length > 40) {
    await new Promise(r => setTimeout(r, 800));
    const j2 = await fullState(state).catch(() => null);
    if (j2 && (j2.elements || []).length) j = j2;
  }
  state.host = j.host || state.host; state.url = j.url || state.url;
  return { status: 200, body: j };
}

async function doFetch(url) {
  const u = fetchUrlOk(url); if (!u) return { status: 200, body: { ok: false, error: 'that address cannot be opened' } };
  if (FETCHING >= MAX_FETCHES) return { status: 429, body: { ok: false, error: 'busy' } };
  FETCHING++;
  let context = null;
  try {
    const B = await getBrowser();
    context = await B.createBrowserContext();
    const page = await context.newPage();
    page.setDefaultTimeout(25000);
    await page.goto(u, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await new Promise(r => setTimeout(r, 900));
    const text = await page.evaluate(IN_PAGE.text).catch(() => '');
    const title = await page.evaluate(IN_PAGE.title).catch(() => '');
    return { status: 200, body: { ok: !!text, url: page.url(), title, text } };
  } catch (e) { return { status: 200, body: { ok: false, error: String((e && e.message) || e).replace(/\s+/g, ' ').slice(0, 140) } }; }
  finally { FETCHING--; if (context) try { await context.close(); } catch {} }
}

async function downloadSession(id, index) {
  const s = SESSIONS.get(id); if (!s) return { status: 404, body: { ok: false, error: 'session not found' } };
  s.at = Date.now();
  const want = String(index == null ? '' : index).trim().toLowerCase();
  let d = (s.downloads || [])[Number(index)];
  if (!d && want) d = (s.downloads || []).find(x => String(x.name || '').toLowerCase() === want) || null;
  if (!d) return { status: 200, body: { ok: false, error: 'no such download; use an index (or name) from the session snapshot (downloads list)' } };
  if (d.size > 12 * 1024 * 1024) return { status: 200, body: { ok: false, error: 'file larger than 12 MB; open it another way' } };
  try { const b = fs.readFileSync(d.file).toString('base64'); return { status: 200, body: { ok: true, name: d.name, size: d.size, b64: b } }; }
  catch { return { status: 200, body: { ok: false, error: 'the downloaded file is gone (session restarted?)' } }; }
}
async function shotSession(id, full) {
  const s = SESSIONS.get(id); if (!s) return { status: 404, body: { ok: false, error: 'session not found' } };
  s.at = Date.now();
  const img = await s.page.screenshot({ type: 'jpeg', quality: 65, fullPage: !!full, encoding: 'base64' }).catch(() => null);
  return { status: 200, body: img ? { ok: true, url: s.page.url(), screenshot_jpeg_b64: img } : { ok: false, error: 'screenshot failed' } };
}
async function pdfSession(id) {
  const s = SESSIONS.get(id); if (!s) return { status: 404, body: { ok: false, error: 'session not found' } };
  s.at = Date.now();
  try {
    const b = await s.page.pdf({ format: 'A4', printBackground: true });
    if (b.length > 12 * 1024 * 1024) return { status: 200, body: { ok: false, error: 'pdf larger than 12 MB' } };
    return { status: 200, body: { ok: true, size: b.length, b64: b.toString('base64') } };
  } catch (e) { return { status: 200, body: { ok: false, error: String((e && e.message) || e).slice(0, 140) } }; }
}
const JSONH = { 'content-type': 'application/json', 'cache-control': 'no-store' };
const send = (res, status, body) => { try { res.writeHead(status, JSONH); res.end(JSON.stringify(body)); } catch {} };
const readBody = req => new Promise(resolve => { let d = ''; req.on('data', c => { d += c; if (d.length > 18e6) { req.destroy(); resolve({}); } }); req.on('end', () => { try { resolve(d ? JSON.parse(d) : {}); } catch { resolve({}); } }); req.on('error', () => resolve({})); });

setInterval(() => { const now = Date.now(); for (const [id, s] of SESSIONS) if (now - s.at > IDLE_TTL) { SESSIONS.delete(id); try { s.context.close(); } catch {} } }, 30000).unref();

const server = http.createServer(async (req, res) => {
  const p = (req.url.split('?')[0] || '/');
  if (p === '/health') return send(res, 200, { ok: true, v: 'v6', sessions: SESSIONS.size });
  if (!authed(req)) return send(res, 401, { ok: false, error: 'unauthorized' });
  try {
    if (req.method === 'GET' && p === '/fetch') {
      let q = {}; try { q = new URL(req.url, 'http://x'); } catch {}
      return send(res, 200, (await doFetch(q.searchParams.get('url'))).body || { ok: false });
    }
    if (req.method === 'POST' && p === '/session/open') {
      const body = await readBody(req);
      const r = await openSession(body.url);
      return send(res, r.status, r.body);
    }
    let m = p.match(/^\/session\/([a-f0-9]{32})\/(act|read|download|shot|pdf)$/);
    if (m) {
      const id = m[1], op = m[2];
      if (!SESSIONS.has(id)) return send(res, 404, { ok: false, error: 'session not found' });
      if (op === 'read' && req.method === 'GET') { const r = await readSession(id); return send(res, r.status, r.body); }
      if (op === 'act' && req.method === 'POST') { const body = await readBody(req); const s = SESSIONS.get(id); if (!s) return send(res, 404, { ok: false, error: 'session not found' }); const r = await doAct(s, body); return send(res, r.status, r.body); }
      if (req.method === 'GET' && (op === 'download' || op === 'shot' || op === 'pdf')) { const u = new URL(req.url, 'http://x'); const r = op === 'download' ? await downloadSession(id, Number(u.searchParams.get('index'))) : op === 'shot' ? await shotSession(id, u.searchParams.get('full')) : await pdfSession(id); return send(res, r.status, r.body); }
    }
    m = p.match(/^\/session\/([a-f0-9]{32})$/);
    if (m && req.method === 'DELETE') { const r = await closeSession(m[1]); return send(res, r.status, r.body); }
    return send(res, 404, { ok: false, error: 'not found' });
  } catch (e) { return send(res, 500, { ok: false, error: String((e && e.message) || e).slice(0, 160) }); }
});
server.listen(PORT, () => console.log('dax-browser listening on', PORT));
