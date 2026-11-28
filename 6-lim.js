// Sliding-window limits + daily caps. In memory, per process.
const win=new Map();
function hit(key,max,ms){const n=Date.now();const a=(win.get(key)||[]).filter(t=>n-t<ms);if(a.length>=max){win.set(key,a);return true}a.push(n);win.set(key,a);return false}
setInterval(()=>{const n=Date.now();for(const [k,a] of win){const f=a.filter(t=>n-t<864e5);f.length?win.set(k,f):win.delete(k)}},6e5).unref();
const days={};function day(name,max){const d=new Date().toDateString();const o=days[name]||(days[name]={d,n:0});if(o.d!==d){o.d=d;o.n=0}return ++o.n>max}
// the proxy appends the real client IP last; earlier entries can be spoofed by the client
function ip(req){const x=String(req.headers['x-forwarded-for']||'').split(',').map(s=>s.trim()).filter(Boolean);return x.length?x[x.length-1]:(req.socket.remoteAddress||'')}
module.exports={hit,day,ip};
