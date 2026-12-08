// DAX: chat attachments (images + documents). Files are processed in memory only and kept 15 minutes.
const zlib = require('zlib'), cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const LIM = require('./lim');
const MAX_FILE = 8 * 1024 * 1024;       // raw bytes per upload
const MAX_IMG = 3500 * 1024;            // raw bytes per image sent to the model
const MAX_TEXT = 12000;                 // characters of document text sent to the model
const TTL = 15 * 60e3, TOTAL_CAP = 40 * 1024 * 1024;
const store = new Map(); // id -> {owner, name, kind, text, truncated, images:[dataUrl], size, exp}
let used = 0;

function sweep() { const n = Date.now(); for (const [k, v] of store) if (v.exp < n) { used -= v.size; store.delete(k); } }
setInterval(sweep, 60e3).unref();

function J(res, code, o) { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); }

function sniff(b) {
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b.length > 8 && b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (b.length > 6 && /^GIF8[79]a/.test(b.slice(0, 6).toString('latin1'))) return 'gif';
  if (b.length > 12 && b.slice(0, 4).toString('latin1') === 'RIFF' && b.slice(8, 12).toString('latin1') === 'WEBP') return 'webp';
  if (b.slice(0, 5).toString('latin1') === '%PDF-') return 'pdf';
  if (b.length > 4 && b[0] === 0x50 && b[1] === 0x4b && (b[2] === 3 || b[2] === 5)) return 'zip';
  return null;
}
function isText(b) {
  const s = b.slice(0, 4096); for (const c of s) if (c === 0 || (c < 9) || (c > 13 && c < 32 && c !== 27)) return false;
  try { new TextDecoder('utf-8', { fatal: true }).decode(b.slice(0, Math.min(b.length, 200000))); return true; } catch { return false; }
}
function decodeEnt(s) { return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&'); }

function unzipEntry(b, want) { // minimal zip reader: returns Buffer of one entry or null
  let e = -1; for (let i = b.length - 22; i >= Math.max(0, b.length - 66000); i--) if (b.readUInt32LE(i) === 0x06054b50) { e = i; break; }
  if (e < 0) return null;
  let n = b.readUInt16LE(e + 10), p = b.readUInt32LE(e + 16);
  for (let i = 0; i < n && p + 46 <= b.length; i++) {
    if (b.readUInt32LE(p) !== 0x02014b50) return null;
    const meth = b.readUInt16LE(p + 10), csz = b.readUInt32LE(p + 20), nl = b.readUInt16LE(p + 28), xl = b.readUInt16LE(p + 30), cl = b.readUInt16LE(p + 32), lo = b.readUInt32LE(p + 42);
    const name = b.slice(p + 46, p + 46 + nl).toString('utf8');
    if (name === want) {
      if (b.readUInt32LE(lo) !== 0x04034b50) return null;
      const ln = b.readUInt16LE(lo + 26), lx = b.readUInt16LE(lo + 28), ds = lo + 30 + ln + lx;
      const raw = b.slice(ds, ds + csz);
      if (meth === 0) return raw;
      if (meth === 8) return zlib.inflateRawSync(raw, { maxOutputLength: 25 * 1024 * 1024 });
      return null;
    }
    p += 46 + nl + xl + cl;
  }
  return null;
}
function docxText(b) {
  const x = unzipEntry(b, 'word/document.xml'); if (!x) return null;
  let s = x.toString('utf8').replace(/<w:tab\s*\/>/g, '\t').replace(/<w:(br|cr)\b[^>]*\/>/g, '\n').replace(/<\/w:p>/g, '\n').replace(/<w:p[ >]/g, m => m).replace(/<[^>]+>/g, '');
  return decodeEnt(s).replace(/\n{3,}/g, '\n\n').trim();
}

function zipNames(b) { // central directory names only, nothing inflated
  let e = -1; for (let i = b.length - 22; i >= Math.max(0, b.length - 66000); i--) if (b.readUInt32LE(i) === 0x06054b50) { e = i; break; }
  if (e < 0) return null;
  const n = Math.min(b.readUInt16LE(e + 10), 4000); let p = b.readUInt32LE(e + 16);
  const names = new Set();
  for (let i = 0; i < n && p + 46 <= b.length; i++) {
    if (b.readUInt32LE(p) !== 0x02014b50) break;
    const nl = b.readUInt16LE(p + 28), xl = b.readUInt16LE(p + 30), cl = b.readUInt16LE(p + 32);
    names.add(b.slice(p + 46, p + 46 + nl).toString('utf8'));
    p += 46 + nl + xl + cl;
  }
  return names;
}
function zipKind(b) {
  const names = zipNames(b); if (!names) return null;
  if (names.has('word/document.xml')) return 'docx';
  if (names.has('xl/workbook.xml')) return 'xlsx';
  if (names.has('ppt/presentation.xml')) return 'pptx';
  return null;
}

const XLSX_MAX_SHEETS = 8, XLSX_MAX_ROWS = 500, XLSX_MAX_COLS = 40, XLSX_MAX_SHARED = 50000, XLSX_MAX_CELL = 300;
function xlsxText(b) {
  const wb = unzipEntry(b, 'xl/workbook.xml'); if (!wb) return null;
  const shared = [];
  const ss = unzipEntry(b, 'xl/sharedStrings.xml');
  if (ss) {
    for (const m of ss.toString('utf8').matchAll(/<si>([\s\S]*?)<\/si>/g)) {
      if (shared.length >= XLSX_MAX_SHARED) break;
      shared.push(decodeEnt([...m[1].matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(x => x[1]).join('')));
    }
  }
  const rels = {};
  const relsE = unzipEntry(b, 'xl/_rels/workbook.xml.rels');
  if (relsE) for (const m of relsE.toString('utf8').matchAll(/<Relationship\b[^>]*?Id="([^"]+)"[^>]*?Target="([^"]+)"/g)) rels[m[1]] = m[2];
  const sheets = [];
  for (const sm of wb.toString('utf8').matchAll(/<sheet\b[^>]*>/g)) {
    const tag = sm[0], nm = /\bname="([^"]*)"/.exec(tag), rid = /\br:id="([^"]+)"/.exec(tag);
    if (!nm) continue;
    const t = (rid && rels[rid[1]] ? rels[rid[1]] : 'worksheets/sheet' + (sheets.length + 1) + '.xml').replace(/^\//, '');
    sheets.push({ name: decodeEnt(nm[1]).slice(0, 60) || ('Sheet ' + (sheets.length + 1)), path: t.indexOf('xl/') === 0 ? t : 'xl/' + t });
    if (sheets.length >= XLSX_MAX_SHEETS) break;
  }
  if (!sheets.length) return null;
  const out = [];
  for (const sh of sheets) {
    const x = unzipEntry(b, sh.path); if (!x) continue;
    out.push('Sheet: ' + sh.name);
    let rows = 0, shown = 0;
    for (const rm of x.toString('utf8').matchAll(/<row\b[\s\S]*?<\/row>/g)) {
      rows++;
      if (shown >= XLSX_MAX_ROWS) continue;
      const cells = [];
      for (const cm of rm[0].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
        if (cells.length >= XLSX_MAX_COLS) break;
        const t = /\bt="([^"]+)"/.exec(cm[1]), vm = /<v>([\s\S]*?)<\/v>/.exec(cm[2]);
        let v = '';
        if (t && t[1] === 's' && vm) v = shared[+vm[1]] || '';
        else if (t && t[1] === 'inlineStr') { const im = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/.exec(cm[2]); v = im ? im[1] : ''; }
        else if (vm) v = vm[1];
        cells.push(decodeEnt(String(v).replace(/[\t\r\n|]+/g, ' ').trim()).slice(0, XLSX_MAX_CELL));
      }
      const line = cells.join(' | ').replace(/( \|)+$/, '').trimEnd();
      if (line.trim()) { out.push(line); shown++; }
    }
    if (rows > XLSX_MAX_ROWS) out.push('(' + (rows - XLSX_MAX_ROWS) + ' more rows not shown)');
  }
  return out.length > sheets.length ? out.join('\n') : '';
}

const PPTX_MAX_SLIDES = 40;
function pptxText(b) {
  if (!zipHas(b, 'ppt/presentation.xml')) return null;
  const names = zipNames(b) || new Set();
  const slides = [...names].filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, c) => +(/\d+/.exec(a)[0]) - +(/\d+/.exec(c)[0])).slice(0, PPTX_MAX_SLIDES);
  const out = [];
  for (const s of slides) {
    const x = unzipEntry(b, s); if (!x) continue;
    const paras = [...x.toString('utf8').matchAll(/<a:p>([\s\S]*?)<\/a:p>/g)]
      .map(pm => [...pm[1].matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g)].map(t => decodeEnt(t[1])).join('').trim())
      .filter(Boolean);
    if (paras.length) out.push('Slide ' + /\d+/.exec(s)[0] + ':\n' + paras.join('\n'));
  }
  return out.join('\n');
}
function zipHas(b, name) { const n = zipNames(b); return !!(n && n.has(name)); }

