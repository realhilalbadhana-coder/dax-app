(()=>{
const $=s=>document.querySelector(s),ls=localStorage;
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const ic=n=>`<svg class="i"><use href="#i-${n}"/></svg>`;
const uid=()=>Math.random().toString(36).slice(2,10);
let chats=[];try{chats=JSON.parse(ls['dax.chats']||ls.pv||'[]')}catch{}
chats.forEach(c=>{c.id=c.id||uid();c.m.forEach(m=>{m.id=m.id||uid()})});
let cur=chats.find(c=>c.id===ls['dax.cur'])||chats[0]||null;
let mode='chat',search=true,busy=false,ctl=null;
const strip=(k,v)=>k==='shot'||k==='img'?undefined:v;
let syncT=null;const save=()=>{try{ls['dax.chats']=JSON.stringify(chats.slice(0,40),strip);if(cur)ls['dax.cur']=cur.id}catch{}clearTimeout(syncT);syncT=setTimeout(()=>{fetch('/api/sync',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(chats.slice(0,40),strip)}).catch(()=>{})},1500)};
function toast(t){const e=$('#toast');e.textContent=t;e.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>e.hidden=true,3500)}
// ---------- api ----------
async function api(method,url,body,signal){
  const r=await fetch(url,{method,headers:{'content-type':'application/json'},body:body?JSON.stringify(body):undefined,signal});
  return r;
}
function lock(msg){return new Promise(res=>{
  sheet('Enter passcode',`<p class="hint">${esc(msg||'DAX is private. Enter the passcode you were given.')}</p><input class="fld" id="pc" type="password" autocomplete="off" placeholder="Passcode"><div class="btns"><button class="btn primary" id="pcok" style="flex:1">Unlock</button></div>`,{lock:true});
  const go=()=>{const v=$('#pc').value.trim();if(!v)return;ls.pvpass=v;closeSheet(true);res()};$('#pcok').onclick=go;$('#pc').onkeydown=e=>{if(e.key==='Enter')go()};setTimeout(()=>$('#pc')&&$('#pc').focus(),150)})}
