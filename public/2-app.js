(()=>{
const $=s=>document.querySelector(s),ls=localStorage;
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const LOGO={"gsheets":["M11.318 12.545H7.91v-1.909h3.41v1.91zM14.728 0v6h6l-6-6zm1.363 10.636h-3.41v1.91h3.41v-1.91zm0 3.273h-3.41v1.91h3.41v-1.91zM20.727 6.5v15.864c0 .904-.732 1.636-1.636 1.636H4.909a1.636 1.636 0 0 1-1.636-1.636V1.636C3.273.732 4.005 0 4.909 0h9.318v6.5h6.5zm-3.273 2.773H6.545v7.909h10.91v-7.91zm-6.136 4.636H7.91v1.91h3.41v-1.91z","#34A853"],"gdocs":["M14.727 6.727H14V0H4.91c-.905 0-1.637.732-1.637 1.636v20.728c0 .904.732 1.636 1.636 1.636h14.182c.904 0 1.636-.732 1.636-1.636V6.727h-6zm-.545 10.455H7.09v-1.364h7.09v1.364zm2.727-3.273H7.091v-1.364h9.818v1.364zm0-3.273H7.091V9.273h9.818v1.363zM14.727 6h6l-6-6v6z","#4285F4"],"gcal":["M18.316 5.684H24v12.632h-5.684V5.684zM5.684 24h12.632v-5.684H5.684V24zM18.316 5.684V0H1.895A1.894 1.894 0 0 0 0 1.895v16.421h5.684V5.684h12.632zm-7.207 6.25v-.065c.272-.144.5-.349.687-.617s.279-.595.279-.982c0-.379-.099-.72-.3-1.025a2.05 2.05 0 0 0-.832-.714 2.703 2.703 0 0 0-1.197-.257c-.6 0-1.094.156-1.481.467-.386.311-.65.671-.793 1.078l1.085.452c.086-.249.224-.461.413-.633.189-.172.445-.257.767-.257.33 0 .602.088.816.264a.86.86 0 0 1 .322.703c0 .33-.12.589-.36.778-.24.19-.535.284-.886.284h-.567v1.085h.633c.407 0 .748.109 1.02.327.272.218.407.499.407.843 0 .336-.129.614-.387.832s-.565.327-.924.327c-.351 0-.651-.103-.897-.311-.248-.208-.422-.502-.521-.881l-1.096.452c.178.616.505 1.082.977 1.401.472.319.984.478 1.538.477a2.84 2.84 0 0 0 1.293-.291c.382-.193.684-.458.902-.794.218-.336.327-.72.327-1.149 0-.429-.115-.797-.344-1.105a2.067 2.067 0 0 0-.881-.689zm2.093-1.931l.602.913L15 10.045v5.744h1.187V8.446h-.827l-2.158 1.557zM22.105 0h-3.289v5.184H24V1.895A1.894 1.894 0 0 0 22.105 0zm-3.289 23.5l4.684-4.684h-4.684V23.5zM0 22.105C0 23.152.848 24 1.895 24h3.289v-5.184H0v3.289z","#4285F4"],"gmail":["M24 5.457v13.909c0 .904-.732 1.636-1.636 1.636h-3.819V11.73L12 16.64l-6.545-4.91v9.273H1.636A1.636 1.636 0 0 1 0 19.366V5.457c0-2.023 2.309-3.178 3.927-1.964L5.455 4.64 12 9.548l6.545-4.91 1.528-1.145C21.69 2.28 24 3.434 24 5.457z","#EA4335"],"gdrive":["M12.01 1.485c-2.082 0-3.754.02-3.743.047.01.02 1.708 3.001 3.774 6.62l3.76 6.574h3.76c2.081 0 3.753-.02 3.742-.047-.005-.02-1.708-3.001-3.775-6.62l-3.76-6.574zm-4.76 1.73a789.828 789.861 0 0 0-3.63 6.319L0 15.868l1.89 3.298 1.885 3.297 3.62-6.335 3.618-6.33-1.88-3.287C8.1 4.704 7.255 3.22 7.25 3.214zm2.259 12.653-.203.348c-.114.198-.96 1.672-1.88 3.287a423.93 423.948 0 0 1-1.698 2.97c-.01.026 3.24.042 7.222.042h7.244l1.796-3.157c.992-1.734 1.85-3.23 1.906-3.323l.104-.167h-7.249z","#4285F4"],"cloudflare":["M16.5088 16.8447c.1475-.5068.0908-.9707-.1553-1.3154-.2246-.3164-.6045-.499-1.0615-.5205l-8.6592-.1123a.1559.1559 0 0 1-.1333-.0713c-.0283-.042-.0351-.0986-.021-.1553.0278-.084.1123-.1484.2036-.1562l8.7359-.1123c1.0351-.0489 2.1601-.8868 2.5537-1.9136l.499-1.3013c.0215-.0561.0293-.1128.0147-.168-.5625-2.5463-2.835-4.4453-5.5499-4.4453-2.5039 0-4.6284 1.6177-5.3876 3.8614-.4927-.3658-1.1187-.5625-1.794-.499-1.2026.119-2.1665 1.083-2.2861 2.2856-.0283.31-.0069.6128.0635.894C1.5683 13.171 0 14.7754 0 16.752c0 .1748.0142.3515.0352.5273.0141.083.0844.1475.1689.1475h15.9814c.0909 0 .1758-.0645.2032-.1553l.12-.4268zm2.7568-5.5634c-.0771 0-.1611 0-.2383.0112-.0566 0-.1054.0415-.127.0976l-.3378 1.1744c-.1475.5068-.0918.9707.1543 1.3164.2256.3164.6055.498 1.0625.5195l1.8437.1133c.0557 0 .1055.0263.1329.0703.0283.043.0351.1074.0214.1562-.0283.084-.1132.1485-.204.1553l-1.921.1123c-1.041.0488-2.1582.8867-2.5527 1.914l-.1406.3585c-.0283.0713.0215.1416.0986.1416h6.5977c.0771 0 .1474-.0489.169-.126.1122-.4082.1757-.837.1757-1.2803 0-2.6025-2.125-4.727-4.7344-4.727","#F38020"],"google":["M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z","#4285F4"],"huggingface":["M12.025 1.13c-5.77 0-10.449 4.647-10.449 10.378 0 1.112.178 2.181.503 3.185.064-.222.203-.444.416-.577a.96.96 0 0 1 .524-.15c.293 0 .584.124.84.284.278.173.48.408.71.694.226.282.458.611.684.951v-.014c.017-.324.106-.622.264-.874s.403-.487.762-.543c.3-.047.596.06.787.203s.31.313.4.467c.15.257.212.468.233.542.01.026.653 1.552 1.657 2.54.616.605 1.01 1.223 1.082 1.912.055.537-.096 1.059-.38 1.572.637.121 1.294.187 1.967.187.657 0 1.298-.063 1.921-.178-.287-.517-.44-1.041-.384-1.581.07-.69.465-1.307 1.081-1.913 1.004-.987 1.647-2.513 1.657-2.539.021-.074.083-.285.233-.542.09-.154.208-.323.4-.467a1.08 1.08 0 0 1 .787-.203c.359.056.604.29.762.543s.247.55.265.874v.015c.225-.34.457-.67.683-.952.23-.286.432-.52.71-.694.257-.16.547-.284.84-.285a.97.97 0 0 1 .524.151c.228.143.373.388.43.625l.006.04a10.3 10.3 0 0 0 .534-3.273c0-5.731-4.678-10.378-10.449-10.378M8.327 6.583a1.5 1.5 0 0 1 .713.174 1.487 1.487 0 0 1 .617 2.013c-.183.343-.762-.214-1.102-.094-.38.134-.532.914-.917.71a1.487 1.487 0 0 1 .69-2.803m7.486 0a1.487 1.487 0 0 1 .689 2.803c-.385.204-.536-.576-.916-.71-.34-.12-.92.437-1.103.094a1.487 1.487 0 0 1 .617-2.013 1.5 1.5 0 0 1 .713-.174m-10.68 1.55a.96.96 0 1 1 0 1.921.96.96 0 0 1 0-1.92m13.838 0a.96.96 0 1 1 0 1.92.96.96 0 0 1 0-1.92M8.489 11.458c.588.01 1.965 1.157 3.572 1.164 1.607-.007 2.984-1.155 3.572-1.164.196-.003.305.12.305.454 0 .886-.424 2.328-1.563 3.202-.22-.756-1.396-1.366-1.63-1.32q-.011.001-.02.006l-.044.026-.01.008-.03.024q-.018.017-.035.036l-.032.04a1 1 0 0 0-.058.09l-.014.025q-.049.088-.11.19a1 1 0 0 1-.083.116 1.2 1.2 0 0 1-.173.18q-.035.029-.075.058a1.3 1.3 0 0 1-.251-.243 1 1 0 0 1-.076-.107c-.124-.193-.177-.363-.337-.444-.034-.016-.104-.008-.2.022q-.094.03-.216.087-.06.028-.125.063l-.13.074q-.067.04-.136.086a3 3 0 0 0-.135.096 3 3 0 0 0-.26.219 2 2 0 0 0-.12.121 2 2 0 0 0-.106.128l-.002.002a2 2 0 0 0-.09.132l-.001.001a1.2 1.2 0 0 0-.105.212q-.013.036-.024.073c-1.139-.875-1.563-2.317-1.563-3.203 0-.334.109-.457.305-.454m.836 10.354c.824-1.19.766-2.082-.365-3.194-1.13-1.112-1.789-2.738-1.789-2.738s-.246-.945-.806-.858-.97 1.499.202 2.362c1.173.864-.233 1.45-.685.64-.45-.812-1.683-2.896-2.322-3.295s-1.089-.175-.938.647 2.822 2.813 2.562 3.244-1.176-.506-1.176-.506-2.866-2.567-3.49-1.898.473 1.23 2.037 2.16c1.564.932 1.686 1.178 1.464 1.53s-3.675-2.511-4-1.297c-.323 1.214 3.524 1.567 3.287 2.405-.238.839-2.71-1.587-3.216-.642-.506.946 3.49 2.056 3.522 2.064 1.29.33 4.568 1.028 5.713-.624m5.349 0c-.824-1.19-.766-2.082.365-3.194 1.13-1.112 1.789-2.738 1.789-2.738s.246-.945.806-.858.97 1.499-.202 2.362c-1.173.864.233 1.45.685.64.451-.812 1.683-2.896 2.322-3.295s1.089-.175.938.647-2.822 2.813-2.562 3.244 1.176-.506 1.176-.506 2.866-2.567 3.49-1.898-.473 1.23-2.037 2.16c-1.564.932-1.686 1.178-1.464 1.53s3.675-2.511 4-1.297c.323 1.214-3.524 1.567-3.287 2.405.238.839 2.71-1.587 3.216-.642.506.946-3.49 2.056-3.522 2.064-1.29.33-4.568 1.028-5.713-.624","#FFD21E"],"github": ["M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12", "#181717"], "notion": ["M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z", "#000000"], "dropbox": ["M6 1.807L0 5.629l6 3.822 6.001-3.822L6 1.807zM18 1.807l-6 3.822 6 3.822 6-3.822-6-3.822zM0 13.274l6 3.822 6.001-3.822L6 9.452l-6 3.822zM18 9.452l-6 3.822 6 3.822 6-3.822-6-3.822zM6 18.371l6.001 3.822 6-3.822-6-3.822L6 18.371z", "#0061FF"], "canva": ["M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zM6.962 7.68c.754 0 1.337.549 1.405 1.2.069.583-.171 1.097-.822 1.406-.343.171-.48.172-.549.069-.034-.069 0-.137.069-.206.617-.514.617-.926.548-1.508-.034-.378-.308-.618-.583-.618-1.2 0-2.914 2.674-2.674 4.629.103.754.549 1.646 1.509 1.646.308 0 .65-.103.96-.24.5-.264.799-.47 1.097-.8-.073-.885.704-2.046 1.851-2.046.515 0 .926.205.96.583.068.514-.377.582-.514.582s-.378-.034-.378-.17c-.034-.138.309-.07.275-.378-.035-.206-.24-.274-.446-.274-.72 0-1.131.994-1.029 1.611.035.275.172.549.447.549.205 0 .514-.31.617-.755.068-.308.343-.514.583-.514.102 0 .17.034.205.171v.138c-.034.137-.137.548-.102.651 0 .069.034.171.17.171.092 0 .436-.18.777-.459.117-.59.253-1.298.253-1.357.034-.24.137-.48.617-.48.103 0 .171.034.205.171v.138l-.136.617c.445-.583 1.097-.994 1.508-.994.172 0 .309.102.309.274 0 .103 0 .274-.069.446-.137.377-.309.96-.412 1.474 0 .137.035.274.207.274.171 0 .685-.206 1.096-.754l.007-.004c-.002-.068-.007-.134-.007-.202 0-.411.035-.754.104-.994.068-.274.411-.514.617-.514.103 0 .205.069.205.171 0 .035 0 .103-.034.137-.137.446-.24.857-.24 1.269 0 .24.034.582.102.788 0 .034.035.069.07.069.068 0 .548-.445.89-1.028-.308-.206-.48-.549-.48-.96 0-.72.446-1.097.858-1.097.343 0 .617.24.617.72 0 .308-.103.65-.274.96h.102a.77.77 0 0 0 .584-.24.293.293 0 0 1 .134-.117c.335-.425.83-.74 1.41-.74.48 0 .924.205.959.582.068.515-.378.618-.515.618l-.002-.002c-.138 0-.377-.035-.377-.172 0-.137.309-.068.274-.376-.034-.206-.24-.275-.446-.275-.686 0-1.13.891-1.028 1.611.034.275.171.583.445.583.206 0 .515-.308.652-.754.068-.274.343-.514.583-.514.103 0 .17.034.205.171 0 .069 0 .206-.137.652-.17.308-.171.48-.137.617.034.274.171.48.309.583.034.034.068.102.068.102 0 .069-.034.138-.137.138-.034 0-.068 0-.103-.035-.514-.205-.72-.548-.789-.891-.205.24-.445.377-.72.377-.445 0-.89-.411-.96-.926a1.609 1.609 0 0 1 .075-.649c-.203.13-.422.203-.623.203h-.17c-.447.652-.927 1.098-1.27 1.303a.896.896 0 0 1-.377.104c-.068 0-.171-.035-.205-.104-.095-.152-.156-.392-.193-.667-.481.527-1.145.805-1.453.805-.343 0-.548-.206-.582-.55v-.376c.102-.754.377-1.2.377-1.337a.074.074 0 0 0-.069-.07c-.24 0-1.028.824-1.166 1.373l-.103.445c-.068.309-.377.515-.582.515-.103 0-.172-.035-.206-.172v-.137l.046-.233c-.435.31-.87.508-1.075.508-.308 0-.48-.172-.514-.412-.206.274-.445.412-.754.412-.352 0-.696-.24-.862-.593-.244.275-.523.553-.852.764-.48.309-1.028.549-1.68.549-.582 0-1.097-.309-1.371-.583-.412-.377-.651-.96-.686-1.509-.205-1.68.823-3.84 2.4-4.8.378-.205.755-.343 1.132-.343zm9.77 3.291c-.104 0-.172.172-.172.343 0 .274.137.583.309.755a1.74 1.74 0 0 0 .102-.583c0-.343-.137-.515-.24-.515z", "#00C4CC"], "trello": ["M21.147 0H2.853A2.86 2.86 0 000 2.853v18.294A2.86 2.86 0 002.853 24h18.294A2.86 2.86 0 0024 21.147V2.853A2.86 2.86 0 0021.147 0zM10.34 17.287a.953.953 0 01-.953.953h-4a.954.954 0 01-.954-.953V5.38a.953.953 0 01.954-.953h4a.954.954 0 01.953.953zm9.233-5.467a.944.944 0 01-.953.947h-4a.947.947 0 01-.953-.947V5.38a.953.953 0 01.953-.953h4a.954.954 0 01.953.953z", "#0052CC"]};const logo=(k,z)=>`<svg viewBox="0 0 24 24" width="${z||28}" height="${z||28}" style="flex:none" aria-label="${k}"><path fill="${LOGO[k][1]}" d="${LOGO[k][0]}"/></svg>`;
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
  let h='<img class="av lg" src="logo.png" alt="DAX"><div class="body">';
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
function renderAll(){msgsEl.innerHTML='';els.clear();const _sg=document.getElementById('sugg');if(_sg)_sg.remove();document.body.classList.toggle('home',!cur||!cur.m.length);
  if(!cur||!cur.m.length){const s=SUG.chat;msgsEl.innerHTML=`<div class="empty"><h1>${greet()}</h1></div>`;}
  else cur.m.forEach(m=>paint(m,false));
  if(!cur||!cur.m.length){const g=document.createElement('div');g.id='sugg';g.className='cards';g.innerHTML=SUG.chat.slice(0,3).map(x=>`<button class="card" data-q="${esc(x[0])}"><svg class="i"><use href="#i-spark"/></svg><span>${esc(x[1])}</span></button>`).join('');g.onclick=e=>{const c=e.target.closest('.card');if(c)submit(c.dataset.q)};document.querySelector('footer').appendChild(g)}
  chatEl.scrollTop=(cur&&cur.m.length)?chatEl.scrollHeight:0;renderHist();modeUI()}
function renderHist(){$('#hist').innerHTML=chats.map(c=>`<div class="h1${c===cur?' on':''}" data-id="${c.id}"><span>${esc(c.title)}</span><button data-menu="${c.id}" aria-label="Chat options" class="dots3">&#8943;</button></div>`).join('')||'<div class="hint" style="padding:8px">No chats yet</div>'}
function modeUI(){$('#in').placeholder='Message DAX';const s=$('#send');s.classList.toggle('stop',busy);s.setAttribute('aria-label',busy?'Stop':'Send');s.innerHTML=ic(busy?'stop':'send')}
function newChat(){cur={id:uid(),title:'New chat',m:[]};chats.unshift(cur);save();renderAll()}
function copyTxt(t){try{navigator.clipboard.writeText(t)}catch{const x=document.createElement('textarea');x.value=t;document.body.appendChild(x);x.select();try{document.execCommand('copy')}catch{}x.remove()}}
// ---------- events ----------
msgsEl.addEventListener('click',e=>{const cc=e.target.closest('[data-cc]');if(cc){copyTxt(cc.closest('.codec').querySelector('code').innerText);toast('Copied');return}
  const cp=e.target.closest('[data-copy]');if(cp){const m=cur.m.find(x=>x.id===cp.closest('.m').dataset.id);if(m){copyTxt(m.content);toast('Copied')}return}
  const rt=e.target.closest('[data-retry]');if(rt&&!busy){const bm=cur.m.pop();const um=cur.m.pop();if(um&&um.role==='user'){els.delete(bm.id);els.delete(um.id);renderAll();submit(um.content)}return}
  const c=e.target.closest('.card');if(c){submit(c.dataset.q);return}
  const b=e.target.closest('.act button');if(b)actionBtn(b)});
$('#hist').onclick=e=>{const mn=e.target.closest('[data-menu]');if(mn){e.stopPropagation();chatMenu(mn);return}const d=e.target.closest('[data-del]');if(d){chats=chats.filter(c=>c.id!==d.dataset.del);if(cur&&cur.id===d.dataset.del)cur=chats[0]||null;save();renderAll();e.stopPropagation();return}
  const h=e.target.closest('.h1');if(h){cur=chats.find(c=>c.id===h.dataset.id);save();renderAll();drawer(false)}};
function drawer(o){$('#drawer').classList.toggle('open',o);$('#scrim').classList.toggle('show',o)}
$('#menu').onclick=()=>drawer(true);$('#scrim').onclick=()=>drawer(false);
$('#new').onclick=()=>{newChat();drawer(false)};$('#newtop').onclick=()=>newChat();

$('#send').onclick=()=>{if(busy){if(ctl)ctl.abort();return}const t=$('#in').value;$('#in').value='';$('#in').style.height='auto';submit(t)};
$('#in').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!/Android|iPhone/i.test(navigator.userAgent)){e.preventDefault();$('#send').click()}});
$('#in').addEventListener('input',e=>{e.target.style.height='auto';e.target.style.height=Math.min(e.target.scrollHeight,130)+'px'});
$('#d-tasks').onclick=()=>{drawer(false);tasksSheet()};$('#d-gh').onclick=()=>{drawer(false);ghSheet()};$('#d-conn').onclick=()=>{drawer(false);connSheet()};$('#d-acc').onclick=()=>{drawer(false);accSheet()};$('#d-mem').onclick=()=>{drawer(false);memSheet()};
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

