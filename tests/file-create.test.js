'use strict';
// Phase 6 part 2: create_file tool generates real CSV/XLSX/DOCX/PDF/PPTX downloads, owner-locked, 15-min TTL.
//   SRC=<built dir> node --test tests/file-create.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict');
const crypto = require('crypto'), path = require('path');
const { boot } = require('./helpers');
const LOCAL = { skip: (!!process.env.TEST_BASE_URL || !process.env.SRC) && 'local only (needs SRC)' };
const SRC = process.env.SRC || '.';
const FGEN = require(path.join(SRC, 'filegen.js'));
const ATT = require(path.join(SRC, 'attach.js'));

// ---- unit: generators round-trip through the Phase 6 part 1 readers ----
test('unit: csv quoting', () => {
  assert.equal(FGEN._csvText([['a', 'x, y'], ['b', 'say "hi"']]), 'a,"x, y"\r\nb,"say ""hi"""\r\n');
});
test('unit: generated XLSX round-trips through the attach reader, numbers stay numbers', () => {
  const b = FGEN._xlsxBuf([{ name: 'Sales', rows: [['Region', 'Revenue'], ['North & South', '4200'], ['Srinagar', '99.5']] }]);
  assert.equal(ATT._zipKind(b), 'xlsx');
  const t = ATT._xlsxText(b);
  assert.match(t, /Sheet: Sales/);
  assert.match(t, /Region \| Revenue/);
  assert.match(t, /North & South \| 4200/);
  assert.match(t, /Srinagar \| 99\.5/);
});
test('unit: generated DOCX round-trips through the attach reader', () => {
  const b = FGEN._docxBuf(['Quarterly report', '', 'Revenue grew in Srinagar.']);
  assert.equal(ATT._zipKind(b), 'docx');
  const t = ATT._docxText(b);
  assert.match(t, /Quarterly report/);
  assert.match(t, /Revenue grew in Srinagar\./);
});
test('unit: generated PPTX round-trips through the attach reader', () => {
  const b = FGEN._pptxBuf([{ title: 'Hello DAX', bullets: ['first point', 'second point'] }, { title: 'End', bullets: ['bye'] }]);
  assert.equal(ATT._zipKind(b), 'pptx');
  const t = ATT._pptxText(b);
  assert.ok(t.indexOf('Slide 1:') < t.indexOf('Slide 2:'), t);
  assert.match(t, /Hello DAX/);
  assert.match(t, /first point/);
});
test('unit: PDF is a real multi-page PDF with the text in the stream', () => {
  const long = Array.from({ length: 100 }, (_, i) => 'Paragraph number ' + (i + 1)).join('\n');
  const r = FGEN._pdfBuf('T', ['intro', long]);
  const s = r.buf.toString('latin1');
  assert.ok(s.startsWith('%PDF-1.4'));
  assert.match(s, /\/Count 3/); // 45 lines per page -> 3 pages
  assert.match(s, /\(intro\)/);
  assert.match(s, /startxref/);
});
test('unit: PDF replaces non-Latin characters honestly (note returned)', () => {
  const r = FGEN._pdfBuf('', ['Urdu \u0627\u0631\u062f\u0648 text']);
  assert.ok(r.replaced > 0);
  assert.match(r.buf.toString('latin1'), /\(Urdu \?+ text\)/);
});
test('unit: build() validation errors', () => {
  assert.match(FGEN.build({ format: 'exe' }).error, /Unknown format/);
  assert.match(FGEN.build({ format: 'xlsx', rows: 'nope' }).error, /rows must be/);
  assert.match(FGEN.build({ format: 'docx', text: '   ' }).error, /text must be/);
  assert.match(FGEN.build({ format: 'pptx', slides: [] }).error, /slides must be/);
});
test('unit: caps hold (rows, cols, sheets, slides)', () => {
  const big = Array.from({ length: 300 }, (_, i) => Array.from({ length: 50 }, (_, j) => 'r' + i + 'c' + j));
  const r = FGEN.build({ format: 'xlsx', rows: big });
  assert.ok(r.ok);
  const t = ATT._xlsxText(r.buf);
  assert.match(t, /r199c39/);        // row 200 col 40 kept
  assert.ok(!t.includes('r200'), 'row 201 dropped');
  assert.ok(!t.includes('c40'), 'col 41 dropped');
  const many = Array.from({ length: 40 }, (_, i) => ({ title: 'S' + i, bullets: ['b'] }));
  const p = FGEN.build({ format: 'pptx', slides: many });
  assert.equal(p.meta.slides, 30, 'slides capped at 30');
});

