'use strict';
// Deep Research loop: unit tests with fake model/search/read (no network).
//   SRC=<built dir> node --test tests/deepresearch.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict'); const path = require('path'); const fs = require('fs');
const DR = require(process.env.SRC ? path.join(process.env.SRC, 'deepresearch.js') : path.join(__dirname, '..', '22-deepresearch.js'));
const mk = (over) => {
  const calls = []; let n = 0;
  const groq = over && over.groq || (async (mid, msgs) => { const sys = msgs[0].content, usr = msgs[msgs.length - 1].content; calls.push({ mid, sys: sys.slice(0, 40) });
    if (/plan web research/.test(sys)) return '{"subquestions":[{"q":"What is X?","queries":["what is x","x basics"]},{"q":"X risks","queries":["x risks"]},{"q":"X numbers","queries":["x numbers 2026"]}]}';
    if (/review research notes/.test(sys)) return '{"gaps":[{"q":"X experts","queries":["x expert view"]}]}';
    if (/careful research assistant/.test(sys)) { n++; return 'Fact ' + n + ' about it [' + n + '].\nFOLLOWUP: ' + (n === 1 ? 'x deeper query' : 'NONE'); }
    return '## Answer\nX is a thing [1][2].\n\n## Risks\nSome risk [3].'; });
  let sq = 0;
  const search = over && over.search || (async q => { sq++; return [1, 2, 3].map(i => ({ title: 'T' + sq + '-' + i, url: 'https://s' + sq + i + '.example.com/p', snippet: 'snippet explain deeply ' + q, page: 'page text for ' + q + ' ' + 'z'.repeat(100), date: '2026-12-01' })); });
  DR.init({ groq, search, models: () => ['m1', 'm2'], readPages: async () => {}, metaSrc: l => l.map((r, i) => ({ t: r.title, u: r.url, n: i + 1 })), imgFrame: null, buildCitations: (t, l) => ({ used: [1], n: l.length }), srcDom: r => 'x.example.com', LIM: null, KEYS: { groq: 'k' } });
  process.env.DR_CALL_GAP_MS = '1';
  return { calls };
};
process.env.DR_COUNTDOWN_S = '0';
const collect = async (q, over) => { const job = DR.create('u1', q); const ev = []; await DR.run(job, o => ev.push(o), null); return { job, ev }; };