function run(cmd, args, opts) {
  return new Promise(r => cp.execFile(cmd, args, Object.assign({ timeout: 25000, maxBuffer: 8 * 1024 * 1024, encoding: 'buffer' }, opts || {}), (err, so, se) => r({ err, out: so, errTxt: se ? se.toString('utf8') : '' })));
}
async function pdfProcess(buf) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'att-')); const f = path.join(dir, 'in.pdf');
  try {
    fs.writeFileSync(f, buf);
    const info = await run('pdfinfo', [f]);
    if (info.err && info.err.code === 'ENOENT') return { error: 'PDF reading is not available on the server right now.' };
    const it = info.out ? info.out.toString('utf8') : '';
    if (/Incorrect password|Command Line Error/i.test(info.errTxt) && /password/i.test(info.errTxt) || /^Encrypted:\s+yes/m.test(it) && /Incorrect password/i.test(info.errTxt)) return { error: 'This PDF is password-protected. Remove the password and attach it again.' };
    if (info.err && !it) return { error: 'This PDF looks damaged or is not readable.' };
    const pages = +((/^Pages:\s+(\d+)/m.exec(it) || [])[1] || 0);
    const t = await run('pdftotext', ['-layout', '-nopgbrk', '-l', '40', f, '-']);
    if (t.err && /password/i.test(t.errTxt)) return { error: 'This PDF is password-protected. Remove the password and attach it again.' };
    const txt = t.out ? t.out.toString('utf8').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim() : '';
    if (txt.replace(/\s/g, '').length >= 60) return { kind: 'text', text: txt, pages };
    // scanned or image-only PDF: render the first 2 pages for the vision model
    const imgs = [];
    for (const dpi of [90, 60]) {
      const pre = path.join(dir, 'p' + dpi);
      const g = await run('pdftoppm', ['-r', String(dpi), '-jpeg', '-jpegopt', 'quality=70', '-f', '1', '-l', '2', f, pre]);
      if (g.err) return { error: 'Could not read pages of this PDF.' };
      const files = fs.readdirSync(dir).filter(x => x.startsWith('p' + dpi + '-') && x.endsWith('.jpg')).sort();
      const bufs = files.map(x => fs.readFileSync(path.join(dir, x)));
      if (bufs.length && bufs.every(x => x.length <= MAX_IMG)) { for (const x of bufs) imgs.push('data:image/jpeg;base64,' + x.toString('base64')); break; }
    }
    if (!imgs.length) return { error: 'This PDF has no readable text and its pages are too large to read as images.' };
    return { kind: 'scan', images: imgs, pages };
  } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} }
}