// ---- e2e through the v2 engine ----
const sid = () => crypto.randomBytes(32).toString('hex');
class Browser {
  constructor(s) { this.jar = new Map([['pvsid', s]]); }
  hdr() { return { 'content-type': 'application/json', cookie: [...this.jar].map(([k, v]) => k + '=' + v).join('; ') }; }
  eat(r) { for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'); const i = kv.indexOf('='); this.jar.set(kv.slice(0, i), kv.slice(i + 1)); } return r; }
  async chat(S, text) { const r = this.eat(await fetch(S.base + '/api/chat', { method: 'POST', headers: this.hdr(), body: JSON.stringify({ model: 'groq:openai/gpt-oss-120b', messages: [{ role: 'user', content: text }] }) })); return { status: r.status, text: await r.text() }; }
  async get(S, p) { return this.eat(await fetch(S.base + p, { headers: this.hdr() })); }
}
const lastToolText = S => { const c = S.calls[S.calls.length - 1]; return (c.messages || []).filter(m => m.role === 'tool').map(m => m.content).join('\n') };

test('v2: create_file makes a real XLSX and the link downloads it for the owner only', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    const r = await B.chat(S, 'make me a spreadsheet @@step0=[{"name":"create_file","args":{"format":"xlsx","filename":"budget","rows":[["Item","Cost"],["Rent","700"],["Food","300"]]}}] @@say=done');
    assert.equal(r.status, 200);
    const tt = lastToolText(S);
    const m = /Download link[^:]*: (\/api\/chat\/file\/[a-f0-9]{24}\/[^\s]+)/.exec(tt);
    assert.ok(m, 'tool result carries the link, got: ' + tt.slice(0, 200));
    assert.match(tt, /budget\.xlsx/);
    assert.match(tt, /3 rows/);
    const dl = await B.get(S, m[1]);
    assert.equal(dl.status, 200);
    assert.match(dl.headers.get('content-type') || '', /spreadsheetml/);
    const buf = Buffer.from(await dl.arrayBuffer());
    assert.ok(buf.length > 500, 'real bytes, got ' + buf.length);
    assert.equal(ATT._zipKind(buf), 'xlsx', 'download is a real xlsx zip');
    assert.match(ATT._xlsxText(buf), /Rent \| 700/);
    const stranger = new Browser(sid());
    assert.equal((await stranger.get(S, m[1])).status, 404, 'other users get 404');
    assert.equal((await B.get(S, '/api/chat/file/' + '0'.repeat(24) + '/x.xlsx')).status, 404, 'unknown id 404');
  } finally { await S.stop(); }
});
test('v2: create_file pdf and pptx produce real bytes', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    await B.chat(S, 'pdf please @@step0=[{"name":"create_file","args":{"format":"pdf","filename":"note","text":"hello world"}}] @@say=ok');
    const m1 = /(\/api\/chat\/file\/[a-f0-9]{24}\/[^\s]+)/.exec(lastToolText(S)); assert.ok(m1);
    const pdf = Buffer.from(await (await B.get(S, m1[1])).arrayBuffer());
    assert.ok(pdf.slice(0, 5).toString('latin1') === '%PDF-', 'pdf magic');
    await B.chat(S, 'deck @@step0=[{"name":"create_file","args":{"format":"pptx","filename":"d","slides":[{"title":"T","bullets":["b1"]}]}}] @@say=ok');
    const m2 = /(\/api\/chat\/file\/[a-f0-9]{24}\/[^\s]+)/.exec(lastToolText(S)); assert.ok(m2);
    const pp = Buffer.from(await (await B.get(S, m2[1])).arrayBuffer());
    assert.equal(ATT._zipKind(pp), 'pptx');
  } finally { await S.stop(); }
});
test('v2: bad args get a correction, not a file', LOCAL, async () => {
  const S = await boot({ env: { AGENT_V2: '1' } }); try {
    const B = new Browser(sid());
    const r = await B.chat(S, 'make a file @@step0=[{"name":"create_file","args":{"format":"exe"}}] @@say=sorry');
    assert.equal(r.status, 200);
    assert.match(lastToolText(S), /Unknown format/);
  } finally { await S.stop(); }
});
