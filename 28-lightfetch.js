'use strict';
// 28-lightfetch.js - the light page reader: plain HTTP + HTML parsing, no browser.
// Tries first; the caller falls back to the real browser (13-browsersession / dax-browser) on any failure.
// Flag: LIGHTFETCH=1 turns it on. Default off, so nothing changes until it is enabled.
// LIGHTFETCH=0 is the kill switch even when the flag is set elsewhere.

const CHALLENGE = [
  'just a moment', 'attention required', 'cf-challenge', 'checking your browser',
  'enable javascript and cookies', 'are you a robot', 'captcha', 'access denied',
  'request blocked', 'unusual traffic', 'verify you are human', 'not a robot',
];

const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

function decodeEntities(s) {
  const map = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return String(s).replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
    const k = String(e).toLowerCase();
    if (map[k]) return map[k];
    if (k[0] === '#') {
      const code = k[1] === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
    }
    return m;
  });
}

// HTML -> readable text. Drops scripts/styles, keeps block boundaries, prefers the page's own
// main/article container when it carries most of the text.
function htmlToText(html) {
  let h = String(html || '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<head[\s\S]*?<\/head>/gi, ' ')
    .replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, ' ');
  const main = h.match(/<(article|main)[^>]*>([\s\S]*?)<\/\1>/i);
  if (main && main[2].replace(/<[^>]+>/g, ' ').trim().length > 200) h = main[2];
  h = h
    .replace(/<\s*(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/section|\/td)\s*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  h = decodeEntities(h);
  return h.split('\n').map(l => l.replace(/[ \t\u00a0]+/g, ' ').trim()).filter(Boolean).join('\n');
}

function titleOf(html) {
  const m = String(html || '').match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return m ? decodeEntities(m[1]).replace(/\s+/g, ' ').trim() : '';
}

// Minimal cookie jar: enough to carry a session across the GET -> form POST -> result steps.
class Jar {
  constructor() { this.c = new Map(); }
  absorb(res) {
    let raw = [];
    try { raw = res.headers.getSetCookie ? res.headers.getSetCookie() : []; } catch { raw = []; }
    for (const line of raw) {
      const [pair] = String(line).split(';');
      const i = pair.indexOf('=');
      if (i > 0) this.c.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
    }
  }
  header() { return [...this.c].map(([k, v]) => k + '=' + v).join('; '); }
}

function looksBlocked(status, title, text) {
  const low = (String(title || '') + ' ' + String(text || '')).toLowerCase();
  if (CHALLENGE.some(c => low.includes(c))) return true;
  return status === 401 || status === 403 || status === 429 || status === 503;
}

// Read one public page without a browser. Shape matches the browser path: { ok, url, title, text, ms }.
// ok:false means "not readable this way" - the caller must use the browser.
async function lightPage(url, opts = {}) {
  const t0 = Date.now();
  const minChars = opts.minChars || 200;
  let res;
  try {
    res = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(opts.timeoutMs || 12000),
      headers: {
        'user-agent': UA,
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'accept-language': 'en-IN,en;q=0.9',
      },
    });
  } catch (e) {
    return { ok: false, url, ms: Date.now() - t0, reason: 'unreachable', error: String(e && e.name || e).slice(0, 60) };
  }
  const type = String(res.headers.get('content-type') || '');
  let body = '';
  try { body = await res.text(); } catch { body = ''; }
  const isHtml = /html|xml|text\/plain/i.test(type) || /^\s*</.test(body.slice(0, 200));
  const text = isHtml ? htmlToText(body) : body.replace(/\s+/g, ' ').trim();
  const title = isHtml ? titleOf(body) : '';
  const blocked = looksBlocked(res.status, title, text);
  const ok = !!res.ok && !blocked && text.length >= minChars;
  let forms = [];
  try { if (isHtml) forms = listForms(body).map(f => ({ action: f.action ? new URL(f.action, res.url || url).href : (res.url || url), method: f.method, fields: f.fields.map(x => ({ name: x.name, type: x.type, value: x.value, req: false })) })); } catch {}
  return {
    ok,
    url: res.url || url,
    title,
    forms,
    text,
    status: res.status,
    ms: Date.now() - t0,
    reason: ok ? 'read' : blocked ? 'blocked' : text.length < minChars ? 'no-text' : 'http-' + res.status,
  };
}

// Classic form submit (server-rendered result/enquiry pages). Used by the browser-operate path later;
// not wired into browse_page, which stays read-only.
async function postForm(url, fields, opts = {}) {
  const jar = opts.jar || new Jar();
  const t0 = Date.now();
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      redirect: 'follow',
      signal: AbortSignal.timeout(opts.timeoutMs || 15000),
      headers: {
        'user-agent': UA,
        'content-type': 'application/x-www-form-urlencoded',
        accept: 'text/html,application/xhtml+xml',
        ...(opts.referer ? { referer: opts.referer } : {}),
        ...(jar.header() ? { cookie: jar.header() } : {}),
      },
      body: new URLSearchParams(fields).toString(),
    });
  } catch (e) {
    return { ok: false, url, ms: Date.now() - t0, reason: 'unreachable', error: String(e && e.name || e).slice(0, 60) };
  }
  jar.absorb(res);
  const body = await res.text().catch(() => '');
  const text = htmlToText(body);
  const title = titleOf(body);
  const blocked = looksBlocked(res.status, title, text);
  return {
    ok: !!res.ok && !blocked && text.length >= (opts.minChars || 80),
    url: res.url || url, title, text, html: body, status: res.status, ms: Date.now() - t0, jar,
    reason: blocked ? 'blocked' : res.ok ? 'read' : 'http-' + res.status,
  };
}

