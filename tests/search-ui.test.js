const test=require('node:test');const assert=require('node:assert');const fs=require('fs'),path=require('path');
const app=fs.readFileSync(path.join(__dirname,'..','public','2-app.js'),'utf8');
const css=fs.readFileSync(path.join(__dirname,'..','public','2-style.css'),'utf8');
const srv=fs.readFileSync(path.join(__dirname,'..','6-server.js'),'utf8');
const SRC=process.env.SRC;const W=require(SRC?path.join(SRC,'websearch2.js'):path.join(__dirname,'..','20-websearch2.js'));
test('inline pills and the Sources sheet are built only from backend source fields',()=>{
 assert.match(app,/class="cp/);assert.match(app,/function srcSheet/);assert.match(app,/id='srcsheet'/);
 assert.ok(!/placeholder|lorem|fake/i.test(app.slice(app.indexOf('function srcsHtml'),app.indexOf('function actHtml'))));
 assert.match(app,/m\.sources\.map\(\(r,i\)=>/);assert.match(app,/r\.pd\|\|r\.d/);assert.match(app,/weak match/);assert.match(app,/snippet only/);
 assert.match(css,/#srcsheet \.ssp/);assert.match(css,/a\.cp\.wk/);
});
test('missing fields are hidden: image only when https, date/snippet only when present',()=>{
 assert.match(app,/r\.img&&\/\^https:\/i\.test\(r\.img\)/);assert.ok(/dt\|\|wk/.test(app));assert.match(app,/sn\?`<em>/);
});
test('sources frame carries page title, site, published date and og:image from the page',()=>{
 assert.match(srv,/pt:String\(r\.pageTitle/);assert.match(srv,/img:r\.img/);assert.match(srv,/site:r\.site/);assert.match(srv,/pd:r\.pubDate/);
});
test('pageMeta: og fields, https only, no private hosts, no fetching',()=>{
 const h='<html><head><meta property="og:image" content="/img/a.jpg"><meta property="og:site_name" content="The Daily"><meta property="article:published_time" content="2026-12-05T10:00:00Z"><meta property="og:title" content="Real &amp; title"></head></html>';
 const m=W.pageMeta(h,'https://news.example.com/x');assert.equal(m.img,'https://news.example.com/img/a.jpg');assert.equal(m.site,'The Daily');assert.equal(m.date,'2026-12-05');assert.equal(m.title,'Real & title');
 for(const bad of ['http://a.example.com/x.jpg','https://127.0.0.1/x.jpg','https://localhost/x.jpg','https://192.168.1.5/x.jpg','https://10.0.0.1/x.png','javascript:alert(1)','data:image/png;base64,AAA'])assert.equal(W.pageMeta('<meta property="og:image" content="'+bad+'">','https://e.com/').img,'','blocked '+bad);
 assert.equal(W.pageMeta('<html></html>','https://e.com/').img,'');
});

test('snippets are stripped of HTML on server and client; d falls back to the page date',()=>{assert.match(srv,/d:r\.date\|\|r\.pubDate/);assert.match(srv,/replace\(\/<\[\^>\]\*>\/g/);assert.match(app,/replace\(\/<\[\^>\]\*>\/g,' '\)/)});

test('escaped HTML in snippets is decoded then stripped',()=>{assert.match(srv,/replace\(\/&lt;\/g/);assert.match(app,/replace\(\/&lt;\/g/)});

test('model citation marks in the 【n】 form also become source pills',()=>{assert.match(app,/CITE\?'\['\+n\+'\]'/)});

test('reply quote (You + question) is hidden on search and agent replies',()=>{assert.match(app,/m\.re&&m\.re\.id&&!\(m\.run\|\|m\.act/)});
test('【n†Lx-Ly】 marks are normalized to pills and counted as cited',()=>{assert.match(app,/replace\(\/【\(\\d\{1,3\}\)\(\?:†/);assert.match(srv,/function buildCitations\(acc,list\)\{[^\n]{0,160}†/);const re=/【(\d{1,3})(?:†[^】\n]{0,40})?】/g;assert.strictEqual('a【1†L1-L3】b【5†L2-L9】【7】'.replace(re,'【$1】'),'a【1】b【5】【7】')});
test('https source thumbnails survive the chat save strip',()=>{assert.match(app,/const strip=.*https/)});

test('activity is a plain line (no card, pill or chevron), text from the live step title, kill switch dax.actline=0',()=>{
 const f=app.slice(app.indexOf('function actRunHtml(m)'),app.indexOf('function msgHtml'));
 assert.match(f,/class="alin/);assert.ok(!/class="run"|class="pill|chev/.test(f));assert.match(f,/cur\.title/);assert.match(app,/dax\.actline/);assert.match(app,/function actRunHtmlOld/);
 const c=css.slice(css.indexOf('.alin{'),css.indexOf('.alin{')+330);assert.match(c,/background:none/);assert.match(c,/border:0/);
});
