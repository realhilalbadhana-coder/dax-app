'use strict';
// DAX web search v2. Off unless SEARCH_V2=1. It never replaces the agent engine: server.js webSearch() asks this module first and
// falls back to the existing providers (Google News RSS, Bing RSS, Wikipedia) when the flag is off, SEARXNG_URL is unset, or nothing comes back.
// Pipeline: classify -> expand queries -> parallel SearXNG (+ fallback providers) -> dedupe URLs -> rank fusion + credibility + freshness
// -> read the best pages as clean Markdown -> hand back results in the shape the citation code already expects ([n] chips).
// Pure Node, no dependencies.

const TRACK = /^(utm_|fbclid$|gclid$|mc_cid$|mc_eid$|igshid$|ref$|ref_src$|spm$|cmpid$|ocid$|_hsenc$|_hsmi$|yclid$)/i;

function normalizeUrl(u) {
  try {
    const x = new URL(u);
    if (!/^https?:$/.test(x.protocol)) return '';
    x.hash = '';
    for (const k of [...x.searchParams.keys()]) if (TRACK.test(k)) x.searchParams.delete(k);
    x.searchParams.sort();
    let h = x.hostname.toLowerCase().replace(/^(www|m|mobile|amp)\./, '');
    let p = x.pathname.replace(/\/amp\/?$/, '').replace(/\/+$/, '') || '';
    return h + p + (x.search || '');
  } catch { return ''; }
}
const hostOf = u => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; } };

// ---- 1. intent: which SearXNG categories and time range ----
function classify(q) {
  const s = String(q || '').toLowerCase();
  const news = /\b(news|latest|today|breaking|update|updates|score|scores|live|yesterday|this week|aaj|abhi|election|results?)\b/.test(s);
  const academic = /\b(paper|papers|study|studies|research|arxiv|journal|doi|citation|peer.reviewed|clinical trial|meta.analysis|thesis)\b/.test(s);
  const tech = /\b(api|sdk|npm|pip|github|stack ?overflow|error|exception|docs?|documentation|library|framework|bug|compile|typescript|javascript|python|node(\.js)?|docker|kubernetes|linux|regex|sql)\b/.test(s);
  const categories = [];
  if (news) categories.push('news');
  if (academic) categories.push('science');
  if (tech) categories.push('it');
  if (!categories.length || (!news && !academic)) categories.unshift('general');
  const time_range = news ? (/\b(today|breaking|live|aaj|abhi|yesterday)\b/.test(s) ? 'day' : 'week') : '';
  const recent = /\b(latest|recent|recently|newest|new|current|this (week|month|year)|today|2026|2025)\b/.test(s);
  return { news, academic, tech, recent, categories: [...new Set(categories)], time_range };
}

