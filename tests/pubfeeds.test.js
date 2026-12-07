const test=require('node:test');const assert=require('node:assert');const path=require('path');
const SRC=process.env.SRC;const W=require(SRC?path.join(SRC,'websearch2.js'):path.join(__dirname,'..','20-websearch2.js'));
const RSS=`<?xml version="1.0"?><rss xmlns:media="http://search.yahoo.com/mrss/"><channel>
<item><title>RBI raises repo rate by 50 bps to 6%</title><link>https://pub.example.com/a/1</link><pubDate>Fri, 05 Dec 2026 10:00:00 GMT</pubDate><description><![CDATA[<p>The MPC raised the <b>repo rate</b> amid inflation.</p>]]></description><media:content url="https://img.example.com/a1.jpg" medium="image"/></item>
<item><title>Cricket: final overs</title><link>https://pub.example.com/a/2</link><description>sport</description><enclosure url="http://insecure.example.com/x.jpg" type="image/jpeg"/></item>
<item><title>Local image blocked</title><link>https://pub.example.com/a/3</link><description>repo rate local</description><media:thumbnail url="https://127.0.0.1/x.jpg"/></item>
</channel></rss>`;
test('parseFeed: direct URL, plain-text summary, ISO date, https image only',()=>{
 const it=W.parseFeed(RSS,'Pub');assert.equal(it.length,3);assert.equal(it[0].url,'https://pub.example.com/a/1');assert.equal(it[0].snippet,'The MPC raised the repo rate amid inflation.');assert.equal(it[0].date,'2026-12-05T10:00:00.000Z');assert.equal(it[0].img,'https://img.example.com/a1.jpg');
 assert.equal(it[1].img,'');assert.equal(it[2].img,'');assert.equal(it[0].source,'Pub');
});
test('pubFeedSearch: matches the query, returns publisher URLs with image, caches feeds',async()=>{
 let calls=0;const fetch=async()=>{calls++;return{ok:true,status:200,text:async()=>RSS}};
 const r=await W.pubFeedSearch('RBI repo rate decision latest news',{news:true},{fetch,pfMaxFeeds:3});
 assert.ok(r.list.length>=1);assert.equal(r.list[0].url,'https://pub.example.com/a/1');assert.equal(r.list[0].via,'pubfeed');assert.ok(!/google/.test(r.list[0].url));assert.ok(r.stats.ok>=1);
 const n=calls;await W.pubFeedSearch('RBI repo rate decision latest news',{news:true},{fetch,pfMaxFeeds:3});assert.equal(calls,n,'second search uses the cache');
 const none=await W.pubFeedSearch('quantum entanglement photosynthesis',{news:true},{fetch,pfMaxFeeds:3});assert.equal(none.list.length,0);
});
test('search: PUB_FEEDS off adds nothing; on adds direct news items and drops google redirects',async()=>{
 const fetch=async u=>({ok:true,status:200,text:async()=>/thehindu\.com\/news\/national/.test(String(u))?RSS:'<rss><channel></channel></rss>'});
 const fb=async()=>[{kind:'news',title:'RBI repo rate hike explained',url:'https://news.google.com/rss/articles/CBMabc',snippet:'repo rate',source:'x',rank:1}];
 const off=await W.search('RBI repo rate latest news',{env:{},read:false,fallbacks:[fb],fetch});assert.ok(off.some(x=>/news\.google/.test(x.url)));
 const on=await W.search('RBI repo rate latest news',{env:{PUB_FEEDS:'1'},read:false,fallbacks:[fb],fetch});assert.ok(on.some(x=>x.url==='https://pub.example.com/a/1'&&x.img));
});

test('matcher: rare-entity idf match, Hindi tokens, dedupe and per-source cap',async()=>{
 const mk=(n,src,t)=>`<item><title>${t}</title><link>https://${src}.example.com/${n}</link><description>${t}</description><pubDate>Mon, 07 Dec 2026 10:00:00 GMT</pubDate></item>`;
 const A='<rss><channel>'+[1,2,3,4,5].map(n=>mk(n,'a','Starship flight test launch '+n)).join('')+mk(9,'a','Cricket score update India')+mk(10,'a','कश्मीर में बर्फबारी')+'</channel></rss>';
 const fetch=async u=>({ok:true,status:200,text:async()=>/thehindu\.com\/news\/national/.test(String(u))?A:'<rss><channel></channel></rss>'});
 const r=await W.pubFeedSearch('Starship launch latest',{},{fetch,force:true});assert.ok(r.list.length>=1&&r.list.length<=3);assert.ok(r.list.every(x=>/Starship/.test(x.title)));
 const h=await W.pubFeedSearch('कश्मीर बर्फबारी',{},{fetch,force:true});assert.ok(h.list.length===1);
});