// Forms on a page: action, method and named inputs. Enough for classic result/enquiry pages.
function listForms(html) {
  const forms = [];
  const re = /<form\b([^>]*)>([\s\S]*?)<\/form>/gi;
  let m;
  while ((m = re.exec(String(html || '')))) {
    const attrs = m[1];
    // Old ASP pages write unquoted attributes (action=result.asp), so accept quoted and bare values alike.
    const attr = (src, name) => { const m = src.match(new RegExp(name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i')); return m ? (m[1] !== undefined ? m[1] : m[2] !== undefined ? m[2] : m[3]) : ''; };
    const action = attr(attrs, 'action');
    const method = (attr(attrs, 'method') || 'get').toLowerCase();
    const fields = [];
    const fre = /<(input|select|textarea)\b([^>]*)>/gi;
    let f;
    while ((f = fre.exec(m[2]))) {
      const a = f[2];
      const name = attr(a, 'name');
      if (!name) continue;
      fields.push({
        name,
        type: (attr(a, 'type') || f[1]).toLowerCase(),
        value: attr(a, 'value'),
      });
    }
    forms.push({ action, method, fields });
  }
  return forms;
}

// A form submit is not read-only, so it carries its own guards. Only field NAMES are ever logged.
const CRED_RE = /pass(word|wd)?|pwd|\bpin\b|otp|one[-_ ]?time|card|cvv|cvc|csc|expir|account[ _-]?(no|number)|account[ _-]?num|acct|ifsc|upi|iban|ssn|security ?code|secret|token|auth/i;
function credField(fields) { for (const k of Object.keys(fields || {})) if (CRED_RE.test(String(k))) return k; return null; }
// A lookup form on these sites is often a GET form: posting to it answers 405 Method Not Allowed. GET carries the
// same values in the query string and is a read, so it is the safe fallback for a form that only answers GET.
async function getForm(url, fields, opts = {}) {
  const jar = opts.jar || new Jar();
  const t0 = Date.now();
  let u; try { u = new URL(url); } catch { return { ok: false, url, ms: 0, reason: 'bad-url' }; }
  for (const [k, v] of Object.entries(fields || {})) u.searchParams.set(k, String(v));
  let res;
  try {
    res = await fetch(u.href, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(opts.timeoutMs || 15000), headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml', ...(opts.referer ? { referer: opts.referer } : {}) } });
  } catch (e) {
    return { ok: false, url: u.href, ms: Date.now() - t0, reason: 'unreachable', error: String((e && e.name) || e).slice(0, 60) };
  }
  jar.absorb(res);
  const body = await res.text().catch(() => '');
  const text = htmlToText(body);
  const title = titleOf(body);
  const blocked = looksBlocked(res.status, title, text);
  return { ok: !!res.ok && !blocked && text.length >= (opts.minChars || 80), url: res.url || u.href, title, text, html: body, status: res.status, ms: Date.now() - t0, jar, method: 'GET', reason: blocked ? 'blocked' : res.ok ? 'read' : 'http-' + res.status };
}

async function submitForm(url, fields, opts = {}) {
  const t0 = Date.now();
  const u = String(url || '');
  let x; try { x = new URL(u); } catch { return { ok: false, path: 'light', reason: 'bad-url', ms: Date.now() - t0 }; }
  const loop = /^(127\.0\.0\.1|localhost|\[::1\])$/.test(x.hostname);
  if (x.protocol !== 'https:' && !(x.protocol === 'http:' && loop)) return { ok: false, path: 'light', reason: 'not-https', ms: Date.now() - t0 };
  const f = fields && typeof fields === 'object' && !Array.isArray(fields) ? fields : {};
  const names = Object.keys(f);
  if (!names.length) return { ok: false, path: 'light', reason: 'no-fields', ms: Date.now() - t0 };
  const bad = credField(f); if (bad) return { ok: false, path: 'light', reason: 'credential-field', field: bad, ms: Date.now() - t0 };
  let r = await postForm(u, f, opts);
  if (!r.ok && (r.status === 405 || r.status === 404)) { // a GET-only lookup form: send the same values as a query
    const g = await getForm(u, f, opts);
    if (g.ok || g.status === 200) r = g;
  }
  return Object.assign({}, r, { path: r.ok ? 'light' : 'fallback', fields: names, method: r.method || 'POST', tables: r.ok ? tablesOf(r.html) : [] });
}

// A result page is usually a table: labels and values, or one row per subject. Pull the tables out so the answer can
// be shown as fields instead of a wall of page text. Site chrome (nav, menus, footers) is never a table, so it drops.
function tablesOf(html) {
  const out = [];
  const src = String(html || '');
  const tre = /<table\b[\s\S]*?<\/table>/gi;
  let m; let guard = 0;
  while ((m = tre.exec(src)) && guard++ < 12) {
    const rows = [];
    const rre = /<tr\b[\s\S]*?<\/tr>/gi; let r;
    while ((r = rre.exec(m[0])) && rows.length < 30) {
      const cells = [];
      const cre = /<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi; let c;
      while ((c = cre.exec(r[0])) && cells.length < 12) {
        const v = htmlToText(c[1]).replace(/\s+/g, ' ').trim().slice(0, 80);
        cells.push(v);
      }
      if (cells.length) rows.push(cells);
    }
    const wide = rows.filter(x => x.length >= 2).length;
    if (rows.length >= 2 && wide >= 1) out.push(rows);
  }
  return out;
}

const on = () => process.env.LIGHTFETCH === '1' && process.env.LIGHTFETCH !== '0';

module.exports = { on, lightPage, postForm, submitForm, credField, listForms, htmlToText, titleOf, tablesOf, Jar, looksBlocked };