function greet(){const h=new Date().getHours();const nm=window.__uname?(', '+window.__uname):'';return h<5?'Late night'+nm+'? Ready when you are.':h<12?'Good morning'+nm+'. What are we working on?':h<17?'Good afternoon'+nm+'. Ready to dive in?':'Good evening'+nm+'. What is on your mind?'}
function popClose(){document.querySelectorAll('.pop').forEach(p=>p.remove())}
document.addEventListener('click',e=>{if(!e.target.closest('.pop'))popClose()},true);
function popAt(btn,rows,up){popClose();const p=document.createElement('div');p.className='pop';p.innerHTML=rows.map((r,i)=>r==='-'?'<hr>':`<button data-i="${i}" class="${r.red?'red':''}">${r.ic?`<svg class="i"><use href="#i-${r.ic}"/></svg>`:''}<span>${r.t}</span>${r.k?`<em>${r.k}</em>`:''}</button>`).join('');document.body.appendChild(p);
  const b=btn.getBoundingClientRect(),w=p.offsetWidth,h=p.offsetHeight;p.style.left=Math.max(8,Math.min(innerWidth-w-8,b.left))+'px';p.style.top=(up?Math.max(8,b.top-h-8):Math.min(innerHeight-h-8,b.bottom+6))+'px';
  p.onclick=e=>{const x=e.target.closest('button');if(!x)return;const r=rows[+x.dataset.i];popClose();r.f&&r.f()}}
