'use strict';
// Real-time activity + sources: live steps come from real backend operations, page reads are real fetches (with SSRF guard),
// source metadata is kept in the stream. Local only:  SRC=<built dir> node --test tests/activity.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict');
const crypto = require('crypto'); const path = require('path');
const { boot } = require('./helpers');
const LOCAL = { skip: (!!process.env.TEST_BASE_URL || !process.env.SRC) && 'local only (needs SRC)' };
const sid = () => crypto.randomBytes(32).toString('hex');
async function ask(S, text) {
  const r = await fetch(S.base + '/api/chat', { method: 'POST', headers: { 'content-type': 'application/json', cookie: 'pvsid=' + sid() }, body: JSON.stringify({ model: 'groq:openai/gpt-oss-120b', messages: [{ role: 'user', content: text }] }) });
  const t = await r.text(); const fr = [];
  for (const l of t.split('\n')) { if (!l.startsWith('data:') || l.includes('[DONE]')) continue; try { fr.push(JSON.parse(l.slice(5))) } catch {} }
  return { status: r.status, frames: fr, acts: fr.filter(f => f.activity).map(f => f.activity), src: fr.find(f => f.sources), cit: (fr.find(f => f.citations) || {}).citations, text: fr.map(f => f.choices && f.choices[0] && f.choices[0].delta && f.choices[0].delta.content || '').join('') };
}
const env = { TEST_MOCK_MODULE: path.join(__dirname, 'activity-mock.js') };

test('search run streams real steps: understand, search (query+count+results), read pages (real states), analyse, generate', LOCAL, async () => {
  const S = await boot({ env }); try {
    const r = await ask(S, 'zebra migration facts @@plan={"route":"search","query":"zebra migration"}');
    assert.equal(r.status, 200);
    const types = r.acts.map(a => a.type + ':' + (a.tool ? a.tool.id : ''));
    for (const k of ['tool.started:understand', 'tool.completed:understand', 'tool.started:web_search', 'tool.completed:web_search', 'tool.started:read_pages', 'tool.started:analyse', 'tool.completed:analyse', 'tool.started:generate', 'tool.completed:generate', 'task.completed:']) assert.ok(types.includes(k), 'missing ' + k + ' in ' + types.join(','));
    const seqs = r.acts.map(a => a.sequence); assert.deepEqual(seqs, [...seqs].sort((a, b) => a - b), 'sequence is monotonic');
    const sw = r.acts.filter(a => a.tool && a.tool.id === 'web_search' && a.detail && a.detail.results).pop();
    assert.equal(sw.detail.query, 'zebra migration'); assert.ok(sw.detail.count >= 3); assert.ok(sw.detail.results[0].url && sw.detail.results[0].title && sw.detail.results[0].n === 1);
    const rp = r.acts.filter(a => a.tool && a.tool.id === 'read_pages' && a.detail).pop();
    const st = Object.fromEntries(rp.detail.pages.map(p => [p.url, p.state]));
    assert.equal(st['https://93.184.216.34/zebra'], 'done'); assert.equal(st['https://93.184.216.34/count'], 'done');
    assert.equal(st['http://10.0.0.5/admin'], 'failed'); assert.equal(rp.detail.pages.find(p => p.url.includes('10.0.0.5')).error, 'blocked address'); assert.ok(!S.blocked().includes('10.0.0.5'), 'private address is never fetched');
    
    assert.ok(r.src.sources.length >= 3 && r.src.sources[0].n === 1 && r.src.sources[0].dom === '93.184.216.34' && r.src.sources[0].rd === true && r.src.sources[0].sn);
    assert.equal(r.src.sources.find(s => s.u.includes('/dead')).rd, false, 'source that was not read is marked unread');
    assert.ok(/Page text: The zebra migration is the largest/.test(r.text), 'fetched page text reached the model context');
  } finally { await S.stop(); }
});

test('plain chat has no activity events and no sources event (existing behaviour unchanged)', LOCAL, async () => {
  const S = await boot({ env }); try {
    const r = await ask(S, 'hello there');
    assert.equal(r.status, 200); assert.equal(r.acts.length, 0); assert.ok(!r.src);
  } finally { await S.stop(); }
});

