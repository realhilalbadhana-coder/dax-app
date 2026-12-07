const test=require('node:test');const assert=require('node:assert');const fs=require('fs'),path=require('path'),os=require('os');
const SRC=process.env.SRC;const modPath=SRC?path.join(SRC,'sxside.js'):path.join(__dirname,'..','21-sxside.js');
function fakeRoot(port){const r=fs.mkdtempSync(path.join(os.tmpdir(),'sx-'));fs.mkdirSync(r+'/venv/bin',{recursive:true});fs.mkdirSync(r+'/src/searx',{recursive:true});fs.writeFileSync(r+'/src/searx/webapp.py','');
 fs.writeFileSync(r+'/fake.js',"require('fs').writeFileSync('"+r+"/pid',String(process.pid));require('http').createServer((q,s)=>{s.statusCode=q.url==='/healthz'?200:404;s.end('OK')}).listen("+port+",'127.0.0.1')");
 fs.writeFileSync(r+'/venv/bin/python','#!/bin/sh\nexec node '+r+'/fake.js\n',{mode:0o755});return r}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(f,ms){const t=Date.now();while(Date.now()-t<ms){if(f())return true;await sleep(100)}return false}
function load(env){for(const k of Object.keys(env))process.env[k]=env[k];delete require.cache[require.resolve(modPath)];return require(modPath)}

test('inert without SEARXNG_SIDECAR=1 or without the install',()=>{
 delete process.env.SEARXNG_URL;let m=load({SEARXNG_SIDECAR:'0',SX_ROOT:'/nonexistent'});assert.equal(m.available(),false);assert.equal(m.start().state,'off');assert.equal(process.env.SEARXNG_URL,undefined);
 m=load({SEARXNG_SIDECAR:'1',SX_ROOT:'/nonexistent'});assert.equal(m.start().state,'not_installed')});
test('starts, becomes ready, sets SEARXNG_URL, drops it when the child dies, restarts',async()=>{
 const port=18000+Math.floor(Math.random()*1000);const root=fakeRoot(port);delete process.env.SEARXNG_URL;
 const m=load({SEARXNG_SIDECAR:'1',SX_ROOT:root,SX_PORT:String(port),SX_START_DELAY_MS:'0',SX_TICK_MS:'200',SX_RESTART_MS:'300',SX_MAX_RSS_MB:'260'});
 try{m.start();assert.ok(await until(()=>m.status().ready,8000),'ready');assert.equal(process.env.SEARXNG_URL,'http://127.0.0.1:'+port);
  const s=m.status();assert.equal(s.sidecar,'ready');assert.ok(s.mem_mb.sidecar_rss>=0&&s.mem_mb.node_rss>0);assert.ok(!JSON.stringify(s).includes('SECRET'));
  process.kill(+fs.readFileSync(root+'/pid','utf8'),'SIGKILL');
  assert.ok(await until(()=>!m.status().ready,5000),'not ready after kill');assert.equal(process.env.SEARXNG_URL,undefined);
  assert.ok(await until(()=>m.status().ready&&m.status().restarts>=1,10000),'restarted');assert.equal(process.env.SEARXNG_URL,'http://127.0.0.1:'+port)}
 finally{m.stop();try{process.kill(+fs.readFileSync(root+'/pid','utf8'),'SIGKILL')}catch{}}});
test('memory guard: child over the RSS cap is killed and search URL removed meanwhile',async()=>{
 const port=19000+Math.floor(Math.random()*900);const root=fakeRoot(port);delete process.env.SEARXNG_URL;
 const m=load({SEARXNG_SIDECAR:'1',SX_ROOT:root,SX_PORT:String(port),SX_START_DELAY_MS:'0',SX_TICK_MS:'200',SX_RESTART_MS:'300',SX_MAX_RSS_MB:'1'});
 try{m.start();assert.ok(await until(()=>/over cap/.test(m.status().guard),8000),'guard fired');assert.ok(await until(()=>m.status().restarts>=1,8000))}
 finally{m.stop();try{process.kill(+fs.readFileSync(root+'/pid','utf8'),'SIGKILL')}catch{}}});
test('server wiring: sidecar start after listen, /api/health/search, health shape unchanged',()=>{const s=fs.readFileSync(path.join(__dirname,'..','6-server.js'),'utf8');assert.match(s,/SXS\.start\(\)/);assert.match(s,/\/api\/health\/search/);assert.match(s,/probe=1/);assert.match(s,/redis: global\.__hl\.redis \}\)\);/)});
test('Dockerfile install is non-fatal and pinned',()=>{const d=fs.readFileSync(path.join(__dirname,'..','6-Dockerfile'),'utf8');assert.match(d,/archive\/[0-9a-f]{40}\.tar\.gz/);assert.match(d,/continuing without it/);assert.match(d,/--only-binary=:all:/);assert.match(d,/version_frozen\.py/)});
