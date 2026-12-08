const test=require('node:test');const assert=require('node:assert');const http=require('http');const fs=require('fs'),path=require('path');
const SRC=process.env.SRC;const W=require(SRC?path.join(SRC,'websearch2.js'):path.join(__dirname,'..','20-websearch2.js'));
const fake=(handler)=>new Promise(r=>{const s=http.createServer(handler).listen(0,'127.0.0.1',()=>r(s))});
const R=(title,url,content,extra)=>Object.assign({title,url,content,engines:['e1']},extra||{});

test('enabled only with flag and url',()=>{assert.equal(W.enabled({}),false);assert.equal(W.enabled({SEARCH_V2:'1'}),false);assert.equal(W.enabled({SEARXNG_URL:'http://x'}),false);assert.equal(W.enabled({SEARCH_V2:'1',SEARXNG_URL:'http://x'}),true)});
test('classify picks categories',()=>{assert.ok(W.classify('latest news about RBI').news);assert.ok(W.classify('CRISPR study paper').academic);assert.ok(W.classify('node.js fetch example').tech);assert.equal(W.classify('RBI news today').time_range,'day');assert.equal(W.classify('how does a heat pump work').time_range,'')});
test('normalizeUrl removes tracking, www, fragments, trailing slash',()=>{const a=W.normalizeUrl('https://www.Example.com/a/b/?utm_source=x&id=1#frag');const b=W.normalizeUrl('http://example.com/a/b?id=1');assert.equal(a,b);assert.equal(W.normalizeUrl('javascript:alert(1)'),'')});
test('credibility tiers',()=>{assert.equal(W.credibility('https://pib.gov.in/x').tier,'official');assert.equal(W.credibility('https://mit.edu/x').tier,'academic');assert.equal(W.credibility('https://www.reuters.com/x').tier,'established');assert.equal(W.credibility('https://www.facebook.com/x').tier,'user-generated');assert.ok(W.credibility('http://random.xyz').score<W.credibility('https://random.xyz').score)});
test('fuse dedupes, fuses ranks, prefers credible and relevant, marks corroboration',()=>{
 const l1=[{title:'RBI hikes repo rate by 50 bps',url:'https://www.thehindu.com/rbi?utm_source=a',snippet:'repo rate hiked',rank:1,engines:['a']},{title:'RBI hikes repo rate by 50 bps today',url:'https://facebook.com/p/1',snippet:'repo rate hiked',rank:2,engines:['b']},{title:'Unrelated cooking tips',url:'https://blog.example.com/c',snippet:'pasta',rank:3,engines:['a']}];
 const l2=[{title:'RBI hikes repo rate by 50 bps',url:'https://thehindu.com/rbi/',snippet:'',rank:1,engines:['c']},{title:'RBI raises repo rate 50 bps',url:'https://ndtv.com/r',snippet:'repo rate',rank:2,engines:['c']}];
 const out=W.fuse([l1,l2],'RBI repo rate decision',{news:true},Date.now());
 assert.equal(out.filter(x=>/thehindu/.test(x.url)).length,1);assert.equal(out.length,4);assert.ok(/thehindu/.test(out[0].url));assert.ok(out[0].corroboration>=2);assert.ok(out[0].engines.length>=2);
 assert.ok(out.findIndex(x=>/facebook/.test(x.url))>out.findIndex(x=>/ndtv/.test(x.url)));assert.ok(/blog\.example/.test(out[out.length-1].url));assert.ok(out[0].cred&&out[0].cred.reason)});
