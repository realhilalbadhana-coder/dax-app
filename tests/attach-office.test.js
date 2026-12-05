'use strict';
// Phase 6 part 1: XLSX, PPTX and CSV attachments are read as text; unknown zips still 415; DOCX unchanged.
// Run: SRC=<built dir> node --test tests/attach-office.test.js
const { test, before, after } = require('node:test'); const assert = require('node:assert/strict');
const { boot, chat } = require('./helpers');
const path = require('path');
const ATT = require(path.join(process.env.SRC || '.', 'attach.js'));

// --- minimal real zip writer (store method, valid CRC32) for fixtures ---
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xffffffff; for (const b of buf) c = CRC_T[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function zip(entries) { // entries: [{name, data(Buffer)}]
  const locals = [], central = []; let off = 0;
  for (const e of entries) {
    const nm = Buffer.from(e.name, 'utf8'), crc = crc32(e.data), sz = e.data.length;
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0, 6); lh.writeUInt16LE(0, 8); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(sz, 18); lh.writeUInt32LE(sz, 22); lh.writeUInt16LE(nm.length, 26); lh.writeUInt16LE(0, 28);
    locals.push(lh, nm, e.data);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0, 8); ch.writeUInt16LE(0, 10); ch.writeUInt16LE(0, 12); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(sz, 20); ch.writeUInt32LE(sz, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt16LE(0, 30); ch.writeUInt16LE(0, 32); ch.writeUInt16LE(0, 34); ch.writeUInt16LE(0, 36); ch.writeUInt32LE(0, 38); ch.writeUInt32LE(off, 42);
    central.push(ch, nm);
    off += 30 + nm.length + sz;
  }
  const cd = Buffer.concat(central);
  const eocd = Buffer.alloc(22); eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(entries.length, 8); eocd.writeUInt16LE(entries.length, 10); eocd.writeUInt32LE(cd.length, 12); eocd.writeUInt32LE(off, 16); eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...locals, cd, eocd]);
}
const X = s => Buffer.from(s, 'utf8');

const xlsxBuf = zip([
  { name: 'xl/workbook.xml', data: X('<workbook xmlns:r="http://x"><sheets><sheet name="Sales" sheetId="1" r:id="rId1"/><sheet name="Costs" sheetId="2" r:id="rId2"/></sheets></workbook>') },
  { name: 'xl/_rels/workbook.xml.rels', data: X('<Relationships><Relationship Id="rId2" Type="t" Target="worksheets/sheet2.xml"/><Relationship Id="rId1" Type="t" Target="worksheets/sheet1.xml"/></Relationships>') },
  { name: 'xl/sharedStrings.xml', data: X('<sst><si><t>Region</t></si><si><r><t>North</t></r><r><t>&amp;South</t></r></si><si><t>Revenue</t></si></sst>') },
  { name: 'xl/worksheets/sheet1.xml', data: X('<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>2</v></c></row><row r="2"><c r="A2" t="s"><v>1</v></c><c r="B2"><v>4200</v></c></row><row r="3"><c r="A3" t="inlineStr"><is><t>Srinagar</t></is></c><c r="B3"><v>99.5</v></c></row></sheetData></worksheet>') },
  { name: 'xl/worksheets/sheet2.xml', data: X('<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>rent</t></is></c><c r="B1"><v>700</v></c></row></sheetData></worksheet>') },
]);
const pptxBuf = zip([
  { name: 'ppt/presentation.xml', data: X('<p:presentation/>') },
  { name: 'ppt/slides/slide2.xml', data: X('<p:sld><p:txBody><a:p><a:r><a:t>Second slide</a:t></a:r></a:p></p:txBody></p:sld>') },
  { name: 'ppt/slides/slide1.xml', data: X('<p:sld><p:txBody><a:p><a:r><a:t>Hello</a:t></a:r><a:r><a:t> DAX</a:t></a:r></a:p><a:p><a:r><a:t>First deck &lt;2026&gt;</a:t></a:r></a:p></p:txBody></p:sld>') },
]);
const docxBuf = zip([{ name: 'word/document.xml', data: X('<w:document><w:body><w:p><w:r><w:t>quarterly report</w:t></w:r></w:p></w:body></w:document>') }]);
const zipBuf = zip([{ name: 'META-INF/MANIFEST.MF', data: X('Manifest-Version: 1.0') }]);

