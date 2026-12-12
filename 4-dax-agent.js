const crypto=require('crypto'),fs=require('fs'),path=require('path'),puppeteer=require('puppeteer-core');
const GKEY=process.env.GROQ_API_KEY,DATA=process.env.DATA_DIR||path.join(__dirname,'data'),CHROME=process.env.CHROME_PATH||'/usr/bin/google-chrome';
const MODEL='openai/gpt-oss-120b',MAXSTEP=5;
const LIM=require('./lim');const sidRun=new Set();const hits={};let day={d:'',n:0};let running=0;
function limited(ip){const h=(hits[ip]=(hits[ip]||[]).filter(t=>Date.now()-t<36e5));if(h.length>=15)return true;h.push(Date.now());return false}
function dayLimited(){return LIM.day('agent',120)}
const SYS=`You are DAX Agent, a small web agent controlling a headless browser. You get the user's task and the current page (url, title, visible text, numbered clickable links).
Reply with ONE JSON object only, no other text. Actions:
{"action":"goto","url":"https://..."}  open a page (use the search action to search (never open a search engine page yourself))
{"action":"click","id":N}  click link number N from the list
{"action":"search","q":"keywords"}  web search; returns titles and URLs (use this first to find a site you only know by name)
{"action":"back"}
{"action":"done","answer":"final answer to the user, in the user's language (Roman Hinglish if they wrote Hinglish)"}
Rules: If the user names a site but gives no URL (e.g. "JKBOSE ka site kholo", "open flipkart"), NEVER guess the domain: first use the search action with q=<name> official website, pick the official domain from the results (government/education bodies are usually .gov.in, .nic.in or .ac.in; prefer the official result over news or wiki), then open it. Tasks may be vague Hinglish ("browser kro", "dekh", "check kro", "khol"): understand the intent, open the site, and use done to say briefly what you see on it (title and main sections). Read-only browsing. Never log in, never fill forms or post/buy anything. Never use proxy, reader, cache or API-wrapper sites (like r.jina.ai); only open the real site or search results. If a site blocks you, try another source. Be quick: finish in few steps. If the page text already has the answer, use done. Add a short "thought" field.`;
async function llm(messages){
  const r=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+GKEY},body:JSON.stringify({model:MODEL,messages,response_format:{type:'json_object'},temperature:0.2,reasoning_effort:'low',max_tokens:600})});
  if(r.status===429&&!(arguments[1]>=5)){await new Promise(z=>setTimeout(z,12000));return llm(messages,(arguments[1]||0)+1)}
  if(r.status===400&&!(arguments[1]>=1))return llm(messages.slice(0,2).concat(messages.slice(-3)),1);
  if(!r.ok)throw new Error('model error '+r.status);
  return JSON.parse((await r.json()).choices[0].message.content);
}
let browser;async function getBrowser(){if(!browser||!browser.connected)browser=await puppeteer.launch({executablePath:CHROME,headless:'new',args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});return browser}
async function state(page){
  for(let t=0;t<4;t++){try{await page.waitForFunction(()=>document.readyState!=='loading',{timeout:8000}).catch(()=>{});return await state0(page)}catch(e){if(t===3)throw e;await new Promise(r=>setTimeout(r,800))}}
}
async function state0(page){
  return await page.evaluate(()=>{
    const els=[...document.querySelectorAll('a[href]')].filter(a=>a.offsetParent&&a.innerText.trim()).slice(0,25);
    window.__els=els;
    const LIG=new RegExp('\\b(radio_button_unchecked|radio_button_checked|check_box_outline_blank|check_box|indeterminate_check_box|expand_more|expand_less|keyboard_arrow_up|keyboard_arrow_down|keyboard_arrow_left|keyboard_arrow_right|arrow_upward|arrow_downward|arrow_back|arrow_forward|more_horiz|more_vert|star_border|favorite_border|account_circle|shopping_cart|location_on|thumb_up|thumb_down|close|search|menu|star|favorite|notifications|settings|person|home|delete|edit|share|play_arrow|visibility|refresh|add|remove|check|done|language|help_outline|info_outline|warning|error_outline)\\b','g');return {url:location.href,title:document.title,text:document.body.innerText.replace(LIG,' ').replace(/\s+/g,' ').slice(0,1800),links:els.map((a,i)=>i+': '+a.innerText.trim().slice(0,70)+' -> '+a.href.slice(0,90))};
  });
}
async function run(task,send){
  const b=await getBrowser(),ctx=await b.createBrowserContext(),page=await ctx.newPage();
  await page.setViewport({width:620,height:860});
  page.setDefaultNavigationTimeout(20000);
  try{
    const msgs=[{role:'system',content:SYS},{role:'user',content:'Task: '+task+'\nCurrent page: none (blank). Start with goto.'}];
    let sn=0,fails=0,searches=0;const T0=Date.now();for(let i=1;i<=MAXSTEP+2;i++){
      if(Date.now()-T0>100000){send({type:'done',answer:'Time limit reached and the task was not finished. Try again or give me the site URL.',shot:page.url()==='about:blank'?'':await page.screenshot({type:'jpeg',quality:60}).then(x=>x.toString('base64')).catch(()=>'')});return}
      let a;try{a=await llm(msgs)}catch(e){throw new Error('AI busy')}msgs.push({role:'assistant',content:JSON.stringify(a)});if(!a||!['goto','click','back','search','done'].includes(a.action)){msgs.push({role:'user',content:'Invalid reply. Reply with ONE JSON object with a valid action: goto, click, back or done.'});continue}
      send({type:'step',n:++sn,thought:a.thought||'',action:a.action,detail:a.url||a.id||a.q||''});
      if(a.action==='done'){send({type:'done',answer:a.answer||'',shot:(await page.screenshot({type:'jpeg',quality:60})).toString('base64')});return}
      try{
        if(a.action==='search'&&searches>=3){msgs.push({role:'user',content:'No more searches. goto the most likely official domain now.'});continue}
        if(a.action==='search'){const r=await fetch('https://www.bing.com/search?q='+encodeURIComponent(String(a.q||'').slice(0,120))+'&format=rss&count=8',{headers:{'user-agent':'Mozilla/5.0'},signal:AbortSignal.timeout(9000)});const x=await r.text();const it=(x.match(/<item>[\s\S]*?<\/item>/g)||[]).slice(0,8).map(i=>{const g=n=>((i.match(new RegExp('<'+n+'>([\\s\\S]*?)</'+n+'>'))||[])[1]||'').replace(/<!\[CDATA\[|\]\]>/g,'').trim();return g('title').slice(0,80)+' -> '+g('link')});const kw=String(a.q||'').toLowerCase().split(/[^a-z0-9]+/).filter(w=>w.length>=4&&!/^(official|website|site|page|home|portal)$/.test(w));const rel=it.filter(l=>kw.some(w=>l.toLowerCase().includes(w)));searches++;msgs.push({role:'user',content:rel.length?'Search results:\n'+rel.join('\n')+'\nNow goto the official URL.':'The search engine returned nothing relevant'+(searches>=2?' again':'')+'. Do not search again. Use your own best knowledge of the official domain (Indian government/education bodies usually use .nic.in, .gov.in or .ac.in; never .com guesses) and goto it directly.'});send({type:'page',url:'search: '+a.q,title:it.length+' results',shot:''});continue}
        if(a.action==='goto'){if(!/^https?:\/\//.test(a.url))throw new Error('bad url');if(/jina\.ai|archive\.|webcache|googleusercontent|translate\.goog|\/api\//i.test(a.url))throw new Error('proxy, archive and API sites are not allowed, use the real site');await page.goto(a.url,{waitUntil:'domcontentloaded'})}
        else if(a.action==='click'){const ok=await page.evaluate(id=>{const e=window.__els&&window.__els[id];if(!e)return false;e.target='_self';e.click();return true},a.id);if(!ok)throw new Error('no such link');await page.waitForNavigation({waitUntil:'domcontentloaded',timeout:15000}).catch(()=>{})}
        else if(a.action==='back'){await page.goBack({waitUntil:'domcontentloaded'}).catch(()=>{})}
        else throw new Error('unknown action');
      }catch(e){const m=String(e.message);const nav=/context was destroyed|detached|Target closed/i.test(m)&&!/timeout/i.test(m);if(!nav){const dns=/ERR_NAME_NOT_RESOLVED|ERR_CONNECTION|ERR_CERT|ERR_TIMED|timeout/i.test(m);if(a.action==='goto'&&/timeout|ERR_/i.test(m)&&++fails>=2){send({type:'stepfail',text:'This site will not open'});send({type:'done',answer:'This site cannot be opened by my browser right now (the server is slow or blocks access from outside India). Site: '+(a.url||'')+'. You can open the URL directly, or tell me another site.',shot:page.url()==='about:blank'?'':await page.screenshot({type:'jpeg',quality:60}).then(x=>x.toString('base64')).catch(()=>'')});return}msgs.push({role:'user',content:'Action failed: '+(dns?'that address did not load (wrong or unreachable domain). Do NOT guess domains: search Bing for the official site and use a domain from the results.':m)});send({type:'stepfail',text:dns?'This address did not open':'Failed, retrying'});continue}await new Promise(r=>setTimeout(r,1200))}
      let s;try{s=await Promise.race([state(page),new Promise((_,j)=>setTimeout(()=>j(new Error('slow')),15000))])}catch(e){msgs.push({role:'user',content:'Page is still loading or changed. Try again or use another action.'});continue}
      for(let k=msgs.length-1;k>1;k--){if(msgs[k].role==='user'&&msgs[k].content.startsWith('Page:')){msgs.splice(k,1)}}
      msgs.push({role:'user',content:`Page: ${s.url}\nTitle: ${s.title}\nText: ${s.text}\nLinks:\n${s.links.join('\n')}`});
      send({type:'page',url:s.url,title:s.title,shot:(await page.screenshot({type:'jpeg',quality:45})).toString('base64')});
    }
    send({type:'done',answer:'Maximum steps reached without a final answer. Last page: '+page.url(),shot:(await page.screenshot({type:'jpeg',quality:60})).toString('base64')});
  }catch(e){let shot='';try{shot=(await page.screenshot({type:'jpeg',quality:60})).toString('base64')}catch{}const m=String(e.message);send({type:'done',answer:/AI busy|429|rate/i.test(m)?'The AI is busy. Please try again in a minute.':'Something went wrong on this page and the task was not finished. Try again or give me the full site name or URL.',shot})}finally{await ctx.close().catch(()=>{})}
}

// ---- per-user scheduler + notifications. Redis-backed (survives deploys/restarts); keyed by the stable account id 'au_<uid>' when logged in, else by the device session. ----
const sh=sid=>crypto.createHash('sha256').update(sid).digest('hex');
const F=path.join(DATA,'sched.json'); // legacy file store, imported into Redis once at startup
let RC=null,SOFEED=null,migDone=false;
const KEYSSET='sched:v2:keys';
async function migrate(){try{if(!RC)return;if(fs.existsSync(F)){const old=JSON.parse(fs.readFileSync(F,'utf8')||'{}');for(const[k,v]of Object.entries(old)){if(!+(await RC(['EXISTS','sched:v2:'+k])))await RC(['SET','sched:v2:'+k,JSON.stringify(v)]);await RC(['SADD',KEYSSET,k])}try{fs.renameSync(F,F+'.migrated')}catch{}}}catch(e){console.log('sched migrate',e.message)}migDone=true}
function init(rc,sofeed){RC=rc;SOFEED=sofeed||null;migrate().catch(()=>{migDone=true})}
const emptyU=()=>({tasks:[],notifs:[]});
async function uget(sid){if(!RC)return emptyU();try{const d=await RC(['GET','sched:v2:'+sh(sid)]);return d?JSON.parse(d):emptyU()}catch{return emptyU()}}
async function uput(sid,u){if(!RC)return;try{await RC(['SET','sched:v2:'+sh(sid),JSON.stringify(u)]);await RC(['SADD',KEYSSET,sh(sid)])}catch(e){console.log('sched store',e.message)}}
async function uset(sid,u){if(!RC)return;try{await RC(['SET','sched:v2:'+sh(sid),JSON.stringify(u)])}catch(e){console.log('sched store',e.message)}}
async function runCollect(task){let ans='',err='';await run(task,o=>{if(o.type==='done')ans=o.answer;if(o.type==='error')err=o.error}).catch(e=>{err=e.message});return {ans,err}}
let busy=false;
async function tick(){
  if(busy||!RC||!migDone)return;busy=true;
  try{const now=Date.now();const members=(await RC(['SMEMBERS',KEYSSET]))||[];
    for(const m of members){
      const d=await RC(['GET','sched:v2:'+m]);const u=d?JSON.parse(d):null;if(!u||!Array.isArray(u.tasks))continue;let dirty=false;
      for(const t of u.tasks){
        if(!t.next||t.next>now||t.running)continue;
        const late=(now-t.next>60000)?{late:true,dueAt:t.next}:{}; // delay-tolerant: late fires are marked, repeating tasks skip missed runs
        if(t.kind==='remind'){u.notifs.unshift(Object.assign({id:crypto.randomBytes(6).toString('hex'),at:Date.now(),title:'Reminder',text:t.task,read:false},late));u.notifs=u.notifs.slice(0,50);t.runs=(t.runs||0)+1;t.last=Date.now();t.next=t.every>0?Date.now()+t.every*60000:0;dirty=true;continue}
        if(dayLimited()){break}
        t.running=true;await RC(['SET','sched:v2:'+m,JSON.stringify(u)]);
        const r=await runCollect(t.task);
        t.running=false;t.last=Date.now();t.runs=(t.runs||0)+1;
        u.notifs.unshift(Object.assign({id:crypto.randomBytes(6).toString('hex'),at:Date.now(),title:t.task.slice(0,60),text:r.err?('Failed: '+r.err):r.ans,read:false},late));u.notifs=u.notifs.slice(0,50);
        if(t.every>0)t.next=Date.now()+t.every*60000;else t.next=0;
        dirty=true;
      }
      if(dirty)await RC(['SET','sched:v2:'+m,JSON.stringify(u)]);
    }
  }catch(e){console.log('sched',e.message)}
  busy=false;
}
setInterval(tick,20000);
const J=(res,c,o)=>{res.writeHead(c,{'content-type':'application/json'});res.end(JSON.stringify(o))};
async function handle(req,res,sid,body){
  const u=req.url.split('?')[0];
  if(u==='/api/agent'){
    const ip=LIM.ip(req);
    if(running>=1)return J(res,429,{error:'The agent is busy. Please try again in a minute.'});
    if(LIM.hit('a-ip:'+ip,15,36e5)||LIM.day('agent',120))return J(res,429,{error:'Limit reached. Please try again shortly.'});
    if(body.length>4000)return J(res,413,{error:'task too long'});
    res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache'});
    let _an=0;
    const _aw=o=>res.write('data: '+JSON.stringify({activity:o})+'\n\n');
    _aw({id:'main',type:'agent.started',label:'Starting the browser agent',status:'running',ts:Date.now()});
    const send=o=>{res.write('data: '+JSON.stringify(o)+'\n\n');
      if(o.type==='step'){_an=o.n;const lbl=o.action==='goto'?('Opening '+String(o.detail||'').slice(0,80)):o.action==='search'?'Searching the web':o.action==='click'?'Opening a link':o.action==='back'?'Going back':'Working';_aw({id:'a'+o.n,type:'tool.started',tool:'browser_agent',label:lbl,status:'running',ts:Date.now()})}
      else if(o.type==='page'&&_an){_aw({id:'a'+_an,type:'tool.completed',tool:'browser_agent',label:o.title?('Read: '+String(o.title).slice(0,60)):'Read the page',status:'done',ts:Date.now()})}
      else if(o.type==='stepfail'&&_an){_aw({id:'a'+_an,type:'tool.failed',tool:'browser_agent',label:String(o.text||'Step failed').slice(0,60),status:'failed',ts:Date.now()})}
      else if(o.type==='done'){_aw({id:'main',type:'agent.completed',label:'Task completed',status:'done',ts:Date.now()})}
      else if(o.type==='error'){_aw({id:'main',type:'agent.completed',label:'Task failed',status:'failed',ts:Date.now()})}};
    running++;sidRun.add(sid);try{const {task}=JSON.parse(body||'{}');if(!task||task.length>500)throw new Error('bad task');await run(task,send)}catch(e){send({type:'error',error:String(e.message)})}
    running--;sidRun.delete(sid);return res.end();
  }
  const me=await uget(sid);
  if(u==='/api/sched/list')return J(res,200,{tasks:me.tasks.map(({id,task,every,next,last,runs,kind})=>({id,task,every,next,last,runs,kind}))});
  if(u==='/api/sched/add'){const b=JSON.parse(body||'{}');const every=[0,60,360,1440].includes(+b.every)?+b.every:null,delay=Math.max(1,Math.min(1440,+b.delay||(every||60)));
    if(!b.task||String(b.task).length>300||every===null)return J(res,400,{error:'bad task or interval'});
    if(me.tasks.filter(t=>t.kind!=='remind').length>=3)return J(res,400,{error:'max 3 scheduled tasks'});
    const t={id:crypto.randomBytes(6).toString('hex'),task:String(b.task),every,next:Date.now()+delay*60000,runs:0};me.tasks.push(t);await uput(sid,me);return J(res,200,{ok:true,id:t.id,next:t.next})}
  if(u==='/api/sched/del'){const b=JSON.parse(body||'{}');me.tasks=me.tasks.filter(t=>t.id!==b.id);await uput(sid,me);return J(res,200,{ok:true})}
  if(u==='/api/notifs')return J(res,200,{notifs:me.notifs,unread:me.notifs.filter(n=>!n.read).length});
  if(u==='/api/notifs/read'){me.notifs.forEach(n=>n.read=true);await uset(sid,me);return J(res,200,{ok:true})}
  if(u==='/api/notifs/poll'){ // one cheap call for the app: agent reminders/notifs + social feed, single version stamp
    const vq=(String(req.url).match(/[?&]v=([a-f0-9]{6,16})/)||[])[1]||'';
    const agent={unread:me.notifs.filter(n=>!n.read).length,notifs:me.notifs.slice(0,20)};
    let social=null;const uid=sid.indexOf('au_')===0?sid.slice(3):null;
    if(uid&&SOFEED){try{social=await SOFEED(uid,'')}catch(e){social={error:'social feed unavailable'}}}
    const vv=crypto.createHash('sha1').update(JSON.stringify([agent.notifs.map(n=>[n.id,n.read?1:0]),social&&social.v||''])).digest('hex').slice(0,12);
    if(vq&&vq===vv)return J(res,200,{same:1,v:vv});
    return J(res,200,Object.assign({v:vv,agent},social?{social}:{}));
  }
  J(res,404,{error:'not found'});
}
async function addTask(sid,{kind,task,delayMin,every}){const me=await uget(sid);
  if(kind==='remind'){if(me.tasks.filter(t=>t.kind==='remind'&&t.next).length>=20)return {error:'Max 20 active reminders.'}}
  else if(me.tasks.filter(t=>t.kind!=='remind').length>=3)return {error:'Max 3 scheduled browser tasks.'};
  const t={id:crypto.randomBytes(6).toString('hex'),kind:kind==='remind'?'remind':'browse',task:String(task).slice(0,300),every:[0,60,360,1440].includes(+every)?+every:0,next:Date.now()+Math.max(0.3,Math.min(10080,delayMin))*60000,runs:0};
  me.tasks.push(t);await uput(sid,me);return {ok:true,id:t.id,next:t.next}}
module.exports={init,handle,tick,run,addTask};