function chatMenu(btn){const id=btn.dataset.menu;const c=chats.find(x=>x.id===id);if(!c)return;
  popAt(btn,[{t:'Rename',ic:'chat',k:'R',f:()=>{const t=prompt('Rename chat',c.title);if(t&&t.trim()){c.title=t.trim().slice(0,80);save();renderHist()}}},
  {t:'Copy chat',ic:'copy',f:()=>{navigator.clipboard&&navigator.clipboard.writeText(c.m.map(m=>(m.role==='user'?'You: ':'DAX: ')+m.content).join('\n\n'));toast('Chat copied')}},'-',
  {t:'Delete',ic:'trash',red:1,f:()=>{if(!confirm('Delete this chat? Pakka?'))return;chats=chats.filter(x=>x.id!==id);if(cur&&cur.id===id)cur=chats[0]||null;save();renderAll()}}])}
function searchModal(){sheet('Search chats','<input id="qs" class="fld" placeholder="Search chats..." autocomplete="off"><div id="qr" style="margin-top:10px"></div>');const draw=q=>{q=q.toLowerCase();const r=chats.filter(c=>!q||c.title.toLowerCase().includes(q)||c.m.some(m=>String(m.content).toLowerCase().includes(q))).slice(0,30);document.getElementById('qr').innerHTML=r.length?r.map(c=>`<div class="row qrow" data-qid="${c.id}"><svg class="i"><use href="#i-chat"/></svg><span>${esc(c.title)}</span></div>`).join(''):'<p class="hint">No chats found</p>'};draw('');const qs=document.getElementById('qs');qs.oninput=()=>draw(qs.value);qs.focus();document.getElementById('qr').onclick=e=>{const r=e.target.closest('[data-qid]');if(!r)return;cur=chats.find(c=>c.id===r.dataset.qid);save();renderAll();document.getElementById('shx').click();drawer(false)}}
$('#dsearch').onclick=searchModal;
$('#dhide').onclick=()=>{if(innerWidth>=900)document.body.classList.toggle('rail');else drawer(false)};
$('#plus').onclick=e=>popAt(e.currentTarget,[{t:'Connections',ic:'spark',f:()=>connSheet()},{t:'GitHub',ic:'github',f:()=>ghSheet()},{t:'Scheduled tasks',ic:'clock',f:()=>tasksSheet()},{t:'Memory',ic:'chat',f:()=>memSheet()},{t:'Search chats',ic:'search',f:searchModal}],true);
fetch('/api/auth/me').then(r=>r.json()).then(j=>{if(j&&j.user){window.__uname=j.user.name;document.getElementById('pname').textContent=j.user.name;document.getElementById('pplan').textContent='Free';document.getElementById('avt').textContent=j.user.name.slice(0,2).toUpperCase();if(!cur||!cur.m.length)renderAll()}}).catch(()=>{});
async function memSheet(){sheet('Memory','<p>Loading...</p>');let f=[];try{const r=await fetch('/api/mem');const j=await r.json();f=j.facts||[]}catch{}const E=document.getElementById('shb');E.innerHTML=(f.length?'<ul style="padding-left:18px;line-height:1.7">'+f.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'<p>Abhi kuch saved nahi hai. Chat me apne baare me batao, DAX yaad rakhega.</p>')+'<p style="opacity:.7;font-size:13px">Saved on the server, so it stays after app restart and on every device.</p><button class="dbtn" id="memclr" style="margin-top:12px">Clear memory</button>';const b=document.getElementById('memclr');if(b)b.onclick=async()=>{await fetch('/api/mem',{method:'POST',body:JSON.stringify({clear:true})});memSheet();toast('Memory cleared')}}
async function accSheet(mode){const jp=async(u,b)=>{const r=await fetch(u,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b||{})});let j={};try{j=await r.json()}catch{}return{ok:r.ok,j}};
sheet('Account','<p>Loading...</p>');let me=null;try{me=(await (await fetch('/api/auth/me')).json()).user}catch{}
const E=document.getElementById('shb');const inp='width:100%;padding:12px;margin:6px 0;border-radius:10px;border:1px solid #8884;background:transparent;color:inherit;font-size:16px;box-sizing:border-box';
if(me){E.innerHTML='<p>Logged in as <b>'+esc(me.name)+'</b></p><p style="opacity:.7;font-size:13px">Your memory and chat history are saved to this account on the server, on every device.</p><button class="dbtn" id="agl" style="margin-top:12px">Link GitHub + import old memory</button> <button class="dbtn" id="alo" style="margin-top:12px">Log out</button><p id="am" style="opacity:.8"></p>';document.getElementById('alo').onclick=async()=>{await jp('/api/auth/logout');location.reload()};document.getElementById('agl').onclick=async()=>{const r=await jp('/api/auth/gh-link');am.textContent=r.ok?('GitHub '+r.j.linked+' linked. Imported '+r.j.copied+' items (backup kept).'):(r.j.error||'Failed')};return}
if(mode==='rec'){E.innerHTML='<p>Recovery code se naya password set karo.</p><input id="au" placeholder="Username" autocapitalize="none" style="'+inp+'"><input id="ac" placeholder="Recovery code" autocapitalize="none" style="'+inp+'"><input id="ap" type="password" placeholder="New password (8+)" style="'+inp+'"><button class="dbtn" id="ago">Reset password</button><p id="am" style="color:#e66"></p><button class="dbtn" id="aback">Back</button>';document.getElementById('aback').onclick=()=>accSheet();document.getElementById('ago').onclick=async()=>{const r=await jp('/api/auth/recover',{username:au.value,code:ac.value,newPassword:ap.value});if(r.ok)location.reload();else am.textContent=r.j.error||'Failed'};return}
E.innerHTML='<p>Login karo ya naya account banao. Memory aur chats account me save honge, har device par milenge.</p><input id="au" placeholder="Username" autocapitalize="none" autocomplete="username" style="'+inp+'"><input id="ap" type="password" placeholder="Password (8+)" autocomplete="current-password" style="'+inp+'"><button class="dbtn" id="ali">Log in</button> <button class="dbtn" id="ars">Create account</button><p id="am" style="color:#e66"></p><button class="dbtn" id="agg" style="margin-top:6px">Sign in with Google</button> <button class="dbtn" id="agh" style="margin-top:6px">Sign in with GitHub</button> <button class="dbtn" id="afg" style="margin-top:6px">Forgot password (recovery code)</button>';document.getElementById('agg').onclick=()=>{location.href='/api/auth/google/start'};document.getElementById('agh').onclick=async()=>{const r=await jp('/api/auth/gh-login');if(r.ok)location.reload();else am.textContent=r.j.error||'Failed'};
document.getElementById('afg').onclick=()=>accSheet('rec');
document.getElementById('ali').onclick=async()=>{const r=await jp('/api/auth/login',{username:au.value,password:ap.value});if(r.ok)location.reload();else am.textContent=r.j.error||'Failed'};
document.getElementById('ars').onclick=async()=>{const r=await jp('/api/auth/register',{username:au.value,password:ap.value});if(!r.ok){am.textContent=r.j.error||'Failed';return}E.innerHTML='<p>Account ban gaya: <b>'+esc(r.j.user.name)+'</b></p><p><b>Recovery codes save kar lo</b> (password bhoolne par kaam aayenge, har code ek baar):</p><pre style="user-select:all;background:#8882;padding:10px;border-radius:10px">'+r.j.recoveryCodes.join('\n')+'</pre><button class="dbtn" id="adone">Maine save kar liye</button>';document.getElementById('adone').onclick=()=>location.reload()}}
async function runChat(bm){
  const history=cur.m.filter(x=>x!==bm).map(x=>({role:x.role,content:x.content||''})).filter(x=>x.content);
  bm.streaming=true;paint(bm);ctl=new AbortController();let r;try{r=await api('POST','/api/chat',{model:$('#model').value,chatId:cur.id,messages:history.slice(-40)},ctl.signal)}catch(e){bm.streaming=false;bm.content=e.name==='AbortError'?'Stopped.':'Network error: '+e.message;return}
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
fetch('/api/sync').then(r=>r.ok?r.json():[]).then(j=>{const cnt=a=>a.reduce((n,c)=>n+((c.m||[]).length),0);if(Array.isArray(j)&&j.length&&(!chats.length||cnt(j)>cnt(chats))){chats=j;chats.forEach(c=>{c.id=c.id||uid();c.m.forEach(m=>{m.id=m.id||uid();m.streaming=false})});cur=chats[0];renderAll()}}).catch(()=>{});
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
  if(!s.configured&&!s.connected){B.innerHTML=`<div class="row">${logo('github')}<div class="grow"><b>GitHub is not set up on this server yet</b><small>The server owner needs to add the GitHub app first.</small></div></div>`;return}
  if(s.connected){B.innerHTML=`<div class="row">${logo('github')}<div class="grow"><b>${esc(s.login)}</b><small>Connected to your own GitHub account</small><span class="badge2${s.canWrite?' w':''}">${s.canWrite?'Read + write (public repos)':'Read-only'}</span></div></div>
   <p class="hint">${s.canWrite?'Every change still needs your Confirm tap in the chat. Commits go to a new branch with a pull request, never straight to main.':'Ask things like "show my latest repos" or "owner/repo open issues". Writing is off.'}</p>
   <div class="btns">${(s.canWrite||!s.configured)?'':'<button class="btn" id="ghw">Enable write access</button>'}<button class="btn danger" id="ghd">Disconnect</button></div>`;
   $('#ghd').onclick=async()=>{await api('POST','/api/gh/disconnect');ghSheet()};if($('#ghw'))$('#ghw').onclick=()=>{if(s.web)connectExt('githubw','/api/gh/oauth/start?write=1');else flow(true)};return}
  B.innerHTML=`<div class="row">${logo('github')}<div class="grow"><b>Connect your GitHub</b><small>Your own account only. Nobody else can use your link.</small></div></div><p class="hint">Starts with read-only access to your public profile and public repos.</p><div class="btns"><button class="btn primary" id="ghc" style="flex:1">Connect GitHub</button></div>`;
  $('#ghc').onclick=()=>{if(s.web)connectExt('github','/api/gh/oauth/start');else flow(false)}}