test('toMarkdown gives headings, links, lists, code and drops chrome',()=>{
 const html='<html><head><title>T &amp; Co</title></head><body><nav>Home About Login</nav><article><h1>Heading</h1><p>'+'Real paragraph text with a <a href="/x">link</a> and <strong>bold</strong>. '.repeat(8)+'</p><ul><li>one</li><li>two</li></ul><pre>let a = 1;</pre></article><footer>copyright</footer><script>bad()</script></body></html>';
 const m=W.toMarkdown(html,'https://e.com/p',3000);assert.equal(m.title,'T & Co');assert.match(m.markdown,/# Heading/);assert.match(m.markdown,/\[link\]\(https:\/\/e\.com\/x\)/);assert.match(m.markdown,/\*\*bold\*\*/);assert.match(m.markdown,/- one/);assert.match(m.markdown,/```\nlet a = 1;\n```/);assert.doesNotMatch(m.markdown,/Login|copyright|bad\(\)/)});
test('search: SearXNG + fallback in parallel, dedupe, no reading when disabled, meta',async()=>{
 const seen=[];const s=await fake((req,res)=>{const u=new URL(req.url,'http://x');seen.push(u.searchParams.get('q'));res.setHeader('content-type','application/json');res.end(JSON.stringify({results:[R('Node fetch docs','https://nodejs.org/docs/fetch','fetch api'),R('Dup','https://www.nodejs.org/docs/fetch/?utm_source=z','dup')]}))});
 try{const out=await W.search('node fetch abort example',{env:{SEARCH_V2:'1',SEARXNG_URL:'http://127.0.0.1:'+s.address().port},fallbacks:[async()=>[{kind:'web',title:'Legacy hit',url:'https://legacy.example.org/x',snippet:'node fetch abort',rank:1}]],read:false});
  assert.ok(seen.length>=2,'expanded queries sent in parallel');assert.equal(out.filter(x=>/nodejs\.org/.test(x.url)).length,1);assert.ok(out.some(x=>/legacy\.example/.test(x.url)));assert.ok(out.meta.searxng&&out.meta.queries.length>=2)}finally{s.close()}});
test('search: SearXNG down -> only fallback results; all empty -> []',async()=>{
 const env={SEARCH_V2:'1',SEARXNG_URL:'http://127.0.0.1:9'};
 const a=await W.search('anything here',{env,fallbacks:[async()=>[{kind:'web',title:'L',url:'https://l.example.org/a',snippet:'anything here',rank:1}]],read:false});assert.equal(a.length,1);assert.equal(a.meta.searxng,false);
 const b=await W.search('anything here',{env,fallbacks:[async()=>{throw new Error('x')}],read:false});assert.deepEqual(b,[])});
test('search: slow engine cannot stall beyond the budget',async()=>{
 const s=await fake((req,res)=>{setTimeout(()=>{res.setHeader('content-type','application/json');res.end('{"results":[]}')},3000)});
 try{const t=Date.now();const out=await W.search('slow query words',{env:{SEARCH_V2:'1',SEARXNG_URL:'http://127.0.0.1:'+s.address().port,SEARCH_V2_BUDGET_MS:'600'},fallbacks:[async()=>[{kind:'web',title:'fast',url:'https://f.example.org/1',snippet:'slow query words',rank:1}]],read:false});assert.ok(Date.now()-t<1500);assert.equal(out.length,1)}finally{s.close()}});
test('readTop reads pages as Markdown through safeUrl and skips blocked hosts',async()=>{
 const html='<html><title>P</title><body><article><h2>Facts</h2><p>'+'The quick brown fox jumps over the lazy dog near the river bank. '.repeat(10)+'</p></article></body></html>';
 const s=await fake((req,res)=>{res.setHeader('content-type','text/html');res.end(html)});
 try{const port=s.address().port;const items=[{kind:'web',title:'a',url:'http://127.0.0.1:'+port+'/a'},{kind:'web',title:'b',url:'http://127.0.0.1:'+port+'/b'}];
  await W.readTop(items,2,{safeUrl:async u=>/\/a$/.test(u)?new URL(u):null});
  assert.match(items[0].page,/## Facts/);assert.equal(items[0].pageFormat,'markdown');assert.equal(items[1].page,undefined)}finally{s.close()}});
test('server wiring keeps legacy as fallback behind the flag',()=>{const src=fs.readFileSync(path.join(__dirname,'..','6-server.js'),'utf8');assert.match(src,/WS2\.enabled\(\)/);assert.match(src,/legacySearch\(x,true\)/);assert.match(src,/search v2 failed, using legacy/);assert.match(src,/SEARCH_V2_OFF/)});

test('news queries drop britannica-type pages and undecoded Google News links when enough real results remain', async () => {
  const W = require(process.env.SRC ? require('path').join(process.env.SRC, 'websearch2.js') : '../20-websearch2.js');
  const mk = (h, i) => [{ kind: 'web', title: 'India Australia cricket score ' + i, url: 'https://' + h + '/a' + i, snippet: 'India Australia cricket latest score match ' + i, source: h, engines: ['x'], rank: i + 1 }];
  const hosts = ['espncricinfo.com', 'bbc.co.uk', 'thehindu.com', 'ndtv.com', 'indianexpress.com', 'britannica.com', 'news.google.com'];
  const fb = q => hosts.flatMap((h, i) => mk(h, i));
  const r = await W.search('India vs Australia cricket latest score', { env: { SEARCH_V2: '1', PUB_FEEDS: '0' }, fallbacks: [fb], read: false, decode: false, pubfeeds: false });
  const hs = r.map(x => new URL(x.url).hostname);
  assert.ok(!hs.includes('britannica.com')); assert.ok(!hs.includes('news.google.com')); assert.ok(hs.length >= 5);
});

test('recent wording: a fresh source outranks a year-old credible one',()=>{const old=new Date(Date.now()-800*864e5).toISOString(),fresh=new Date(Date.now()-3*864e5).toISOString();
 const l=[{title:'CRISPR therapy sickle cell approval',url:'https://nature.com/a',snippet:'crispr therapy sickle cell',rank:1,date:old,engines:['a']},{title:'CRISPR therapy sickle cell new trial results',url:'https://example.org/b',snippet:'crispr therapy sickle cell',rank:2,date:fresh,engines:['b']}];
 const r=W.fuse([l],'latest crispr therapy sickle cell',W.classify('latest crispr therapy sickle cell'),Date.now());assert.ok(W.classify('latest x').recent);assert.ok(/example\.org/.test(r[0].url));
 const r2=W.fuse([l.map(x=>Object.assign({},x))],'crispr therapy sickle cell',W.classify('crispr therapy sickle cell'),Date.now());assert.ok(/nature\.com/.test(r2[0].url))});