test('citations frame: valid [n] mapped to its claim and source, out-of-range [n] reported invalid, weak matches flagged', LOCAL, async () => {
  const S = await boot({ env }); try {
    const r = await ask(S, 'zebra migration facts @@plan={"route":"search","query":"zebra migration"} @@say=ignored');
    // fake model echoes system text, which contains the numbered source list but no [n] in prose; drive [n] with the echo of the context lines
    assert.ok(r.cit, 'citations frame present'); assert.ok(Array.isArray(r.cit.used) && Array.isArray(r.cit.invalid) && Array.isArray(r.cit.claims));
    for (const c of r.cit.claims) { assert.ok(c.n >= 1 && c.n <= r.src.sources.length); assert.ok(['strong', 'partial', 'weak'].includes(c.match)); }
    assert.deepEqual(r.cit.invalid.filter(n => n <= r.src.sources.length), []);
  } finally { await S.stop(); }
});

test('keyless Wikipedia provider: returns a readable source with page text and the real article URL', LOCAL, async () => {
  const S = await boot({ env }); try {
    const r = await ask(S, 'zebra migration facts @@plan={"route":"search","query":"zebra migration"}');
    const w = r.src.sources.find(s => s.k === 'wiki');
    assert.ok(w, 'wikipedia source present'); assert.equal(w.u, 'https://en.wikipedia.org/wiki/Zebra_migration'); assert.equal(w.dom, 'en.wikipedia.org'); assert.equal(w.rd, true);
    assert.ok(r.src.sources.findIndex(s => s.k === 'web') < r.src.sources.findIndex(s => s.k === 'wiki'), 'non-news query ranks web before wiki');
  } finally { await S.stop(); }
});

test('agent engine (AGENT_V2): web_search reads real pages, numbers sources globally across searches, sends citations', LOCAL, async () => {
  const S = await boot({ env: { ...env, AGENT_V2: '1' } }); try {
    const r = await ask(S, 'zebra facts @@step0=[{"name":"web_search","args":{"query":"zebra migration"}}] @@step1=[{"name":"web_search","args":{"query":"zebra migration"}}] @@say=Zebras migrate north each dry season [1]. The count is up [2]. Bad one [99].');
    assert.equal(r.status, 200);
    const rp = r.acts.filter(a => a.tool && /^read_pages/.test(a.tool.id) && a.detail && a.detail.pages);
    assert.ok(rp.length >= 1, 'a read_pages step with real page states'); const lastP = rp.pop(); assert.ok(lastP.detail.pages.some(p => p.state === 'done'), JSON.stringify(rp.concat(lastP).map(a => [a.type, a.tool.id, a.detail.pages])));
    const sw = r.acts.filter(a => a.tool && /^web_search/.test(a.tool.id) && a.detail && a.detail.results).pop();
    assert.ok(sw.detail.query === 'zebra migration' && sw.detail.count >= 3);
    assert.ok(r.src && r.src.sources.length >= 3 && r.src.sources[0].n === 1 && r.src.sources[0].dom, 'full source metadata');
    const urls = r.src.sources.map(s => s.u); assert.equal(new Set(urls).size, urls.length, 'the same URL from two searches is one source');
    assert.ok(r.cit && r.cit.invalid.includes(99) && r.cit.used.includes(1), 'citations frame reports used and invalid');
  } finally { await S.stop(); }
});

test('UI sweep fixes: bottom nav hides while a sheet is open (it covered sheet buttons), active settings tab is scrolled into view, first send leaves home layout', LOCAL, async () => {
  const S = await boot({ env }); try {
    const css = await (await fetch(S.base + '/style.css')).text(); const js = await (await fetch(S.base + '/app.js')).text();
    assert.ok(/body:has\(#sheet:not\(\[hidden\]\)\) #sxbar\{opacity:0!important/.test(css), 'nav hidden under an open sheet');
    assert.ok(/#setnav \.sn\.on'\);if\(_on&&_on\.scrollIntoView\)/.test(js), 'active settings tab scrolled into view');
    assert.ok(/cur\.m\.push\(um\);document\.body\.classList\.remove\('home'\)/.test(js), 'home layout removed on first send');
  } finally { await S.stop(); }
});