async function flow(w){const B=$('#shb');B.innerHTML='<p class="hint">Starting…</p>';const r=await api('POST','/api/gh/start',{write:w});const j=await r.json();if(!r.ok){B.innerHTML=`<div class="res err">${esc(j.error)}</div>`;return}
  B.innerHTML=`<p class="hint">1. Open GitHub and enter this code:</p><div class="codebox">${esc(j.user_code)}</div><div class="btns"><a class="btn primary" style="flex:1" target="_blank" rel="noopener" href="${esc(j.verification_uri)}">${ic('ext')} Open GitHub</a><button class="btn" id="cp">${ic('copy')} Copy</button></div><p class="hint">2. Approve. This screen connects by itself.</p><div style="display:flex;gap:10px;align-items:center"><div class="spin"></div><span class="hint">Waiting for approval…</span></div>`;
  const cpy=()=>{try{navigator.clipboard.writeText(j.user_code).then(()=>toast('Code copied'),old)}catch{old()}};const old=()=>{try{const t=document.createElement('textarea');t.value=j.user_code;t.style.position='fixed';t.style.opacity='0';document.body.appendChild(t);t.select();document.execCommand('copy');t.remove();toast('Code copied')}catch{}};cpy();$('#cp').onclick=cpy;
  ghTimer=setInterval(async()=>{const p=await (await api('POST','/api/gh/poll')).json();if(p.status==='ok'){clearInterval(ghTimer);toast('GitHub connected');ghSheet()}else if(p.status==='failed'||p.error){clearInterval(ghTimer);B.innerHTML=`<div class="res err">Failed: ${esc(p.error||'')}</div><div class="btns"><button class="btn" id="rt">Try again</button></div>`;$('#rt').onclick=ghSheet}},(j.interval+1)*1000)}
// ---------- viewport fit ----------
const app=$('#app');function fit(){const v=window.visualViewport;if(!v){app.style.height=window.innerHeight+'px';return}app.style.bottom='auto';app.style.height=v.height+'px';app.style.top=v.offsetTop+'px'}
if(window.visualViewport){visualViewport.addEventListener('resize',fit);visualViewport.addEventListener('scroll',fit)}window.addEventListener('resize',fit);fit();
$('#in').addEventListener('focus',()=>setTimeout(()=>{chatEl.scrollTop=chatEl.scrollHeight},300));
renderAll();