// ---------- sheet ----------
let sheetLock=false;
function sheet(title,html,o={}){sheetLock=!!o.lock;$('#sht').textContent=title;$('#shb').innerHTML=html;$('#sheet').hidden=false;$('#shx').style.visibility=o.lock?'hidden':'visible'}
function closeSheet(force){if(sheetLock&&!force)return;$('#sheet').hidden=true;sheetLock=false;clearInterval(ghTimer)}
$('#shx').onclick=()=>closeSheet();$('.shbg').onclick=()=>closeSheet();
// ---------- markdown ----------
function inline(s){return esc(s).replace(/【(\d+)】/g,'<sup class="cite">$1</sup>').replace(/`([^`\n]+)`/g,'<code>$1</code>').replace(/\*\*([^*\n]+)\*\*/g,'<b>$1</b>').replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?]|$)/g,'$1<i>$2</i>').replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,'<a href="$2" target="_blank" rel="noopener">$1</a>').replace(/(^|\s)(https?:\/\/[^\s<]+)/g,'$1<a href="$2" target="_blank" rel="noopener">$2</a>')}
function md(t){const out=[];const parts=String(t).split(/```/);
  parts.forEach((p,k)=>{if(k%2){const lg=(p.match(/^(\w*)\n/)||[,''])[1];out.push('<div class="codec"><div class="ch"><span>'+esc(lg||'code')+'</span><button data-cc type="button">'+ic('copy')+'Copy</button></div><pre><code>'+esc(p.replace(/^\w*\n/,''))+'</code></pre></div>');return}
   let list=null,tb=[];const flush=()=>{if(list){out.push('</'+list+'>');list=null}if(tb.length){const rows=tb.filter(r=>!/^\s*\|?[\s:|-]+\|?\s*$/.test(r)).map(r=>r.trim().replace(/^\||\|$/g,'').split('|').map(c=>c.trim()));if(rows.length){out.push('<div class="tw"><table><thead><tr>'+rows[0].map(c=>'<th>'+inline(c)+'</th>').join('')+'</tr></thead><tbody>'+rows.slice(1).map(r=>'<tr>'+r.map(c=>'<td>'+inline(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>')}tb=[]}};
   p.split('\n').forEach(l=>{let m;
    if(/^\s*\|.*\|\s*$/.test(l)){tb.push(l);return}else if(tb.length)flush();
    if(m=l.match(/^\s*[-*•]\s+(.*)/)){if(list!=='ul'){flush();out.push('<ul>');list='ul'}out.push('<li>'+inline(m[1])+'</li>')}
    else if(m=l.match(/^\s*\d+[.)]\s+(.*)/)){if(list!=='ol'){flush();out.push('<ol>');list='ol'}out.push('<li>'+inline(m[1])+'</li>')}
    else if(m=l.match(/^#{1,4}\s+(.*)/)){flush();out.push('<h4>'+inline(m[1])+'</h4>')}
    else if(!l.trim()){flush()}
    else{flush();out.push('<p>'+inline(l)+'</p>')}});flush()});
  return out.join('')}
// ---------- render ----------
const msgsEl=$('#msgs'),chatEl=$('#chat');
function host(u){try{return new URL(u).hostname.replace(/^www\./,'')}catch{return u||''}}
function srcsHtml(m){return m.sources&&m.sources.length&&m.content?'<div class="srcs">'+m.sources.map((r,i)=>`<a class="src" href="${esc(r.u)}" target="_blank" rel="noopener"><b>${i+1}. ${esc((r.t||'').slice(0,90))}</b><span>${esc(r.s||host(r.u))}</span></a>`).join('')+'</div>':''}
function actHtml(a){if(!a)return'';const done=a.done;return `<div class="act" data-id="${esc(a.id)}"><div class="h">${ic('github')} Confirm GitHub action</div><div>${esc(a.summary)}</div>${a.preview?`<pre>${esc(a.preview)}</pre>`:''}${done?'':`<div class="btns"><button class="btn primary ok" style="flex:1">${ic('check')} Confirm</button><button class="btn no">Cancel</button></div>`}${a.result?`<div class="res${a.err?' err':''}">${a.resultHtml||esc(a.result)}</div>`:''}</div>`}
function stepIcon(s){return s.state==='run'?'<div class="spin"></div>':s.state==='ok'?ic('check'):s.state==='fail'?ic('x'):ic('cursor')}
function runHtml(m){const r=m.run;const st=r.status;
  const pill=st==='run'?'<span class="pill going">Running</span>':st==='ok'?'<span class="pill ok">Done</span>':'<span class="pill fail">Failed</span>';
  const thinking=st==='run'&&!r.steps.some(s=>s.state==='run');
  return `<div class="run"><div class="rh">${ic('globe')}<div class="t">${esc(m.task)}</div>${pill}</div>
  <div class="frame"><div class="fbar"><i class="dot"></i><span>${esc(r.url||'about:blank')}</span></div>${r.shot?`<img alt="Live browser view" src="data:image/jpeg;base64,${r.shot}">`:`<div class="ph">${st==='run'?'Starting browser…':'No screenshot'}</div>`}</div>
  <div class="tl">${r.steps.map(s=>`<div class="st ${s.state}"><div class="ic">${stepIcon(s)}</div><div class="sx"><b>${esc(s.title)}</b>${s.sub?`<small>${esc(s.sub)}</small>`:''}</div></div>`).join('')}${thinking?`<div class="st run"><div class="ic"><div class="spin"></div></div><div class="sx"><b>${r.steps.length?'Thinking about next step':'Starting up'}</b><div class="shim"></div></div></div>`:''}${st==='fail'&&r.error?`<div class="res err">${esc(r.error)}</div>`:''}</div></div>`}
function msgHtml(m){
  if(m.role==='user')return `<div class="bub">${esc(m.content)}</div>`;
  let h='<div class="av">D</div><div class="body">';
  if(m.run)h+=runHtml(m);
  if(m.content)h+=md(m.content);else if(!m.run&&!m.action)h+='<span class="dots"><i></i><i></i><i></i></span>';
  h+=actHtml(m.action)+srcsHtml(m);
  if(m.content&&!m.streaming)h+='<div class="macts"><button data-copy type="button" aria-label="Copy">'+ic('copy')+'</button>'+(cur&&cur.m[cur.m.length-1]===m?'<button data-retry type="button" aria-label="Regenerate">'+ic('retry')+'</button>':'')+'</div>';
  return h+'</div>'}
const els=new Map();
function paint(m,scroll=true){const em=msgsEl.querySelector('.empty');if(em)em.remove();const stick=chatEl.scrollHeight-chatEl.scrollTop-chatEl.clientHeight<160;let e=els.get(m.id);
  if(!e){e=document.createElement('div');e.dataset.id=m.id;els.set(m.id,e);msgsEl.appendChild(e)}
  e.className='m '+(m.role==='user'?'user':'bot')+(m.streaming?' streaming':'');e.innerHTML=msgHtml(m);if(scroll&&stick)chatEl.scrollTop=chatEl.scrollHeight}
const SUG={chat:[['Explain how UPI works in simple Hinglish','Hinglish explainer'],['Write an Instagram caption for a sunset reel','Caption ideas'],['Latest news about ISRO','Live web search'],['Fix my English: "me is going market"','Grammar fix']],
 agent:[['Open news.ycombinator.com and tell me the top 3 stories','Browse a site'],['Search Wikipedia for the Eiffel Tower and tell me its height','Look something up'],['Open example.com and describe the page','Quick test']]};
function renderAll(){msgsEl.innerHTML='';els.clear();
  if(!cur||!cur.m.length){const s=SUG.chat;msgsEl.innerHTML=`<div class="empty"><div class="logo">D</div><h1>Hi Hilal, kya poochna hai?</h1><p>Ask anything. DAX searches the web, browses sites and sets reminders by itself when needed.</p><div class="cards">${s.map(x=>`<button class="card" data-q="${esc(x[0])}"><b>${esc(x[1])}</b><br><span style="color:var(--mut)">${esc(x[0])}</span></button>`).join('')}</div></div>`;}
  else cur.m.forEach(m=>paint(m,false));
  chatEl.scrollTop=(cur&&cur.m.length)?chatEl.scrollHeight:0;renderHist();modeUI()}
function renderHist(){$('#hist').innerHTML=chats.map(c=>`<div class="h1${c===cur?' on':''}" data-id="${c.id}"><span>${esc(c.title)}</span><button data-del="${c.id}" aria-label="Delete">${ic('trash')}</button></div>`).join('')||'<div class="hint" style="padding:8px">No chats yet</div>'}
function modeUI(){$('#in').placeholder='Message DAX';const s=$('#send');s.classList.toggle('stop',busy);s.setAttribute('aria-label',busy?'Stop':'Send');s.innerHTML=ic(busy?'stop':'send')}
function newChat(){cur={id:uid(),title:'New chat',m:[]};chats.unshift(cur);save();renderAll()}
function copyTxt(t){try{navigator.clipboard.writeText(t)}catch{const x=document.createElement('textarea');x.value=t;document.body.appendChild(x);x.select();try{document.execCommand('copy')}catch{}x.remove()}}
// ---------- events ----------
msgsEl.addEventListener('click',e=>{const cc=e.target.closest('[data-cc]');if(cc){copyTxt(cc.closest('.codec').querySelector('code').innerText);toast('Copied');return}
  const cp=e.target.closest('[data-copy]');if(cp){const m=cur.m.find(x=>x.id===cp.closest('.m').dataset.id);if(m){copyTxt(m.content);toast('Copied')}return}
  const rt=e.target.closest('[data-retry]');if(rt&&!busy){const bm=cur.m.pop();const um=cur.m.pop();if(um&&um.role==='user'){els.delete(bm.id);els.delete(um.id);renderAll();submit(um.content)}return}
  const c=e.target.closest('.card');if(c){submit(c.dataset.q);return}
  const b=e.target.closest('.act button');if(b)actionBtn(b)});
$('#hist').onclick=e=>{const d=e.target.closest('[data-del]');if(d){chats=chats.filter(c=>c.id!==d.dataset.del);if(cur&&cur.id===d.dataset.del)cur=chats[0]||null;save();renderAll();e.stopPropagation();return}
  const h=e.target.closest('.h1');if(h){cur=chats.find(c=>c.id===h.dataset.id);save();renderAll();drawer(false)}};
function drawer(o){$('#drawer').classList.toggle('open',o);$('#scrim').classList.toggle('show',o)}
$('#menu').onclick=()=>drawer(true);$('#scrim').onclick=()=>drawer(false);
$('#new').onclick=()=>{newChat();drawer(false)};$('#newtop').onclick=()=>newChat();

$('#send').onclick=()=>{if(busy){if(ctl)ctl.abort();return}const t=$('#in').value;$('#in').value='';$('#in').style.height='auto';submit(t)};
$('#in').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!/Android|iPhone/i.test(navigator.userAgent)){e.preventDefault();$('#send').click()}});
$('#in').addEventListener('input',e=>{e.target.style.height='auto';e.target.style.height=Math.min(e.target.scrollHeight,130)+'px'});
$('#d-tasks').onclick=()=>{drawer(false);tasksSheet()};$('#d-gh').onclick=()=>{drawer(false);ghSheet()};
$('#bell').onclick=bellSheet;
fetch('/api/models').then(r=>r.ok?r.json():[]).then(ms=>{if(!ms.length)return;$('#model').innerHTML=ms.map(m=>`<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('');if(ls['dax.model']&&ms.some(m=>m.id===ls['dax.model']))$('#model').value=ls['dax.model']}).catch(()=>{});
$('#model').onchange=()=>ls['dax.model']=$('#model').value;
// ---------- submit ----------
const BROWSE_UNUSED=/(\b(browser|browse|browsing|open|visit|kholo|khol|kholna|dikhao|dekho|dekh)\b[^.?]*\b(site|website|web ?page|portal|page)\b)|(\b(site|website|portal)\b[^.?]*\b(browser|browse|open|kholo|khol|kro|karo|kar|dekho|dekh|visit)\b)|(^\s*(open|visit|go to|jao)\s+\S+\.(com|in|org|net|io|gov|edu)\b)|(\bbrowser (me|mein|par|pe)\b)/i;
async function submit(text){text=(text||'').trim();if(busy||!text)return;if(!cur)newChat();const ag=false;busy=true;modeUI();
  if(!cur.m.length){cur.title=text.slice(0,40);renderAll()}
  const um={id:uid(),role:'user',content:text};cur.m.push(um);paint(um);
  const bm=ag?{id:uid(),role:'assistant',content:'',task:text,run:{status:'run',steps:[],shot:'',url:'',error:''}}:{id:uid(),role:'assistant',content:''};
  cur.m.push(bm);paint(bm);renderHist();
  try{ag?await runAgent(bm,text):await runChat(bm)}catch(e){if(!bm.content&&!bm.run)bm.content='Network error: '+e.message;if(bm.run&&bm.run.status==='run'){bm.run.status='fail';bm.run.error=e.name==='AbortError'?'Stopped':e.message}}
  busy=false;modeUI();paint(bm);save()}
async function runChat(bm){
  const history=cur.m.filter(x=>x!==bm).map(x=>({role:x.role,content:x.content||''})).filter(x=>x.content);
  bm.streaming=true;paint(bm);ctl=new AbortController();let r;try{r=await api('POST','/api/chat',{model:$('#model').value,messages:history.slice(-20)},ctl.signal)}catch(e){bm.streaming=false;bm.content=e.name==='AbortError'?'Stopped.':'Network error: '+e.message;return}
  if(!r.ok){let j={};try{j=await r.json()}catch{}bm.content='Sorry: '+(j.error||'request failed ('+r.status+')');return}
  const rd=r.body.getReader(),dec=new TextDecoder();let buf='';
  try{for(;;){const {done,value}=await rd.read();if(done)break;buf+=dec.decode(value,{stream:true});let i;
   while((i=buf.indexOf('\n'))>=0){const line=buf.slice(0,i).trim();buf=buf.slice(i+1);if(!line.startsWith('data:')||line.includes('[DONE]'))continue;
    try{const j=JSON.parse(line.slice(5));if(j.route==='agent'){bm.toAgent=j.task;continue}if(j.fallback){toast('Selected model busy, answered by '+j.fallback);continue}if(j.action){bm.action=j.action;paint(bm);continue}if(j.searched){bm.sources=j.sources;paint(bm);continue}const d=j.choices&&j.choices[0]&&j.choices[0].delta&&j.choices[0].delta.content;if(d){bm.content+=d;paint(bm)}}catch{}}}
  }catch(e){if(e.name==='AbortError')bm.content=(bm.content?bm.content+'\n\n':'')+'(stopped)'}
  bm.streaming=false;
  if(bm.toAgent){bm.task=bm.toAgent;bm.run={status:'run',steps:[],shot:'',url:'',error:''};paint(bm);await runAgent(bm,bm.task);return}
  if(!bm.content&&!bm.action)bm.content='(no reply, try another model)'}
function stepTitle(a,d){if(a==='goto')return 'Open '+host(d);if(a==='click')return 'Click link #'+d;if(a==='back')return 'Go back';if(a==='search')return 'Search: '+d;if(a==='done')return 'Write the answer';return a}
async function runAgent(bm,text){const R=bm.run;
  ctl=new AbortController();const r=await api('POST','/api/agent',{task:text},ctl.signal);
  if(!r.ok){let j={};try{j=await r.json()}catch{}R.status='fail';R.error=j.error||'agent unavailable ('+r.status+')';paint(bm);return}
  const rd=r.body.getReader(),dec=new TextDecoder();let buf='';
  for(;;){const {done,value}=await rd.read();if(done)break;buf+=dec.decode(value,{stream:true});let i;
   while((i=buf.indexOf('\n\n'))>=0){const line=buf.slice(0,i);buf=buf.slice(i+2);if(!line.startsWith('data: '))continue;let m;try{m=JSON.parse(line.slice(6))}catch{continue}
    if(m.type==='step'){R.steps.forEach(s=>{if(s.state==='run')s.state='ok'});R.steps.push({n:m.n,state:'run',title:stepTitle(m.action,m.detail),sub:m.thought||''})}
    else if(m.type==='page'){const s=R.steps[R.steps.length-1];if(s){s.state='ok';s.sub=m.title||s.sub}if(!/^search:/.test(m.url))R.url=m.url;if(m.shot)R.shot=m.shot}
    else if(m.type==='stepfail'){const s=R.steps[R.steps.length-1];if(s)s.state='fail';if(m.text&&s)s.sub=m.text}
    else if(m.type==='done'){R.steps.forEach(s=>{if(s.state!=='fail')s.state='ok'});if(m.shot)R.shot=m.shot;R.status='ok';bm.content=m.answer||'(no answer)'}
    else if(m.type==='error'){R.status='fail';R.error=m.error;const s=R.steps[R.steps.length-1];if(s&&s.state==='run')s.state='fail'}
    paint(bm)}}
  if(R.status==='run'){R.status='fail';R.error='Connection ended early';paint(bm)}}
async function runAgentSafe(bm,t){try{await runAgent(bm,t)}catch(e){if(bm.run){bm.run.status='fail';bm.run.error=e.name==='AbortError'?'Stopped':e.message}}}
// ---------- github confirm ----------
async function actionBtn(b){const box=b.closest('.act'),id=box.dataset.id;const m=cur.m.find(x=>x.action&&x.action.id===id);if(!m)return;
  box.querySelectorAll('button').forEach(x=>x.disabled=true);
  if(b.classList.contains('no')){await api('POST','/api/gh/cancel',{id});m.action.result='Cancelled.';m.action.done=true}
  else{const j=await (await api('POST','/api/gh/confirm',{id})).json();m.action.done=true;if(j.error){m.action.err=1;m.action.result=j.error}else{m.action.result=j.text;m.action.resultHtml=esc(j.text)+': <a href="'+esc(j.url)+'" target="_blank" rel="noopener">'+esc(j.url)+'</a>'}}
  paint(m);save()}
// ---------- tasks ----------
const EV={0:'Once',60:'Hourly',360:'Every 6 hours',1440:'Daily'};
const when=t=>t?new Date(t).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'-';
async function tasksSheet(){sheet('Scheduled tasks','<p class="hint">Loading…</p>');
  const j=await (await api('GET','/api/sched/list')).json();
  let ev=1440;
  const html=(j.tasks.length?j.tasks.map(t=>`<div class="row"><div class="grow"><b>${esc(t.task)}</b><small>${EV[t.every]||'Custom'} · ${t.next?'next '+when(t.next):'finished'} · ${t.runs||0} runs</small></div><button class="ib" data-d="${t.id}" aria-label="Delete">${ic('trash')}</button></div>`).join(''):'<p class="hint">No tasks yet. A task runs the browser agent on a schedule and sends the result to your bell.</p>')+
  `<div class="lbl">New task</div><textarea class="fld" id="tkt" rows="2" maxlength="300" placeholder="e.g. Open news.ycombinator.com and list the top 3 stories"></textarea>
  <div class="lbl">Repeat</div><div class="sgrp" id="tke">${Object.entries(EV).map(([k,v])=>`<button data-v="${k}" class="${k==1440?'on':''}">${v}</button>`).join('')}</div>
  <div class="lbl">First run in</div><div class="sgrp" id="tkd">${[1,5,30,60].map(v=>`<button data-v="${v}" class="${v==5?'on':''}">${v<60?v+' min':'1 hour'}</button>`).join('')}</div>
  <div class="btns"><button class="btn primary" id="tka" style="flex:1">${ic('plus')} Add task</button></div><div class="res err" id="tkerr"></div><p class="hint">Tasks run only while the DAX server is running. Max 3 tasks.</p>`;
  $('#shb').innerHTML=html;
  $('#shb').onclick=async e=>{const d=e.target.closest('[data-d]');if(d){await api('POST','/api/sched/del',{id:d.dataset.d});tasksSheet();return}
   const g=e.target.closest('.sgrp button');if(g){g.parentNode.querySelectorAll('button').forEach(x=>x.classList.remove('on'));g.classList.add('on');return}
   if(e.target.closest('#tka')){const v=id=>+document.querySelector('#'+id+' .on').dataset.v;const r=await api('POST','/api/sched/add',{task:$('#tkt').value,every:v('tke'),delay:v('tkd')});const jj=await r.json();if(!r.ok)$('#tkerr').textContent=jj.error;else{toast('Task added');tasksSheet()}}}}
// ---------- server-side history ----------
if(!chats.length)fetch('/api/sync').then(r=>r.ok?r.json():[]).then(j=>{if(Array.isArray(j)&&j.length&&!chats.length){chats=j;chats.forEach(c=>{c.id=c.id||uid();c.m.forEach(m=>{m.id=m.id||uid();m.streaming=false})});cur=chats[0];renderAll()}}).catch(()=>{});
// ---------- bell ----------
let notifs=[];const seen=new Set(JSON.parse(ls['dax.seen']||'[]'));
async function poll(){try{const r=await fetch('/api/notifs');if(!r.ok)return;const j=await r.json();notifs=j.notifs;const b=$('#badge');b.hidden=!j.unread;b.textContent=j.unread;
  for(const n of notifs)if(!n.read&&!seen.has(n.id)){seen.add(n.id);toast('DAX: '+n.title);if('Notification' in window&&Notification.permission==='granted')try{new Notification('DAX: '+n.title,{body:String(n.text).slice(0,140)})}catch{}}
  ls['dax.seen']=JSON.stringify([...seen].slice(-100))}catch{}}
async function bellSheet(){if('Notification' in window&&Notification.permission==='default')try{Notification.requestPermission()}catch{}
  await poll();sheet('Notifications',notifs.length?notifs.map(n=>`<div class="row${n.read?'':' unread'}"><div class="grow"><b>${esc(n.title)}</b><small>${when(n.at)}</small><div style="margin-top:6px;overflow-wrap:anywhere">${esc(n.text)}</div></div></div>`).join(''):'<p class="hint">Nothing yet. Scheduled task results show up here.</p>');
  if(notifs.some(n=>!n.read)){await api('POST','/api/notifs/read');setTimeout(poll,400)}}
setInterval(poll,30000);setTimeout(poll,1500);
// ---------- github ----------
let ghTimer=null;
async function ghSheet(){clearInterval(ghTimer);sheet('GitHub','<p class="hint">Loading…</p>');
  const s=await (await api('GET','/api/gh/status')).json();const B=$('#shb');
  if(!s.configured&&!s.connected){B.innerHTML=`<div class="row">${ic('github')}<div class="grow"><b>Connect GitHub with a token</b><small>One-tap login is coming soon. For now paste a personal access token.</small></div></div>${tokForm()}`;tokWire();return}
  if(s.connected){B.innerHTML=`<div class="row">${ic('github')}<div class="grow"><b>${esc(s.login)}</b><small>Connected to your own GitHub account</small><span class="badge2${s.canWrite?' w':''}">${s.canWrite?'Read + write (public repos)':'Read-only'}</span></div></div>
   <p class="hint">${s.canWrite?'Every change still needs your Confirm tap in the chat. Commits go to a new branch with a pull request, never straight to main.':'Ask things like "show my latest repos" or "owner/repo open issues". Writing is off.'}</p>
   <div class="btns">${(s.canWrite||!s.configured)?'':'<button class="btn" id="ghw">Enable write access</button>'}<button class="btn danger" id="ghd">Disconnect</button></div>`;
   $('#ghd').onclick=async()=>{await api('POST','/api/gh/disconnect');ghSheet()};if($('#ghw'))$('#ghw').onclick=()=>{if(s.web)location.href='/api/gh/oauth/start?write=1';else flow(true)};return}
  B.innerHTML=`<div class="row">${ic('github')}<div class="grow"><b>Connect your GitHub</b><small>Your own account only. Nobody else can use your link.</small></div></div><p class="hint">Starts with read-only access to your public profile and public repos.</p><div class="btns"><button class="btn primary" id="ghc" style="flex:1">Connect GitHub</button></div>${tokForm()}`;
  $('#ghc').onclick=()=>{if(s.web)location.href='/api/gh/oauth/start';else flow(false)};tokWire()}
function tokForm(){return `<p class="hint">Paste a token from github.com/settings/tokens (read access is enough; add public_repo only if you want DAX to propose changes). It is stored encrypted, only for your session.</p><input id="ghtok" type="password" autocomplete="off" placeholder="ghp_… or github_pat_…" style="width:100%;height:42px;border-radius:12px;border:1px solid var(--line);padding:0 12px;background:var(--s1);color:var(--tx);font-size:14px;margin:6px 0"><div class="btns"><button class="btn primary" id="ghtb" style="flex:1">Connect with token</button></div><p class="hint" id="ghterr" style="color:var(--bad)"></p>`}
function tokWire(){const b=$('#ghtb');if(!b)return;b.onclick=async()=>{b.disabled=true;const r=await api('POST','/api/gh/token',{token:$('#ghtok').value});const j=await r.json();b.disabled=false;if(j.error){$('#ghterr').textContent=j.error;return}toast('GitHub connected as '+j.login);ghSheet()}}
async function flow(w){const B=$('#shb');B.innerHTML='<p class="hint">Starting…</p>';const r=await api('POST','/api/gh/start',{write:w});const j=await r.json();if(!r.ok){B.innerHTML=`<div class="res err">${esc(j.error)}</div>`;return}
  B.innerHTML=`<p class="hint">1. Open GitHub and enter this code:</p><div class="codebox">${esc(j.user_code)}</div><div class="btns"><a class="btn primary" style="flex:1" target="_blank" rel="noopener" href="${esc(j.verification_uri)}">${ic('ext')} Open GitHub</a><button class="btn" id="cp">${ic('copy')} Copy</button></div><p class="hint">2. Approve. This screen connects by itself.</p><div style="display:flex;gap:10px;align-items:center"><div class="spin"></div><span class="hint">Waiting for approval…</span></div>`;
  $('#cp').onclick=()=>{try{navigator.clipboard.writeText(j.user_code);toast('Code copied')}catch{}};
  ghTimer=setInterval(async()=>{const p=await (await api('POST','/api/gh/poll')).json();if(p.status==='ok'){clearInterval(ghTimer);toast('GitHub connected');ghSheet()}else if(p.status==='failed'||p.error){clearInterval(ghTimer);B.innerHTML=`<div class="res err">Failed: ${esc(p.error||'')}</div><div class="btns"><button class="btn" id="rt">Try again</button></div>`;$('#rt').onclick=ghSheet}},(j.interval+1)*1000)}
// ---------- viewport fit ----------
const app=$('#app');function fit(){const v=window.visualViewport;if(!v){app.style.height=window.innerHeight+'px';return}app.style.bottom='auto';app.style.height=v.height+'px';app.style.top=v.offsetTop+'px'}
if(window.visualViewport){visualViewport.addEventListener('resize',fit);visualViewport.addEventListener('scroll',fit)}window.addEventListener('resize',fit);fit();
$('#in').addEventListener('focus',()=>setTimeout(()=>{chatEl.scrollTop=chatEl.scrollHeight},300));
renderAll();
})();

(function(){var q=new URLSearchParams(location.search).get('gh');if(q){history.replaceState(null,'','/');setTimeout(function(){toast(q==='ok'?'GitHub connected':'GitHub connect failed');if(q==='ok')ghSheet()},600)}document.addEventListener('visibilitychange',function(){if(!document.hidden&&!$('#sheet').hidden&&$('#sheet').textContent.indexOf('GitHub')>-1)ghSheet()})})();