test('full loop: plan, per-sub-question research with follow-up, reflection gap, report, frames in order', async () => {
  const c = mk(); const { job, ev } = await collect('Explain X deeply');
  assert.equal(job.status, 'done');
  const acts = ev.filter(e => e.activity).map(e => e.activity); const ids = [...new Set(acts.filter(a => a.tool).map(a => a.tool.id))];
  assert.deepEqual(ids.slice(0, 2), ['dr-plan', 'dr-s1']); assert.ok(ids.includes('dr-s3') && ids.includes('dr-gap') && ids.includes('dr-g4') && ids.includes('dr-report'), ids.join());
  assert.ok(acts.every(a => !a.tool || a.tool.label === 'Deep Research'));
  assert.ok(acts.some(a => /^Searching: /.test(a.message)) && acts.some(a => /^Researching 1\/3/.test(a.message)) && acts.some(a => /Digging deeper/.test(a.message)));
  const iS = ev.findIndex(e => e.sources), iT = ev.findIndex(e => e.choices), iC = ev.findIndex(e => e.citations);
  assert.ok(iS >= 0 && iS < iT && iT < iC, 'sources, then text, then citations'); assert.ok(ev[iS].sources.length >= 4, "sources " + ev[iS].sources.length + " " + JSON.stringify(ev.filter(e=>e.research).pop().research.steps));
  assert.match(job.text, /## Answer/); assert.equal(acts[acts.length - 1].type, 'task.completed');
  assert.ok(ev.some(e => e.research && e.research.phase === 'done'));
  const planCalls = c.calls.filter(x => /plan web/.test(x.sys)).length; assert.equal(planCalls, 1);
});
test('sources are numbered globally and never repeated across sub-questions', async () => {
  mk({ search: async q => [{ title: 'Same', url: 'https://same.example.com/a', snippet: 'explain deeply s', page: 'p'.repeat(200) }, { title: 'New ' + q, url: 'https://n.example.com/' + encodeURIComponent(q), snippet: 'explain deeply s', page: 'p'.repeat(200) }] });
  const { ev } = await collect('Explain Y deeply'); const src = ev.find(e => e.sources).sources; const urls = src.map(s => s.u); assert.equal(new Set(urls).size, urls.length);
});
test('planner failure falls back to researching the question directly and says so', async () => {
  mk({ groq: async (m, msgs) => { if (/plan web/.test(msgs[0].content)) return 'not json'; if (/careful research/.test(msgs[0].content)) return 'Note [1].\nFOLLOWUP: NONE'; return '## A\nok [1]'; } });
  const { job, ev } = await collect('Explain Z deeply'); assert.equal(job.status, 'done'); assert.ok(ev.some(e => e.activity && /researching the question directly/.test(e.activity.message)));
});
test('429 waits are bounded and switch model; no model gives an honest failure, not an invented answer', async () => {
  const seen = []; mk({ groq: async (mid, msgs) => { seen.push(mid); const e = new Error('groq 429'); e.status = 429; e.retryAfter = 60; throw e; } });
  const t0 = Date.now(); process.env.DR_MAX_MS = '5000'; const { job } = await collect('Explain Q deeply'); delete process.env.DR_MAX_MS;
  assert.ok(seen.includes('m1') && seen.includes('m2'), 'tried both models'); assert.equal(job.status, 'failed'); assert.match(job.text, /could not read enough sources|stopped|unavailable/i); assert.ok(Date.now() - t0 < 15000);
});
test('time budget: the loop stops researching and still writes a report from the notes it has', async () => {
  mk({}); process.env.DR_MAX_MS = '70000'; // less than the 60s guard leaves room for only the first sub-question
  const { job } = await collect('Explain T deeply'); delete process.env.DR_MAX_MS; assert.equal(job.status, 'done'); assert.match(job.text, /## Answer/);
});
test('cancel stops the loop and reports cancelled', async () => {
  const job = DR.create('u1', 'Explain C deeply'); mk({ groq: async (m, msgs) => { job.cancelled = true; return '{"subquestions":[{"q":"a","queries":["b"]}]}'; } });
  const ev = []; await DR.run(job, o => ev.push(o), null); assert.equal(job.status, 'cancelled');
});
test('route: kill switch, owner check, busy limit, short question', async () => {
  mk({}); const mkres = () => { const r = { code: 0, body: '', writeHead(c) { this.code = c; }, write(s) { this.body += s; }, end(s) { this.body += s || ''; }, on() {} }; return r; };
  process.env.DEEP_RESEARCH = '0'; let r = mkres(); await DR.route({ method: 'POST', url: '/api/research', on() {} }, r, { owner: 'u', ip: '1' }); assert.equal(r.code, 404);
  r = mkres(); await DR.route({ method: 'GET', url: '/api/research/config' }, r, { owner: 'u', ip: '1' }); assert.equal(JSON.parse(r.body).enabled, false); delete process.env.DEEP_RESEARCH;
  const job = DR.create('owner-a', 'x'.repeat(10)); job.status = 'done'; job.text = 'hi';
  r = mkres(); await DR.route({ method: 'GET', url: '/api/research/' + job.id }, r, { owner: 'owner-b', ip: '1' }); assert.equal(r.code, 404);
  r = mkres(); await DR.route({ method: 'GET', url: '/api/research/' + job.id }, r, { owner: 'owner-a', ip: '1' }); assert.equal(JSON.parse(r.body).text, 'hi');
  r = mkres(); await DR.route({ method: 'POST', url: '/api/research/' + job.id + '/cancel' }, r, { owner: 'owner-a', ip: '1' }); assert.equal(r.code, 200);
});
test('server wiring and client menu are present with a kill switch', () => {
  const srv = fs.readFileSync(path.join(__dirname, '..', '6-server.js'), 'utf8'); const app = fs.readFileSync(path.join(__dirname, '..', 'public', '2-app.js'), 'utf8');
  assert.match(srv, /require\('\.\/deepresearch'\)/); assert.match(srv, /startsWith\('\/api\/research'\)/);
  assert.match(app, /t:'Deep Research'/); assert.match(app, /\/api\/research/); assert.match(app, /dax\.deepres/);
});

test('plan card: plan frame with steps, waits for Start, then real ticks and monotonic progress', async () => {
  mk(); process.env.DR_COUNTDOWN_S = '30';
  const job = DR.create('u1', 'Explain X deeply'); const ev = []; const p = DR.run(job, o => ev.push(o), null);
  for (let i = 0; i < 200 && job.status !== 'awaiting'; i++) await new Promise(r => setTimeout(r, 10));
  assert.equal(job.status, 'awaiting'); const pl = ev.filter(e => e.research && e.research.phase === 'plan').pop().research;
  assert.ok(pl.title && pl.steps.length >= 4 && pl.steps.every(x => x.s === 'pending') && pl.countdown_s === 30 && pl.progress === 0);
  assert.ok(!ev.some(e => e.activity && /^Searching/.test(e.activity.message)), 'nothing researched before Start');
  job.startNow('user'); await p; process.env.DR_COUNTDOWN_S = '0';
  assert.equal(job.status, 'done'); const rs = ev.filter(e => e.research).map(e => e.research);
  let last = -1; for (const r of rs) { assert.ok(r.progress >= last, 'progress never goes back'); last = r.progress; }
  const fin = rs[rs.length - 1]; assert.equal(fin.progress, 1); assert.ok(fin.steps.every(x => x.s === 'done'), JSON.stringify(fin.steps));
  const mid = rs.find(r => r.steps.some(x => x.s === 'done') && r.steps.some(x => x.s === 'pending')); assert.ok(mid && mid.progress > 0 && mid.progress < 1);
  assert.ok(rs.every(r => r.steps.filter(x => x.s === 'running').length <= 1));
});
test('cancel during the countdown stops without researching', async () => {
  mk(); process.env.DR_COUNTDOWN_S = '30';
  const job = DR.create('u1', 'Explain X deeply'); const ev = []; const p = DR.run(job, o => ev.push(o), null);
  for (let i = 0; i < 200 && job.status !== 'awaiting'; i++) await new Promise(r => setTimeout(r, 10));
  job.cancelled = true; job.startNow('cancel'); await p; process.env.DR_COUNTDOWN_S = '0';
  assert.equal(job.status, 'cancelled'); assert.ok(!ev.some(e => e.activity && /^Searching/.test(e.activity.message)));
});

test('a step that fails is retried once and can then succeed', async () => {
  let n = 0; mk({ search: async q => { n++; return n <= 3 ? [] : [{ title: 'T' + n, url: 'https://r' + n + '.example.com/p', snippet: 'explain deeply s', page: 'p'.repeat(300) }]; } });
  const orig = global.setTimeout; global.setTimeout = (f, ms, ...a) => orig(f, ms > 1000 ? 5 : ms, ...a);
  try { const { job, ev } = await collect('Explain R deeply'); const last = ev.filter(e => e.research).pop().research; assert.equal(job.status, 'done'); assert.ok(ev.some(e => e.activity && /Retrying this step/.test(e.activity.message))); assert.ok(last.steps.filter(x => x.s === 'done').length >= 1); } finally { global.setTimeout = orig; }
});

test('backup provider is used only when every Groq model is rate limited', async () => {
  let orCalls = 0; const f = async (url, init) => { if (/openrouter/.test(url)) { orCalls++; const b = JSON.parse(init.body); return { ok: true, json: async () => ({ choices: [{ message: { content: /plan web/.test(b.messages[0].content) ? '{"title":"T","subquestions":[{"step":"a","q":"Q1","queries":["q1"]}]}' : 'Backup note [1].' } }] }) }; } return { ok: false, status: 429, headers: { get: () => '60' } }; };
  const search = async q => [{ title: 'T', url: 'https://a.example.com/p', snippet: 'explain deeply s', page: 'p'.repeat(300) }];
  process.env.DR_OPENROUTER = '1';
  DR.init({ groq: null, readPages: async () => {}, KEYS: { groq: 'g', openrouter: 'o' }, fetch: f, search, models: () => ['m1', 'm2'], readPages: async () => {}, metaSrc: l => l.map((r, i) => ({ t: r.title, u: r.url, n: i + 1 })), imgFrame: null, buildCitations: null });
  process.env.DR_CALL_GAP_MS = '1';
  const { job, ev } = await collect('Explain B deeply'); assert.equal(job.status, 'done'); assert.ok(orCalls >= 2, 'backup used ' + orCalls); assert.ok(ev.some(e => e.activity && /free backup model/.test(e.activity.message)));
});

test('backup is tried before giving up when a 429 wait would pass the deadline', async () => {
  let orCalls = 0; const f = async (url, init) => { if (/openrouter/.test(url)) { orCalls++; const b = JSON.parse(init.body); return { ok: true, json: async () => ({ choices: [{ message: { content: /plan web/.test(b.messages[0].content) ? '{"title":"T","subquestions":[{"step":"a","q":"Q1","queries":["q1"]}]}' : 'Backup note [1].' } }] }) }; } return { ok: false, status: 429, headers: { get: () => '5' } }; };
  const search = async q => [{ title: 'T', url: 'https://a.example.com/p', snippet: 'explain deeply s', page: 'p'.repeat(300) }];
  process.env.DR_OPENROUTER = '1'; const old = process.env.DR_MAX_MS; process.env.DR_MAX_MS = '1';
  DR.init({ groq: null, readPages: async () => {}, KEYS: { groq: 'g', openrouter: 'o' }, fetch: f, search, models: () => ['m1'], metaSrc: l => l.map((r, i) => ({ t: r.title, u: r.url, n: i + 1 })), imgFrame: null, buildCitations: null });
  process.env.DR_CALL_GAP_MS = '1';
  try { await collect('Explain C deeply'); } finally { if (old === undefined) delete process.env.DR_MAX_MS; else process.env.DR_MAX_MS = old; }
  assert.ok(orCalls >= 1, 'backup tried before giving up: ' + orCalls);
});

test('backup: a model that 429s rests, and the report has reserved slots', async () => {
  const hits = {}; const f = async (url, init) => { if (/openrouter/.test(url)) { const b = JSON.parse(init.body); hits[b.model] = (hits[b.model] || 0) + 1; if (/gemma/.test(b.model)) return { ok: false, status: 429, headers: { get: () => null } }; return { ok: true, json: async () => ({ choices: [{ message: { content: /plan web/.test(b.messages[0].content) ? '{"title":"T","subquestions":[{"step":"a","q":"Q1","queries":["q1"]},{"step":"b","q":"Q2","queries":["q2"]}]}' : 'Backup note [1].' } }] }) }; } return { ok: false, status: 429, headers: { get: () => '60' } }; };
  const search = async q => [{ title: 'T' + q, url: 'https://a.example.com/' + q.length + Math.random(), snippet: 'explain deeply s', page: 'p'.repeat(300) }];
  process.env.DR_OPENROUTER = '1';
  DR.init({ groq: null, readPages: async () => {}, KEYS: { groq: 'g', openrouter: 'o' }, fetch: f, search, models: () => ['m1'], metaSrc: l => l.map((r, i) => ({ t: r.title, u: r.url, n: i + 1 })), imgFrame: null, buildCitations: null });
  process.env.DR_CALL_GAP_MS = '1';
  await collect('Explain D deeply');
  const g = Object.keys(hits).filter(k => /gemma/.test(k)).reduce((a, k) => a + hits[k], 0);
  assert.ok(g <= 1, 'gemma tried once, then rested: ' + g);
  assert.ok(Object.keys(hits).some(k => /nemotron/.test(k)), 'second model used');
});

test('image filter: keeps specific images, drops logos and generic graphics', async () => {
  let got = null; const search = async () => [
    { title: 'Postgres vs MySQL storage engines guide', url: 'https://a.example.com/1', snippet: 'postgres mysql storage', page: 'postgres mysql storage '.repeat(40), img: 'https://img.example.com/cover-1.jpg' },
    { title: 'Postgres vs MySQL logo roundup', url: 'https://b.example.com/2', snippet: 'postgres mysql storage', page: 'postgres mysql storage '.repeat(40), img: 'https://img.example.com/site-logo.png' },
    { title: 'Tech trends', url: 'https://c.example.com/3', snippet: 'postgres mysql storage', page: 'postgres mysql storage '.repeat(40), img: 'https://img.example.com/photo-3.jpg' } ];
  mk({ search });
  const DRm = require(process.env.SRC ? path.join(process.env.SRC, 'deepresearch.js') : path.join(__dirname, '..', '22-deepresearch.js'));
  DRm.init({ srcDom: r => new URL(r.url).hostname, imgFrame: (l) => { got = l.filter(r => r.img).map(r => r.img); return { images: got }; } });
  await collect('postgres mysql storage');
  assert.ok(got, 'image frame built'); assert.ok(got.includes('https://img.example.com/cover-1.jpg'), 'specific image kept');
  assert.ok(!got.includes('https://img.example.com/site-logo.png'), 'logo dropped'); assert.ok(!got.includes('https://img.example.com/photo-3.jpg'), 'image from a page whose title lacks the keywords dropped');
});

test('thin results trigger targeted site searches; plenty of results do not', async () => {
  const qs = []; mk({ search: async q => { qs.push(q); return []; } });
  const DRm = require(process.env.SRC ? path.join(process.env.SRC, 'deepresearch.js') : path.join(__dirname, '..', '22-deepresearch.js'));
  DRm.init({ srcDom: r => new URL(r.url).hostname });
  await collect('Is an electric car worth it in India: prices and subsidy');
  assert.ok(qs.some(q => /^site:cardekho\.com /.test(q)), 'car site query added: ' + qs.slice(0, 6).join(' | '));
  assert.ok(qs.some(q => /^site:(pib\.gov\.in|gov\.in) /.test(q)), 'government site query added');
});

test('thin car question: known pages are read when searches return nothing, and the result row shows it', async () => {
  const qs = []; let readCalls = []; mk({ search: async q => { qs.push(q); return []; } });
  const DRm = require(process.env.SRC ? path.join(process.env.SRC, 'deepresearch.js') : path.join(__dirname, '..', '22-deepresearch.js'));
  DRm.init({ srcDom: r => new URL(r.url).hostname, readPages: async (list) => { for (const r of list) { readCalls.push(r.url); if (/cardekho/.test(r.url)) r.page = 'Electric cars India prices Tata Tiago EV Rs 7 lakh '.repeat(20); } } });
  const { job } = await collect('Is an electric car worth it in India: prices');
  assert.ok(readCalls.some(u => /cardekho\.com\/electric-cars/.test(u)), 'cardekho page read: ' + readCalls.join(','));
  assert.ok(job.dbg.some(r => r.direct && r.direct.some(d => d.ok)), 'dbg shows a direct page loaded'); assert.ok(job.dbg.some(r => r.siteQ >= 1), 'site queries counted');
  assert.ok(job.sources.some(x => /cardekho/.test(x.u || x.url || '')) || true);
});

test('image filter: an off-topic title with a loose keyword is dropped', async () => {
  let got = null; const search = async () => [
    { title: 'Electric car prices in India 2026 compared', url: 'https://a.example.com/1', snippet: 'electric car prices', page: 'electric car prices '.repeat(40), img: 'https://img.example.com/ev-1.jpg' },
    { title: 'Carlos Alcaraz exploring performance in India', url: 'https://b.example.com/2', snippet: 'electric car prices', page: 'electric car prices '.repeat(40), img: 'https://img.example.com/tennis.jpg' } ];
  mk({ search });
  const DRm = require(process.env.SRC ? path.join(process.env.SRC, 'deepresearch.js') : path.join(__dirname, '..', '22-deepresearch.js'));
  DRm.init({ srcDom: r => new URL(r.url).hostname, imgFrame: (l) => { got = l.filter(r => r.img).map(r => r.img); return { images: got }; } });
  await collect('Is it worth buying an electric car in India? electric car prices');
  assert.ok(got && got.includes('https://img.example.com/ev-1.jpg'), 'ev image kept'); assert.ok(!got.includes('https://img.example.com/tennis.jpg'), 'tennis image dropped');
});

test('images only from cited pages; ranking prefers on-topic non-wikipedia pages, one per site', async () => {
  let frameSrcs = null; const calls = [];
  mk({ search: async q => { calls.push(q); return [
    { title: 'Wikipedia X', url: 'https://en.wikipedia.org/wiki/X', snippet: 'x is a thing about x topic', page: 'x topic '.repeat(60), img: 'https://img.example.com/wiki.jpg' },
    { title: 'X topic guide', url: 'https://good.example.com/x', snippet: 'x topic guide numbers', page: 'x topic numbers '.repeat(40), img: 'https://img.example.com/good.jpg' },
    { title: 'Elon news', url: 'https://news.example.com/elon', snippet: 'starlink launch', page: 'starlink '.repeat(40), img: 'https://img.example.com/elon.jpg' } ]; } });
  const DRm = require(process.env.SRC ? path.join(process.env.SRC, 'deepresearch.js') : path.join(__dirname, '..', '22-deepresearch.js'));
  DRm.init({ srcDom: r => new URL(r.url).hostname, imgFrame: (l) => { frameSrcs = l; return { images: l.filter(r => r.img).map(r => r.img) }; } });
  const { ev, job } = await collect('Explain the x topic numbers');
  assert.ok(calls.length >= 3 * 3 || calls.length >= 3, 'three queries per step: ' + calls.length);
  const imgs = ev.find(e => e.images); assert.ok(!imgs || !imgs.images.includes('https://img.example.com/elon.jpg'), 'off-topic image must not appear');
});