(function(){var q=new URLSearchParams(location.search).get('gh');if(q){history.replaceState(null,'','/');setTimeout(function(){toast(q==='ok'?'GitHub connected':'GitHub connect failed');if(q==='ok')ghSheet()},600)}document.addEventListener('visibilitychange',function(){if(!document.hidden&&!$('#sheet').hidden&&$('#sheet').textContent.indexOf('GitHub')>-1)ghSheet()})
})();
const CINFO={
github:{n:'GitHub',d:'Read and create things in your repos',site:'https://github.com',p:"Bring your GitHub into DAX chat. Ask in plain Hinglish about your repositories, issues and pull requests, or tell DAX to create something. Every change is shown to you as a Confirm card first and nothing happens until you tap Confirm. DAX never deletes anything and never pushes straight to your main branch.",can:["Read repos, issues, pull requests and commits", "Create a new repo (public or private)", "Create a branch, an issue or a comment", "Commit a file through a new branch and pull request"]},
notion:{n:'Notion',d:'Read pages and add new notes',site:'https://www.notion.so',p:"Bring your Notion into DAX chat. DAX can look through the pages you shared with it and add new notes for you from a simple message. It only adds new pages and never edits or deletes your existing ones.",can:["Search and read pages and databases you shared", "Create a new page with a title and text", "Summarise your recent pages"]},
trello:{n:'Trello',d:'Read boards, add and move cards',site:'https://trello.com',p:"Bring your Trello boards into DAX chat. Ask what is pending, or tell DAX to add or move a card. DAX only creates and moves cards, and never deletes them.",can:["Read your boards, lists and cards", "Create a card in any list", "Move a card to another list", "Include Trello in your daily summary"]},
dropbox:{n:'Dropbox',d:'Read and save files in the DAX folder',site:'https://www.dropbox.com',p:"Bring Dropbox into DAX chat. DAX works inside its own DAX folder in your Dropbox, so the rest of your files stay untouched. It saves new files and never deletes or overwrites.",can:["List and read files in the DAX folder", "Save a new text file from a message", "Confirm the saved file name back in chat"]},
canva:{n:'Canva',d:'See your designs and create new ones',site:'https://www.canva.com',p:"Bring your Canva design workflow into DAX chat. Ask DAX to start a new design or to find one you already made, and it gives you the link to open and edit in Canva. DAX creates designs only and never deletes them.",can:["See your recent designs", "Create a new doc, whiteboard or presentation", "Give you the edit link right in chat"]},
huggingface:{n:'Hugging Face',d:'Read your models, datasets and spaces',site:'https://huggingface.co',p:"Bring your Hugging Face account into DAX chat. DAX can list and look up your models, datasets and spaces. This connection is read-only, so DAX cannot change or delete anything there.",can:["List your models, datasets and spaces", "Show details and recent updates", "Read-only: no edits, uploads or deletes"]},
cloudflare:{n:'Cloudflare',d:'Read your account, domains and DNS',site:'https://dash.cloudflare.com',p:"Bring your Cloudflare account into DAX chat. Ask about your account, domains and DNS settings and DAX reads the answer live. This connection is read-only, so DAX cannot change any settings.",can:["Read account info", "List your domains (zones) and their status", "Read DNS settings", "Read-only: no changes to your settings"]},
weather:{n:'Weather',d:'Live weather for any city, always on',site:'https://open-meteo.com',p:"Live weather inside DAX chat. Ask about any city in your own words and DAX fetches the current conditions and forecast. No login is needed, it is always on.",can:["Current weather for any city", "Short forecast for the coming days", "No account, always on"]}};
const CORDER=['github','notion','trello','dropbox','canva','huggingface','cloudflare','weather'];
const BRAND={github:'#181717',notion:'#000000',trello:'#0052CC',dropbox:'#0061FF',canva:'url(#cvg)',huggingface:'#FFD21E',cloudflare:'#F38020',weather:'#F59E0B'};
const tile=(k,z)=>{const p=Math.round((z||44)*.58);return `<span class="tile" style="width:${z||44}px;height:${z||44}px"><svg viewBox="0 0 24 24" width="${p}" height="${p}" aria-label="${k}">${k==='canva'?'<defs><linearGradient id="cvg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#00C4CC"/><stop offset="1" stop-color="#7D2AE8"/></linearGradient></defs>':''}<path fill="${BRAND[k]}" d="${k==='weather'?'M12 7a5 5 0 100 10 5 5 0 000-10zM11 1h2v3h-2zM11 20h2v3h-2zM1 11h3v2H1zM20 11h3v2h-3zM4.2 5.6l1.4-1.4 2.1 2.1-1.4 1.4zM16.3 17.7l1.4-1.4 2.1 2.1-1.4 1.4zM17.7 4.2l1.4 1.4-2.1 2.1-1.4-1.4zM5.6 19.8L4.2 18.4l2.1-2.1 1.4 1.4z':LOGO[k][0]}"/></svg></span>`};
async function cstate(){const s0=await (await api('GET','/api/conn/status')).json();let gs={};try{gs=await (await api('GET','/api/gh/status')).json()}catch(e){}const o={weather:{c:true,cfg:true}};Object.keys(s0).forEach(k=>{if(CINFO[k])o[k]={c:!!s0[k].connected,cfg:!!s0[k].configured}});o.github={c:!!gs.connected,cfg:!!gs.configured,label:gs.login,w:!!gs.canWrite,web:!!gs.web};return o}
async function connSheet(q){sheet('Connections',`<div class="pl"><div class="pl-t">Plugins</div><p class="pl-s">Connect plugins to let DAX work across your tools</p><label class="pl-q"><svg class="i"><use href="#i-search"/></svg><input id="plq" placeholder="Search plugins" autocomplete="off"></label><div class="pl-h">Popular</div><div id="pll"><div class="shim" style="height:56px;width:100%"></div><div class="shim" style="height:56px;width:100%"></div><div class="shim" style="height:56px;width:100%"></div></div></div>`);
  const S=await cstate();const paint=f=>{const L=$('#pll');L.innerHTML=CORDER.filter(k=>CINFO[k].n.toLowerCase().includes((f||'').toLowerCase())).map(k=>{const x=S[k]||{};return `<button class="pr" data-k="${k}">${tile(k)}<span class="grow"><b>${CINFO[k].n}</b><small>${x.c?(k==='weather'?'Always on':'Connected'+(x.label?' as '+esc(x.label):'')):(x.cfg?CINFO[k].d:'Not set up yet')}</small></span>${x.c?'<span class="pr-ok"><svg class="i"><use href="#i-check"/></svg></span>':(x.cfg?'<span class="pr-add"><svg class="i"><use href="#i-plus"/></svg></span>':'<span class="pr-add dim"><svg class="i"><use href="#i-lock"/></svg></span>')}</button>`}).join('')||'<p class="hint">Kuch nahi mila</p>';L.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>connDetail(b.dataset.k))};paint('');$('#plq').oninput=e=>paint(e.target.value)}
async function connDetail(k){const I=CINFO[k];sheet('',`<div class="cd"><div class="cd-ic"><span class="shim" style="width:64px;height:64px;border-radius:18px;margin:0"></span><i class="dots"></i><span class="shim" style="width:64px;height:64px;border-radius:18px;margin:0"></span></div><div class="shim" style="height:22px;width:50%;margin:16px auto 10px"></div><div class="shim" style="height:14px;width:90%;margin:8px auto"></div><div class="shim" style="height:14px;width:80%;margin:8px auto"></div><div class="shim" style="height:46px;width:100%;margin:22px 0 10px;border-radius:999px"></div></div>`);
  let S;try{S=await cstate()}catch(e){S={}}const x=S[k]||{};const on=!!x.c;
  const pri=k==='weather'?'':(on?(k==='github'&&!x.w?'<button class="btn primary big" id="cdp">Enable write access</button>':'<button class="btn big" id="cdp" style="color:var(--bad)">Disconnect</button>'):(x.cfg?'<button class="btn primary big" id="cdp">Continue with DAX</button>':'<button class="btn big" disabled>Not set up yet</button>'));
  $('#shb').innerHTML=`<div class="cd"><div class="cd-ic">${tile(k,64)}<i class="dots"><b></b><b></b><b></b></i><img class="tile lgt" src="logo.png" alt="DAX" width="64" height="64"></div><h2>${I.n}</h2>${on&&k!=='weather'?`<div class="cd-on"><svg class="i"><use href="#i-check"/></svg> Connected${x.label?' as '+esc(x.label):''}${k==='github'?(x.w?' · read + write':' · read only'):''}</div>`:''}<p class="cd-d">${esc(I.p)}</p><div class="cd-w">What ${I.n} can do:</div><ul class="cd-l">${I.can.map(t=>`<li>${esc(t)}</li>`).join('')}</ul><div class="cd-b">${pri}<button class="btn big" id="cds">Continue to ${I.n} <svg class="i"><use href="#i-ext"/></svg></button></div><button class="cd-back" id="cdx">Back to plugins</button></div>`;
  $('#cdx').onclick=()=>connSheet();$('#cds').onclick=()=>{if(window.Native&&typeof window.Native.openExternal==='function')window.Native.openExternal(I.site);else window.open(I.site,'_blank','noopener')};
  if($('#cdp'))$('#cdp').onclick=async()=>{const t=$('#cdp').textContent;if(on&&t==='Disconnect'){await api('POST',k==='github'?'/api/gh/disconnect':'/api/conn/disconnect',k==='github'?undefined:{service:k});connSheet();return}
    if(k==='github')connectExt(on?'githubw':'github',on?'/api/gh/oauth/start?write=1':'/api/gh/oauth/start');else connectExt(k)}}
(function(){var q=new URLSearchParams(location.search).get('conn');if(q){history.replaceState(null,'','/');setTimeout(function(){toast(q==='ok'?'Connected':q==='unavailable'?'Not set up yet':'Connect failed');connSheet()},700)}})();