// ---- 2. query expansion (deterministic; an optional llm(q)->string[] can add more) ----
const STOP = new Set('the a an and or of to in on for with at by from is are was were be been this that these those it its as not but have has had will would can could than then also into about over after before what who how why when where which does did do'.split(' '));
const tokens = t => String(t || '').toLowerCase().split(/[^a-z0-9\u0900-\u097f]+/).filter(w => w.length >= 3 && !STOP.has(w));
async function expandQueries(q, intent, opts) {
  opts = opts || {};
  q = String(q || '').replace(/\s+/g, ' ').trim().slice(0, 160);
  const out = [q];
  const kw = tokens(q);
  if (kw.length >= 3) out.push(kw.slice(0, 6).join(' '));
  if (intent.news) out.push(q + ' latest news');
  else if (intent.academic) out.push(q + ' study OR paper OR review');
  else if (intent.tech) out.push(q + ' documentation OR example');
  else if (kw.length >= 2) out.push(q + ' explained');
  if (typeof opts.llm === 'function') {
    try { const more = await Promise.race([opts.llm(q), new Promise((_, r) => setTimeout(() => r(new Error('llm timeout')), 4000))]); if (Array.isArray(more)) for (const m of more.slice(0, 3)) if (typeof m === 'string' && m.trim()) out.push(m.trim().slice(0, 160)); } catch {}
  }
  const seen = new Set();
  return out.filter(x => { const k = x.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, opts.maxQueries || 4);
}

// ---- 3. SearXNG client ----
async function searxng(base, q, o) {
  o = o || {};
  const u = new URL(String(base).replace(/\/+$/, '') + '/search');
  u.searchParams.set('q', q);
  u.searchParams.set('format', 'json');
  if (o.categories && o.categories.length) u.searchParams.set('categories', o.categories.join(','));
  if (o.time_range) u.searchParams.set('time_range', o.time_range);
  u.searchParams.set('language', o.language || 'en');
  u.searchParams.set('safesearch', '1');
  const r = await (o.fetch || fetch)(u.href, { headers: { accept: 'application/json', 'user-agent': o.ua || 'DAX/1.0 (+https://dax-hilal.onrender.com)' }, signal: AbortSignal.timeout(o.timeoutMs || 9000) });
  if (!r.ok) throw new Error('searxng HTTP ' + r.status);
  const j = await r.json();
  return (j.results || []).filter(x => x && x.url && x.title).map((x, i) => ({
    kind: /news/.test(x.category || '') ? 'news' : 'web', title: String(x.title).replace(/\s+/g, ' ').slice(0, 200), url: x.url,
    snippet: String(x.content || '').replace(/\s+/g, ' ').slice(0, 240), date: x.publishedDate || x.pubdate || '',
    source: hostOf(x.url), surl: '', engines: Array.isArray(x.engines) ? x.engines : (x.engine ? [x.engine] : []), rank: i + 1, via: 'searxng'
  }));
}

// ---- 4. credibility (a heuristic, not a fact check; the tier and reason are shown so it can be audited) ----
const HIGH = /(^|\.)(reuters\.com|apnews\.com|bbc\.(com|co\.uk)|nature\.com|science\.org|who\.int|nih\.gov|ncbi\.nlm\.nih\.gov|arxiv\.org|wikipedia\.org|britannica\.com|thehindu\.com|indianexpress\.com|timesofindia\.indiatimes\.com|ndtv\.com|hindustantimes\.com|pib\.gov\.in|developer\.mozilla\.org|docs\.python\.org|nodejs\.org|github\.com|stackoverflow\.com|w3\.org|ieee\.org|acm\.org|springer\.com|sciencedirect\.com|nytimes\.com|theguardian\.com|bloomberg\.com|ft\.com|wsj\.com|aljazeera\.com)$/;
const LOW = /(^|\.)(blogspot\.|wordpress\.com$|medium\.com$|quora\.com$|pinterest\.|facebook\.com$|tiktok\.com$|reddit\.com$|x\.com$|twitter\.com$|substack\.com$|tumblr\.com$|wattpad\.com$|answers\.com$)/;
function credibility(url) {
  const h = hostOf(url);
  if (!h) return { score: 0.3, tier: 'unknown', reason: 'no host' };
  let s = 0.5, tier = 'general', reason = 'unrated site';
  if (/\.(gov|mil)(\.[a-z]{2})?$/.test(h) || /\.gov\.in$|\.nic\.in$/.test(h)) { s = 0.92; tier = 'official'; reason = 'government domain'; }
  else if (/\.(edu)(\.[a-z]{2})?$|\.ac\.[a-z]{2}$/.test(h)) { s = 0.85; tier = 'academic'; reason = 'academic domain'; }
  else if (HIGH.test(h)) { s = 0.85; tier = 'established'; reason = 'established reference or outlet'; }
  else if (LOW.test(h)) { s = 0.3; tier = 'user-generated'; reason = 'user-generated or open platform'; }
  if (/^https:/.test(url)) s += 0.03; else s -= 0.1;
  return { score: Math.max(0, Math.min(1, s)), tier, reason };
}

// ---- 5. fusion: dedupe + reciprocal rank fusion + relevance + freshness + credibility + corroboration ----
function ageDays(d) { const t = Date.parse(d); return isNaN(t) ? null : (Date.now() - t) / 86400000; }
function fuse(lists, q, intent, now) {
  const byKey = new Map();
  const GEN = new Set('latest news today week this best works work result results update updates explained example documentation guide'.split(' '));
  const kw = new Set(tokens(q).filter(w => !GEN.has(w)));
  lists.forEach(list => list.forEach((r, i) => {
    const key = normalizeUrl(r.url);
    if (!key) return;
    const rr = 1 / (60 + (r.rank || i + 1));
    let e = byKey.get(key);
    if (!e) { e = Object.assign({}, r, { _rrf: 0, _hits: 0, _engines: new Set(), dupes: 0 }); byKey.set(key, e); } else {
      e.dupes++;
      if (!e.snippet && r.snippet) e.snippet = r.snippet;
      if (!e.date && r.date) e.date = r.date;
      if (!e.img && r.img) e.img = r.img;
      if (!e.page && r.page) { e.page = r.page; e.pageTitle = r.pageTitle; }
    }
    e._rrf += rr; e._hits++;
    (r.engines || []).forEach(x => e._engines.add(x));
  }));
  const items = [...byKey.values()];
  // corroboration: how many distinct domains carry a near-identical headline
  const toks = items.map(x => new Set(tokens(x.title)));
  items.forEach((x, i) => {
    const doms = new Set([hostOf(x.url)]);
    items.forEach((y, j) => { if (i === j) return; const a = toks[i], b = toks[j]; if (a.size < 3 || b.size < 3) return; let n = 0; for (const w of a) if (b.has(w)) n++; if (n / (a.size + b.size - n) >= 0.6) doms.add(hostOf(y.url)); });
    x.corroboration = doms.size;
  });
  const maxRrf = Math.max(...items.map(x => x._rrf), 1e-9);
  items.forEach(x => {
    const text = tokens(x.title + ' ' + x.snippet);
    const tl = new Set(tokens(x.title));
    const rel = kw.size ? (0.6 * [...kw].filter(w => tl.has(w)).length + 0.4 * [...kw].filter(w => text.includes(w)).length) / kw.size : 0.5;
    const cred = credibility(x.url); x.cred = cred;
    const ad = ageDays(x.date);
    let fresh = 0.5;
    if (ad !== null) fresh = ad <= 1 ? 1 : ad <= 7 ? 0.85 : ad <= 30 ? 0.65 : ad <= 365 ? 0.45 : 0.3;
    const fw = intent.recent ? 0.35 : intent.news ? 0.2 : 0.05;
    x.score = 0.35 * (x._rrf / maxRrf) + 0.3 * Math.min(1, rel) + 0.15 * cred.score - (cred.tier === 'user-generated' ? 0.12 : 0) + fw * fresh + 0.05 * Math.min(1, (x._engines.size || 1) / 4) + 0.05 * Math.min(1, (x.corroboration - 1) / 2);
    if (intent.news && ad !== null && ad > 60) x.score -= 0.1;
    if (intent.recent && ad !== null && ad > 400) x.score -= 0.15; // the user asked for the newest: year-old sources must not beat fresh ones
    x.engines = [...x._engines];
    delete x._rrf; delete x._hits; delete x._engines;
  });
  items.sort((a, b) => b.score - a.score);
  return items;
}

// ---- 6. page -> clean Markdown ----
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: '-', hellip: '...', rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"' };
const unent = s => String(s).replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, g) => { if (g[0] === '#') { const c = g[1].toLowerCase() === 'x' ? parseInt(g.slice(2), 16) : parseInt(g.slice(1), 10); return c > 0 && c < 0x10ffff ? String.fromCodePoint(c) : ' '; } return ENT[g.toLowerCase()] !== undefined ? ENT[g.toLowerCase()] : m; });
function toMarkdown(html, baseUrl, maxChars) {
  html = String(html || '');
  const title = unent(((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').replace(/\s+/g, ' ').trim()).slice(0, 160);
  let b = html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|noscript|nav|header|footer|aside|form|svg|iframe|template|button|select)[\s\S]*?<\/\1>/gi, ' ');
  const main = (b.match(/<article[\s\S]*?<\/article>/i) || b.match(/<main[\s\S]*?<\/main>/i) || [])[0];
  if (main && main.replace(/<[^>]+>/g, '').length > 400) b = main;
  b = b.replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, (m, c) => '\n\n```\n' + unent(c.replace(/<[^>]+>/g, '')).trim() + '\n```\n\n')
    .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (m, n, c) => '\n\n' + '#'.repeat(Math.min(+n, 4)) + ' ' + c.replace(/<[^>]+>/g, '').trim() + '\n\n')
    .replace(/<a\s[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (m, h, c) => { const t = c.replace(/<[^>]+>/g, '').trim(); if (!t) return ''; try { const u = new URL(h, baseUrl || 'http://x.invalid'); if (/^https?:$/.test(u.protocol) && baseUrl) return '[' + t + '](' + u.href + ')'; } catch {} return t; })
    .replace(/<li[^>]*>/gi, '\n- ').replace(/<(br|hr)\s*\/?>/gi, '\n').replace(/<\/(p|div|section|tr|blockquote|table|ul|ol)>/gi, '\n\n')
    .replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**').replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, '_$2_')
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, '`$1`')
    .replace(/<[^>]+>/g, ' ');
  let t = unent(b).replace(/[ \t\f\v]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  // drop short boilerplate lines (menus, cookie banners) but keep headings, lists and code
  const keep = []; let inCode = false;
  for (const line of t.split('\n')) { if (line.startsWith('```')) { inCode = !inCode; keep.push(line); continue; } if (inCode || !line.trim() || /^(#|- |\d+\.)/.test(line) || line.length >= 60) keep.push(line); }
  t = keep.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return { title, markdown: t.slice(0, maxChars || 1800), chars: t.length };
}

async function fetchHtml(url, deps) {
  let cur = url;
  for (let hop = 0; hop < 4; hop++) {
    const x = deps.safeUrl ? await deps.safeUrl(cur) : new URL(cur);
    if (!x) return null;
    let r;
    try { r = await (deps.fetch || fetch)(x.href, { redirect: 'manual', headers: { 'user-agent': deps.ua || 'Mozilla/5.0 (compatible; DAX/1.0)', accept: 'text/html,application/xhtml+xml' }, signal: AbortSignal.timeout(deps.pageTimeoutMs || 6000) }); } catch { return null; }
    if (r.status >= 300 && r.status < 400) { const l = r.headers.get('location'); if (!l) return null; try { cur = new URL(l, x.href).href; } catch { return null; } continue; }
    if (!r.ok || !/html|text\/plain/i.test(r.headers.get('content-type') || '')) return null;
    let buf = '', n = 0;
    try { const rd = r.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; buf += Buffer.from(value).toString('utf8'); if (n > 400000) { try { await rd.cancel(); } catch {} break; } } } catch { return null; }
    return { html: buf, url: x.href };
  }
  return null;
}

// og:image / site name / published date from the page head. The image URL is only returned (https, public host syntax); this server never fetches it.
function pageMeta(html, base) {
  const head = String(html || '').slice(0, 120000); const tags = head.match(/<meta\b[^>]*>/gi) || []; const m = {};
  for (const t of tags) { const k = ((t.match(/\b(?:property|name)\s*=\s*["']([^"']+)["']/i) || [])[1] || '').toLowerCase(); const v = (t.match(/\bcontent\s*=\s*"([^"]*)"/i) || t.match(/\bcontent\s*=\s*'([^']*)'/i) || [])[1]; if (k && v && !(k in m)) m[k] = unent(v).trim(); }
  let img = m['og:image:secure_url'] || m['og:image'] || m['twitter:image'] || m['twitter:image:src'] || '';
  try { if (img) { const u = new URL(img, base); const h = u.hostname; img = (u.protocol === 'https:' && h.includes('.') && !/^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(h) && !/^\d+\.\d+\.\d+\.\d+$/.test(h) && u.href.length < 500) ? u.href : ''; } } catch { img = ''; }
  const d = m['article:published_time'] || m['og:article:published_time'] || m['date'] || m['pubdate'] || m['og:updated_time'] || ''; const dd = d && !isNaN(Date.parse(d)) ? new Date(d).toISOString().slice(0, 10) : '';
  return { img, site: (m['og:site_name'] || '').slice(0, 60), date: dd, title: (m['og:title'] || '').slice(0, 160) };
}

// Thumbnails for results beyond the ones readTop opens: fetch the page head and read og:image (and site/date). Short budget; failures are ignored.
async function fillImages(items, deps) {
  deps = deps || {}; const ms = deps.imgBudgetMs || 2500;
  const todo = items.filter(r => !r.img && !r.page && r.kind !== 'wiki' && !/(^|\.)news\.google\.com$/.test(hostOf(r.url))).slice(0, deps.imgMax || 5);
  await Promise.race([new Promise(r => setTimeout(r, ms)), Promise.all(todo.map(async r => {
    try { const got = await fetchHtml(r.url, Object.assign({}, deps, { pageTimeoutMs: ms })); if (!got) return; const mt = pageMeta(got.html, got.url); if (mt.img && !r.img) r.img = mt.img; if (mt.site && !r.site) r.site = mt.site; if (mt.date && !r.pubDate) r.pubDate = mt.date; if (mt.title && !r.pageTitle) r.pageTitle = mt.title; } catch {}
  }))]);
}
async function readTop(items, n, deps) {
  deps = deps || {};
  const deadline = Date.now() + (deps.readBudgetMs || 3500); // total reading budget: slow pages are dropped, never block the answer
  const late = () => Date.now() > deadline;
  await Promise.race([new Promise(r => setTimeout(r, deps.readBudgetMs || 3500)), Promise.all(items.filter(r => !r.page && r.kind !== 'wiki').slice(0, n).map(async r => {
    const got = await fetchHtml(r.url, Object.assign({}, deps, { pageTimeoutMs: Math.min(deps.pageTimeoutMs || 6000, deps.readBudgetMs || 3500) }));
    if (!got || late()) return;
    const md = toMarkdown(got.html, got.url, 1800);
    if (md.markdown.length >= 120) { r.page = md.markdown; r.pageTitle = md.title; r.pageFormat = 'markdown'; }
    try { const mt = pageMeta(got.html, got.url); if (mt.img && !r.img) r.img = mt.img; if (mt.site) r.site = mt.site; if (mt.date) r.pubDate = mt.date; if (mt.title && !r.pageTitle) r.pageTitle = mt.title; } catch {}
  }))]);
}

// ---- Google News link decoding (flag GNEWS_DECODE=1). Turns news.google.com/rss/articles/<id> into the publisher URL so the page can be read (text, og:image, date). Plain fetch, no key, no account.
const GN_RE = /^https:\/\/news\.google\.com\/(?:rss\/)?(?:articles|read)\/([A-Za-z0-9_-]+)/;
const GN_CACHE = new Map(); let gnPause = 0; // id -> url (300 max); gnPause = cooldown after Google rate-limits us (429)
async function decodeGNews(link, deps) {
  deps = deps || {}; const m = String(link || '').match(GN_RE); if (!m) return { fail: 'not_gnews' };
  if (GN_CACHE.has(m[1])) return { url: GN_CACHE.get(m[1]), how: 'cache' };
  if (!deps.noPause && Date.now() < gnPause) return { fail: 'cooldown' };
  const r0 = await decodeGNews1(link, deps); if (deps.noPause) return r0; if (r0.url) { GN_CACHE.set(m[1], r0.url); if (GN_CACHE.size > 300) GN_CACHE.delete(GN_CACHE.keys().next().value); } else if (/_429$/.test(r0.fail || '')) gnPause = Date.now() + 10 * 60 * 1000; return r0;
}
async function decodeGNews1(link, deps) {
  deps = deps || {}; const m = String(link || '').match(GN_RE);
  const id = m[1], f = deps.fetch || fetch, ua = deps.ua || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36', ms = deps.gnTimeoutMs || 2500;
  try {
    const b = Buffer.from(id.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    if (b[0] === 8 && b[1] === 0x13 && b[2] === 0x22) { let x = b.subarray(3); if (x.length >= 3 && x[x.length - 3] === 0xd2 && x[x.length - 2] === 1 && x[x.length - 1] === 0) x = x.subarray(0, x.length - 3); let len = x[0], off = 1; if (len >= 0x80) { len = (len & 0x7f) | (x[1] << 7); off = 2; } const u = x.subarray(off, off + len).toString('utf8'); if (/^https?:\/\//.test(u)) return { url: u, how: 'direct' }; }
    const v = deps.variant || 'v0'; const browser = v !== 'v0';
    const BH = browser ? { 'accept-language': 'en-US,en;q=0.9', accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8', 'sec-fetch-dest': 'document', 'sec-fetch-mode': 'navigate', 'sec-fetch-site': 'none', 'upgrade-insecure-requests': '1' } : {};
    const consent = v === 'v3' ? 'CONSENT=YES+cb.20240101-00-p0.en+FX+100; SOCS=CAI' : '';
    const h = await f((v === 'v4' ? 'https://news.google.com/read/' : 'https://news.google.com/rss/articles/') + id + (browser ? '?hl=en-US&gl=US&ceid=US%3Aen' : ''), { headers: Object.assign({ 'user-agent': ua }, BH, consent ? { cookie: consent } : {}), signal: AbortSignal.timeout(ms) });
    if (!h.ok) return { fail: 'page_' + h.status };
    const html = await h.text(); const sg = (html.match(/data-n-a-sg="([^"]+)"/) || [])[1], ts = (html.match(/data-n-a-ts="([^"]+)"/) || [])[1];
    if (!sg || !ts) return { fail: /consent|captcha|unusual traffic/i.test(html) ? 'blocked_page' : 'no_signature' };
    const loc = v === 'v2' ? 'IN:en' : 'US:en';
    const req = JSON.stringify([[['Fbv4je', JSON.stringify(['garturlreq', [['X', 'X', ['X', 'X'], null, null, 1, 1, loc, null, 1, null, null, null, null, null, 0, 1], 'X', 'X', 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0], id, +ts, sg]), null, 'generic']]]);
    let cookie = consent; try { const sc = h.headers.getSetCookie ? h.headers.getSetCookie() : []; const cj = sc.map(c => c.split(';')[0]).filter(Boolean).join('; '); if (cj && (v === 'v1' || v === 'v2' || v === 'v4')) cookie = (cookie ? cookie + '; ' : '') + cj; } catch {}
    const url = 'https://news.google.com/_/DotsSplashUi/data/batchexecute' + (browser ? '?rpcids=Fbv4je&source-path=' + encodeURIComponent('/read/' + id) + '&hl=' + (v === 'v2' ? 'en-IN' : 'en-US') + '&gl=' + (v === 'v2' ? 'IN' : 'US') : '');
    const hd = Object.assign({ 'content-type': 'application/x-www-form-urlencoded;charset=UTF-8', 'user-agent': ua }, browser ? { origin: 'https://news.google.com', referer: 'https://news.google.com/', 'x-same-domain': '1', 'accept-language': 'en-US,en;q=0.9', accept: '*/*' } : {}, cookie ? { cookie } : {});
    const r = await f(url, { method: 'POST', headers: hd, body: 'f.req=' + encodeURIComponent(req), signal: AbortSignal.timeout(ms) });
    if (!r.ok) return { fail: 'batch_' + r.status };
    const t = await r.text(); let u; try { u = JSON.parse(JSON.parse(t.split('\n\n')[1])[0][2])[1]; } catch { return { fail: 'batch_parse' }; }
    return /^https?:\/\//.test(u || '') ? { url: u, how: 'batchexecute' } : { fail: 'batch_nourl' };
  } catch (e) { return { fail: /abort|timeout/i.test(String(e && e.name) + String(e && e.message)) ? 'timeout' : 'error' }; }
}
async function decodeItems(items, deps, stats) {
  const todo = items.filter(x => GN_RE.test(x.url || '')).slice(0, 6); stats.tried = todo.length; stats.ok = 0; stats.fail = {};
  const budget = deps.gnBudgetMs || 3000;
  await Promise.race([new Promise(r => setTimeout(r, budget)), Promise.all(todo.map(async it => {
    const d = await decodeGNews(it.url, deps);
    if (d.url) { const ok = deps.safeUrl ? await deps.safeUrl(d.url).catch(() => null) : true; if (ok) { it.gurl = it.url; it.url = d.url; it.decoded = true; stats.ok++; return; } d.fail = 'unsafe_url'; }
    stats.fail[d.fail || 'unknown'] = (stats.fail[d.fail || 'unknown'] || 0) + 1;
  }))]);
  const seen = new Set(); const out = []; for (const it of items) { const k = normalizeUrl(it.url); if (seen.has(k)) continue; seen.add(k); out.push(it); } return out;
}

// ---- Publisher RSS feeds (flag PUB_FEEDS=1): free public feeds read directly. Results carry the publisher's own URL, summary, date and image, so no Google redirect and real thumbnails. Cached; only matching items are used.
const PF = [
  ['The Hindu', 'https://www.thehindu.com/news/national/feeder/default.rss', 'in'], ['The Hindu Business', 'https://www.thehindu.com/business/feeder/default.rss', 'in biz'],
  ['NDTV', 'https://feeds.feedburner.com/ndtvnews-top-stories', 'in'], ['Indian Express', 'https://indianexpress.com/feed/', 'in'], ['Hindustan Times', 'https://www.hindustantimes.com/feeds/rss/india-news/rssfeed.xml', 'in'],
  ['Times of India', 'https://timesofindia.indiatimes.com/rssfeedstopstories.cms', 'in'], ['Livemint', 'https://www.livemint.com/rss/news', 'in biz'], ['Business Standard', 'https://www.business-standard.com/rss/latest.rss', 'in biz'],
  ['Economic Times', 'https://economictimes.indiatimes.com/rssfeedstopstories.cms', 'in biz'], ['Moneycontrol', 'https://www.moneycontrol.com/rss/latestnews.xml', 'in biz'], ['India Today', 'https://www.indiatoday.in/rss/1206514', 'in'],
  ['Firstpost', 'https://www.firstpost.com/commonfeeds/v1/mfp/rss/india.xml', 'in'], ['Scroll', 'https://feeds.feedburner.com/ScrollinArticles.rss', 'in'],
  ['BBC News', 'http://feeds.bbci.co.uk/news/world/rss.xml', 'world'], ['BBC Business', 'http://feeds.bbci.co.uk/news/business/rss.xml', 'world biz'], ['BBC Technology', 'http://feeds.bbci.co.uk/news/technology/rss.xml', 'tech'],
  ['Al Jazeera', 'https://www.aljazeera.com/xml/rss/all.xml', 'world'], ['NPR', 'https://feeds.npr.org/1001/rss.xml', 'world'], ['DW', 'https://rss.dw.com/rdf/rss-en-all', 'world'], ['Sky News', 'https://feeds.skynews.com/feeds/rss/world.xml', 'world'], ['CNBC', 'https://www.cnbc.com/id/100003114/device/rss/rss.html', 'world biz'],
  ['TechCrunch', 'https://techcrunch.com/feed/', 'tech'], ['The Verge', 'https://www.theverge.com/rss/index.xml', 'tech'], ['Ars Technica', 'https://feeds.arstechnica.com/arstechnica/index', 'tech'], ['Wired', 'https://www.wired.com/feed/rss', 'tech'],
  ['Space.com', 'https://www.space.com/feeds/all', 'space tech'], ['ESPNcricinfo', 'https://www.espncricinfo.com/rss/content/story/feeds/0.xml', 'sport'],
  ['BBC Hindi', 'https://feeds.bbci.co.uk/hindi/rss.xml', 'hi'], ['NDTV Hindi', 'https://feeds.feedburner.com/ndtvkhabar-latest', 'hi'], ['Aaj Tak', 'https://www.aajtak.in/rssfeeds/?id=home', 'hi'], ['Dainik Bhaskar', 'https://www.bhaskar.com/rss-v1--category-1061.xml', 'hi'],
  ['BBC Sport', 'https://feeds.bbci.co.uk/sport/rss.xml', 'sport'], ['BBC Cricket', 'https://feeds.bbci.co.uk/sport/cricket/rss.xml', 'sport'], ['HT Cricket', 'https://www.hindustantimes.com/feeds/rss/cricket/rssfeed.xml', 'sport'], ['TOI Cricket', 'https://timesofindia.indiatimes.com/rssfeeds/4719161.cms', 'sport'],
  ['Indian Express Sports', 'https://indianexpress.com/section/sports/feed/', 'sport'], ['NDTV Sports', 'https://feeds.feedburner.com/ndtvsports-latest', 'sport'], ['The Hindu Sport', 'https://www.thehindu.com/sport/feeder/default.rss', 'sport'], ['Sky Sports', 'https://www.skysports.com/rss/12040', 'sport'],
  ['The Hindu Sci-Tech', 'https://www.thehindu.com/sci-tech/feeder/default.rss', 'tech'], ['The Hindu World', 'https://www.thehindu.com/news/international/feeder/default.rss', 'world'], ['Engadget', 'https://www.engadget.com/rss.xml', 'tech'], ['Gadgets 360', 'https://www.gadgets360.com/rss/news', 'tech'],
  ['SpaceNews', 'https://spacenews.com/feed/', 'space'], ['NASA', 'https://www.nasa.gov/feed/', 'space'], ['Phys.org', 'https://phys.org/rss-feed/', 'tech'], ['Wired', 'https://www.wired.com/feed/rss', 'tech'], ['Mint Technology', 'https://www.livemint.com/rss/technology', 'tech'], ['Inc42', 'https://inc42.com/feed/', 'biz'],
  ['HT World', 'https://www.hindustantimes.com/feeds/rss/world-news/rssfeed.xml', 'world'], ['CNN', 'http://rss.cnn.com/rss/edition.rss', 'world'], ['NYT World', 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml', 'world'], ['MarketWatch', 'https://feeds.marketwatch.com/marketwatch/topstories/', 'biz'], ['ET Markets', 'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms', 'biz'],
  ['Dawn', 'https://www.dawn.com/feeds/home', 'world'], ['Greater Kashmir', 'https://www.greaterkashmir.com/feed', 'in'], ['Kashmir Observer', 'https://kashmirobserver.net/feed/', 'in']
];
const PF_CACHE = new Map(); // url -> { t, items }
const PF_TTL = 8 * 60 * 1000;
function xmlText(s) { return unent(String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(); }
function parseFeed(xml, feedName) {
  const out = []; const blocks = String(xml || '').match(/<item[ >][\s\S]*?<\/item>|<entry[ >][\s\S]*?<\/entry>/g) || [];
  for (const b of blocks.slice(0, 60)) {
    const g = tag => { const m = b.match(new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)</' + tag + '>', 'i')); return m ? m[1] : ''; };
    let link = xmlText(g('link')) || (b.match(/<link[^>]+href="([^"]+)"/i) || [])[1] || xmlText(g('guid')); link = String(link || '').trim();
    const title = xmlText(g('title')); if (!title || !/^https?:\/\//i.test(link)) continue;
    const raw = g('description') || g('summary') || g('content:encoded') || g('content');
    const desc = xmlText(raw).slice(0, 260); const d = xmlText(g('pubDate') || g('published') || g('updated') || g('dc:date'));
    let img = (b.match(/<media:(?:content|thumbnail)[^>]+url="([^"]+)"/i) || [])[1] || (b.match(/<enclosure[^>]+url="([^"]+)"[^>]*type="image/i) || b.match(/<enclosure[^>]+type="image[^>]*url="([^"]+)"/i) || [])[1] || (unent(raw).match(/<img[^>]+src=["']([^"']+)["']/i) || [])[1] || (g('content:encoded') ? (unent(g('content:encoded')).match(/<img[^>]+src=["']([^"']+)["']/i) || [])[1] : '') || '';
    try { if (img) { const u = new URL(unent(img), link); const h = u.hostname; img = (u.protocol === 'https:' && h.includes('.') && !/^\d+\.\d+\.\d+\.\d+$/.test(h) && !/^(localhost|127\.|10\.|192\.168\.|169\.254\.)/.test(h) && u.href.length < 500) ? u.href : ''; } } catch { img = ''; }
    const ts = Date.parse(d); out.push({ title: title.slice(0, 200), url: link, snippet: desc, date: isNaN(ts) ? '' : new Date(ts).toISOString(), img, source: feedName });
  }
  return out;
}
async function pfLoad(feed, deps) {
  const c = PF_CACHE.get(feed[1]); if (c && !deps.force && Date.now() - c.t < PF_TTL) return { items: c.items, cached: true, status: 200 };
  const t0 = Date.now();
  try {
    const r = await (deps.fetch || fetch)(feed[1], { headers: { 'user-agent': deps.ua || 'Mozilla/5.0 (compatible; DAX/1.0)', accept: 'application/rss+xml,application/xml,text/xml' }, signal: AbortSignal.timeout(deps.pfTimeoutMs || 3500), redirect: 'follow' });
    if (!r.ok) return { items: c ? c.items : [], status: r.status, ms: Date.now() - t0 };
    const items = parseFeed((await r.text()).slice(0, 900000), feed[0]); PF_CACHE.set(feed[1], { t: Date.now(), items }); return { items, status: 200, ms: Date.now() - t0 };
  } catch (e) { return { items: c ? c.items : [], status: 0, err: /abort|timeout/i.test(String(e && e.name) + String(e && e.message)) ? 'timeout' : 'error', ms: Date.now() - t0 }; }
}
function pfPick() { return PF; } // all feeds: they are cached and warmed, and the idf match below decides relevance
const pfStem = w => w.length > 4 ? w.replace(/(ing|ed|es|s)$/, '') : w;
async function pubFeedSearch(q, intent, deps) {
  deps = deps || {}; const GENP = new Set('latest news today week this best update updates live breaking about what when where who how the a an of in on to for is are was were and or with from by new now aaj abhi official announcement announced result results report reports headline headlines january february march april may june july august september october november december vs versus score match watch video photos live'.split(' '));
  const kw = [...new Set(tokens(q).filter(w => !GENP.has(w) && w.length > 1 && !/^(19|20)\d\d$/.test(w)).map(pfStem))]; const stats = { feeds: 0, ok: 0, cached: 0, items: 0, matched: 0 }; if (!kw.length) return { list: [], stats };
  const feeds = pfPick(q, intent).slice(0, deps.pfMaxFeeds || 80); stats.feeds = feeds.length;
  const res = await Promise.all(feeds.map(f => pfLoad(f, deps)));
  const all = []; res.forEach((r, i) => { if (r.status === 200) stats.ok++; if (r.cached) stats.cached++; stats.items += r.items.length; r.items.forEach(it => all.push(Object.assign({ surl: '' }, it))); });
  const N = all.length || 1; const docs = all.map(it => ({ it, tt: new Set(tokens(it.title).map(pfStem)), dd: new Set(tokens(it.snippet).map(pfStem)) }));
  const idf = {}; let total = 0; const rare = new Set();
  for (const k of kw) { let df = 0; for (const d of docs) if (d.tt.has(k) || d.dd.has(k)) df++; if (df) { idf[k] = Math.log(1 + N / df); total += idf[k]; if (df <= Math.max(10, N * 0.02)) rare.add(k); } }
  if (!total) return { list: [], stats };
  const need = Object.keys(idf).length <= 2 ? 1 : 0.55; const now = Date.now(); const scored = [];
  for (const d of docs) { let m = 0, w = 0, hasRare = false; for (const k in idf) { const inT = d.tt.has(k), inD = d.dd.has(k); if (inT || inD) { m += idf[k]; w += idf[k] * (inT ? 1.6 : 1); if (rare.has(k)) hasRare = true; } }
    if (!hasRare || m / total < need) continue; const ts = Date.parse(d.it.date) || 0; const ageH = ts ? Math.max(0, (now - ts) / 3600000) : 240; const sc = w / total + 0.35 * Math.exp(-ageH / 48) + (d.it.img ? 0.05 : 0);
    scored.push({ it: d.it, sc, ts }); }
  scored.sort((a, b) => b.sc - a.sc); stats.matched = scored.length;
  const per = {}, picked = [], seenT = new Set();
  for (const x of scored) { const tk = x.it.title.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, ' ').trim().slice(0, 60); if (seenT.has(tk)) continue; per[x.it.source] = (per[x.it.source] || 0) + 1; if (per[x.it.source] > 3) continue; seenT.add(tk); picked.push(x); if (picked.length >= 8) break; }
  const list = picked.map((x, i) => Object.assign({ kind: 'news', engines: ['pubfeed'], rank: i + 1, via: 'pubfeed' }, x.it));
  return { list, stats };
}
async function pubFeedProbe(deps) { const out = []; await Promise.all(PF.map(async f => { const r = await pfLoad(f, Object.assign({}, deps, { pfTimeoutMs: 6000 })); out.push({ feed: f[0], status: r.status, items: r.items.length, img: r.items.filter(x => x.img).length, ms: r.ms || 0, err: r.err || '' }); })); return out.sort((a, b) => a.feed.localeCompare(b.feed)); }

// ---- 7. main entry ----
function enabled(env) { env = env || process.env; return env.SEARCH_V2 === '1' && !!env.SEARXNG_URL; }

/**
 * @param {string} q    already rewritten search query
 * @param {object} deps { fallbacks: [async (query)=>results], safeUrl, ua, fetch, llm, env, read }
 * @returns {Promise<Array>} results shaped like the legacy webSearch ({kind,title,url,snippet,date,source,surl,page?}) plus {score,cred,corroboration,engines}
 */
async function search(q, deps) {
  deps = deps || {};
  const env = deps.env || process.env;
  const t0 = Date.now();
  q = String(q || '').replace(/\s+/g, ' ').trim().slice(0, 160);
  if (!q) return [];
  const intent = classify(q);
  const queries = await expandQueries(q, intent, { llm: deps.llm, maxQueries: +env.SEARCH_V2_QUERIES || 3 });
  const base = env.SEARXNG_URL;
  const jobs = []; let os_n = 0;
  if (base) queries.forEach((qq, i) => jobs.push(searxng(base, qq, { categories: i === 0 ? intent.categories : ['general'], time_range: intent.time_range, fetch: deps.fetch, ua: deps.ua, timeoutMs: +env.SEARXNG_TIMEOUT_MS || 5000 })));
  (deps.fallbacks || []).forEach(f => jobs.push(Promise.resolve().then(() => f(q))));
  if ((deps.env ? env.OPEN_SOURCES === '1' : env.OPEN_SOURCES !== '0') && deps.open !== false) { let OS = null; try { OS = require('./opensources'); } catch { try { OS = require('./24-opensources'); } catch {} } if (OS) jobs.push(OS.search(q, intent, deps).then(ls => { os_n = ls.length; return ls.flat().sort((a, b) => (a.rank || 99) - (b.rank || 99)); })); }
  let pf = null; if (env.PUB_FEEDS === '1' && deps.pubfeeds !== false) jobs.push(pubFeedSearch(q, intent, deps).then(r => { pf = r.stats; return r.list; }));
  // collect as jobs finish; stop waiting at the budget so one slow engine cannot stall the answer
  const done = []; let searxOk = false; const nS = base ? queries.length : 0;
  const budget = +env.SEARCH_V2_BUDGET_MS || 4500;
  await Promise.race([
    Promise.all(jobs.map((j, i) => j.then(v => { if (Array.isArray(v) && v.length) { done.push(v); if (i < nS) searxOk = true; } }, () => {}))),
    new Promise(r => setTimeout(r, budget))]);
  const lists = done.slice();
  if (!lists.length) { module.exports.last = { at: new Date().toISOString(), ms: Date.now() - t0, searxng: false, lists: 0, results: 0 }; return []; }
  const pfN = lists.reduce((n, l) => n + l.filter(x => x.via === 'pubfeed').length, 0); // direct publisher items replace Google redirect links when there are enough of them
  const lists2 = pfN >= 3 ? lists.map(l => l.filter(x => !/(^|\.)news\.google\.com$/.test(hostOf(x.url)))).filter(l => l.length) : lists;
  let items = fuse(lists2, q, intent);
  if (env.SEARCH_CLEAN !== '0') { // drop generic reference pages on news queries and undecoded Google News links when enough real results remain
    if (intent.news) { const keep = items.filter(x => !/(^|\.)(britannica\.com|worldatlas\.com|countryreports\.org|infoplease\.com)$/.test(hostOf(x.url))); if (keep.length >= 4) items = keep; }
    const noG = items.filter(x => !/(^|\.)news\.google\.com$/.test(hostOf(x.url))); if (noG.length >= 5) items = noG;
  }
  items = items.slice(0, +env.SEARCH_V2_MAX || 10);
  const gn = {}; if (env.GNEWS_DECODE === '1' && deps.decode !== false) items = await decodeItems(items, deps, gn);
  if (deps.read !== false) { const nR = +env.SEARCH_V2_READ || 3; await Promise.all([readTop(items, nR, deps), env.PUB_FEEDS === '1' && deps.images !== false ? fillImages(items.slice(nR), deps) : null]); }
  items.meta = { ms: Date.now() - t0, queries, intent, searxng: searxOk, lists: lists.length };
  module.exports.last = { at: new Date().toISOString(), open_sources: os_n, ms: items.meta.ms, searxng: searxOk, lists: lists.length, results: items.length, read: items.filter(x => x.page).length, gn: gn.tried ? gn : undefined, pf: pf || undefined, pf_used: pfN, imgs: items.filter(x => x.img).length, domains: [...new Set(items.map(x => hostOf(x.url)))].slice(0, 8) };
  return items;
}

let pfWarmT = null;
// Keeps the publisher feed cache warm (feeds are cached 8 min) so a search never waits for cold feed fetches. Only runs when PUB_FEEDS=1.
function pfWarm(deps) {
  deps = deps || {}; if ((deps.env || process.env).PUB_FEEDS !== '1' || pfWarmT) return;
  const run = () => Promise.all(PF.map(f => pfLoad(f, Object.assign({}, deps, { pfTimeoutMs: 8000, force: true })).catch(() => {}))).catch(() => {});
  run(); pfWarmT = setInterval(run, 6 * 60 * 1000); if (pfWarmT.unref) pfWarmT.unref();
}
module.exports = { pfWarm, pubFeedSearch, pubFeedProbe, parseFeed, gnState: () => ({ cached: GN_CACHE.size, paused_s: Math.max(0, Math.round((gnPause - Date.now()) / 1000)) }), decodeGNews, decodeItems, pageMeta, enabled, search, classify, expandQueries, searxng, normalizeUrl, credibility, fuse, toMarkdown, readTop, fetchHtml };
