// DAX lectures module - pre-made AI lectures (Tuto-style), server side.
// Wire-in (6-server.js): const LEC=require('./lectures'); LEC.init(rc, effSid, KEYS);
// and inside the router: if (LEC.route(req,res,await effSid(req,res))) return;
// Storage: Upstash (existing rc). Assets (mp3/script.json bodies) live as GitHub
// release assets per chapter tag; Upstash stores the manifest + per-user progress.
'use strict';
const J=(res,code,o,x)=>{res.writeHead(code,Object.assign({'content-type':'application/json'},x||{}));res.end(JSON.stringify(o));};
const SSE=(res)=>{res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache',connection:'keep-alive'});};
let rc=null, effSid=null, KEYS=null;
exports.init=(_rc,_effSid,_keys)=>{rc=_rc;effSid=_effSid;KEYS=_keys||{};};

// Upstash keys:
//   lec:man            -> manifest {subjects:[{id,name,chapters:[{id,name,lectures:[{id,title,durationMs,steps,tier}]}]}]}
//   lec:prog:<uid>     -> {lectureId:{step,xp,updatedAt}}
//   lec:lb:week:<weekId> -> sorted-set style hash {uid:xp} (weekly leaderboard, reset by new weekId)
//   lec:xp:<uid>       -> total xp (string int)

async function progressGet(uid){try{const v=await rc(['GET','lec:prog:'+uid]);return v?JSON.parse(v):{}}catch{return{}}}
async function xpAdd(uid,lectureId,step,xp){
  try{
    const p=await progressGet(uid);
    const cur=p[lectureId]||{step:0,xp:0,done:{}};
    if(cur.done[step]) return cur.xp;           // no double-XP on replay
    cur.done[step]=1; cur.step=Math.max(cur.step,step+1); cur.xp+=xp; cur.updatedAt=Date.now();
    p[lectureId]=cur;
    await rc(['SET','lec:prog:'+uid,JSON.stringify(p)]);
    await rc(['INCRBY','lec:xp:'+uid,xp]);
    const wk=weekId();
    const cur2=await rc(['HGET','lec:lb:week:'+wk,uid]);
    await rc(['HSET','lec:lb:week:'+wk,uid,String((+cur2||0)+xp)]);
    return cur.xp;
  }catch{return 0}
}
function weekId(){const d=new Date();const onejan=new Date(d.getFullYear(),0,1);const wk=Math.ceil((((d-onejan)/864e5)+onejan.getDay()+1)/7);return d.getFullYear()+'w'+wk;}

const GROQ='https://api.groq.com/openai/v1/chat/completions';
async function groqStream(res,messages){
  if(!KEYS.groq){J(res,503,{error:'doubt engine offline (no model key)'});return;}
  SSE(res);
  const r=await fetch(GROQ,{method:'POST',headers:{authorization:'Bearer '+KEYS.groq,'content-type':'application/json'},
    body:JSON.stringify({model:'llama-3.3-70b-versatile',messages,stream:true,max_tokens:600})});
  if(!r.ok||!r.body){res.write('data: '+JSON.stringify({error:'model failed, try again'})+'\n\n');res.end();return;}
  const rd=r.body.getReader();const dec=new TextDecoder();let buf='';
  for(;;){const{done,value}=await rd.read();if(done)break;buf+=dec.decode(value,{stream:true});
    let i;while((i=buf.indexOf('\n\n'))>=0){const line=buf.slice(0,i);buf=buf.slice(i+2);
      if(line.startsWith('data: ')){const d=line.slice(6);if(d==='[DONE]'){res.write('data: [DONE]\n\n');res.end();return;}
        try{const j=JSON.parse(d);const t=j.choices&&j.choices[0]&&j.choices[0].delta&&j.choices[0].delta.content;
          if(t)res.write('data: '+JSON.stringify({t})+'\n\n');}catch{}}}}
  res.write('data: [DONE]\n\n');res.end();
}

function bodyOf(req){return new Promise(ok=>{let b='';req.on('data',c=>b+=c);req.on('end',()=>{try{ok(JSON.parse(b||'{}'))}catch{ok({})}});});}

exports.route=async(req,res,uid)=>{
  const u=req.url.split('?')[0];
  if(!u.startsWith('/api/lectures')) return false;
  if(!uid||!/^au_/.test(uid)){J(res,401,{error:'login required'});return true;}

  if(req.method==='GET'&&u==='/api/lectures/list'){
    let v=null;try{v=await rc(['GET','lec:man'])}catch{}
    if(v){try{J(res,200,JSON.parse(v));return true}catch{}}
    // no manifest in Upstash yet: serve the one shipped with the app (public/lecture/manifest.json)
    try{J(res,200,JSON.parse(require('fs').readFileSync(require('path').join(__dirname,'public','lecture','manifest.json'),'utf8')));}
    catch{J(res,200,{subjects:[]});} return true;
  }
  if(req.method==='GET'&&u==='/api/lectures/progress'){
    const p=await progressGet(uid);
    let xp=0;try{xp=+(await rc(['GET','lec:xp:'+uid]))||0}catch{}
    J(res,200,{lectures:p,xp}); return true;
  }
  if(req.method==='POST'&&u==='/api/lectures/progress'){
    const b=await bodyOf(req);
    const total=await xpAdd(uid,String(b.lectureId||''),+b.step||0,+b.xp||0);
    J(res,200,{ok:true,lectureXp:total}); return true;
  }
  if(req.method==='GET'&&u==='/api/lectures/leaderboard'){
    let all={};try{all=await rc(['HGETALL','lec:lb:week:'+weekId()])||{}}catch{}
    const rows=[];for(let i=0;i<(all.length||0);i+=2)rows.push({uid:all[i],xp:+all[i+1]});
    rows.sort((a,b)=>b.xp-a.xp);
    J(res,200,{week:weekId(),top:rows.slice(0,20)}); return true;
  }
  // Doubt engine: live LLM, lecture-context aware, streaming. Roman Hinglish in -> same script out.
  if(req.method==='POST'&&u==='/api/lectures/doubt'){
    const b=await bodyOf(req);
    const sys='You are a friendly Class 11 physics tutor inside a DAX lecture. '+
      'The student is watching a pre-made lecture and paused to ask a doubt. '+
      'Lecture: '+(b.lectureTitle||'unknown')+', slide: '+(b.slideLabel||'?')+'. '+
      'Transcript so far: '+(String(b.transcript||'').slice(0,3000))+'. '+
      'RULES: reply in the SAME script the student used (roman Hinglish in -> roman Hinglish out, never Devanagari unless they used it). '+
      'Keep it under 120 words, bhai-style friendly, one concrete example, end by offering to resume the lecture. JKBOSE Class 11 level.';
    await groqStream(res,[{role:'system',content:sys},{role:'user',content:String(b.question||'').slice(0,1000)}]);
    return true;
  }
  // takeInput grading: accept-list fast path happens client-side; this is the LLM fallback.
  if(req.method==='POST'&&u==='/api/lectures/judge'){
    const b=await bodyOf(req);
    if(!KEYS.groq){J(res,200,{ok:false,verdict:'unknown'});return true;}
    const rub=JSON.stringify(b.rubric||{}).slice(0,1500);
    try{
      const r=await fetch(GROQ,{method:'POST',headers:{authorization:'Bearer '+KEYS.groq,'content-type':'application/json'},
        body:JSON.stringify({model:'llama-3.1-8b-instant',max_tokens:80,response_format:{type:'json_object'},
          messages:[{role:'system',content:'Grade a student answer against this rubric: '+rub+'. Reply JSON {"correct":true|false,"feedback":"one short line, student language (Hinglish ok)"}'},
                    {role:'user',content:String(b.answer||'').slice(0,500)}]})});
      const j=await r.json();
      const out=JSON.parse(j.choices[0].message.content);
      J(res,200,{ok:true,correct:!!out.correct,feedback:String(out.feedback||'')});
    }catch{J(res,200,{ok:false,verdict:'unknown'});}
    return true;
  }
  J(res,404,{error:'unknown lectures endpoint'}); return true;
};