/* ===== DAX UI v2 part 2: icons, message actions, profile popover, settings page ===== */
(function(){
const defs=document.querySelector('svg defs');
const add=(id,p)=>{if(!document.getElementById('i-'+id))defs.insertAdjacentHTML('beforeend','<symbol id="i-'+id+'" viewBox="0 0 24 24">'+p+'</symbol>')};
add('up','<path d="M7 11v9H4v-9zM7 11l4-8a2 2 0 012 2v4h6a2 2 0 012 2l-1.5 7A2 2 0 0117.5 20H7"/>');
add('down','<path d="M7 13V4H4v9zM7 13l4 8a2 2 0 002-2v-4h6a2 2 0 002-2l-1.5-7A2 2 0 0017.5 4H7"/>');
add('share','<path d="M12 15V3M8 7l4-4 4 4M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7"/>');
add('vol','<path d="M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 010 6M19.5 6.5a8 8 0 010 11"/>');
add('edit','<path d="M4 20h4L19 9a2.8 2.8 0 00-4-4L4 16zM14 6l4 4"/>');
add('gear','<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>');
add('user','<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0116 0"/>');
add('out','<path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/>');
add('pin','<path d="M12 17v5M8 3h8l-1 7 3 4H6l3-4z"/>');
add('arch','<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11a1 1 0 001 1h12a1 1 0 001-1V8M10 12h4"/>');
add('db','<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>');
add('brush','<circle cx="12" cy="12" r="9"/><path d="M12 3v18M12 3a9 9 0 010 18"/>');
add('brain','<path d="M9 4a3 3 0 00-3 3 3 3 0 00-2 5 3 3 0 002 5 3 3 0 006 0V4a3 3 0 00-3 0zM15 4a3 3 0 013 3 3 3 0 012 5 3 3 0 01-2 5 3 3 0 01-3 3"/>');
add('shield','<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>');
add('chev','<path d="M9 6l6 6-6 6"/>');
const css=document.createElement('style');css.textContent=`
body.dark{--bg:#212121;--s1:#2a2a2a;--s2:#303030;--s3:#3a3a3a;--line:#363636;--tx:#ececec;--mut:#a3a3a3;--hov:rgba(255,255,255,.08);--ub:#2f3b52;--ut:#e8f0ff}
body.dark #drawer{background:#171717}body.dark .m.bot .body{color:var(--tx)}
body.dark #sheet .sh,body.dark .pop,body.dark .composer,body.dark #setpage{background:var(--s1);color:var(--tx)}
.macts{display:flex;gap:2px;margin-top:6px}.macts button{width:32px;height:32px;border-radius:8px;display:grid;place-items:center;color:var(--mut);background:none;border:0}.macts button:hover{background:var(--hov);color:var(--tx)}.macts button.on{color:var(--ac)}
.m.user{position:relative}.uacts{display:flex;justify-content:flex-end;gap:2px;opacity:0;transition:opacity .15s}.m.user:hover .uacts,.m.user:focus-within .uacts{opacity:1}@media(hover:none){.uacts{opacity:1}}
.uacts button{width:30px;height:30px;border-radius:8px;display:grid;place-items:center;color:var(--mut);background:none;border:0}.uacts button:hover{background:var(--hov)}
.pop .hd{padding:8px 12px 6px;font-size:13px;color:var(--mut);max-width:240px;overflow:hidden;text-overflow:ellipsis}
#setpage{position:fixed;inset:0;z-index:60;background:var(--bg);display:flex}
#setpage[hidden]{display:none}
#setnav{width:260px;flex:none;border-right:1px solid var(--line);padding:14px 10px;display:flex;flex-direction:column;gap:1px;overflow:auto}
#setnav .sx{width:36px;height:36px;border-radius:8px;display:grid;place-items:center;margin-bottom:8px;background:none;border:0;color:var(--tx)}#setnav .sx:hover{background:var(--hov)}
#setnav button.sn{display:flex;gap:10px;align-items:center;height:38px;padding:0 10px;border-radius:8px;border:0;background:none;font-size:14px;color:var(--tx);text-align:left}
#setnav button.sn:hover,#setnav button.sn.on{background:var(--hov)}
#setmain{flex:1;overflow:auto;padding:28px 32px 60px}
#setmain .in{max-width:680px;margin:0 auto}
#setmain h2{font-size:20px;font-weight:600;margin:0 0 14px;padding-bottom:14px;border-bottom:1px solid var(--line)}
.srow{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 0;border-bottom:1px solid var(--line);font-size:14px}
.srow small{display:block;color:var(--mut);font-size:13px;margin-top:2px}
.sel{height:34px;border-radius:999px;border:1px solid var(--line);background:var(--bg);color:var(--tx);padding:0 12px;font-size:14px}
.sbtn{height:34px;border-radius:999px;border:1px solid var(--line);background:none;color:var(--tx);padding:0 14px;font-size:14px;cursor:pointer}.sbtn:hover{background:var(--hov)}.sbtn.red{color:#d93a2f;border-color:#f0c4c0}.sbtn.pri{background:var(--tx);color:var(--bg);border-color:var(--tx)}
.tg{width:44px;height:26px;border-radius:999px;background:var(--s3);border:0;position:relative;flex:none;cursor:pointer}.tg::after{content:"";position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#fff;transition:left .15s}.tg.on{background:var(--ac)}.tg.on::after{left:21px}
.acr{display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--line);font-size:14px}.acr span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
@media(max-width:699px){#setpage{flex-direction:column}#setnav{width:auto;border-right:0;border-bottom:1px solid var(--line);flex-direction:row;overflow-x:auto;padding:8px;align-items:center;gap:4px}#setnav .sx{margin:0}#setnav button.sn{white-space:nowrap;flex:none}#setmain{padding:18px 16px 60px}}
`;document.head.appendChild(css);

const S=()=>{try{return JSON.parse(localStorage['dax.set']||'{}')}catch{return{}}};
const sv=o=>{localStorage['dax.set']=JSON.stringify(Object.assign(S(),o))};
function applySet(){const s=S();const t=s.theme||'light';const dark=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.body.classList.toggle('dark',dark);document.documentElement.style.fontSize=({s:'14px',m:'16px',l:'18px'})[s.size||'m']}
applySet();

msgHtml=function(m){
  if(m.role==='user')return `<div class="bub">${esc(m.content)}</div><div class="uacts"><button data-copyu type="button" aria-label="Copy">${ic('copy')}</button><button data-editu type="button" aria-label="Edit message">${ic('edit')}</button></div>`;
  let h='<img class="av lg" src="logo.png" alt="DAX"><div class="body">';
  if(m.run)h+=runHtml(m);
  if(m.content)h+=md(m.content);else if(!m.run&&!m.action)h+='<span class="dots"><i></i><i></i><i></i></span>';
  h+=actHtml(m.action)+srcsHtml(m);
  if(m.content&&!m.streaming)h+='<div class="macts"><button data-copy type="button" aria-label="Copy">'+ic('copy')+'</button><button data-fb="up" class="'+(m.fb==='up'?'on':'')+'" type="button" aria-label="Good response">'+ic('up')+'</button><button data-fb="down" class="'+(m.fb==='down'?'on':'')+'" type="button" aria-label="Bad response">'+ic('down')+'</button><button data-share type="button" aria-label="Share">'+ic('share')+'</button><button data-say type="button" aria-label="Read aloud">'+ic('vol')+'</button>'+(cur&&cur.m[cur.m.length-1]===m?'<button data-retry type="button" aria-label="Regenerate">'+ic('retry')+'</button>':'')+'</div>';
  return h+'</div>'};
document.addEventListener('click',e=>{
  const g=e.target.closest('.m');if(!g)return;
  const m=cur&&cur.m.find(x=>x.id===g.dataset.id);if(!m)return;
  const fb=e.target.closest('[data-fb]');if(fb){m.fb=m.fb===fb.dataset.fb?null:fb.dataset.fb;save();paint(m,false);toast(m.fb?'Thanks for the feedback':'Feedback removed');return}
  if(e.target.closest('[data-share]')){const t=m.content;if(navigator.share)navigator.share({text:t}).catch(()=>{});else{copyTxt(t);toast('Copied to share')}return}
  if(e.target.closest('[data-say]')){if(!('speechSynthesis' in window)){toast('Read aloud not supported here');return}if(speechSynthesis.speaking){speechSynthesis.cancel();return}speechSynthesis.speak(new SpeechSynthesisUtterance(m.content.replace(/[*#`]/g,'')));return}
  if(e.target.closest('[data-copyu]')){copyTxt(m.content);toast('Copied');return}
  if(e.target.closest('[data-editu]')){const i=$('#in');i.value=m.content;i.focus();i.dispatchEvent(new Event('input'));toast('Edit and send again');return}
},false);

renderHist=function(){const L=chats.filter(c=>!c.arch).sort((a,b)=>(b.pin?1:0)-(a.pin?1:0));$('#hist').innerHTML=L.map(c=>`<div class="h1${c===cur?' on':''}" data-id="${c.id}"><span>${c.pin?'📌 ':''}${esc(c.title)}</span><button data-menu="${c.id}" aria-label="Chat options" class="dots3">&#8943;</button></div>`).join('')||'<div class="hint" style="padding:8px 10px">No chats yet. Start one below.</div>'};
chatMenu=function(btn){const id=btn.dataset.menu;const c=chats.find(x=>x.id===id);if(!c)return;
  popAt(btn,[{t:c.pin?'Unpin chat':'Pin chat',ic:'pin',f:()=>{c.pin=!c.pin;save();renderHist()}},
  {t:'Rename',ic:'edit',k:'R',f:()=>{const t=prompt('Rename chat',c.title);if(t&&t.trim()){c.title=t.trim().slice(0,80);save();renderHist()}}},
  {t:'Share (copy text)',ic:'share',f:()=>{copyTxt(c.m.map(m=>(m.role==='user'?'You: ':'DAX: ')+m.content).join('\n\n'));toast('Chat copied')}},
  {t:'Archive',ic:'arch',f:()=>{c.arch=true;if(cur&&cur.id===id){cur=chats.find(x=>!x.arch)||null;if(!cur)newChat()}save();renderAll();toast('Archived')}},'-',
  {t:'Delete',ic:'trash',red:1,f:()=>{if(!confirm('Delete this chat? Pakka?'))return;chats=chats.filter(x=>x.id!==id);if(cur&&cur.id===id)cur=chats[0]||null;save();renderAll()}}])};

/* model dropdown as popover */
const md_=$('#model');md_.addEventListener('mousedown',e=>{e.preventDefault();const rows=[...md_.options].map(o=>({t:esc(o.textContent)+(o.value===md_.value?' ✓':''),f:()=>{md_.value=o.value;md_.dispatchEvent(new Event('change'))}}));popAt(md_,rows,true)});
md_.addEventListener('touchstart',e=>{e.preventDefault();md_.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true}))},{passive:false});

/* profile popover */
async function meNow(){try{return (await (await fetch('/api/auth/me')).json()).user}catch{return null}}
$('#d-acc').onclick=async e=>{e.stopPropagation();const me=await meNow();const nm=me?me.name:'Guest';
  popAt($('#d-acc'),[{t:'<b>'+esc(nm)+'</b>',f:()=>{}},'-',{t:'Settings',ic:'gear',f:()=>{drawer(false);openSettings('General')}},{t:'Memory',ic:'brain',f:()=>{drawer(false);memSheet()}},{t:'Connections',ic:'spark',f:()=>{drawer(false);connSheet()}},'-',me?{t:'Log out',ic:'out',f:async()=>{await fetch('/api/auth/logout',{method:'POST'});location.reload()}}:{t:'Log in or sign up',ic:'user',f:()=>{drawer(false);accSheet()}}],true)};

/* settings page */
const sp=document.createElement('div');sp.id='setpage';sp.hidden=true;document.body.appendChild(sp);
const SEC=[['General','gear'],['Appearance','brush'],['Personalization','brain'],['Connections','spark'],['Account','user'],['Data controls','db'],['Archived chats','arch']];
function row(t,sub,ctl){return `<div class="srow"><div>${t}${sub?'<small>'+sub+'</small>':''}</div>${ctl||''}</div>`}
function opts(list,cur_){return list.map(([v,l])=>`<option value="${v}"${v===cur_?' selected':''}>${l}</option>`).join('')}
window.openSettings=async function(sec){sec=sec||'General';history.replaceState(null,'',location.pathname);
  sp.hidden=false;const me=await meNow();const s=S();
  sp.innerHTML=`<div id="setnav"><button class="sx" id="sclose" aria-label="Close settings">${ic('x')}</button>${SEC.map(([n,i])=>`<button class="sn${n===sec?' on':''}" data-s="${n}">${ic(i)}<span>${n}</span></button>`).join('')}</div><div id="setmain"><div class="in"><h2>${sec}</h2><div id="sbody"></div></div></div>`;
  const B=sp.querySelector('#sbody');
  if(sec==='General'){B.innerHTML=row('Default model','Used for new messages','<select class="sel" id="s-mod">'+[...md_.options].map(o=>`<option value="${esc(o.value)}"${o.value===md_.value?' selected':''}>${esc(o.textContent)}</option>`).join('')+'</select>')+row('Greeting name',me?'Shows your username on the home screen':'Log in to use your name','<button class="tg'+(s.gname===false?'':' on')+'" id="s-gn" aria-label="Toggle greeting name"></button>')+row('Notifications','Scheduled task alerts','<button class="sbtn" id="s-bell">Open</button>');
    B.querySelector('#s-mod').onchange=e=>{md_.value=e.target.value;md_.dispatchEvent(new Event('change'))};
    B.querySelector('#s-gn').onclick=e=>{const on=!e.currentTarget.classList.contains('on');e.currentTarget.classList.toggle('on',on);sv({gname:on});if(!on)window.__uname='';renderAll()};
    B.querySelector('#s-bell').onclick=()=>{sp.hidden=true;bellSheet()}}
  if(sec==='Appearance'){B.innerHTML=row('Theme','Light, dark, or follow your device','<select class="sel" id="s-th">'+opts([['light','Light'],['dark','Dark'],['system','System']],s.theme||'light')+'</select>')+row('Text size','','<select class="sel" id="s-sz">'+opts([['s','Small'],['m','Default'],['l','Large']],s.size||'m')+'</select>');
    B.querySelector('#s-th').onchange=e=>{sv({theme:e.target.value});applySet()};B.querySelector('#s-sz').onchange=e=>{sv({size:e.target.value});applySet()}}
  if(sec==='Personalization'){B.innerHTML='<p class="hint">Loading…</p>';let f=[];try{f=(await (await fetch('/api/mem')).json()).facts||[]}catch{}
    B.innerHTML=row('Memory','DAX remembers across chats and devices on your account','<button class="sbtn" id="s-mem">Manage</button>')+(f.length?f.slice(0,30).map(x=>'<div class="acr"><span style="white-space:normal">'+esc(x)+'</span></div>').join(''):'<p class="hint" style="padding:14px 0">Nothing saved yet. Tell DAX about yourself in a chat.</p>');
    B.querySelector('#s-mem').onclick=()=>{sp.hidden=true;memSheet()}}
  if(sec==='Connections'){B.innerHTML=row('Connectors and plugins','GitHub, Google and more','<button class="sbtn" id="s-cn">Open</button>')+row('GitHub','Repos, files and issues','<button class="sbtn" id="s-gh">Open</button>')+row('Scheduled tasks','Recurring jobs DAX runs for you','<button class="sbtn" id="s-tk">Open</button>');
    B.querySelector('#s-cn').onclick=()=>{sp.hidden=true;connSheet()};B.querySelector('#s-gh').onclick=()=>{sp.hidden=true;ghSheet()};B.querySelector('#s-tk').onclick=()=>{sp.hidden=true;tasksSheet()}}
  if(sec==='Account'){B.innerHTML=me?row('Signed in as','Memory and chats sync to this account','<b>'+esc(me.name)+'</b>')+row('Link GitHub','Import old memory into this account','<button class="sbtn" id="s-lk">Open</button>')+row('Log out','','<button class="sbtn red" id="s-lo">Log out</button>'):row('Not signed in','Log in so memory and chats follow you on every device','<button class="sbtn pri" id="s-li">Log in</button>');
    const q=id=>B.querySelector(id);if(me){q('#s-lk').onclick=()=>{sp.hidden=true;accSheet()};q('#s-lo').onclick=async()=>{await fetch('/api/auth/logout',{method:'POST'});location.reload()}}else q('#s-li').onclick=()=>{sp.hidden=true;accSheet()}}
  if(sec==='Data controls'){B.innerHTML=row('Export chats','Download all chats on this device as a file','<button class="sbtn" id="s-ex">Export</button>')+row('Delete all chats','Removes chats on this device. Pakka? is asked first','<button class="sbtn red" id="s-del">Delete all</button>');
    B.querySelector('#s-ex').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(chats,strip,2)],{type:'application/json'}));a.download='dax-chats.json';a.click()};
    B.querySelector('#s-del').onclick=()=>{if(!confirm('Delete ALL chats on this device? Pakka?'))return;chats=[];cur=null;save();newChat();renderHist();toast('All chats deleted')}}
  if(sec==='Archived chats'){const L=chats.filter(c=>c.arch);B.innerHTML=L.length?L.map(c=>`<div class="acr"><span>${esc(c.title)}</span><button class="sbtn" data-un="${c.id}">Restore</button><button class="sbtn red" data-rm="${c.id}">Delete</button></div>`).join(''):'<p class="hint" style="padding:14px 0">No archived chats.</p>';
    B.onclick=e=>{const u=e.target.closest('[data-un]'),r=e.target.closest('[data-rm]');if(u){chats.find(c=>c.id===u.dataset.un).arch=false;save();renderHist();openSettings(sec)}if(r){if(!confirm('Delete this chat? Pakka?'))return;chats=chats.filter(c=>c.id!==r.dataset.rm);save();renderHist();openSettings(sec)}}}
  sp.querySelector('#sclose').onclick=()=>{sp.hidden=true};sp.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>openSettings(b.dataset.s))};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!sp.hidden)sp.hidden=true});