test('unit: zipKind identifies office formats', () => {
  assert.equal(ATT._zipKind(xlsxBuf), 'xlsx');
  assert.equal(ATT._zipKind(pptxBuf), 'pptx');
  assert.equal(ATT._zipKind(docxBuf), 'docx');
  assert.equal(ATT._zipKind(zipBuf), null);
});
test('unit: xlsxText renders sheets, shared strings, inline strings and numbers in row order', () => {
  const t = ATT._xlsxText(xlsxBuf);
  assert.match(t, /Sheet: Sales\n/);
  assert.match(t, /Region \| Revenue/);
  assert.match(t, /North&South \| 4200/); // rich-text runs join, entities decode
  assert.match(t, /Srinagar \| 99\.5/);
  assert.match(t, /Sheet: Costs\nrent \| 700/);
  assert.ok(t.indexOf('Sheet: Sales') < t.indexOf('Sheet: Costs'));
});
test('unit: pptxText renders slides in numeric order with paragraph lines', () => {
  const t = ATT._pptxText(pptxBuf);
  assert.ok(t.indexOf('Slide 1:') < t.indexOf('Slide 2:'), t);
  assert.match(t, /Slide 1:\nHello DAX\nFirst deck <2026>/);
  assert.match(t, /Slide 2:\nSecond slide/);
});
test('unit: xlsxText returns empty string for a workbook with no cell text', () => {
  const empty = zip([{ name: 'xl/workbook.xml', data: X('<workbook xmlns:r="http://x"><sheets><sheet name="E" sheetId="1" r:id="rId1"/></sheets></workbook>') }, { name: 'xl/worksheets/sheet1.xml', data: X('<worksheet><sheetData><row r="1"><c r="A1"/></row></sheetData></worksheet>') }]);
  assert.equal(ATT._xlsxText(empty), '');
});

let S; before(async () => { S = await boot({ env: { AGENT_V2: null } }); }); after(async () => { if (S) await S.stop(); });
const post = (name, buf) => fetch(S.base + '/api/chat/attach', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, data: buf.toString('base64') }) });

test('route: XLSX upload is accepted as text', async () => {
  const r = await post('q3.xlsx', xlsxBuf); assert.equal(r.status, 200);
  const j = await r.json(); assert.equal(j.kind, 'text'); assert.ok(j.id && j.chars > 20);
});
test('route: PPTX upload is accepted as text', async () => {
  const r = await post('deck.pptx', pptxBuf); assert.equal(r.status, 200);
  const j = await r.json(); assert.equal(j.kind, 'text'); assert.ok(j.id);
});
test('route: DOCX still accepted (unchanged)', async () => {
  const r = await post('r.docx', docxBuf); assert.equal(r.status, 200);
});
test('route: CSV upload accepted via the plain-text path', async () => {
  const r = await post('data.csv', X('name,score\nhilal,91\n'));
  assert.equal(r.status, 200); assert.equal((await r.json()).kind, 'text');
});
test('route: an unrelated zip is still rejected 415 with the new supported list', async () => {
  const r = await post('a.zip', zipBuf); assert.equal(r.status, 415);
  const j = await r.json(); assert.match(j.error, /XLSX, PPTX/);
});
test('chat: attached XLSX text reaches the model in the user message', async () => {
  const upRes = await post('q3.xlsx', xlsxBuf);
  const up = await upRes.json();
  const cookie = (upRes.headers.get('set-cookie') || '').split(';')[0]; // guest pvsid: attach and chat must share the owner
  const r = await chat(S.base, { model: 'groq:openai/gpt-oss-20b', messages: [{ role: 'user', content: 'what is in this file?' }], attachments: [up.id] }, { cookie });
  assert.equal(r.status, 200);
  const last = S.calls[S.calls.length - 1];
  const allUser = last.messages.filter(m => m.role === 'user').map(m => typeof m.content === 'string' ? m.content : JSON.stringify(m.content)).join('\n');
  assert.match(allUser, /Sheet: Sales/);
  assert.match(allUser, /North&South \| 4200/);
});
