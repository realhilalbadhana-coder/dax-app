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

test('rich images: https + source + link only, layout by query type, kill switch IMAGES_RICH=0, client hides broken images',()=>{
 const src=srv.slice(srv.indexOf('const imgFrame='),srv.indexOf('const metaSrc=')>srv.indexOf('const imgFrame=')?srv.indexOf('const metaSrc='):srv.indexOf('const imgFrame=')+3000);
 const hostOf=u=>{try{return new URL(u).hostname.replace(/^www\./,'')}catch{return ''}};const srcDom=r=>hostOf(r.url);
 const imgFrame=new Function('hostOf','srcDom','return '+src.replace(/^const imgFrame=/,'').replace(/;\s*$/,''))(hostOf,srcDom);
 const L=[{img:'https://a.example.com/1.jpg',url:'https://a.example.com/x',site:'A News',title:'One'},{img:'http://a.example.com/2.jpg',url:'https://a.example.com/y',title:'Two'},{img:'https://127.0.0.1/3.jpg',url:'https://b.example.com/z',title:'Three'},{img:'https://c.example.com/4.jpg',url:'https://c.example.com/w',title:'Four'},{img:'https://d.example.com/5.jpg',url:'https://d.example.com/v',title:'Five'}];
 const f=imgFrame(L,'rbi latest news',{});assert.equal(f.layout,'cards');assert.deepEqual(f.images.map(x=>x.u),['https://a.example.com/1.jpg','https://c.example.com/4.jpg','https://d.example.com/5.jpg']);assert.ok(f.images.every(x=>x.src&&x.dom&&/^https?:/.test(x.link)));
 assert.equal(imgFrame(L,'tallest mountains',{}).layout,'gallery');assert.equal(imgFrame(L.slice(0,1),'taj mahal',{}).layout,'hero');assert.equal(imgFrame(L,'iphone vs pixel',{}).layout,'carousel');
 assert.equal(imgFrame(L,'x',{IMAGES_RICH:'0'}),null);assert.equal(imgFrame([{url:'https://e.com/a'}],'x',{}),null);
 assert.match(app,/function imgsHtml/);assert.match(app,/onerror="var a=this\.closest/);assert.match(app,/dax\.imgs/);
});

test('agent path emits the images frame after the sources frame, inside try, only when there are sources',()=>{const ak=fs.readFileSync(path.join(__dirname,'..','11-agentkit.js'),'utf8');assert.match(ak,/D\.imgFrame\(srcs/);assert.match(srv,/AGV2\.init\(\{[^}]*imgFrame/)});

test('wikimedia images: licensed, https, big enough, title must match the query, attribution link to the file page, kill switch IMAGES_WIKI=0',async()=>{
 const a=srv.indexOf('const IMG_STOP'),b=srv.indexOf('const metaSrc=');const wikiImgs=new Function(srv.slice(a,b)+';return wikiImgs')();
 const mk=(title,o)=>Object.assign({title:'File:'+title+'.jpg',index:1,imageinfo:[{mime:'image/jpeg',width:1200,thumburl:'https://upload.wikimedia.org/x/'+encodeURIComponent(title)+'.jpg',descriptionurl:'https://commons.wikimedia.org/wiki/File:'+encodeURIComponent(title)+'.jpg',extmetadata:{LicenseShortName:{value:'CC BY-SA 4.0'}}}]},o||{});
 const pages=[mk('Snow leopard portrait'),mk('Snow leopard logo'),mk('Random city street'),mk('Snow leopard cub',{imageinfo:[{mime:'image/jpeg',width:1200,thumburl:'https://upload.wikimedia.org/y.jpg',descriptionurl:'https://commons.wikimedia.org/wiki/File:y.jpg',extmetadata:{}}]}),mk('Snow leopard small',{imageinfo:[{mime:'image/jpeg',width:200,thumburl:'https://upload.wikimedia.org/z.jpg',descriptionurl:'https://commons.wikimedia.org/wiki/File:z.jpg',extmetadata:{LicenseShortName:{value:'CC0'}}}]}),mk('Snow leopard http',{imageinfo:[{mime:'image/jpeg',width:900,thumburl:'http://upload.wikimedia.org/h.jpg',descriptionurl:'https://commons.wikimedia.org/wiki/File:h.jpg',extmetadata:{LicenseShortName:{value:'CC0'}}}]})];
 const f=async()=>({ok:true,json:async()=>({query:{pages}})});
 const r=await wikiImgs('snow leopard',f);assert.equal(r.length,1);assert.equal(r[0].site,'Wikimedia Commons');assert.match(r[0].url,/commons\.wikimedia\.org\/wiki\/File:/);
 process.env.IMAGES_WIKI='0';try{assert.deepEqual(await wikiImgs('snow leopard',f),[])}finally{delete process.env.IMAGES_WIKI}
 assert.deepEqual(await wikiImgs('a b',f),[]);
 const ak=fs.readFileSync(path.join(__dirname,'..','11-agentkit.js'),'utf8');assert.match(ak,/D\.wikiImgs\(lu\.content\)/);assert.match(srv,/imgFrame, wikiImgs,/);
});
test('bare URL bullets are hidden only when the message has an images frame; prose links stay',()=>{
 const i=app.indexOf('function noUrlLines'),e=app.indexOf('function artBody');global.localStorage={getItem:()=>null};
 const f=new Function('localStorage',app.slice(i,e)+';return noUrlLines')(global.localStorage);
 const t='RBI up.\n- https://a.com/x.html\n* [https://a.com/y](https://a.com/y)\n- [Firstpost](https://a.com/y) says up\nDone.';
 assert.equal(f(t,{images:[1]}),'RBI up.\n- [Firstpost](https://a.com/y) says up\nDone.');assert.equal(f(t,{}),t);
 const ak=fs.readFileSync(path.join(SRC||path.join(__dirname,'..'),SRC?'agentkit.js':'11-agentkit.js'),'utf8');assert.match(ak,/who \(is\|was\|are\)\|where is\|tell me about/);
});
test('groq 400 keeps the error code and switches to the next model instead of ending the turn',()=>{
 const ak=fs.readFileSync(path.join(SRC||path.join(__dirname,'..'),SRC?'agentkit.js':'11-agentkit.js'),'utf8');
 assert.match(ak,/e\.detail = det\.trim\(\)/);assert.match(ak,/e\.status === 400 && !last && process\.env\.AGENTKIT_400_SWITCH !== '0'/);
});
test('label-only "Links:" line before hidden URL bullets is dropped; friendly busy text on 429',()=>{
 const i=app.indexOf('function noUrlLines'),e=app.indexOf('function artBody');
 const f=new Function('localStorage',app.slice(i,e)+';return noUrlLines')({getItem:()=>null});
 assert.equal(f('Up.\nLinks:\n- https://a.com/x\n- https://b.com/y\nEnd.',{images:[1]}),'Up.\nEnd.');
 assert.equal(f('Links: are useful\nbye',{images:[1]}),'Links: are useful\nbye');
 const ak=fs.readFileSync(path.join(SRC||path.join(__dirname,'..'),SRC?'agentkit.js':'11-agentkit.js'),'utf8');assert.match(ak,/DAX is busy right now/);
});

test('named-link bullets that point at the same sites as the cards are hidden with their label; other links stay',()=>{
 const i=app.indexOf('function noUrlLines'),e=app.indexOf('function artBody');
 const f=new Function('localStorage','URL',app.slice(i,e)+';return noUrlLines')({getItem:()=>null},URL);
 const m={images:[{link:'https://www.toi.com/a'},{link:'https://gk.com/b',dom:'gk.com'}]};
 assert.equal(f('Up.\nLinks:\n\n- [Sat](https://toi.com/x)\n- [Cold](https://gk.com/y)\n- [Other](https://zzz.org/q)\nEnd.',m),'Up.\n\n- [Other](https://zzz.org/q)\nEnd.');
 assert.equal(f('Links:\n- [Sat](https://toi.com/x)\nEnd.',m),'End.');
 assert.equal(f('- [Sat](https://toi.com/x)',{}),'- [Sat](https://toi.com/x)');
});

test('ordered and bullet items separated by blank lines render as one continuous list; kill switch restores old behaviour',()=>{
 const i=app.indexOf('function md('),e=app.indexOf('// ---------- artifacts');
 const mk=ls=>new Function('localStorage','esc','inline','liH','ic',app.slice(i,e)+';return md')({getItem:()=>ls},x=>x,x=>x,x=>'<li>'+x+'</li>',()=>'');
 const t='1. a\n\n2. b\n\n3. c\n\nafter';
 assert.equal((mk(null)(t).match(/<ol>/g)||[]).length,1);assert.match(mk(null)(t),/<\/ol><p>after<\/p>/);
 assert.equal((mk('0')(t).match(/<ol>/g)||[]).length,3);
 assert.equal((mk(null)('- a\n\n- b').match(/<ul>/g)||[]).length,1);
 assert.equal((mk(null)('1. a\n\n- b').match(/<ol>/g)||[]).length,1);
});