const oldGreet=greet;greet=function(){if(S().gname===false){const h=new Date().getHours();return h<5?'Still up?':h<12?'Good morning. What is on your mind?':h<18?'Good afternoon. What is on your mind?':'Good evening. What is on your mind?'}return oldGreet()};
$('#plus').onclick=e=>popAt(e.currentTarget,[{t:'Connections',ic:'spark',f:()=>connSheet()},{t:'GitHub',ic:'github',f:()=>ghSheet()},{t:'Scheduled tasks',ic:'clock',f:()=>tasksSheet()},{t:'Memory',ic:'brain',f:()=>memSheet()},{t:'Search chats',ic:'search',f:searchModal},'-',{t:'Settings',ic:'gear',f:()=>openSettings('General')}],true);
renderHist();renderAll();
})();

/* ===== DAX auth card ===== */
(function(){
const GG='<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
const GH='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg>';
const css=document.createElement('style');css.textContent=`
#authpage{position:fixed;inset:0;z-index:70;background:var(--bg);display:flex;align-items:center;justify-content:center;padding:20px;overflow:auto}
#authpage[hidden]{display:none}
.acard{width:100%;max-width:400px;display:flex;flex-direction:column;gap:12px;text-align:center}
.acard .alogo{width:48px;height:48px;border-radius:12px;margin:0 auto 6px}
.acard h1{font-size:28px;line-height:34px;font-weight:600;margin:0 0 6px;font-family:inherit}
.acard p.sub{color:var(--mut);font-size:15px;margin:0 0 8px}
.abtn{display:flex;align-items:center;justify-content:center;gap:10px;height:48px;border-radius:999px;border:1px solid var(--line);background:var(--bg);color:var(--tx);font-size:16px;cursor:pointer;width:100%}
.abtn:hover{background:var(--hov)}
.abtn.pri{background:var(--tx);color:var(--bg);border-color:var(--tx);font-weight:500}.abtn.pri:hover{opacity:.88}
.abtn:disabled{opacity:.55;cursor:default}
.aor{display:flex;align-items:center;gap:12px;color:var(--mut);font-size:13px;margin:4px 0}.aor::before,.aor::after{content:"";flex:1;height:1px;background:var(--line)}
.afld{position:relative;text-align:left}
.afld input{width:100%;height:52px;border-radius:999px;border:1px solid var(--line);background:var(--bg);color:var(--tx);padding:0 20px;font-size:16px;box-sizing:border-box;outline:none}
.afld input:focus{border-color:var(--ac);box-shadow:0 0 0 3px rgba(47,107,209,.18)}
.afld .eye{position:absolute;right:8px;top:8px;height:36px;padding:0 12px;border:0;background:none;color:var(--mut);font-size:13px;cursor:pointer;border-radius:999px}
.aerr{color:#d93a2f;font-size:14px;text-align:left;padding:0 6px;min-height:0}
.alink{background:none;border:0;color:var(--ac);font-size:14px;cursor:pointer;padding:4px}
.alink:hover{text-decoration:underline}
.afoot{font-size:14px;color:var(--mut)}
.aclose{position:fixed;top:14px;right:14px;width:40px;height:40px;border-radius:50%;border:0;background:none;color:var(--tx);cursor:pointer;display:grid;place-items:center}.aclose:hover{background:var(--hov)}
.acodes{user-select:all;background:var(--s2);border-radius:14px;padding:14px;text-align:left;font:14px/22px ui-monospace,Menlo,monospace;white-space:pre-wrap}
`;document.head.appendChild(css);
const pg=document.createElement('div');pg.id='authpage';pg.hidden=true;document.body.appendChild(pg);
const jp=async(u,b)=>{let r;try{r=await fetch(u,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b||{})})}catch{return{ok:false,j:{error:'Network error. Check your connection and try again.'}}}let j={};try{j=await r.json()}catch{}return{ok:r.ok,j,st:r.status}};
const MSGS={'Username ya password galat hai':'Wrong username or password.','Ye username le liya gaya hai':'That username is already taken.','Password kam se kam 8 characters ka ho':'Password must be at least 8 characters.','Recovery code ya details galat hain (password 8+ chars)':'Recovery code or details are wrong (password needs 8+ characters).','Username 3-24 chars: a-z, 0-9, _ . -':'Username must be 3-24 characters: a-z, 0-9, _ . -'};const msg=(r,def)=>r.st===429?'Too many attempts. Wait a few minutes and try again.':(r.j&&r.j.error&&MSGS[r.j.error])||def;
function shell(inner){pg.innerHTML='<button class="aclose" aria-label="Close" id="aclose"><svg class="i"><use href="#i-x"/></svg></button><div class="acard"><img class="alogo" src="logo.png" alt="DAX">'+inner+'</div>';pg.querySelector('#aclose').onclick=()=>{pg.hidden=true}}
const fld=(id,ph,type,ac)=>'<div class="afld"><input id="'+id+'" placeholder="'+ph+'" type="'+(type||'text')+'" autocomplete="'+(ac||'off')+'" autocapitalize="none" spellcheck="false" aria-label="'+ph+'">'+(type==='password'?'<button type="button" class="eye" data-eye>Show</button>':'')+'</div>';
function wire(){pg.querySelectorAll('[data-eye]').forEach(b=>b.onclick=()=>{const i=b.previousElementSibling;i.type=i.type==='password'?'text':'password';b.textContent=i.type==='password'?'Show':'Hide'})}
const V=id=>pg.querySelector('#'+id).value.trim();
window.authCard=function(mode){mode=mode||'login';pg.hidden=false;
  if(mode==='codes')return;
  if(mode==='rec'){shell('<h1>Reset password</h1><p class="sub">Enter your username, one recovery code and a new password.</p>'+fld('au','Username','text','username')+fld('ac','Recovery code','text')+fld('ap','New password (8+ characters)','password','new-password')+'<div class="aerr" id="aerr" role="alert"></div><button class="abtn pri" id="ago">Reset password</button><button class="alink" id="aback">Back to log in</button>');wire();
    pg.querySelector('#aback').onclick=()=>authCard('login');
    pg.querySelector('#ago').onclick=async()=>{const e=pg.querySelector('#aerr');const u=V('au'),c=V('ac'),p=pg.querySelector('#ap').value;if(!u||!c||p.length<8){e.textContent='Fill every field. The new password needs 8 or more characters.';return}const b=pg.querySelector('#ago');b.disabled=true;const r=await jp('/api/auth/recover',{username:u,code:c,newPassword:p});if(r.ok)location.reload();else{b.disabled=false;e.textContent=msg(r,'Could not reset. Check the username and code.')}};return}
  const su=mode==='signup';
  shell('<h1>'+(su?'Create your account':'Welcome back')+'</h1><p class="sub">'+(su?'Your chats and memory will follow you on every device.':'Log in to DAX to continue.')+'</p><button class="abtn" id="agg">'+GG+'<span>Continue with Google</span></button><button class="abtn" id="agh">'+GH+'<span>Continue with GitHub</span></button><div class="aor">OR</div>'+fld('au','Username','text','username')+fld('ap',su?'Password (8+ characters)':'Password','password',su?'new-password':'current-password')+'<div class="aerr" id="aerr" role="alert"></div><button class="abtn pri" id="ago">'+(su?'Create account':'Continue')+'</button>'+(su?'':'<button class="alink" id="afg">Forgot password?</button>')+'<div class="afoot">'+(su?'Already have an account? <button class="alink" id="asw">Log in</button>':'New to DAX? <button class="alink" id="asw">Sign up</button>')+'</div>');wire();
  const E=pg.querySelector('#aerr');
  pg.querySelector('#asw').onclick=()=>authCard(su?'login':'signup');if(!su)pg.querySelector('#afg').onclick=()=>authCard('rec');
  pg.querySelector('#agg').onclick=()=>{location.href='/api/auth/google/start'};
  pg.querySelector('#agh').onclick=async()=>{const b=pg.querySelector('#agh');b.disabled=true;const r=await jp('/api/auth/gh-login');if(r.ok){location.reload();return}b.disabled=false;E.textContent=r.st===404||r.st===401?'This GitHub is not linked to a DAX account yet. Log in with your username first, then link GitHub in Settings > Account.':msg(r,'GitHub sign-in failed.')};
  const go=async()=>{E.textContent='';const u=V('au'),p=pg.querySelector('#ap').value;if(!u){E.textContent='Enter a username.';return}if(!p){E.textContent='Enter a password.';return}if(su&&p.length<8){E.textContent='Password needs 8 or more characters.';return}const b=pg.querySelector('#ago');b.disabled=true;
    const r=await jp(su?'/api/auth/register':'/api/auth/login',{username:u,password:p});
    if(!r.ok){b.disabled=false;E.textContent=msg(r,su?'Could not create the account.':'Wrong username or password.');return}
    if(su&&r.j.recoveryCodes){shell('<h1>Save your recovery codes</h1><p class="sub">Account <b>'+esc(r.j.user.name)+'</b> is ready. If you forget your password, each code resets it once. They are shown only now.</p><div class="acodes">'+r.j.recoveryCodes.map(esc).join('\n')+'</div><button class="abtn" id="acp">Copy codes</button><button class="abtn pri" id="adone">I saved them, continue</button>');pg.querySelector('#aclose').style.display='none';pg.querySelector('#acp').onclick=()=>{copyTxt(r.j.recoveryCodes.join('\n'));toast('Codes copied')};pg.querySelector('#adone').onclick=()=>location.reload();return}
    location.reload()};
  pg.querySelector('#ago').onclick=go;pg.querySelectorAll('.afld input').forEach(i=>i.onkeydown=e=>{if(e.key==='Enter')go()});
  pg.querySelector('#au').focus()};
