'use strict';
// Deep Research (Dec 8): an autonomous multi-step research loop that can run for several minutes.
// plan sub-questions -> for each: search, read pages, write cited notes (+ one follow-up search when the notes name a gap)
// -> reflect on missing angles (extra sub-questions) -> write one cited report. Real searches and real pages only.
// Streams the same SSE frames as /api/chat (activity events, sources, images, OpenAI-style text deltas, citations) so web and
// native can reuse their renderers, plus a {research:{...}} progress frame. Jobs live in memory (lost on restart).
// Two-phase: the plan is sent first as a card (title + steps); the loop starts when the user taps Start or the countdown (DR_COUNTDOWN_S, default 45) ends.
// Every {research:{...}} frame carries the full steps list (state pending|running|done|failed) and a real progress fraction.
// Kill switch: env DEEP_RESEARCH=0. Time cap: DR_MAX_MS (default 9 min). Free Groq models only.
const crypto = require('crypto');
const num = (k, d) => { const v = +process.env[k]; return Number.isFinite(v) && v > 0 ? v : d; };
const jobs = new Map();
let D = {};
function init(d) { D = Object.assign(D, d || {}); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const strip = s => String(s || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
const enabled = () => process.env.DEEP_RESEARCH !== '0';
const cfg = () => ({ maxMs: num('DR_MAX_MS', 540000), maxSub: Math.min(8, num('DR_MAX_SUBQ', 4)), readPer: Math.min(5, num('DR_READ_PER_SUBQ', 3)), gap: num('DR_CALL_GAP_MS', 2500) });

// ---- model call: Groq free models, chain + bounded waits (never hammers: waits Retry-After or backs off, then switches model) ----
async function groqCall(id, messages, max) {
  const key = D.KEYS && D.KEYS.groq; if (!key) { const e = new Error('no key'); e.status = 401; throw e; }
  const r = await (D.fetch || fetch)('https://api.groq.com/openai/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(45000), body: JSON.stringify({ model: id, messages, temperature: 0.3, max_tokens: max || 900 }) });
  if (!r.ok) { const e = new Error('groq ' + r.status); e.status = r.status; e.retryAfter = +r.headers.get('retry-after') || 0; throw e; }
  const j = await r.json(); const m = j.choices && j.choices[0] && j.choices[0].message; const t = strip(m && m.content);
  if (!t) { const e = new Error('empty'); e.status = 502; throw e; }
  return t;
}
// Backup provider: OpenRouter free models (key already on the server for DAX Ultra). Used ONLY when every Groq model is rate limited; flag DR_OPENROUTER=0 turns it off.
const OR_MODELS = ['google/gemma-4-31b-it:free', 'nvidia/nemotron-3-ultra-550b-a55b:free', 'google/gemma-4-26b-a4b-it:free', 'nvidia/nemotron-3.5-super-vl:free']; let orDay = { d: '', n: 0 }; const orLog = []; const orCool = {}; let lastDbg = [];
const orOn = () => process.env.DR_OPENROUTER !== '0' && !!(D.KEYS && D.KEYS.openrouter);
const orBudget = () => { const d = new Date().toISOString().slice(0, 10); if (orDay.d !== d) orDay = { d, n: 0 }; return orDay.n < num('DR_OR_PER_DAY', 25); };
async function orCall(id, messages, max) {
  const r = await (D.fetch || fetch)('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + D.KEYS.openrouter, 'http-referer': 'https://dax-hilal.onrender.com', 'x-title': 'DAX Deep Research' }, signal: AbortSignal.timeout(60000), body: JSON.stringify({ model: id, messages, temperature: 0.3, max_tokens: Math.min(4000, max * 2) }) });
  if (!r.ok) { const e = new Error('openrouter ' + r.status); e.status = r.status; throw e; }
  const j = await r.json(); const m = j.choices && j.choices[0] && j.choices[0].message; const t = strip(m && m.content);
  if (!t) { const e = new Error('empty'); e.status = 502; throw e; } return t;
}
async function orAsk(messages, o) {
  if (!orOn() || !orBudget() || (o.orUsed && o.orUsed.n >= num('DR_OR_PER_RUN', 12) - (o.report ? 0 : 3))) return null; /* the last 3 slots of a run are kept for the final report */
  for (const id of OR_MODELS) {
    if (o.cancelled()) throw new Error('cancelled'); if ((orCool[id] || 0) > Date.now()) continue; /* a model that returned 429 rests for 5 minutes */
    try { const t = await orCall(id, messages, o.max); orDay.n++; if (o.orUsed) o.orUsed.n++; orLog.push({ m: id, ok: true }); if (o.onBackup) o.onBackup(); return t; }
    catch (e) { if (e.message === 'cancelled') throw e; const st = e.status || e.name || 'err'; orLog.push({ m: id, ok: false, st }); if (orLog.length > 12) orLog.shift(); if (st === 429) orCool[id] = Date.now() + 300000; else { orDay.n++; if (o.orUsed) o.orUsed.n++; } }
  }
  return null;
}
let lastCall = 0, rot = 0;
async function ask(messages, o) {
  let models = (D.models ? D.models() : []).slice(0, 3); if (models.length > 1 && o.max < 1500) { const k = (rot++) % models.length; models = models.slice(k).concat(models.slice(0, k)); } /* spread the small calls over the free models so one bucket is not drained */ const call = D.groq || groqCall; let lastErr = new Error('no model');
  for (let round = 0; round < 2; round++) {
    for (const mid of models) {
      for (let a = 0; a < 3; a++) {
        if (o.cancelled()) throw new Error('cancelled');
        if (Date.now() > o.deadline) { const e = new Error('time budget used'); e.budget = true; throw e; }
        const gap = lastCall + o.gap - Date.now(); if (gap > 0) await sleep(gap); lastCall = Date.now();
        try { return await call(mid, messages, o.max); } catch (e) {
          lastErr = e; const st = e.status || 0;
          if (st === 429 || st >= 500 || e.name === 'TimeoutError') {
            const ra = (e.retryAfter || 0) * 1000; if (st === 429 && ra > 30000) break; // asked to wait long: try the next model
            const w = Math.min(ra || 1500 * Math.pow(2, a), 30000); if (Date.now() + w > o.deadline) { if (st === 429) { const t = await orAsk(messages, o); if (t) return t; } throw e; }
            if (o.onWait && w >= 3000) o.onWait(w); await sleep(w); continue;
          }
          if (st === 400 || st === 404 || st === 502) break; // this model cannot do it: next model
          throw e;
        }
      }
    }
    if (!(lastErr && lastErr.status === 429) || Date.now() + 22000 > o.deadline) break;
    { const t = await orAsk(messages, o); if (t) return t; }
    if (o.onWait) o.onWait(20000); await sleep(20000); // every free model is limited: wait once, then go round again
  }
  throw lastErr;
}
const parseJson = t => { const s = String(t || ''); const i = s.indexOf('{'), j = s.lastIndexOf('}'); if (i < 0 || j <= i) return null; try { return JSON.parse(s.slice(i, j + 1)); } catch { return null; } };
const cleanQ = q => String(q || '').replace(/[\n\r"]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);

// ---- the loop ----
// targeted site searches for current-fact questions (India, prices, subsidies, government); used only when the normal searches found fewer than 5 on-topic pages
const SITE_MAP = [
  [/\b(car|cars|ev|evs|electric vehicle|suv|sedan|hatchback|scooter|bike|motorcycle|two.?wheeler)\b/i, ['cardekho.com', 'carwale.com', 'autocarindia.com']],
  [/\b(phone|phones|smartphone|mobile|laptop|tablet|headphones|earbuds|tv|gadget)\b/i, ['gadgets360.com', '91mobiles.com']],
  [/\b(subsid(y|ies)|scheme|policy|government|govt|tax|gst|rbi|fame|pm.?kisan|regulation|law|act)\b/i, ['pib.gov.in', 'gov.in']],
  [/\b(stock|share price|nifty|sensex|mutual fund|ipo|inflation|repo)\b/i, ['economictimes.indiatimes.com', 'moneycontrol.com']],
  [/\b(college|exam|admission|jee|neet|upsc|cuet|syllabus|cutoff)\b/i, ['careers360.com', 'shiksha.com']],
  [/\b(hotel|flight|train|visa|travel|trip)\b/i, ['makemytrip.com', 'irctc.co.in']]
];
const siteQueries = (text, base) => { const t = String(text || ''); const lists = SITE_MAP.filter(([re]) => re.test(t)).map(x => x[1]); const out = []; for (let k = 0; k < 3; k++) for (const l of lists) if (l[k] && !out.includes(l[k])) out.push(l[k]); /* one site per matching topic first */ return out.slice(0, 2).map(d => 'site:' + d + ' ' + base); };
// known-good listing/government pages (checked to load, Dec 8 2026), used only when searches come back thin; read like any other source and cited only if the report uses them
const DIRECT_MAP = [
  [/\b(car|cars|ev|evs|electric vehicle|suv|sedan|hatchback)\b/i, ['https://www.cardekho.com/electric-cars', 'https://www.carwale.com/electric-cars/']],
  [/\b(subsid(y|ies)|incentive|scheme|fame|pm.?e.?drive|government|govt)\b/i, ['https://pmedrive.heavyindustries.gov.in/', 'https://www.evreporter.com/']],
  [/\b(phone|phones|smartphone|mobile)\b/i, ['https://www.91mobiles.com/', 'https://www.gadgets360.com/mobiles']],
  [/\b(running costs?|cost per km|per km|electricity|fuel sav\w*|savings|total cost of ownership|tco|ownership)\b/i, ['https://www.evselect.in/ev-calculators/ev-vs-petrol-cost-calculator']]
];
const directPages = text => { const t = String(text || ''); const lists = DIRECT_MAP.filter(([re]) => re.test(t)).map(x => x[1]); const out = []; for (let k = 0; k < 2; k++) for (const l of lists) if (l[k] && !out.includes(l[k])) out.push(l[k]); return out.slice(0, 3); };
// keep an image only when it looks specific to the question: not a logo/icon/abstract/stock graphic, and the page title or image text shares at least 2 distinct question keywords (1 when the question has only 1)
const GENERIC_IMG = /(logo|icon|avatar|sprite|placeholder|favicon|gravatar|default|blank|pixel|spacer|banner|abstract|background|stock|generic|ai[-_]?generated|\.svg(\?|$)|\.gif(\?|$))/i;
const imgKw = q => [...new Set(String(q || '').toLowerCase().match(/[a-z0-9\u0900-\u097f]{4,}/g) || [])].filter(w => !/^(what|which|that|this|with|from|your|their|about|between|compare|current|latest|recent|facts|main|differences|should|explain|startup|performance|licensing|india|indian|worth|buying|models|model|2025|2026|2027|world|best|top)$/.test(w));
const imgOkFor = (r, q) => { const u = String(r && r.img || ''); if (!u || GENERIC_IMG.test(u)) return false; const kw = imgKw(q); if (!kw.length) return true; const t = (String(r.title || '') + ' ' + String(r.pageTitle || '')).toLowerCase(); const hit = kw.filter(w => t.includes(w)).length; return hit >= Math.min(2, kw.length); };
async function run(job, W, deps) {
  const imgOk = r => imgOkFor(r, job.question);
  const C = cfg(); let T0 = Date.now(); let deadline = T0 + C.maxMs; const Q = job.question; const srcs = []; const seen = new Map(); const notes = []; const failed = [];
  const today = new Date().toISOString().slice(0, 10); const D2 = deps || D;
  let sn = 0, step = null; const taskId = 't_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const act = (type, tool, status, message, opId) => { const ev = { taskId, eventId: 'e' + (++sn), operationId: opId || null, sequence: sn, type, timestamp: new Date().toISOString(), tool: tool ? { id: tool, label: 'Deep Research' } : null, status, message: String(message || '') }; W({ activity: ev }); return ev.eventId; };
  const start = (tool, msg) => { step = { tool, id: act('tool.started', tool, 'running', msg) }; return step; };
  const prog = (msg) => { if (step) act('tool.progress', step.tool, 'running', msg, step.id); };
  const done = (msg) => { if (step) { act('tool.completed', step.tool, 'done', msg, step.id); step = null; } };
  const bad = (msg) => { if (step) { act('tool.failed', step.tool, 'failed', msg, step.id); step = null; } };
  const plan = { title: '', steps: [] }; let units = 0, totalUnits = 1, prevP = 0;
  let curU = 0; // research steps finished (done or failed) + a capped fraction of the running one; a retry never adds progress
  const pr = () => { if (job.status === 'done') return 1; const N = plan.steps.length || 1; const fin = plan.steps.filter(x => x.s === 'done' || x.s === 'failed').length; const run = plan.steps.some(x => x.s === 'running') ? Math.min(0.9, curU / 3) : 0; return Math.max(prevP, Math.min(0.97, (fin + run) / N)); };
  const frame = (ph, extra) => { job.phase = ph; prevP = pr(); W({ research: Object.assign({ id: job.id, phase: ph, title: plan.title, steps: plan.steps.map(x => ({ t: x.t, s: x.s })), progress: Math.round(prevP * 1000) / 1000, sources: srcs.length, elapsed_s: Math.round((Date.now() - T0) / 1000), max_s: Math.round(C.maxMs / 1000) }, extra || {}) }); };
  const unit = () => { units++; curU = Math.min(3, curU + 1); frame('progress'); };
  const orUsed = { n: 0 }; const o = (max) => ({ orUsed, onBackup: () => prog('Groq is busy, used the free backup model'), max, deadline, gap: C.gap, cancelled: () => job.cancelled, onWait: w => prog('The AI service is busy, waiting ' + Math.ceil(w / 1000) + 's') });
  const left = () => deadline - Date.now();
  const host = r => { try { return D2.srcDom ? D2.srcDom(r) : new URL(r.url).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const chk = () => { if (job.cancelled) throw new Error('cancelled'); };

  // research one sub-question: search its queries, read new pages, write cited notes; returns the follow-up query the notes name (or '')
  async function research(sq, queries, label, readN, cu) { // cu: count this call in the progress bar (the follow-up round does not)
    let u = 0; const tick = () => { if (cu && u < 3) { u++; unit(); } };
    try { return await research0(sq, queries, label, readN, tick); } finally { while (cu && u < 3) tick(); }
  }
  async function research0(sq, queries, label, readN, tick) {
    const found = [];
    const qs = queries.slice(0, 2); { const own = cleanQ(sq); if (own && !qs.some(x => x.toLowerCase() === own.toLowerCase())) qs.push(own); } // a third query: the sub-question itself
    for (const q of qs) {
      chk(); if (left() < 25000) break; prog('Searching: ' + q);
      let res = []; try { res = await D2.search(q); } catch { res = []; }
      for (const r of res || []) { if (!r || !r.url || !r.title) continue; if (D2.readable && !D2.readable(r)) continue; if (seen.has(r.url) || found.some(x => x.url === r.url)) continue; found.push(r); }
    }
    tick();
    // rank: on-topic first (keyword overlap with the sub-question and the main question), non-Wikipedia preferred, one page per site
    const kw = [...new Set((sq + ' ' + Q).toLowerCase().match(/[a-z0-9\u0900-\u097f]{4,}/g) || [])].filter(w => !/^(what|which|that|this|with|from|your|their|about|between|compare|current|latest|recent|facts|main|differences|should)$/.test(w));
    const rel = r => { if (!kw.length) return 1; const t = (String(r.title) + ' ' + String(r.snippet || '') + ' ' + String(r.page || '').slice(0, 1500)).toLowerCase(); return kw.filter(w => t.includes(w)).length / kw.length; };
    const dbgE = { siteQ: 0, siteRes: 0, siteNew: 0, direct: [] }; const direct = [];
    if (found.filter(r => rel(r) >= 0.1).length < 5 && left() > 60000) { // thin results: add targeted site searches, then known pages
      for (const q of siteQueries(Q + ' ' + sq, cleanQ(sq).split(' ').slice(0, 8).join(' '))) {
        chk(); if (left() < 40000) break; prog('Searching: ' + q); let res = []; try { res = await D2.search(q); } catch { res = []; } dbgE.siteQ++; dbgE.siteRes += (res || []).length;
        for (const r of res || []) { if (!r || !r.url || !r.title) continue; if (D2.readable && !D2.readable(r)) continue; if (seen.has(r.url) || found.some(x => x.url === r.url)) continue; found.push(r); dbgE.siteNew++; }
      }
      for (const u of directPages(Q + ' ' + sq)) { if (seen.has(u) || found.some(x => x.url === u)) continue; let t = ''; try { t = new URL(u).hostname.replace(/^www\./, ''); } catch { continue; } direct.push({ title: t, url: u, snippet: '', cap: 5000 }); }
    }
    // policy/incentive sub-questions always get the official pages, even when ordinary search is not thin (a dictionary page must not stand in for the scheme)
    if (!direct.length && /\b(subsid(y|ies)|incentive|scheme|fame|pm.?e.?drive|tax benefit|gst)\b/i.test(sq) && /\b(india|indian|gov|fame|pm.?e.?drive|rupee|lakh)\b/i.test(Q + ' ' + sq)) for (const u of DIRECT_MAP[1][1]) { if (seen.has(u) || found.some(x => x.url === u)) continue; let t = ''; try { t = new URL(u).hostname.replace(/^www\./, ''); } catch { continue; } direct.push({ title: t, url: u, snippet: '', cap: 5000 }); }
    if (!direct.length && /\b(running costs?|cost per km|per km|fuel sav\w*|savings|total cost of ownership|tco|electricity)\b/i.test(sq) && /\b(ev|evs|electric (car|cars|vehicle|vehicles))\b/i.test(Q + ' ' + sq) && /\b(india|indian|rupee|lakh)\b/i.test(Q + ' ' + sq)) { const u = 'https://www.evselect.in/ev-calculators/ev-vs-petrol-cost-calculator'; if (!seen.has(u) && !found.some(x => x.url === u)) direct.push({ title: 'evselect.in', url: u, snippet: '', cap: 5000 }); }
    const wiki = r => /(^|\.)wikipedia\.org$/i.test(host(r) || '');
    const sc = r => (r.page ? 1.5 : (r.snippet ? 0.75 : 0)) + rel(r) * 3 - (wiki(r) ? 1.5 : 0);
    const ranked = found.map(r => ({ r, s: sc(r), rl: rel(r) })).sort((a, b) => b.s - a.s); let okR = ranked.filter(x => x.rl >= 0.1); const nOk = okR.length; const fb = okR.length < 2; if (fb) okR = ranked.filter(x => x.rl > 0).slice(0, 2); const hostN = new Map(); const pick = [];
    for (const x of okR) { const h = host(x.r) || x.r.url; if ((hostN.get(h) || 0) >= 2) continue; hostN.set(h, (hostN.get(h) || 0) + 1); pick.push(x.r); if (pick.length >= readN) break; }
    for (const d of direct.slice(0, 2)) pick.push(d);
    const dbgRow = Object.assign({ found: found.length, onTopic: nOk, fallback: fb, picked: pick.length }, dbgE); (job.dbg = job.dbg || []).push(dbgRow); lastDbg = job.dbg;
    const need = pick.filter(r => !r.page);
    if (need.length && D2.readPages && left() > 20000) { try { chk(); prog('Reading ' + need.map(host).filter(Boolean).slice(0, 2).join(', ')); await D2.readPages(need, () => {}, () => job.cancelled); } catch { /* snippets only */ } }
    tick();
    dbgRow.direct = direct.slice(0, 2).map(d => ({ h: host(d), ok: !!d.page, n: d.page ? d.page.length : 0 }));
    const use = pick.filter(r => r.page || r.snippet); if (!use.length) return { fu: '', n: 0 };
    const block = use.map(r => { srcs.push(r); seen.set(r.url, srcs.length); const n = srcs.length; const ex = String(r.page || r.snippet || '').replace(/\s+/g, ' ').slice(0, r.cap || 2800); return '[' + n + '] ' + String(r.title).slice(0, 120) + ' (' + host(r) + (r.date ? ', ' + r.date : '') + (r.page ? '' : ', snippet only') + ')\n' + ex; }).join('\n\n');
    chk(); prog('Writing notes: ' + label);
    const t = await ask([{ role: 'system', content: 'You are a careful research assistant. Use ONLY the numbered sources. Write concise notes (max 170 words) that answer the sub-question: facts, numbers, dates, names, each claim followed by its source number like [3]. Say where sources disagree. Say plainly what the sources do not answer. Never invent anything. End with one last line: FOLLOWUP: <one new web search query for the biggest remaining gap> or FOLLOWUP: NONE.' }, { role: 'user', content: 'Today: ' + today + '\nMain question: ' + Q + '\nSub-question: ' + sq + '\n\nSources:\n' + block }], o(520));
    const m = /^\s*FOLLOWUP:\s*(.*)$/im.exec(t); const fu = m && !/^none\b/i.test(m[1].trim()) ? cleanQ(m[1]) : ''; const body = t.replace(/^\s*FOLLOWUP:.*$/im, '').trim();
    tick(); notes.push({ sq, text: body, n: use.length }); return { fu, n: use.length };
  }

  try {
    // 1) plan (sent to the user as a card; the loop waits for Start or the countdown)
    start('dr-plan', 'Planning the research'); frame('planning');
    let pj = null; for (let at = 0; at < 3 && !(pj && Array.isArray(pj.subquestions) && pj.subquestions.length); at++) { try { if (at) { prog('Planner busy, trying again'); await new Promise(r => setTimeout(r, 4000 * at)); } chk(); pj = parseJson(await ask([{ role: 'system', content: 'You plan web research. Reply with JSON only, no prose: {"title":"short title, max 7 words","subquestions":[{"step":"what will be checked, as a short action sentence of max 12 words","q":"a specific sub-question","queries":["search query 1","search query 2"]}]}. Give 4 to ' + C.maxSub + ' sub-questions that cover different angles (background, current facts, numbers, comparisons, risks, expert views, recent changes). Queries are 3 to 8 words, search-engine style. Write step and title in the language of the question.' }, { role: 'user', content: 'Today: ' + today + '\nQuestion: ' + Q }], o(1800))); } catch (e) { if (e.message === 'cancelled') throw e; } }
    let subs = pj && Array.isArray(pj.subquestions) ? pj.subquestions.map(s => ({ t: String(s && s.step || s && s.q || '').replace(/\s+/g, ' ').slice(0, 110), q: String(s && s.q || '').slice(0, 200), queries: (Array.isArray(s && s.queries) ? s.queries : []).map(cleanQ).filter(Boolean) })).filter(s => s.q && s.queries.length) : [];
    let direct = false; if (!subs.length) { direct = true; subs = [{ t: 'Research the question directly', q: Q, queries: [cleanQ(Q), cleanQ(Q + ' overview')] }]; }
    subs = subs.slice(0, C.maxSub); job.total = subs.length; plan.title = String(pj && pj.title || '').replace(/\s+/g, ' ').slice(0, 70) || (Q.length > 60 ? Q.slice(0, 57) + '...' : Q);
    subs.forEach((s2, i) => { s2.si = i; plan.steps.push({ t: s2.t, s: 'pending' }); }); plan.steps.push({ t: 'Write the final report with sources', s: 'pending' });
    totalUnits = subs.length * 3 + 3; done(direct ? 'Planner unavailable, researching the question directly' : 'Planned ' + subs.length + ' sub-questions');
    const cd = process.env.DR_COUNTDOWN_S !== undefined ? Math.max(0, +process.env.DR_COUNTDOWN_S || 0) : 45;
    job.status = 'awaiting'; frame('plan', { countdown_s: cd }); const how = await new Promise(res => { job.startNow = res; const t = setTimeout(() => res('auto'), cd * 1000); job.clear = () => clearTimeout(t); }); if (job.clear) job.clear(); job.startNow = null;
    chk(); job.status = 'running'; T0 = Date.now(); deadline = T0 + C.maxMs; frame('start', { how });
    // 2) research each sub-question separately
    const runSub = async (s, i, N, tag) => {
      const lab = s.q.slice(0, 80); const st = plan.steps[s.si]; st.s = 'running'; curU = 0; start('dr-' + tag + (i + 1), 'Researching ' + (i + 1) + '/' + N + ': ' + lab); frame('research', { i: i + 1, n: N, subquestion: lab });
      try {
        const r = await research(s.q, s.queries, lab, C.readPer, true);
        if (r.fu && r.n < 3 && left() > 120000) { prog('Digging deeper: ' + r.fu); const r2 = await research(s.q + ' (follow-up: ' + r.fu + ')', [r.fu], lab, 2); done('Done ' + (i + 1) + '/' + N + ' (' + (r.n + r2.n) + ' sources)'); }
        else done(r.n ? 'Done ' + (i + 1) + '/' + N + ' (' + r.n + ' sources)' : 'No readable sources for this one');
        if (!r.n) failed.push(lab); st.s = r.n ? 'done' : 'failed'; frame('progress');
      } catch (e) { if (e.message === 'cancelled') throw e; failed.push(lab); st.s = 'failed'; bad('Could not finish: ' + lab); frame('progress'); if (e.budget) return false; }
      if (st.s === 'failed' && !s.retried && !job.cancelled && left() > 150000) { s.retried = true; const k = failed.lastIndexOf(lab); if (k >= 0) failed.splice(k, 1); start('dr-r' + tag + (i + 1), 'Retrying this step after a pause'); await sleep(20000); return runSub(s, i, N, tag); }
      return true;
    };
    for (let i = 0; i < subs.length; i++) { chk(); if (left() < 60000) { failed.push(...subs.slice(i).map(s => s.q.slice(0, 80) + ' (time limit)')); break; } if (!(await runSub(subs[i], i, subs.length, 's'))) break; }
    // 3) reflect: which important angles are still missing
    if (notes.length && !direct && !failed.length && left() > 150000) { // lighter runs: no gap round when a step already failed (free-tier capacity)
      start('dr-gap', 'Checking what is missing'); frame('reflect'); let gaps = [];
      try { const g = parseJson(await ask([{ role: 'system', content: 'You review research notes. List up to 2 important sub-questions that the notes do not cover yet. Reply with JSON only: {"gaps":[{"q":"...","queries":["...","..."]}]} or {"gaps":[]} when nothing important is missing.' }, { role: 'user', content: 'Question: ' + Q + '\n\nNotes:\n' + notes.map(n => '- ' + n.sq + ': ' + n.text).join('\n').slice(0, 6000) }], o(900))); gaps = (g && Array.isArray(g.gaps) ? g.gaps : []).map(s => ({ q: String(s && s.q || '').slice(0, 200), queries: (Array.isArray(s && s.queries) ? s.queries : []).map(cleanQ).filter(Boolean) })).filter(s => s.q && s.queries.length).slice(0, 1); } catch (e) { if (e.message === 'cancelled') throw e; }
      done(gaps.length ? 'Found ' + gaps.length + ' missing angle' + (gaps.length > 1 ? 's' : '') : 'No important gaps'); job.total += gaps.length; gaps.forEach(g2 => { g2.si = plan.steps.length - 1; g2.t = 'Fill a gap: ' + (g2.q.length > 70 ? g2.q.slice(0, 70).replace(/\s+\S*$/, '') + '...' : g2.q); plan.steps.splice(g2.si, 0, { t: g2.t, s: 'pending' }); totalUnits += 3; });
      for (let i = 0; i < gaps.length; i++) { chk(); if (left() < 70000) break; if (!(await runSub(gaps[i], subs.length + i, subs.length + gaps.length, 'g'))) break; }
    }
    // 4) final report
    chk(); start('dr-report', 'Writing the report'); plan.steps[plan.steps.length - 1].s = 'running'; frame('report');
    let text = '', ok = true;
    if (!notes.length) { ok = false; text = 'I could not read enough sources to research this. ' + (failed.length ? 'Nothing usable came back for: ' + failed.join('; ') + '. ' : '') + 'Please try again in a few minutes.'; bad('No usable sources'); }
    else {
      const tail = failed.length ? '\nNot covered (no usable sources or out of time): ' + failed.join('; ') : '';
      try { const o2 = o(1900); o2.report = true; o2.deadline = Math.max(deadline, Date.now() + 120000); /* the report always gets up to 2 more minutes, even when the loop used the whole budget */ text = await ask([{ role: 'system', content: 'You write the final research report for the user. Use ONLY the notes and their source numbers. Start with a direct 2 to 3 sentence answer. Then sections with ## headings, one per theme, with concrete facts and a source number like [3] after each claim. Add "## Where sources disagree or are unsure" when relevant and "## Not verified" for gaps. Plain words, no filler, no source list at the end, never mention notes or sub-questions. Write in the language and script the question was written in.' }, { role: 'user', content: 'Today: ' + today + '\nQuestion: ' + Q + '\n\nNotes:\n' + notes.map(n => '### ' + n.sq + '\n' + n.text).join('\n\n').slice(0, 9000) + tail }], o2); done('Report ready'); }
      catch (e) { if (e.message === 'cancelled') throw e; ok = false; bad('Report writer unavailable'); text = 'The report writer was unavailable (' + String(e.message || e).slice(0, 80) + '), so these are the raw research notes with their sources:\n\n' + notes.map(n => '## ' + n.sq + '\n' + n.text).join('\n\n'); }
    }
    // 5) frames: sources, images, text, citations
    if (srcs.length) { W({ sources: D2.metaSrc ? D2.metaSrc(srcs) : srcs.map(r => ({ t: r.title, u: r.url })), searched: true }); try { const cited = new Set((String(text).match(/\[(\d{1,3})\]/g) || []).map(x => +x.slice(1, -1))); const f = D2.imgFrame && cited.size ? D2.imgFrame(srcs.map((r, i) => cited.has(i + 1) && imgOk(r) ? r : Object.assign({}, r, { img: '' })), Q) : null; /* images only from pages the report cites */ if (f) W(f); } catch { /* images are optional */ } }
    job.text = text; for (let i = 0; i < text.length; i += 400) W({ choices: [{ delta: { content: text.slice(i, i + 400) } }] });
    try { const c = srcs.length && D2.buildCitations ? D2.buildCitations(text, srcs) : null; if (c) W({ citations: c }); } catch { /* optional */ }
    job.sources = D2.metaSrc ? D2.metaSrc(srcs) : []; job.status = ok ? 'done' : 'failed'; act(ok ? 'task.completed' : 'task.failed', null, ok ? 'done' : 'failed', ok ? 'Research complete' : 'Research incomplete', null);
    plan.steps[plan.steps.length - 1].s = ok ? 'done' : 'failed'; frame('done', { notes: notes.length, failed: failed.length });
  } catch (e) {
    const c = e && e.message === 'cancelled'; job.status = c ? 'cancelled' : 'failed'; bad(c ? 'Stopped' : 'Research failed');
    const msg = c ? '(research stopped)' : 'Deep Research stopped: ' + String(e && e.message || e).slice(0, 120) + '.' + (notes.length ? ' Notes so far:\n\n' + notes.map(n => '## ' + n.sq + '\n' + n.text).join('\n\n') : '');
    job.text = msg; W({ choices: [{ delta: { content: msg } }] }); act('task.failed', null, 'failed', c ? 'Cancelled' : 'Task failed', null);
  }
  job.ended = Date.now();
}

// ---- jobs + HTTP ----
function create(owner, question) { const id = 'dr_' + crypto.randomBytes(6).toString('hex'); const job = { id, owner, question, status: 'running', phase: 'start', created: Date.now(), events: [], subs: new Set(), cancelled: false, text: '', sources: [], total: 0 }; jobs.set(id, job); return job; }
function emitter(job) { return obj => { const s = 'data: ' + JSON.stringify(obj) + '\n\n'; if (job.events.length < 4000) job.events.push(s); for (const r of job.subs) { try { r.write(s); } catch { job.subs.delete(r); } } }; }
function attach(res, job, from) {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', 'x-accel-buffering': 'no' });
  for (const s of job.events.slice(from || 0)) res.write(s);
  if (!act0(job)) { res.write('data: [DONE]\n\n'); return res.end(); }
  job.subs.add(res); const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch { clearInterval(ping); } }, 15000);
  res.on('close', () => { clearInterval(ping); job.subs.delete(res); });
  job.onEnd = (job.onEnd || []).concat(() => { clearInterval(ping); try { res.write('data: [DONE]\n\n'); res.end(); } catch { /* closed */ } });
}
function launch(job) {
  const W = emitter(job); const stopT = setTimeout(() => { job.cancelled = true; }, cfg().maxMs + 180000); // absolute stop
  run(job, W, null).catch(e => { job.status = 'failed'; W({ choices: [{ delta: { content: 'Deep Research failed: ' + String(e && e.message || e).slice(0, 100) } }] }); }).finally(() => { clearTimeout(stopT); for (const f of job.onEnd || []) f(); setTimeout(() => jobs.delete(job.id), 3600e3).unref(); });
}
const act0 = j => j.status === 'running' || j.status === 'awaiting';
const running = () => [...jobs.values()].filter(act0).length;
const json = (res, code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
async function route(req, res, ctx) {
  const p = req.url.split('?')[0]; const LIM = D.LIM;
  if (p === '/api/research/config' && req.method === 'GET') return json(res, 200, { or: { on: orOn(), has_key: !!(D.KEYS && D.KEYS.openrouter), used_today: orDay.n, cool: Object.keys(orCool).filter(k => orCool[k] > Date.now()), log: orLog.slice(-8) }, last_run_dbg: lastDbg, enabled: enabled(), max_minutes: Math.round(cfg().maxMs / 60000), running: running() });
  if (!enabled()) return json(res, 404, { error: 'Deep Research is off' });
  if (p === '/api/research' && req.method === 'POST') {
    let body = '', big = false; req.on('data', c => { body += c; if (body.length > 8000) { big = true; req.destroy(); } });
    return req.on('end', () => {
      if (big) return; let q = ''; try { q = String(JSON.parse(body).question || '').replace(/\s+/g, ' ').trim(); } catch { return json(res, 400, { error: 'bad request' }); }
      if (q.length < 6) return json(res, 400, { error: 'Write the question to research (at least a few words)' }); q = q.slice(0, 600);
      if (LIM && LIM.hit('dr-ip:' + ctx.ip, num('DR_PER_HOUR', 4), 3600e3)) return json(res, 429, { error: 'Deep Research limit reached for this hour. Try again later.' });
      if (LIM && LIM.day('dr', num('DR_PER_DAY', 25))) return json(res, 429, { error: 'Deep Research daily limit reached. Try tomorrow.' });
      if (running() >= num('DR_MAX_JOBS', 2)) return json(res, 429, { error: 'Deep Research is busy with other research. Try again in a few minutes.' });
      const job = create(ctx.owner, q); const W0 = emitter(job); W0({ research: { id: job.id, phase: 'start', sources: 0, elapsed_s: 0, max_s: Math.round(cfg().maxMs / 1000) } });
      attach(res, job, 0); launch(job);
    });
  }
  const m = /^\/api\/research\/(dr_[a-f0-9]{12})(\/stream|\/cancel|\/start)?$/.exec(p); if (!m) return json(res, 404, { error: 'not found' });
  const job = jobs.get(m[1]); if (!job || job.owner !== ctx.owner) return json(res, 404, { error: 'No such research (it may have finished long ago or the server restarted)' });
  if (m[2] === '/cancel' && req.method === 'POST') { job.cancelled = true; if (job.startNow) job.startNow('cancel'); return json(res, 200, { ok: true }); }
  if (m[2] === '/start' && req.method === 'POST') { if (job.status === 'awaiting' && job.startNow) { job.startNow('user'); return json(res, 200, { ok: true, started: true }); } return json(res, 200, { ok: true, started: false, status: job.status }); }
  if (m[2] === '/stream' && req.method === 'GET') { const from = Math.max(0, +(new URL(req.url, 'http://x').searchParams.get('from')) || 0); return attach(res, job, from); }
  if (req.method === 'GET' && !m[2]) return json(res, 200, { dbg: job.dbg, id: job.id, status: job.status, phase: job.phase, elapsed_s: Math.round(((job.ended || Date.now()) - job.created) / 1000), events: job.events.length, text: act0(job) ? undefined : job.text, sources: act0(job) ? undefined : job.sources });
  return json(res, 405, { error: 'method not allowed' });
}
module.exports = { init, route, run, create, ask, enabled, cfg, _jobs: jobs, _emitter: emitter };