async function route(req, res, owner, ip) {
  if (LIM.hit('att-ip:' + ip, 20, 3600e3) || LIM.hit('att-u:' + owner, 6, 3600e3)) return J(res, 429, { error: 'Too many attachments this hour. Please try again later.' });
  let chunks = [], len = 0, big = false;
  req.on('data', c => { len += c.length; if (len > 12 * 1024 * 1024) { big = true; req.destroy(); } else chunks.push(c); });
  req.on('end', async () => {
    if (big) return;
    try {
      let j; try { j = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return J(res, 400, { error: 'Bad request.' }); }
      const name = String(j.name || 'file').replace(/[^\w.\- ()]/g, '_').slice(0, 80) || 'file';
      if (typeof j.data !== 'string' || !j.data.length) return J(res, 400, { error: 'No file data.' });
      const b = Buffer.from(j.data.replace(/^data:[^,]*,/, ''), 'base64');
      if (!b.length) return J(res, 400, { error: 'The file is empty.' });
      if (b.length > MAX_FILE) return J(res, 413, { error: 'File is too large. The limit is 8 MB.' });
      sweep(); if (used + b.length > TOTAL_CAP) return J(res, 503, { error: 'Attachment storage is busy. Try again in a few minutes.' });
      const type = sniff(b); let rec = null;
      if (type === 'jpeg' || type === 'png' || type === 'gif' || type === 'webp') {
        if (b.length > MAX_IMG) return J(res, 413, { error: 'Image is too large for reading (limit 3.5 MB). Please shrink it and try again.' });
        rec = { kind: 'image', images: ['data:image/' + type + ';base64,' + b.toString('base64')] };
      } else if (type === 'pdf') {
        const p = await pdfProcess(b); if (p.error) return J(res, 422, { error: p.error }); rec = p;
      } else if (type === 'zip') {
        const zk = zipKind(b);
        let t = null; try { t = zk === 'xlsx' ? xlsxText(b) : zk === 'pptx' ? pptxText(b) : zk === 'docx' ? docxText(b) : null; } catch {}
        if (t === null) return J(res, 415, { error: 'This file type is not supported. Supported: images, PDF, DOCX, XLSX, PPTX and plain text files.' });
        if (!t.trim()) return J(res, 422, { error: 'No readable text was found in this document.' });
        rec = { kind: 'text', text: t };
      } else if (!type && isText(b)) {
        rec = { kind: 'text', text: b.toString('utf8') };
      } else return J(res, 415, { error: 'This file type is not supported. Supported: images, PDF, DOCX, XLSX, PPTX and plain text files.' });
      let truncated = false;
      if (rec.kind === 'text') { if (rec.text.length > MAX_TEXT) { rec.text = rec.text.slice(0, MAX_TEXT); truncated = true; } if (!rec.text.trim()) return J(res, 422, { error: 'No readable text was found in this file.' }); }
      const id = crypto.randomBytes(12).toString('hex');
      const size = b.length + (rec.text ? rec.text.length : 0) + (rec.images ? rec.images.reduce((a, x) => a + x.length, 0) : 0);
      store.set(id, { owner, name, kind: rec.kind, text: rec.text, images: rec.images || [], truncated, size, exp: Date.now() + TTL }); used += size;
      const out = { id, name, kind: rec.kind === 'scan' ? 'image' : rec.kind, expiresInSec: TTL / 1000, truncated };
      if (rec.kind === 'text') out.chars = rec.text.length;
      if (rec.pages) out.pages = rec.pages;
      if (rec.kind === 'scan') out.note = 'Scanned PDF: only the first ' + rec.images.length + ' page(s) will be read, as images.';
      if (truncated) out.note = 'Long file: only the first ' + MAX_TEXT + ' characters will be read.';
      // Keep a private copy in the user's own Google Drive ("DAX Files") when Drive is connected with save permission. Never blocks the upload.
      if (process.env.DRIVE_SAVE_UPLOADS !== '0') { try { const m = /(?:^|;\s*)pvsid=([0-9a-f]{64})/.exec(String(req.headers.cookie || '')); const CN = require('./connectors');
        if (m && CN.internal && CN.internal.driveSave) { const ct = { jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', pdf: 'application/pdf' }[type] || (type === 'zip' ? 'application/octet-stream' : 'text/plain'); const dv = await CN.internal.driveSave(m[1], { name, ctype: ct, buf: b });
          out.drive = dv.ok ? 'saved' : (dv.skipped === 'scope' || dv.skipped === 'expired') ? 'reconnect' : dv.skipped === 'error' ? 'error' : 'off'; } } catch { out.drive = 'error'; } }
      return J(res, 200, out);
    } catch (e) { console.log('attach err', e.message); return J(res, 500, { error: 'Could not process this file.' }); }
  });
}

// Resolve attachment ids for this owner. Returns {error} or {docs:[{name,text,truncated}], images:[dataUrl], names:[]}
function take(owner, ids) {
  sweep(); const docs = [], images = [], names = [];
  const list = [...new Set((Array.isArray(ids) ? ids : []).map(x => String(x).slice(0, 40)))].slice(0, 3);
  for (const id of list) {
    const v = store.get(id);
    if (!v || v.owner !== owner) return { error: 'An attachment expired or was not found. Please attach it again.' };
    names.push(v.name);
    if (v.text) docs.push({ name: v.name, text: v.text, truncated: v.truncated });
    for (const im of v.images) images.push(im);
  }
  if (images.length > 3) return { error: 'At most 3 images (or 2 scanned PDF pages plus 1 image) can be read in one message.' };
  return { docs, images, names };
}

module.exports = { route, take, MAX_TEXT, _zipKind: zipKind, _xlsxText: xlsxText, _pptxText: pptxText, _docxText: docxText };