const _acc=accSheet;
accSheet=async function(mode){let me=null;try{me=(await (await fetch('/api/auth/me')).json()).user}catch{}if(me)return _acc(mode);closeSheet(true);authCard(mode==='rec'?'rec':'login')};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!pg.hidden&&!pg.querySelector('.acodes'))pg.hidden=true});
})();


})();

// ---------- connect in the phone's real browser, then hand the token back ----------
let cxTimer=null;
function cxDone(k){return k.indexOf('github')===0?api('GET','/api/gh/status').then(r=>r.json()).then(s=>!!s.connected):api('GET','/api/conn/status').then(r=>r.json()).then(s=>!!(s[k]&&s[k].connected))}
function watchConn(k,t0){clearInterval(cxTimer);try{localStorage.setItem('dxw',JSON.stringify({k:k,t:t0}))}catch(e){}
  let busy=false;const tick=async()=>{if(busy)return;busy=true;try{if(Date.now()-t0>10*60*1000){clearInterval(cxTimer);try{localStorage.removeItem('dxw')}catch(e){}return}
    if(await cxDone(k)){clearInterval(cxTimer);try{localStorage.removeItem('dxw')}catch(e){}toast('Connected');k.indexOf('github')===0?ghSheet():connSheet()}}catch(e){}busy=false};
  cxTimer=setInterval(tick,2500);document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick()});tick()}
async function connectExt(k,fallback){
  if(window.Native&&typeof window.Native.openExternal==='function'){
    try{const r=await (await api('GET','/api/conn/handoff?svc='+encodeURIComponent(k))).json();if(r.url){window.Native.openExternal(r.url);toast('Browser me connect karo, phir DAX me wapas aao');watchConn(k,Date.now());return}}catch(e){}
  }
  location.href=fallback||('/auth/'+k+'/start')}
(function(){try{const w=JSON.parse(localStorage.getItem('dxw')||'null');if(w&&Date.now()-w.t<10*60*1000)setTimeout(()=>watchConn(w.k,w.t),1500)}catch(e){}
})();
