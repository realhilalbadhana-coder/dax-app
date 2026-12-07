const test=require('node:test');const assert=require('node:assert');const path=require('path');
const SRC=process.env.SRC;const W=require(SRC?path.join(SRC,'websearch2.js'):path.join(__dirname,'..','20-websearch2.js'));
const b64=b=>Buffer.from(b).toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
test('gnews: direct id decodes offline, other hosts are not touched',async()=>{
 const url='https://www.example.com/a/b';const id=b64(Buffer.concat([Buffer.from([8,0x13,0x22,url.length]),Buffer.from(url),Buffer.from([0xd2,1,0])]));
 const d=await W.decodeGNews('https://news.google.com/rss/articles/'+id,{fetch:async()=>{throw new Error('no network')}});assert.equal(d.url,url);assert.equal(d.how,'direct');
 assert.equal((await W.decodeGNews('https://evil.example/rss/articles/'+id)).fail,'not_gnews');
});
test('gnews: batchexecute path with fake Google, 429 starts a cooldown',async()=>{
 const id='CBMiNEW'+Buffer.from('AU_yqLxxxxxxxxxxxxxxxxxxxxxxxxxxxx').toString('base64').replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
 let calls=0;const f=async(u,o)=>{calls++;if(/rss\/articles/.test(u))return{ok:true,status:200,text:async()=>'<c-wiz data-n-a-sg="SIG" data-n-a-ts="123"></c-wiz>'};const inner=JSON.stringify(['garturlres','https://news.example.org/story-1',1]);return{ok:true,status:200,text:async()=>'\n\n'+JSON.stringify([['wrb.fr','Fbv4je',inner]])+'\n'}};
 const d=await W.decodeGNews('https://news.google.com/rss/articles/'+id,{fetch:f});assert.equal(d.url,'https://news.example.org/story-1');
 const n=calls;const d2=await W.decodeGNews('https://news.google.com/rss/articles/'+id,{fetch:f});assert.equal(d2.how,'cache');assert.equal(calls,n);
 const id2='CBMiOTHER'+Buffer.from('AU_yqLyyyyyyyyyyyyyyyyyyyyyyyyyyyy').toString('base64').replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
 const e=await W.decodeGNews('https://news.google.com/rss/articles/'+id2,{fetch:async()=>({ok:false,status:429,text:async()=>''})});assert.equal(e.fail,'page_429');
 const id3='CBMiTHIRD'+Buffer.from('AU_yqLzzzzzzzzzzzzzzzzzzzzzzzzzzzz').toString('base64').replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
 assert.equal((await W.decodeGNews('https://news.google.com/rss/articles/'+id3,{fetch:f})).fail,'cooldown');assert.ok(W.gnState().paused_s>0);
});
