const test=require('node:test');const assert=require('node:assert');const path=require('path');
const SRC=process.env.SRC;const O=require(SRC?path.join(SRC,'opensources.js'):path.join(__dirname,'..','24-opensources.js'));
const W=require(SRC?path.join(SRC,'websearch2.js'):path.join(__dirname,'..','20-websearch2.js'));
const J=o=>({ok:true,status:200,json:async()=>o,text:async()=>typeof o==='string'?o:JSON.stringify(o)});
const fakeFetch=(log)=>async(url)=>{log.push(String(url));
 if(/hn\.algolia/.test(url))return J({hits:[{title:'Show HN: Foo',url:'https://foo.dev/a',objectID:'1',points:50,num_comments:3,created_at:'2026-12-08T10:00:00Z'},{title:'Ask HN',objectID:'2',points:1,num_comments:0,created_at:'2026-12-07T10:00:00Z'}]});
 if(/wikipedia/.test(url))return J({query:{search:[{title:'Foo bar',snippet:'<span class="x">Foo</span> is a &quot;thing&quot;',timestamp:'2026-11-01T00:00:00Z'}]}});
 if(/wikidata/.test(url))return J({search:[{id:'Q1',label:'Foo',description:'a thing'},{id:'Q2',label:'NoDesc'}]});
 if(/arxiv/.test(url))return J('<feed><entry><id>http://arxiv.org/abs/2601.00001v1</id><title>Foo Paper</title><summary>About foo.</summary><published>2026-12-01T00:00:00Z</published></entry></feed>');
 if(/crossref/.test(url))return J({message:{items:[{title:['A Foo Study'],URL:'https://doi.org/10.1/x',issued:{'date-parts':[[2026,5]]},'container-title':['Journal']}]}});
 if(/github/.test(url))return J({items:[{full_name:'o/foo',description:'lib',html_url:'https://github.com/o/foo',stargazers_count:9,pushed_at:'2026-12-05T00:00:00Z'}]});
 if(/stackexchange/.test(url))return J({items:[{title:'How foo?',link:'https://stackoverflow.com/q/1',score:3,answer_count:2,is_answered:true,last_activity_date:1780000000}]});
 if(/gdelt/.test(url))return J({articles:[{title:'Foo news',url:'https://news.example/foo',domain:'news.example',seendate:'20261208T101500Z',language:'English'}]});
 throw new Error('unexpected '+url)};
test('pick chooses sources by intent',()=>{assert.deepEqual(O.pick({news:true}).includes('gdelt'),true);assert.ok(O.pick({academic:true}).includes('arxiv'));assert.ok(O.pick({tech:true}).includes('github'));assert.ok(!O.pick({}).includes('github'));assert.ok(!O.pick({news:true}).includes('wikipedia'));assert.ok(O.pick({}).includes('wikipedia'))});
test('every source parses into the result shape; dates are ISO',async()=>{O._reset();const log=[];const ls=await O.search('foo bar',{academic:true,tech:true},{fetch:fakeFetch(log)});const all=ls.flat();
 assert.ok(ls.length>=7);for(const r of all.filter(r=>r.source==='en.wikipedia.org'))assert.equal(r.date,'');for(const r of all){assert.ok(r.title&&/^https?:/.test(r.url));assert.equal(r.via,'open');assert.ok(r.engines.length===1);if(r.date)assert.ok(!isNaN(Date.parse(r.date)))}
 assert.ok(all.find(r=>r.source==='arxiv.org'&&r.url.startsWith('https://arxiv.org/abs')));const g=await O.search('foo bar',{news:true},{fetch:fakeFetch(log)});assert.ok(g.flat().find(r=>r.title==='Foo news'&&r.date.startsWith('2026-12-08T10:15')));
 assert.ok(!all.find(r=>r.title.startsWith('NoDesc')),'wikidata entries without description dropped');assert.ok(all.find(r=>r.snippet.includes('"thing"')&&!/<span/.test(r.snippet)))});
test('a failing source never breaks the others and trips a breaker after 3 fails',async()=>{O._reset();let n=0;const f=async(u)=>{if(/hn\.algolia/.test(u)){n++;throw new Error('boom')}return fakeFetch([])(u)};
 for(let i=0;i<5;i++){O._reset;await O.search('q'+i,{},{fetch:f})}
 assert.equal(n,3,'hn called 3 times then paused');assert.ok(O.status().hn.paused_s>0);const ls=await O.search('another',{},{fetch:f});assert.ok(ls.length>=2)});
test('hourly cap and cache',async()=>{O._reset();const log=[];const f=fakeFetch(log);await O.search('same q',{},{fetch:f});const n1=log.length;await O.search('same q',{},{fetch:f});assert.equal(log.length,n1,'cached for 5 minutes');
 O._SRC.hn.cap=1;O._reset();await O.search('a1',{},{fetch:f});const c=log.length;await O.search('a2',{},{fetch:f});assert.ok(!log.slice(c).some(u=>/hn\.algolia/.test(u)),'cap respected');O._SRC.hn.cap=600});
test('kill switch',async()=>{process.env.OPEN_SOURCES='0';try{assert.deepEqual(await O.search('x y',{},{fetch:fakeFetch([])}),[])}finally{delete process.env.OPEN_SOURCES}});
test('search v2 merges open sources only when opted in with explicit env',async()=>{O._reset();const f=fakeFetch([]);
 const base={env:{SEARCH_V2:'1'},fetch:f,fallbacks:[async()=>[{kind:'web',title:'Legacy foo bar',url:'https://l.example.org/a',snippet:'foo bar',rank:1}]],read:false};
 const a=await W.search('foo bar library',base);assert.ok(!a.some(x=>x.via==='open'));
 const b=await W.search('foo bar library 2',Object.assign({},base,{env:{SEARCH_V2:'1',OPEN_SOURCES:'1'}}));assert.ok(b.some(x=>x.via==='open')&&b.some(x=>/l\.example\.org/.test(x.url)));assert.ok(W.last.open_sources>=2)});
