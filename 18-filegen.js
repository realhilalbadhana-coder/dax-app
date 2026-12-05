// DAX Phase 6 part 2: create downloadable office files (CSV, XLSX, DOCX, PDF, PPTX) in chat.
// Files are generated in memory only, owner-locked, and kept 15 minutes. No new dependencies:
// the zip writer is store-method + real CRC32; office XML is minimal OOXML; PDF is base-14 Helvetica (Latin only).
const zlib = require('zlib'), crypto = require('crypto'), LIM = require('./lim');
const TTL = 15 * 60e3, TOTAL_CAP = 20 * 1024 * 1024, MAX_OUT = 2 * 1024 * 1024;
const store = new Map(); // id -> {owner, name, ctype, buf, size, exp}
let used = 0;
function sweep() { const n = Date.now(); for (const [k, v] of store) if (v.exp < n) { used -= v.size; store.delete(k); } }
setInterval(sweep, 60e3).unref();

// ---- zip writer (store method; valid for Excel/Word/PowerPoint/LibreOffice/Google) ----
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xffffffff; for (const b of buf) c = CRC_T[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function zipBuild(entries) { // entries: [{name, data:Buffer}]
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
const xmlEsc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ');
const X = s => Buffer.from(s, 'utf8');

// ---- CSV ----
function csvText(rows) {
  return rows.map(r => r.map(c => { const v = String(c == null ? '' : c); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(',')).join('\r\n') + '\r\n';
}

// ---- XLSX (inline strings + numbers; no sharedStrings, no styles) ----
const colName = i => { let s = ''; i++; while (i > 0) { s = String.fromCharCode(65 + (i - 1) % 26) + s; i = Math.floor((i - 1) / 26); } return s };
function xlsxBuf(sheets) {
  const isNum = v => typeof v === 'string' && /^-?\d{1,15}(\.\d{1,10})?$/.test(v.trim()) && v.trim().length <= 16 && !/^0\d/.test(v.trim());
  const ct = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'];
  const wbrels = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'];
  const sheetTags = [];
  const parts = [
    { name: '_rels/.rels', data: X('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>') },
  ];
  sheets.forEach((sh, k) => {
    const n = k + 1;
    ct.push('<Override PartName="/xl/worksheets/sheet' + n + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>');
    wbrels.push('<Relationship Id="rId' + n + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + n + '.xml"/>');
    sheetTags.push('<sheet name="' + xmlEsc(sh.name).slice(0, 200) + '" sheetId="' + n + '" r:id="rId' + n + '"/>');
    const rowsXml = sh.rows.map((r, ri) => '<row r="' + (ri + 1) + '">' + r.map((c, ci) => {
      const v = String(c == null ? '' : c);
      if (v === '') return '';
      const ref = colName(ci) + (ri + 1);
      if (isNum(v)) return '<c r="' + ref + '"><v>' + v.trim() + '</v></c>';
      return '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + xmlEsc(v) + '</t></is></c>';
    }).join('') + '</row>').join('');
    parts.push({ name: 'xl/worksheets/sheet' + n + '.xml', data: X('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' + rowsXml + '</sheetData></worksheet>') });
  });
  ct.push('</Types>'); wbrels.push('</Relationships>');
  parts.push({ name: '[Content_Types].xml', data: X(ct.join('')) });
  parts.push({ name: 'xl/workbook.xml', data: X('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + sheetTags.join('') + '</sheets></workbook>') });
  parts.push({ name: 'xl/_rels/workbook.xml.rels', data: X(wbrels.join('')) });
  return zipBuild(parts);
}

// ---- DOCX (paragraphs; minimal) ----
function docxBuf(paras) {
  const body = paras.map(p => '<w:p><w:r><w:t xml:space="preserve">' + xmlEsc(p) + '</w:t></w:r></w:p>').join('');
  return zipBuild([
    { name: '[Content_Types].xml', data: X('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>') },
    { name: '_rels/.rels', data: X('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>') },
    { name: 'word/document.xml', data: X('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body + '<w:sectPr/></w:body></w:document>') },
  ]);
}

// ---- PDF (base-14 Helvetica, WinAnsi only; non-Latin chars become '?') ----
function pdfBuf(title, paras) {
  let replaced = 0;
  const san = s => String(s == null ? '' : s).replace(/[^\x20-\x7e\xa0-\xff]/g, () => { replaced++; return '?' });
  const lines = [];
  const push = (t, size, gap) => { const words = san(t).split(' '); let cur = ''; const max = size > 14 ? 55 : 88; for (const w of words) { if ((cur + ' ' + w).trim().length > max) { lines.push({ t: cur, size, gap }); cur = w } else cur = (cur ? cur + ' ' : '') + w } if (cur) lines.push({ t: cur, size, gap }) };
  if (title) { push(title, 18, 22); lines.push({ t: '', size: 11, gap: 10 }) }
  for (const p of paras) { for (const sub of String(p).split('\n')) { if (sub === '') { lines.push({ t: '', size: 11, gap: 10 }); continue } push(sub, 11, 15) } }
  const pages = []; const PER = 45;
  for (let i = 0; i < lines.length; i += PER) pages.push(lines.slice(i, i + PER));
  if (!pages.length) pages.push([]);
  const objs = []; // 1 catalog, 2 pages, then per page: page obj + content obj, last: font
  const fontNum = 3 + pages.length * 2;
  let kids = '';
  const esc = s => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const pageObjs = pages.map((pg, k) => {
    const pnum = 3 + k * 2, cnum = pnum + 1;
    kids += pnum + ' 0 R ';
    let y = 842 - 56, stream = '';
    for (const ln of pg) { if (ln.t) stream += 'BT /F1 ' + ln.size + ' Tf 56 ' + Math.round(y) + ' Td (' + esc(ln.t) + ') Tj ET\n'; y -= ln.gap || 15 }
    return [
      pnum + ' 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 ' + fontNum + ' 0 R>>>>/Contents ' + cnum + ' 0 R>>endobj\n',
      cnum + ' 0 obj<</Length ' + Buffer.byteLength(stream, 'latin1') + '>>stream\n' + stream + 'endstream endobj\n',
    ];
  });
  objs.push('1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n');
  objs.push('2 0 obj<</Type/Pages/Kids[' + kids.trim() + ']/Count ' + pages.length + '>>endobj\n');
  for (const [p, c] of pageObjs) { objs.push(p); objs.push(c) }
  objs.push(fontNum + ' 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>endobj\n');
  let out = '%PDF-1.4\n'; const offs = [0];
  for (const o of objs) { offs.push(Buffer.byteLength(out, 'latin1')); out += o }
  const xref = Buffer.byteLength(out, 'latin1');
  out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + offs.slice(1).map(o2 => String(o2).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer<</Size ' + (objs.length + 1) + '/Root 1 0 R>>\nstartxref\n' + xref + '\n%%EOF\n';
  return { buf: Buffer.from(out, 'latin1'), replaced };
}

// ---- PPTX (minimal OOXML with master + layout + theme; bullets as plain paragraphs) ----
const PML = 'http://schemas.openxmlformats.org/presentationml/2006/main', AML = 'http://schemas.openxmlformats.org/drawingml/2006/main', RML = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const THEME = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:theme xmlns:a="' + AML + '" name="DAX"><a:themeElements><a:clrScheme name="DAX"><a:dk1><a:srgbClr val="1F1F1F"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="44546A"/></a:dk2><a:lt2><a:srgbClr val="E7E6E6"/></a:lt2><a:accent1><a:srgbClr val="5B7FFF"/></a:accent1><a:accent2><a:srgbClr val="ED7D31"/></a:accent2><a:accent3><a:srgbClr val="A5A5A5"/></a:accent3><a:accent4><a:srgbClr val="FFC000"/></a:accent4><a:accent5><a:srgbClr val="4472C4"/></a:accent5><a:accent6><a:srgbClr val="70AD47"/></a:accent6><a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme><a:fontScheme name="DAX"><a:majorFont><a:latin typeface="Calibri Light"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="DAX"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>';
const SP_TREE_OPEN = '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const MASTER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldMaster xmlns:a="' + AML + '" xmlns:r="' + RML + '" xmlns:p="' + PML + '"><p:cSld><p:bg><p:bgPr><a:solidFill><a:schemeClr val="bg1"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>' + SP_TREE_OPEN + '</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle><a:lvl1pPr/></p:titleStyle><p:bodyStyle><a:lvl1pPr/></p:bodyStyle><p:otherStyle><a:lvl1pPr/></p:otherStyle></p:txStyles></p:sldMaster>';
const LAYOUT = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldLayout xmlns:a="' + AML + '" xmlns:r="' + RML + '" xmlns:p="' + PML + '" type="blank" preserve="1"><p:cSld name="Blank">' + SP_TREE_OPEN + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>';
function pptxBuf(slides) {
  const ct = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>'];
  const presRels = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>'];
  const sldIds = [];
  const parts = [
    { name: '_rels/.rels', data: X('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>') },
    { name: 'ppt/theme/theme1.xml', data: X(THEME) },
    { name: 'ppt/slideMasters/slideMaster1.xml', data: X(MASTER) },
    { name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels', data: X('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/></Relationships>') },
    { name: 'ppt/slideLayouts/slideLayout1.xml', data: X(LAYOUT) },
    { name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', data: X('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>') },
  ];
  slides.forEach((sl, k) => {
    const n = k + 1;
    ct.push('<Override PartName="/ppt/slides/slide' + n + '.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>');
    presRels.push('<Relationship Id="rId' + (n + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide' + n + '.xml"/>');
    sldIds.push('<p:sldId id="' + (255 + n) + '" r:id="rId' + (n + 1) + '"/>');
    const title = sl.title ? '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="685800" y="365760"/><a:ext cx="10845840" cy="1066800"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr wrap="square"/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="3200" b="1" dirty="0"/><a:t>' + xmlEsc(sl.title) + '</a:t></a:r></a:p></p:txBody></p:sp>' : '';
    const bullets = (sl.bullets || []).map((b, i) => '<a:p><a:r><a:rPr lang="en-US" sz="2000" dirty="0"/><a:t>' + xmlEsc(b) + '</a:t></a:r></a:p>').join('');
    const body = bullets ? '<p:sp><p:nvSpPr><p:cNvPr id="3" name="Body"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="685800" y="1828800"/><a:ext cx="10845840" cy="4572000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr wrap="square"/><a:lstStyle/>' + bullets + '</p:txBody></p:sp>' : '';
    parts.push({ name: 'ppt/slides/slide' + n + '.xml', data: X('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld xmlns:a="' + AML + '" xmlns:r="' + RML + '" xmlns:p="' + PML + '"><p:cSld>' + SP_TREE_OPEN + title + body + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>') });
    parts.push({ name: 'ppt/slides/_rels/slide' + n + '.xml.rels', data: X('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>') });
  });
  ct.push('</Types>'); presRels.push('</Relationships>');
  parts.push({ name: '[Content_Types].xml', data: X(ct.join('')) });
  parts.push({ name: 'ppt/presentation.xml', data: X('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation xmlns:a="' + AML + '" xmlns:r="' + RML + '" xmlns:p="' + PML + '"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>' + sldIds.join('') + '</p:sldIdLst><p:sldSz cx="12192000" cy="6858000" type="wide"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>') });
  parts.push({ name: 'ppt/_rels/presentation.xml.rels', data: X(presRels.join('')) });
  return zipBuild(parts);
}

// ---- caps + validation ----
const CAPS = { rows: 200, cols: 40, cell: 300, sheets: 8, text: 20000, slides: 30, bullets: 20, bullet: 200, title: 120 };
const FMT = {
  csv: { ext: '.csv', ctype: 'text/csv; charset=utf-8' },
  xlsx: { ext: '.xlsx', ctype: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  docx: { ext: '.docx', ctype: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  pdf: { ext: '.pdf', ctype: 'application/pdf' },
  pptx: { ext: '.pptx', ctype: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' },
};
function cleanRows(v) {
  if (!Array.isArray(v) || !v.length) return null;
  return v.slice(0, CAPS.rows).map(r => (Array.isArray(r) ? r : [r]).slice(0, CAPS.cols).map(c => String(c == null ? '' : c).slice(0, CAPS.cell)));
}
// -> {ok, buf, name, ctype, meta} or {error}
function build(args) {
  const a = args && typeof args === 'object' ? args : {};
  const format = String(a.format || '').toLowerCase();
  if (!FMT[format]) return { error: 'Unknown format "' + String(a.format || '').slice(0, 12) + '". Use csv, xlsx, docx, pdf or pptx.' };
  const base = (String(a.filename || 'dax-file').replace(/\.(csv|xlsx|docx|pdf|pptx)$/i, '').replace(/[^\w.\- ()]/g, '_').trim().slice(0, 60) || 'dax-file') + FMT[format].ext;
  const meta = { format };
  let buf;
  if (format === 'csv' || format === 'xlsx') {
    let sheets;
    if (format === 'xlsx' && Array.isArray(a.sheets) && a.sheets.length) {
      sheets = a.sheets.slice(0, CAPS.sheets).map((s, i) => ({ name: String((s && s.name) || 'Sheet ' + (i + 1)).slice(0, 31), rows: cleanRows(s && s.rows) || [['']] }));
    } else {
      const rows = cleanRows(a.rows);
      if (!rows) return { error: 'rows must be a non-empty list of rows, e.g. rows: [["Name","Score"],["Hilal",91]]' };
      sheets = [{ name: 'Sheet 1', rows }];
    }
    meta.sheets = sheets.length; meta.rows = sheets.reduce((n, s) => n + s.rows.length, 0);
    buf = format === 'csv' ? Buffer.from('﻿' + csvText(sheets[0].rows), 'utf8') : xlsxBuf(sheets);
  } else if (format === 'docx' || format === 'pdf') {
    const text = String(a.text || '').slice(0, CAPS.text);
    if (!text.trim()) return { error: 'text must be the document body, e.g. text: "First paragraph\\n\\nSecond paragraph"' };
    const paras = text.split(/\r?\n/).map(s => s.trim()).filter((s, i, arr) => s || (i && arr[i - 1]));
    meta.paragraphs = paras.filter(Boolean).length;
    if (format === 'docx') buf = docxBuf(paras);
    else { const r = pdfBuf(String(a.title || '').slice(0, CAPS.title), paras); buf = r.buf; if (r.replaced) meta.note = 'PDF text is Latin-only; some characters were replaced with ?. Ask for DOCX for full Unicode.' }
  } else { // pptx
    if (!Array.isArray(a.slides) || !a.slides.length) return { error: 'slides must be a non-empty list, e.g. slides: [{title: "Intro", bullets: ["point one"]}]' };
    const slides = a.slides.slice(0, CAPS.slides).map(s => ({ title: String((s && s.title) || '').slice(0, CAPS.title), bullets: (Array.isArray(s && s.bullets) ? s.bullets : []).slice(0, CAPS.bullets).map(b => String(b == null ? '' : b).slice(0, CAPS.bullet)) }));
    meta.slides = slides.length;
    buf = pptxBuf(slides);
  }
  if (buf.length > MAX_OUT) return { error: 'The file came out too large (' + Math.round(buf.length / 1024) + ' KB). Split it into smaller files.' };
  return { ok: true, buf, name: base, ctype: FMT[format].ctype, meta };
}

// store + download route (GET /api/chat/file/<id>/<name>); owner-only, 15-minute TTL
function put(owner, rec) {
  sweep();
  if (used + rec.buf.length > TOTAL_CAP) return null;
  const id = crypto.randomBytes(12).toString('hex');
  store.set(id, { owner, name: rec.name, ctype: rec.ctype, buf: rec.buf, size: rec.buf.length, exp: Date.now() + TTL });
  used += rec.buf.length;
  return id;
}
function route(req, res, owner) {
  const m = /^\/api\/chat\/file\/([a-f0-9]{24})(?:\/|$)/.exec(req.url.split('?')[0]);
  if (!m) { res.writeHead(404); return res.end() }
  const v = store.get(m[1]);
  if (!v || v.exp < Date.now() || v.owner !== owner) { res.writeHead(404); return res.end() } // no existence leak
  if (LIM.hit('fg-dl:' + owner, 30, 3600e3)) { res.writeHead(429, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ error: 'Too many downloads this hour.' })) }
  res.writeHead(200, { 'content-type': v.ctype, 'content-disposition': 'attachment; filename="' + v.name.replace(/"/g, '') + '"', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' });
  res.end(v.buf);
}
module.exports = { build, put, route, TTL, _csvText: csvText, _xlsxBuf: xlsxBuf, _docxBuf: docxBuf, _pdfBuf: pdfBuf, _pptxBuf: pptxBuf, _zipBuild: zipBuild };
