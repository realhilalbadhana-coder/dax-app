const test=require('node:test');const assert=require('node:assert');const http=require('http');const path=require('path');
const SRC=process.env.SRC;const T=require(SRC?path.join(SRC,'trialproxy.js'):path.join(__dirname,'..','25-trialproxy.js'));
const run=(fn)=>new Promise(r=>{const s=http.createServer((q,s2)=>{if(!T.handle(q,s2,{key:'k'})){s2.writeHead(418);s2.end()}}).listen(0,'127.0.0.1',()=>r(s))});
const call=(s,m,p,h,b)=>new Promise(r=>{const q=http.request({port:s.address().port,method:m,path:p,headers:h||{}},x=>{let d='';x.on('data',c=>d+=c);x.on('end',()=>r({c:x.statusCode,d}))});if(b)q.write(b);q.end()});
test('non-trial paths are not handled',async()=>{const s=await run();try{assert.equal((await call(s,'GET','/api/other')).c,418)}finally{s.close()}});
test('no or wrong bearer is 401, expired is 404, stored value is only a hash',async()=>{const s=await run();const real=Date.now;
 try{assert.equal((await call(s,'POST','/api/_trial/v1/chat/completions',{},'{}')).c,401);assert.equal((await call(s,'POST','/api/_trial/v1/chat/completions',{authorization:'Bearer nope'},'{}')).c,401);
  assert.match(T._HASH,/^[a-f0-9]{64}$/);assert.ok(T._EXPIRES>real()-86400000*2);
  Date.now=()=>T._EXPIRES+1;assert.equal((await call(s,'POST','/api/_trial/v1/chat/completions',{authorization:'Bearer nope'},'{}')).c,404);assert.equal(T.status().live,false)}
 finally{Date.now=real;s.close()}});
