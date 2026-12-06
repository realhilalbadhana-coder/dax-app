/* DAX Customize: Memory, Personality, Email, Calendar, Contacts, Wallet, Passwords, Location.
   Entry card is added at the top of "Settings and activity". Every control talks to a real endpoint
   (/api/mem, /api/mem/summary, /api/custom, /api/conn/*) or says plainly that it is not available yet. */
(function () {
  'use strict';
  var ROOT = null, stack = [], pollT = null;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] }) };
  var $ = function (s, r) { return (r || document).querySelector(s) };
  var STYLES = [['default', 'Default'], ['professional', 'Professional'], ['friendly', 'Friendly'], ['candid', 'Candid'], ['quirky', 'Quirky'], ['efficient', 'Efficient'], ['cynical', 'Cynical']];
  var LV = [['less', 'Less'], ['default', 'Default'], ['more', 'More']];
  var IC = {
    back: '<path d="M15 5l-7 7 7 7"/>', chev: '<path d="M9 5l7 7-7 7"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', dots: '<circle cx="12" cy="5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="19" r="1.4"/>',
    cust: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
    mem: '<path d="M9 3a4 4 0 0 0-4 4 4 4 0 0 0-2 4 4 4 0 0 0 2 3.5A4 4 0 0 0 9 19a3 3 0 0 0 3 2V3a3 3 0 0 0-3 0zM15 3a4 4 0 0 1 4 4 4 4 0 0 1 2 4 4 4 0 0 1-2 3.5A4 4 0 0 1 15 19a3 3 0 0 1-3 2"/>',
    pers: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c1 1.4 2.2 2 3.5 2s2.5-.6 3.5-2M9 9.5h.01M15 9.5h.01"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 7l8.5 6 8.5-6"/>',
    cal: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 21c0-4 3.4-6.5 7.5-6.5s7.5 2.5 7.5 6.5"/>',
    wallet: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><rect x="3.5" y="8" width="17" height="11.5" rx="2.5"/><circle cx="16.5" cy="13.7" r="1.1"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
    pin: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.4"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.8h.01"/>', refresh: '<path d="M20 11a8 8 0 0 0-14.5-4M4 4v4h4M4 13a8 8 0 0 0 14.5 4M20 20v-4h-4"/>', trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v6M14 11v6"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>'
  };
  function svg(n, sz, col) { return '<svg width="' + (sz || 22) + '" height="' + (sz || 22) + '" viewBox="0 0 24 24" fill="' + (n === 'dots' ? 'currentColor' : 'none') + '" stroke="' + (col || 'currentColor') + '" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + IC[n] + '</svg>' }
  function jget(u) { return fetch(u, { credentials: 'same-origin', cache: 'no-store' }).then(function (r) { return r.json() }) }
  function jpost(u, b) { return fetch(u, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b || {}) }).then(function (r) { return r.json().catch(function () { return {} }) }) }
  function ago(t) { if (!t) return ''; var s = Math.max(0, Math.round((Date.now() - t) / 1000)); if (s < 45) return 'just now'; var m = Math.round(s / 60); if (m < 60) return m + (m === 1 ? ' minute ago' : ' minutes ago'); var h = Math.round(m / 60); if (h < 24) return h + (h === 1 ? ' hour ago' : ' hours ago'); var d = Math.round(h / 24); return d + (d === 1 ? ' day ago' : ' days ago') }
  function toast(t) { var e = $('#cz-toast'); if (!e || !ROOT) return; e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { e.classList.remove('on') }, 2800) }

  /* ---------- location (real: browser geolocation, sent with each chat message while ON) ---------- */
  var LS = { get: function (k) { try { return JSON.parse(localStorage.getItem(k) || 'null') } catch (e) { return null } }, set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) { } }, del: function (k) { try { localStorage.removeItem(k) } catch (e) { } } };
  function locOn() { var s = LS.get('dxloc'); return !!(s && s.on) }
  function locFix(cb, maxAge) {
    if (!navigator.geolocation) return cb(null, 'unsupported');
    navigator.geolocation.getCurrentPosition(function (p) { var o = { lat: +p.coords.latitude.toFixed(4), lon: +p.coords.longitude.toFixed(4), acc: Math.round(p.coords.accuracy || 0), t: Date.now() }; LS.set('dxlocfix', o); cb(o) }, function (e) { cb(null, e && e.code === 1 ? 'denied' : (e && e.code === 2 ? 'unavailable' : 'timeout')) }, { enableHighAccuracy: false, timeout: 12000, maximumAge: maxAge == null ? 600000 : maxAge });
  }
  (function wrapApi() {
    var tries = 0; (function w() {
      if (typeof window.api === 'function' && !window.api.__cz) {
        var orig = window.api; var f = function (method, url, body, signal) {
          try {
            if (url === '/api/chat' && body && locOn()) {
              var fx = LS.get('dxlocfix');
              if (fx && Date.now() - fx.t < 6 * 3600 * 1000) body = Object.assign({}, body, { loc: { lat: fx.lat, lon: fx.lon, acc: fx.acc } });
              if (!fx || Date.now() - fx.t > 10 * 60 * 1000) locFix(function () { });
            }
          } catch (e) { }
          return orig.call(this, method, url, body, signal)
        }; f.__cz = 1; window.api = f; try { api = f } catch (e) { }
      } else if (++tries < 40) setTimeout(w, 500)
    })()
  })();

  /* ---------- styles ---------- */
  function css() {
    if ($('#cz-css')) return; var s = document.createElement('style'); s.id = 'cz-css';
    s.textContent = [
      '#cz{position:fixed;inset:0;z-index:9900;background:var(--bg);color:var(--tx);overflow:auto;-webkit-overflow-scrolling:touch;animation:czin .22s ease}',
      '@keyframes czin{from{transform:translateX(18px);opacity:0}to{transform:none;opacity:1}}',
      '#cz .czh{position:sticky;top:0;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:calc(10px + env(safe-area-inset-top)) 12px 10px;background:linear-gradient(var(--bg) 70%,transparent)}',
      '#cz .czh b{flex:1;text-align:center;font-size:18px;font-weight:700;letter-spacing:-.01em}',
      '#cz .czb{width:46px;height:46px;box-shadow:0 4px 14px rgba(20,20,19,.08);border-radius:50%;display:grid;place-items:center;background:var(--s1);border:1px solid var(--line);color:var(--tx);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);flex:none}',
      '#cz .czb:disabled{opacity:.35}#cz .czb.pri{background:var(--ac);border-color:var(--ac);color:#fff}',
      '#cz .czw{max-width:560px;margin:0 auto;padding:4px 14px calc(40px + env(safe-area-inset-bottom))}',
      '#cz .czg{background:var(--s1);border:1px solid var(--line);border-radius:26px;overflow:hidden;margin:0 0 20px;box-shadow:inset 0 1px 0 rgba(255,255,255,.35),0 8px 28px rgba(20,20,19,.07);-webkit-backdrop-filter:blur(22px) saturate(1.4);backdrop-filter:blur(22px) saturate(1.4);animation:czfd .35s ease both}#cz .czg:nth-child(2){animation-delay:.05s}#cz .czg:nth-child(3){animation-delay:.1s}@keyframes czfd{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}',
      '#cz .czr{display:flex;align-items:center;gap:14px;width:100%;min-height:64px;padding:10px 16px;text-align:left;color:var(--tx);font-size:17px;font-weight:500;background:transparent;transition:background .12s,transform .12s}#cz .czr:active{transform:scale(.99)}',
      '#cz .czr+.czr{border-top:1px solid var(--line);margin-left:0}#cz .czr:active{background:var(--hov)}',
      '#cz .czr .ri{flex:none;width:36px;height:36px;border-radius:11px;display:grid;place-items:center}#cz .czr .rt{flex:1;min-width:0}#cz .czr .rv{color:var(--mut);font-size:15px;white-space:nowrap}#cz .czr .rv.ac{color:var(--ac);font-weight:600}#cz .czr .rc{color:var(--mut);flex:none}',
      '#cz .czc{padding:22px 20px}#cz .czc .big{width:46px;height:46px;border-radius:14px;display:grid;place-items:center;background:var(--s2);margin-bottom:14px}#cz .czc h2{margin:0 0 8px;font-size:26px;letter-spacing:-.02em}#cz .czc p{margin:0;color:var(--mut);font-size:16px;line-height:1.5}',
      '#cz .czt{display:flex;align-items:center;gap:12px;padding:12px 16px;min-height:58px}#cz .czt span{flex:1;font-size:17px}',
      '#cz .czs{position:relative;width:52px;height:32px;border-radius:16px;background:var(--s3);border:1px solid var(--line);flex:none;transition:background .15s}#cz .czs:after{content:"";position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.3);transition:transform .15s}#cz .czs.on{background:var(--ac);border-color:var(--ac)}#cz .czs.on:after{transform:translateX(20px)}',
      '#cz .czseg{display:flex;background:var(--s2);border-radius:12px;padding:3px;gap:2px;flex:none}#cz .czseg button{padding:6px 10px;border-radius:9px;font-size:13px;font-weight:600;color:var(--mut);background:transparent}#cz .czseg button.on{background:var(--bg);color:var(--tx);box-shadow:0 1px 3px rgba(0,0,0,.18)}',
      '#cz .czh2{margin:20px 6px 8px;font-size:17px;font-weight:700;color:var(--mut)}',
      '#cz textarea{width:100%;min-height:150px;resize:vertical;border-radius:22px;background:var(--s1);border:1px solid var(--line);color:var(--tx);padding:16px;font:inherit;font-size:16px;line-height:1.45;outline:none}#cz textarea:focus{border-color:var(--ac)}',
      '#cz .cznote{color:var(--mut);font-size:13px;margin:8px 8px 0;line-height:1.45}',
      '#cz .czmd{font-size:17px;line-height:1.6}#cz .czmd h2{font-size:22px;margin:24px 0 8px;letter-spacing:-.01em}#cz .czmd h2:first-child{margin-top:6px}#cz .czmd p{margin:0 0 12px}#cz .czmd ul{margin:0 0 12px;padding-left:20px}#cz .czmd li{margin:4px 0}',
      '#cz .czpill{display:inline-block;padding:4px 10px;border-radius:999px;background:var(--s2);color:var(--mut);font-size:13px;font-weight:600}',
      '#cz .czfact{display:flex;align-items:center;gap:10px;padding:10px 16px;font-size:15px}#cz .czfact+.czfact{border-top:1px solid var(--line)}#cz .czfact span{flex:1}#cz .czfact button{color:var(--mut);padding:6px}',
      '#cz-m{position:fixed;inset:0;z-index:9950;display:flex;flex-direction:column;justify-content:flex-end}#cz-m .scr{position:absolute;inset:0;background:rgba(20,20,19,.5);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}',
      '#cz-m .sh{position:relative;max-width:560px;width:100%;margin:0 auto;background:var(--s1);border:1px solid var(--line);border-bottom:0;border-radius:28px 28px 0 0;padding:22px 16px calc(18px + env(safe-area-inset-bottom));text-align:center;animation:czup .2s ease;color:var(--tx)}',
      '@keyframes czup{from{transform:translateY(40px);opacity:0}to{transform:none;opacity:1}}',
      '#cz-m .sh .big{width:56px;height:56px;border-radius:17px;margin:0 auto 12px;display:grid;place-items:center;background:var(--s2);border:1px solid var(--line)}#cz-m h3{margin:0 0 6px;font-size:24px}#cz-m p{margin:0 6px 16px;color:var(--mut);font-size:16px;line-height:1.5}',
      '#cz-m .mb{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;height:54px;margin-top:8px;border-radius:999px;background:var(--s2);color:var(--tx);font-size:17px;font-weight:700}#cz-m .mb.pri{background:var(--tx);color:var(--bg)}#cz-m .mb.red{color:#e5484d}#cz-m .mb:disabled{opacity:.45}#cz-m .mb small{font-weight:500;color:var(--mut);font-size:13px}',
      '#cz-m .dlg{position:relative;max-width:380px;margin:auto 20px;align-self:center;background:var(--s1);border:1px solid var(--line);border-radius:28px;padding:24px 18px 14px;color:var(--tx);animation:czup .18s ease}#cz-m .dlg h3{text-align:left;margin:0 0 10px;font-size:22px}#cz-m .dlg p{text-align:left;margin:0 0 16px}',
      '#cz-m.mid{justify-content:center}',
      '.czmenu{position:fixed;z-index:9960;min-width:230px;background:var(--s1);border:1px solid var(--line);border-radius:20px;padding:6px;box-shadow:0 12px 40px rgba(0,0,0,.28);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px)}.czmenu button{display:flex;align-items:center;gap:12px;width:100%;padding:13px 14px;border-radius:14px;font-size:16px;color:var(--tx);text-align:left;background:transparent}.czmenu button:active{background:var(--hov)}.czmenu button.red{color:#e5484d}.czmenu button:disabled{opacity:.4}',
      '#cz-toast{position:fixed;left:50%;bottom:calc(28px + env(safe-area-inset-bottom));transform:translate(-50%,20px);opacity:0;pointer-events:none;background:var(--tx);color:var(--bg);padding:11px 18px;border-radius:999px;font-size:14px;font-weight:600;z-index:9990;transition:.2s;max-width:86vw;text-align:center}#cz-toast.on{opacity:1;transform:translate(-50%,0)}',
      '.cz-card{display:flex;align-items:center;gap:14px;width:calc(100% - 16px);margin:6px 8px 12px;padding:16px 16px;border-radius:24px;background:var(--s1);border:1px solid var(--line);color:var(--tx);text-align:left;-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px)}.cz-card:active{background:var(--hov)}.cz-card .ct{flex:1;min-width:0}.cz-card b{display:block;font-size:17px}.cz-card small{display:block;margin-top:3px;color:var(--mut);font-size:14px;line-height:1.35}'
    ].join('');
    document.head.appendChild(s)
  }

  /* ---------- shell ---------- */
  function open() {
    css(); close(true);
    ROOT = document.createElement('div'); ROOT.id = 'cz'; document.body.appendChild(ROOT);
    var t = document.createElement('div'); t.id = 'cz-toast'; document.body.appendChild(t);
    stack = []; go('home')
  }
  function close(silent) { clearInterval(pollT); var a = $('#cz'), b = $('#cz-toast'), m = $('#cz-m'); if (a) a.remove(); if (b) b.remove(); if (m) m.remove(); closeMenu(); ROOT = null; if (!silent) { } }
  function go(p, arg, replace) { if (replace) stack.pop(); stack.push([p, arg]); render() }
  function back() { clearInterval(pollT); if (stack.length > 1) { stack.pop(); render() } else close() }
  function header(title, right) { return '<div class="czh"><button class="czb" id="cz-bk" aria-label="Back">' + svg('back') + '</button><b>' + esc(title || '') + '</b>' + (right || '<span style="width:44px"></span>') + '</div>' }
  function render() {
    if (!ROOT) return; var cur = stack[stack.length - 1]; ROOT.scrollTop = 0; ROOT.style.animation = 'none'; void ROOT.offsetWidth; ROOT.style.animation = '';
    var f = { home: pHome, memory: pMemory, pers: pPers, wallet: pWallet, pass: pPass, loc: pLoc }[cur[0]]; f(cur[1]);
    var bk = $('#cz-bk'); if (bk) bk.onclick = back
  }
  window.addEventListener('popstate', function () { if (ROOT) close() });

  /* ---------- home ---------- */
  var CONNS = {
    mail: { title: 'Email', icon: 'mail', desc: 'Find messages, draft replies, and organize your inbox.', opts: [{ k: 'gmail', t: 'Add Gmail', g: 'M' }, { t: 'Add Microsoft Outlook', soon: 1 }] },
    cal: { title: 'Calendar', icon: 'cal', desc: 'Plan your day, schedule meetings, and manage your calendar.', opts: [{ k: 'gcal', t: 'Add Google Calendar', g: '31' }, { t: 'Add Microsoft Outlook Calendar', soon: 1 }] },
    contacts: { title: 'Contacts', icon: 'user', desc: 'Find people in your contacts and call, text, or email them.', opts: [{ k: 'gcontacts', t: 'Add Google Contacts', g: 'G' }] }
  };
  function row(ic, label, val, cls, id) { var col = ({ mem: '#E8963A', pers: '#3E9BDA', mail: '#7A7F8C', cal: '#4D8DF0', user: '#6C95F0', wallet: '#E8873A', lock: '#8B5CF6', pin: '#E4527A' })[ic] || '#7A7F8C'; return '<button class="czr" data-r="' + id + '"><span class="ri" style="background:' + col + '24">' + svg(ic, 20, col) + '</span><span class="rt">' + esc(label) + '</span><span class="rv ' + (cls || '') + '">' + esc(val) + '</span><span class="rc">' + svg('chev', 18) + '</span></button>' }
  function pHome() {
    ROOT.innerHTML = header('Customize') + '<div class="czw"><div class="czg" id="czg1"></div><div class="czg" id="czg2"></div><div class="czg" id="czg3"></div></div>';
    var st = { mem: '...', pers: '...', cs: null, summ: null };
    function paint() {
      var cs = st.cs || {}; var cv = function (k) { var x = cs[k]; return !st.cs ? ['...', ''] : (x && x.connected ? ['Connected', 'ac'] : (x && x.configured === false ? ['Not available', ''] : ['Connect', 'ac'])) };
      var g1 = $('#czg1'); if (!g1) return;
      g1.innerHTML = row('mem', 'Memory', st.mem, '', 'memory') + row('pers', 'Personality', st.pers, '', 'pers');
      var e = cv('gmail'), c = cv('gcal'), ct = cv('gcontacts');
      $('#czg2').innerHTML = row('mail', 'Email', e[0], e[1], 'mail') + row('cal', 'Calendar', c[0], c[1], 'cal') + row('user', 'Contacts', ct[0], ct[1], 'contacts') + row('wallet', 'Wallet', 'Coming soon', '', 'wallet') + row('lock', 'Passwords', 'Coming soon', '', 'pass');
      $('#czg3').innerHTML = row('pin', 'Location', locOn() ? 'On' : 'Off', locOn() ? 'ac' : '', 'loc');
      ROOT.querySelectorAll('[data-r]').forEach(function (b) {
        b.onclick = function () { var r = b.getAttribute('data-r'); if (r === 'mail' || r === 'cal' || r === 'contacts') connSheet(r, st.cs, function () { loadConn() }); else go(r === 'pass' ? 'pass' : r) }
      })
    }
    function loadConn() { jget('/api/conn/status').then(function (j) { st.cs = j || {}; paint() }).catch(function () { st.cs = {}; paint() }) }
    paint();
    jget('/api/mem/summary').then(function (j) { st.mem = j.enabled === false ? 'Off' : (j.updatedAt ? ago(j.updatedAt) : (j.generating ? 'Updating' : 'Empty')); paint() }).catch(function () { st.mem = 'Unavailable'; paint() });
    jget('/api/custom').then(function (j) { var s = STYLES.filter(function (x) { return x[0] === j.style })[0]; st.pers = s ? s[1] : 'Default'; paint() }).catch(function () { st.pers = 'Default'; paint() });
    loadConn()
  }

  /* ---------- sheets / dialogs ---------- */
  function sheetEl(inner, mid) { var m = $('#cz-m'); if (m) m.remove(); m = document.createElement('div'); m.id = 'cz-m'; if (mid) m.className = 'mid'; m.innerHTML = '<div class="scr"></div>' + inner; document.body.appendChild(m); $('.scr', m).onclick = function () { m.remove() }; return m }
  function connSheet(key, cs, after) {
    var d = CONNS[key]; cs = cs || {};
    var html = '<div class="sh"><div class="big">' + svg(d.icon, 28, key === 'cal' ? '#4D8DF0' : key === 'contacts' ? '#6C95F0' : 'currentColor') + '</div><h3>' + d.title + '</h3><p>' + d.desc + '</p>';
    d.opts.forEach(function (o, i) {
      if (o.soon) html += '<button class="mb" disabled>' + esc(o.t) + ' <small>Coming soon</small></button>';
      else { var x = cs[o.k]; if (x && x.connected) html += '<button class="mb" data-d="' + o.k + '">' + esc(o.t.replace('Add ', '')) + ' connected <small>Tap to disconnect</small></button>'; else if (x && x.configured === false) html += '<button class="mb" disabled>' + esc(o.t) + ' <small>Not set up on the server</small></button>'; else html += '<button class="mb" data-c="' + o.k + '">' + esc(o.t) + '</button>' }
    });
    html += '</div>'; var m = sheetEl(html);
    m.querySelectorAll('[data-c]').forEach(function (b) { b.onclick = function () { m.remove(); if (typeof window.connectExt === 'function') window.connectExt(b.getAttribute('data-c')); else location.href = '/auth/' + b.getAttribute('data-c') + '/start' } });
    m.querySelectorAll('[data-d]').forEach(function (b) { b.onclick = function () { b.disabled = true; var k = b.getAttribute('data-d'); jpost('/api/conn/disconnect', { service: k }).then(function () { m.remove(); toast('Disconnected'); if (after) after() }) } })
  }
  function dialog(title, text, btns) {
    var h = '<div class="dlg"><h3>' + esc(title) + '</h3><p>' + esc(text) + '</p>' + btns.map(function (b, i) { return '<button class="mb ' + (b.cls || '') + '" data-b="' + i + '">' + esc(b.t) + '</button>' }).join('') + '</div>';
    var m = sheetEl(h, true); m.querySelectorAll('[data-b]').forEach(function (b) { b.onclick = function () { var f = btns[+b.getAttribute('data-b')].f; m.remove(); if (f) f() } })
  }
  function closeMenu() { var m = $('.czmenu'); if (m) m.remove() }
  function menuAt(btn, items) {
    closeMenu(); var r = btn.getBoundingClientRect(); var m = document.createElement('div'); m.className = 'czmenu'; m.style.top = (r.bottom + 6) + 'px'; m.style.right = '14px';
    m.innerHTML = items.map(function (it, i) { return '<button class="' + (it.cls || '') + '" data-i="' + i + '"' + (it.dis ? ' disabled' : '') + '>' + svg(it.ic, 22) + '<span>' + esc(it.t) + '</span></button>' }).join('');
    document.body.appendChild(m); m.querySelectorAll('button').forEach(function (b) { b.onclick = function () { closeMenu(); items[+b.getAttribute('data-i')].f() } });
    setTimeout(function () { document.addEventListener('click', function h(e) { if (!e.target.closest('.czmenu')) { closeMenu(); document.removeEventListener('click', h, true) } }, true) }, 0)
  }

  /* ---------- memory ---------- */
  function md(t) {
    var out = [], lis = []; var flush = function () { if (lis.length) { out.push('<ul>' + lis.join('') + '</ul>'); lis = [] } };
    var inl = function (s) { return esc(s).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>') };
    String(t || '').split('\n').forEach(function (l) { l = l.replace(/\s+$/, ''); var h = l.match(/^#{1,4}\s+(.*)$/), b = l.match(/^\s*[-*\u2022]\s+(.*)$/); if (h) { flush(); out.push('<h2>' + inl(h[1].replace(/\*\*/g, '')) + '</h2>') } else if (b) lis.push('<li>' + inl(b[1]) + '</li>'); else if (l.trim()) { flush(); out.push('<p>' + inl(l.trim()) + '</p>') } else flush() });
    flush(); return out.join('')
  }
  function pMemory() {
    var S = { enabled: true, summary: '', at: 0, gen: false, facts: [], loaded: false };
    function paint() {
      if (!ROOT || stack[stack.length - 1][0] !== 'memory') return;
      var sub = !S.loaded ? 'Loading...' : (!S.enabled ? 'Memory is off' : (S.gen ? 'Updating...' : (S.at ? 'Updated ' + ago(S.at) : 'Not built yet')));
      var dots = '<button class="czb" id="cz-dots" aria-label="More">' + svg('dots') + '</button>';
      var body;
      if (!S.loaded) body = '<p class="cznote">Loading...</p>';
      else if (!S.enabled) body = '<div class="czg"><div class="czc"><div class="big">' + svg('mem', 26, '#E8963A') + '</div><h2>Memory is off</h2><p>DAX is not saving or using anything about you right now. Turn memory on and DAX will start remembering useful things again.</p></div></div><button class="mb" id="cz-on" style="all:unset;display:block;box-sizing:border-box;text-align:center;padding:16px;border-radius:999px;background:var(--tx);color:var(--bg);font-weight:700;font-size:17px;cursor:pointer">Turn on memory</button>';
      else {
        body = S.summary ? '<div class="czmd">' + md(S.summary) + '</div>' : '<div class="czg"><div class="czc"><div class="big">' + svg('mem', 26, '#E8963A') + '</div><h2>' + (S.gen ? 'Writing your summary' : 'Nothing to summarise yet') + '</h2><p>' + (S.gen ? 'DAX is reading your saved memory and recent chats. This takes a few seconds.' : 'Chat with DAX and tell it about yourself. Then use the menu and tap Refresh summary.') + '</p></div></div>';
        if (S.facts.length) body += '<div class="czh2">Saved memories</div><div class="czg">' + S.facts.map(function (x, i) { return '<div class="czfact"><span>' + esc(x) + '</span><button data-rm="' + i + '" aria-label="Forget this">' + svg('x', 18) + '</button></div>' }).join('') + '</div><p class="cznote">Tap the cross to make DAX forget one item.</p>'
      }
      ROOT.innerHTML = header('Memory summary', dots).replace('<b>Memory summary</b>', '<b style="line-height:1.2">Memory summary<small style="display:block;font-size:13px;font-weight:500;color:var(--mut);margin-top:2px">' + esc(sub) + '</small></b>') + '<div class="czw">' + body + '</div>';
      $('#cz-bk').onclick = back; $('#cz-dots').onclick = function () { menuAt($('#cz-dots'), S.enabled ? [{ ic: 'info', t: 'About memory', f: about }, { ic: 'refresh', t: 'Refresh summary', dis: S.gen, f: refresh }, { ic: 'trash', t: 'Turn off memory', cls: 'red', f: offDlg }] : [{ ic: 'info', t: 'About memory', f: about }, { ic: 'refresh', t: 'Turn on memory', f: turnOn }]) };
      var on = $('#cz-on'); if (on) on.onclick = turnOn;
      ROOT.querySelectorAll('[data-rm]').forEach(function (b) { b.onclick = function () { var i = +b.getAttribute('data-rm'); b.disabled = true; jpost('/api/mem', { remove: i }).then(function () { S.facts.splice(i, 1); toast('Forgotten'); paint() }) } })
    }
    function load(keepGen) { return Promise.all([jget('/api/mem/summary'), jget('/api/mem')]).then(function (a) { var j = a[0], m = a[1]; S.enabled = j.enabled !== false; S.summary = j.summary || ''; S.at = j.updatedAt || 0; S.gen = !!j.generating; S.facts = m.facts || []; S.loaded = true; paint(); return j }).catch(function () { S.loaded = true; paint(); toast('Could not load memory') }) }
    function about() { dialog('About memory', 'DAX saves short facts that you tell it, like your name, studies, projects and how you like answers. The summary is written by an AI model from those facts and your recent messages. Only you can see it. You can forget single items, refresh the summary, or turn memory off and delete everything.', [{ t: 'Close', cls: 'pri' }]) }
    function refresh() { S.gen = true; paint(); jpost('/api/mem/summary/refresh').then(function (r) { if (r && r.enabled === false) { S.enabled = false; paint(); return } var n = 0; clearInterval(pollT); pollT = setInterval(function () { n++; if (!ROOT || stack[stack.length - 1][0] !== 'memory') return clearInterval(pollT); jget('/api/mem/summary').then(function (j) { if (!j.generating || n > 40) { clearInterval(pollT); S.gen = false; S.summary = j.summary || ''; S.at = j.updatedAt || 0; paint(); if (n > 40 && j.generating) toast('Still working. Check again in a minute.'); else toast('Summary refreshed') } }) }, 2500) }).catch(function () { S.gen = false; paint(); toast('Refresh failed') }) }
    function turnOn() { jpost('/api/mem', { enabled: true }).then(function () { toast('Memory is on'); load() }) }
    function offDlg() {
      dialog('Turn off memory', 'When you turn off memory, DAX will not personalize your experience based on your chats and saved facts.', [
        { t: 'Turn off memory', cls: 'pri', f: function () { jpost('/api/mem', { enabled: false }).then(function () { toast('Memory is off'); load() }) } },
        { t: 'Delete and turn off memory', cls: 'red', f: function () { jpost('/api/mem', { clear: true, enabled: false }).then(function () { toast('Memory deleted and turned off'); load() }) } },
        { t: 'Cancel' }])
    }
    paint(); load()
  }

  /* ---------- personality ---------- */
  function pPers() {
    var P = { style: 'default', warmth: 'default', enthusiasm: 'default', headers: 'default', emoji: 'default', instr: '' }, ok = false, dirty = false;
    ROOT.innerHTML = header('Personality', '<span style="width:44px"></span>') + '<div class="czw"><p class="cznote">Loading...</p></div>';
    function seg(k) { return '<div class="czseg" data-k="' + k + '">' + LV.map(function (l) { return '<button data-v="' + l[0] + '"' + (P[k] === l[0] ? ' class="on"' : '') + '>' + l[1] + '</button>' }).join('') + '</div>' }
    function paint() {
      var cur = STYLES.filter(function (x) { return x[0] === P.style })[0][1];
      ROOT.innerHTML = header('Personality', '<button class="czb' + (dirty ? ' pri' : '') + '" id="cz-sv" aria-label="Save"' + (dirty ? '' : ' disabled') + '>' + svg('check') + '</button>') +
        '<div class="czw"><div class="czg"><button class="czr" id="cz-st"><span class="rt">Style and tone</span><span class="rv">' + esc(cur) + '</span><span class="rc">' + svg('chev', 18) + '</span></button>' +
        [['warmth', 'Warmth'], ['enthusiasm', 'Enthusiasm'], ['headers', 'Headers and lists'], ['emoji', 'Emoji']].map(function (x) { return '<div class="czt"><span>' + x[1] + '</span>' + seg(x[0]) + '</div>' }).join('') + '</div>' +
        '<div class="czh2">Custom instructions</div><textarea id="cz-ins" maxlength="1500" placeholder="Share anything else you\'d like DAX to consider in its response.">' + esc(P.instr) + '</textarea><div class="cznote" id="cz-cnt">' + P.instr.length + ' / 1500. Applied to every reply on every device. The reply language rule still wins.</div></div>';
      $('#cz-bk').onclick = function () { if (dirty) dialog('Discard changes?', 'Your changes to Personality are not saved yet.', [{ t: 'Keep editing', cls: 'pri' }, { t: 'Discard', cls: 'red', f: back }]); else back() };
      $('#cz-sv').onclick = save;
      $('#cz-st').onclick = function () { menuAt($('#cz-st'), STYLES.map(function (s) { return { ic: s[0] === P.style ? 'check' : 'x', t: s[1], f: function () { P.style = s[0]; dirty = true; paint() } } })); var m = $('.czmenu'); if (m) { m.style.top = ($('#cz-st').getBoundingClientRect().bottom + 4) + 'px'; m.querySelectorAll('button').forEach(function (b, i) { if (STYLES[i][0] !== P.style) b.firstChild.style.visibility = 'hidden' }) } };
      ROOT.querySelectorAll('.czseg').forEach(function (g) { g.querySelectorAll('button').forEach(function (b) { b.onclick = function () { P[g.getAttribute('data-k')] = b.getAttribute('data-v'); dirty = true; var tx = $('#cz-ins').value; P.instr = tx; paint() } }) });
      $('#cz-ins').oninput = function (e) { P.instr = e.target.value; $('#cz-cnt').textContent = P.instr.length + ' / 1500. Applied to every reply on every device. The reply language rule still wins.'; if (!dirty) { dirty = true; var s = $('#cz-sv'); s.disabled = false; s.classList.add('pri') } }
    }
    function save() { var b = $('#cz-sv'); b.disabled = true; jpost('/api/custom', P).then(function (r) { if (r && r.ok) { dirty = false; P = { style: r.style, warmth: r.warmth, enthusiasm: r.enthusiasm, headers: r.headers, emoji: r.emoji, instr: r.instr }; toast('Saved. DAX will use this from the next message.'); paint() } else { b.disabled = false; toast('Could not save. Try again.') } }).catch(function () { b.disabled = false; toast('Could not save. Try again.') }) }
    jget('/api/custom').then(function (j) { P = { style: j.style || 'default', warmth: j.warmth || 'default', enthusiasm: j.enthusiasm || 'default', headers: j.headers || 'default', emoji: j.emoji || 'default', instr: j.instr || '' }; ok = true; paint() }).catch(function () { paint(); toast('Could not load saved settings') })
  }

  /* ---------- not available yet (honest) ---------- */
  function soonPage(icon, col, title, text, extra) { ROOT.innerHTML = header('') + '<div class="czw"><div class="czg"><div class="czc"><div class="big">' + svg(icon, 26, col) + '</div><h2>' + title + '</h2><p>' + text + '</p></div></div><div class="czg"><div class="czc"><span class="czpill">Coming soon</span><p style="margin-top:12px">' + extra + '</p></div></div></div>' }
  function pWallet() { soonPage('wallet', '#E8873A', 'Wallet', 'Keep payment methods ready so DAX can help you check out.', 'DAX does not store or use any payment method yet, and it cannot pay for anything. Nothing is saved here.') }
  function pPass() { soonPage('lock', '#8B5CF6', 'Passwords', 'Let DAX sign in to websites for you.', 'DAX has no password manager yet and does not store any passwords. Nothing is saved here.') }

  /* ---------- location ---------- */
  function pLoc() {
    function paint(msg) {
      var on = locOn(), fx = LS.get('dxlocfix');
      ROOT.innerHTML = header('') + '<div class="czw"><div class="czg"><div class="czc"><div class="big">' + svg('pin', 26, '#E4527A') + '</div><h2>Location</h2><p>Share location so DAX can find nearby places and answer questions about your area.</p></div></div>' +
        '<div class="czg"><div class="czt"><span>Share my location</span><button class="czs' + (on ? ' on' : '') + '" id="cz-lt" role="switch" aria-checked="' + on + '" aria-label="Share my location"></button></div></div>' +
        '<p class="cznote" id="cz-lm">' + esc(msg || (on ? (fx ? 'On. Last position saved on this device ' + ago(fx.t) + '. DAX sends only an approximate position with your messages.' : 'On. Waiting for a position...') : 'Off. DAX does not know where you are.')) + '</p></div>';
      $('#cz-bk').onclick = back;
      $('#cz-lt').onclick = function () {
        if (locOn()) { LS.set('dxloc', { on: 0 }); LS.del('dxlocfix'); toast('Location sharing is off'); paint(); return }
        var m = $('#cz-lm'); m.textContent = 'Asking your phone for permission...';
        locFix(function (o, err) {
          if (o) { LS.set('dxloc', { on: 1 }); toast('Location sharing is on'); paint() }
          else paint(err === 'denied' ? 'Permission was denied, so sharing stays off. Allow location for DAX in your phone Settings, then try again.' : err === 'unsupported' ? 'This device cannot share a location with DAX.' : 'Could not get a position (' + err + '). Sharing stays off. Try again outdoors or with location turned on.')
        }, 0)
      }
    }
    paint()
  }

  /* ---------- entry card in "Settings and activity" ---------- */
  function addCard(menu) {
    var list = $('.sx-fl', menu); if (!list || $('.cz-card', list)) return; css();
    var b = document.createElement('button'); b.className = 'cz-card'; b.id = 'cz-open';
    b.innerHTML = '<span style="flex:none;display:grid;place-items:center;width:30px">' + svg('cust', 26, 'var(--ac)') + '</span><span class="ct"><b>Customize DAX</b><small>Personality, memory, email and more</small></span><span style="color:var(--mut);flex:none">' + svg('chev', 18) + '</span>';
    b.onclick = function () { open() }; list.insertBefore(b, list.firstChild)
  }

  /* ---------- Settings and activity: grouped rounded list, "Settings" header, floating search that filters ---------- */
  function restyleMenu(menu) {
    if (menu.getAttribute('data-cz')) return; var list = $('.sx-fl', menu); if (!list) return; menu.setAttribute('data-cz', '1'); css();
    if (!$('#cz-set-css')) { var st = document.createElement('style'); st.id = 'cz-set-css'; st.textContent = [
      '#sx-mn.sx-fp .sx-fph{background:linear-gradient(var(--bg) 62%,transparent)!important;height:64px;padding:calc(6px + env(safe-area-inset-top)) 12px 6px}',
      '#sx-mn.sx-fp .sx-fph b{font-size:20px;font-weight:700}',
      '#sx-mn.sx-fp .sx-fph .sx-fb{width:46px;height:46px;border-radius:50%;display:grid;place-items:center;background:var(--s1);border:1px solid var(--line);box-shadow:0 4px 14px rgba(20,20,19,.08);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px)}',
      '#sx-mn.sx-fp .sx-fph span.sx-fb{background:transparent;border:0;box-shadow:none}',
      '#sx-mn.sx-fp{background:var(--bg)!important}',
      '#sx-mn .sx-fl{padding:6px 14px calc(96px + env(safe-area-inset-bottom))!important;max-width:560px;margin:0 auto}',
      '#sx-mn .cz-grp{background:var(--s1);border:1px solid var(--line);border-radius:26px;overflow:hidden;margin:0 0 18px;box-shadow:inset 0 1px 0 rgba(255,255,255,.35),0 8px 28px rgba(20,20,19,.07);-webkit-backdrop-filter:blur(22px) saturate(1.4);backdrop-filter:blur(22px) saturate(1.4)}',
      '#sx-mn .cz-grp .sx-mi{height:62px!important;padding:0 16px!important;border-radius:0!important;gap:14px!important;font-weight:500;position:relative}',
      '#sx-mn .cz-grp .sx-mi+.sx-mi{border-top:1px solid var(--line)}#sx-mn .cz-grp .sx-mi span{flex:1}',
      '#sx-mn .cz-grp .sx-mi:after{content:"";width:8px;height:8px;border-right:2px solid var(--mut);border-top:2px solid var(--mut);transform:rotate(45deg);margin-right:4px;flex:none}',
      '#sx-mn .cz-grp .sx-mi:active{background:var(--hov)}',
      '#sx-mn .cz-out{margin:0 0 18px}#sx-mn .cz-out .sx-mi{background:var(--s1);border:1px solid var(--line);border-radius:26px!important;height:60px!important;padding:0 16px!important}',
      '#sx-mn .sx-fsep{display:none!important}',
      '#sx-mn .cz-sb{position:fixed;left:14px;right:14px;bottom:calc(14px + env(safe-area-inset-bottom));max-width:532px;margin:0 auto;display:flex;align-items:center;gap:10px;height:54px;padding:0 18px;border-radius:999px;background:var(--s1);border:1px solid var(--line);box-shadow:0 10px 30px rgba(20,20,19,.16);-webkit-backdrop-filter:blur(22px) saturate(1.4);backdrop-filter:blur(22px) saturate(1.4);z-index:3}',
      '#sx-mn .cz-sb input{flex:1;min-width:0;border:0;outline:0;background:transparent;color:var(--tx);font-size:17px}#sx-mn .cz-sb input::placeholder{color:var(--mut)}',
      '#sx-mn .cz-card{width:100%;margin:0 0 16px;border-radius:26px}',
      '#sx-mn .cz-none{display:none;text-align:center;color:var(--mut);padding:40px 20px;font-size:16px}'
    ].join(''); document.head.appendChild(st) }
    var hb = $('.sx-fph b', menu); if (hb) hb.textContent = 'Settings';
    var rows = [].slice.call(list.querySelectorAll('.sx-mi')), out = rows.filter(function (r) { return r.hasAttribute('data-lo') }), items = rows.filter(function (r) { return !r.hasAttribute('data-lo') });
    var g = document.createElement('div'); g.className = 'cz-grp'; items.forEach(function (r) { g.appendChild(r) });
    var card = $('.cz-card', list); if (card) card.after(g); else list.insertBefore(g, list.firstChild);
    var o = document.createElement('div'); o.className = 'cz-out'; out.forEach(function (r) { o.appendChild(r) }); list.appendChild(o);
    var none = document.createElement('div'); none.className = 'cz-none'; none.textContent = 'No settings match your search.'; list.insertBefore(none, o);
    var sb = document.createElement('label'); sb.className = 'cz-sb'; sb.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--mut)" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input type="search" placeholder="Search settings" aria-label="Search settings" autocomplete="off" autocapitalize="none">';
    menu.appendChild(sb);
    var inp = $('input', sb);
    inp.oninput = function () {
      var q = inp.value.trim().toLowerCase(), n = 0;
      items.forEach(function (r) { var m = !q || r.textContent.toLowerCase().indexOf(q) >= 0; r.style.display = m ? '' : 'none'; if (m) n++ });
      var c = $('.cz-card', list), cm = !q || /customize|personality|memory|email|calendar|contacts|location|wallet|passwords/.test(q) || (c && c.textContent.toLowerCase().indexOf(q) >= 0); if (c) { c.style.display = cm ? '' : 'none'; if (cm) n++ }
      g.style.display = items.some(function (r) { return r.style.display !== 'none' }) ? '' : 'none'; none.style.display = n ? 'none' : 'block'; o.style.display = q ? 'none' : ''
    }
  }
  new MutationObserver(function (ms) { for (var i = 0; i < ms.length; i++) for (var j = 0; j < ms[i].addedNodes.length; j++) { var n = ms[i].addedNodes[j]; if (n.nodeType === 1 && n.id === 'sx-mn') { addCard(n); restyleMenu(n) } } }).observe(document.body, { childList: true });
  window.dxCustomize = { open: open, go: function (p) { go(p) } };
})();
