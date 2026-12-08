'use strict';
// DAX open sources (Dec 8): keyless free public APIs searched in parallel and handed to search v2 fusion as extra result lists.
// Hacker News (Algolia), Wikipedia, Wikidata, arXiv, Crossref, GitHub, StackExchange, GDELT. Each source has a timeout, an hourly call cap
// (so we stay under the public per-IP limits), a circuit breaker after repeated failures, and a 5 minute cache. Never throws. Kill switch: OPEN_SOURCES=0.
const num = (k, d) => { const v = +process.env[k]; return Number.isFinite(v) && v > 0 ? v : d; };
const enabled = () => process.env.OPEN_SOURCES !== '0';
const UA = 'DAX/1.0 (+https://dax-hilal.onrender.com; contact via site)';
const clean = s => String(s || '').replace(/<[^>]*>/g, ' ').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const ST = {}; // per source: {calls:[ts], fails:n, until:ts, ok:n, last:''}
const CACHE = new Map();
function st(n) { return ST[n] || (ST[n] = { calls: [], fails: 0, until: 0, ok: 0, last: '' }); }
async function jget(url, o, f) {
  const r = await (f || fetch)(url, { headers: Object.assign({ 'user-agent': UA, accept: 'application/json' }, (o && o.headers) || {}), signal: AbortSignal.timeout((o && o.ms) || 4500) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return o && o.text ? r.text() : r.json();
}
const iso = d => { const t = new Date(d); return isNaN(t) ? '' : t.toISOString(); };
const SRC = {
  hn: { cap: 600, run: async (q, f, it) => { const j = await jget('https://hn.algolia.com/api/v1/'+(it&&it.news?'search_by_date?numericFilters=created_at_i%3E'+(Math.floor(Date.now()/1000)-86400*21)+'&query=':'search?query=')+'' + encodeURIComponent(q) + '&tags=story&hitsPerPage=8', {}, f); return (j.hits || []).filter(h => h.title).map(h => ({ kind: 'web', title: clean(h.title), url: h.url || 'https://news.ycombinator.com/item?id=' + h.objectID, snippet: (h.points || 0) + ' points, ' + (h.num_comments || 0) + ' comments on Hacker News', date: iso(h.created_at), source: host(h.url || 'news.ycombinator.com') || 'news.ycombinator.com', discussion: 'https://news.ycombinator.com/item?id=' + h.objectID })); } },
  wikipedia: { cap: 800, run: async (q, f) => { const j = await jget('https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=' + encodeURIComponent(q) + '&format=json&srlimit=3&origin=*', {}, f); return ((j.query || {}).search || []).map(h => ({ kind: 'web', title: clean(h.title), url: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(h.title.replace(/ /g, '_')), snippet: clean(h.snippet), date: '', source: 'en.wikipedia.org' })); } },
  wikidata: { cap: 400, run: async (q, f) => { const j = await jget('https://www.wikidata.org/w/api.php?action=wbsearchentities&search=' + encodeURIComponent(q) + '&language=en&format=json&limit=3&origin=*', {}, f); return (j.search || []).filter(h => h.description).map(h => ({ kind: 'web', title: clean(h.label) + ' (' + clean(h.description) + ')', url: 'https://www.wikidata.org/wiki/' + h.id, snippet: clean(h.description), date: '', source: 'wikidata.org' })); } },
  arxiv: { cap: 120, run: async (q, f, it) => { const x = await jget('https://export.arxiv.org/api/query?search_query=' + q.split(' ').slice(0, 5).map(k => 'all:' + encodeURIComponent(k)).join('+AND+') + '&max_results=6&sortBy=' + (it && it.recent ? 'submittedDate' : 'relevance') + '&sortOrder=descending', { text: true, ms: 6000 }, f); return [...x.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(m => { const e = m[1]; const g = t => { const r = new RegExp('<' + t + '[^>]*>([\\s\\S]*?)</' + t + '>').exec(e); return r ? clean(r[1]) : ''; }; const id = g('id'); return { kind: 'web', title: g('title'), url: id.replace('http://', 'https://'), snippet: g('summary').slice(0, 240), date: iso(g('published')), source: 'arxiv.org' }; }).filter(r => r.title && r.url); } },
  crossref: { cap: 120, run: async (q, f, it) => { const j = await jget('https://api.crossref.org/works?query=' + encodeURIComponent(q) + (it && it.recent ? '&filter=from-pub-date:' + new Date(Date.now() - 548 * 864e5).toISOString().slice(0, 7) + ',until-pub-date:' + new Date().toISOString().slice(0, 10) : '') + '&rows=6&select=title,URL,issued,container-title,abstract', {}, f); return (((j.message || {}).items) || []).filter(h => h.title && h.title[0]).map(h => { const p = ((h.issued || {})['date-parts'] || [[]])[0] || []; return { kind: 'web', title: clean(h.title[0]), url: h.URL, snippet: clean(h.abstract || (h['container-title'] || [''])[0]).slice(0, 240), date: p[0] ? iso(p[0] + '-' + String(p[1] || 1).padStart(2, '0') + '-' + String(p[2] || 1).padStart(2, '0')) : '', source: host(h.URL) }; }); } },
  github: { cap: 40, run: async (q, f) => { const j = await jget('https://api.github.com/search/repositories?q=' + encodeURIComponent(q) + '&per_page=6', { headers: { accept: 'application/vnd.github+json' } }, f); return (j.items || []).map(h => ({ kind: 'web', title: h.full_name + (h.description ? ': ' + clean(h.description).slice(0, 100) : ''), url: h.html_url, snippet: (h.stargazers_count || 0) + ' stars, updated ' + String(h.pushed_at || '').slice(0, 10), date: iso(h.pushed_at), source: 'github.com' })); } },
  stackexchange: { cap: 150, run: async (q, f) => { const r = await (f || fetch)('https://api.stackexchange.com/2.3/search/advanced?q=' + encodeURIComponent(q) + '&site=stackoverflow&pagesize=6&order=desc&sort=relevance', { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(4500) }); if (!r.ok) throw new Error('HTTP ' + r.status); const j = await r.json(); return (j.items || []).map(h => ({ kind: 'web', title: clean(h.title), url: h.link, snippet: (h.score || 0) + ' votes, ' + (h.answer_count || 0) + ' answers' + (h.is_answered ? ', answered' : ''), date: h.last_activity_date ? new Date(h.last_activity_date * 1000).toISOString() : '', source: 'stackoverflow.com' })); } },
  gdelt: { cap: 30, run: async (q, f) => { const j = await jget('https://api.gdeltproject.org/api/v2/doc/doc?query=' + encodeURIComponent(q) + '&mode=artlist&format=json&maxrecords=8&sort=datedesc&timespan=7d', { ms: 2200 }, f); return (j.articles || []).filter(a => a.title && a.url && /english/i.test(a.language || 'english')).map(a => ({ kind: 'news', title: clean(a.title), url: a.url, snippet: clean(a.domain || ''), date: a.seendate ? iso(a.seendate.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/, '$1-$2-$3T$4:$5:$6Z')) : '', source: a.domain || host(a.url) })); } },
};
const BIO = /\b(disease|clinical|therapy|therapies|patient|patients|drug|cancer|gene|genes|crispr|medical|medicine|vaccine|trial|diagnosis|syndrome|tumou?r|virus|protein)\b/i;
function pick(intent) {
  const s = ['hn'];
  if (intent && intent.news) s.push('gdelt'); else s.push('wikipedia', 'wikidata');
  if (intent && intent.academic) { s.push('crossref'); if (!BIO.test(intent.q || '')) s.push('arxiv'); } // arXiv has little biomedicine, so it only adds noise there
  if (intent && intent.tech) s.push('github', 'stackexchange');
  if (!intent || (!intent.news && !intent.academic && !intent.tech)) s.push('crossref');
  return s;
}
async function one(n, q, f, it) {
  const s = st(n), now = Date.now(), d = SRC[n];
  if (s.until > now) return [];
  s.calls = s.calls.filter(t => now - t < 3600e3); if (s.calls.length >= d.cap) { s.last = 'hourly cap'; return []; }
  const k = n + '|' + (it && it.news ? 'n|' : '') + (it && it.recent ? 'r|' : '') + q.toLowerCase(); const c = CACHE.get(k); if (c && now - c.t < 300e3) return c.v;
  s.calls.push(now);
  try { const v = (await d.run(q, f, it)).filter(x => x.title && /^https?:/.test(x.url)).map((x, i) => Object.assign(x, { surl: '', engines: [n], rank: i + 1, via: 'open' })); s.ok++; s.fails = 0; s.last = 'ok ' + v.length; CACHE.set(k, { t: now, v }); if (CACHE.size > 300) CACHE.delete(CACHE.keys().next().value); return v; }
  catch (e) { s.fails++; s.last = String(e.message || e).slice(0, 60); if (s.fails >= 3) { s.until = now + 5 * 60e3; s.fails = 0; } return []; }
}
// returns an array of result lists (one per source that answered)
const STOPW = new Set('the a an and or of to in on for with at by from is are was were be been this that these those it its as not but have has had will would can could than then also into about over after before what who whom which when where why how latest news today week this recent new newest current update updates announcement announcements please tell explain example examples give show find best top most more some any all do does did me my you your i we they their there here just only very much many'.split(' '));
function keywords(q) { const w = String(q || '').toLowerCase().split(/[^a-z0-9.+#_-]+/).filter(x => x.length >= 2 && !STOPW.has(x)); const seen = new Set(); const out = []; for (const x of w) if (!seen.has(x)) { seen.add(x); out.push(x); } return out.slice(0, 5).join(' '); }
async function search(q, intent, deps) {
  if (!enabled()) return [];
  q = String(q || '').replace(/\s+/g, ' ').trim().slice(0, 160); if (!q) return [];
  intent = Object.assign({}, intent, { q, recent: /\b(latest|recent|recently|newest|new|current|this (week|month|year)|today|2026|2025)\b/i.test(q) });
  const f = deps && deps.fetch; const names = pick(intent); const kq = keywords(q) || q;
  const out = []; // collect as sources finish; stop waiting at the deadline so one slow source cannot hold back the rest
  await Promise.race([Promise.all(names.map(n => one(n, kq, f, intent).then(l => { if (l.length) out.push(l); }, () => {}))), new Promise(r => setTimeout(r, num('OPEN_SOURCES_BUDGET_MS', 3500)))]);
  return out.slice();
}
const status = () => Object.fromEntries(Object.keys(SRC).map(n => { const s = st(n); const now = Date.now(); return [n, { ok: s.ok, last: s.last, calls_1h: s.calls.filter(t => now - t < 3600e3).length, cap_1h: SRC[n].cap, paused_s: Math.max(0, Math.round((s.until - now) / 1000)) }]; }));
module.exports = { keywords, search, status, enabled, pick, _SRC: SRC, _reset: () => { for (const k of Object.keys(ST)) delete ST[k]; CACHE.clear(); } };
