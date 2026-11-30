/* DAX social: forced profile setup, unique @username, People (requests/contacts/find), @mention a contact's AI. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s) };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] }) };
  function api(path, body) {
    var o = body === undefined ? { credentials: 'same-origin' } : { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
    return fetch(path, o).then(function (r) { return r.json().catch(function () { return {} }).then(function (j) { return { ok: r.ok, st: r.status, j: j } }) }).catch(function () { return { ok: false, st: 0, j: { error: 'Network error' } } });
  }
  var css = '.sx-ov{position:fixed;inset:0;z-index:9000;background:var(--bg,#faf9f5);overflow:auto;-webkit-overflow-scrolling:touch;display:flex;justify-content:center}' +
    '.sx-card{width:100%;max-width:460px;padding:calc(env(safe-area-inset-top) + 22px) 20px 40px}' +
    '.sx-card h1{font-family:var(--serif,Georgia,serif);font-weight:500;font-size:27px;margin:6px 0 4px}.sx-sub{color:var(--mut,#6f6e69);font-size:14px;margin:0 0 16px}' +
    '.sx-f{margin:0 0 13px}.sx-f label{display:block;font-size:13px;font-weight:600;margin:0 0 5px}.sx-f input,.sx-f textarea{width:100%;border:1px solid var(--line,#e6e3d8);background:var(--s1,#fff);border-radius:12px;padding:11px 13px;font-size:15px;outline:none}' +
    '.sx-f input:focus,.sx-f textarea:focus{border-color:var(--ac,#c15f3c)}.sx-hint{font-size:12.5px;margin-top:5px;min-height:16px;color:var(--mut,#6f6e69)}.sx-hint.ok{color:var(--ok,#2f7d57)}.sx-hint.bad{color:var(--bad,#b3392f)}' +
    '.sx-chips{display:flex;gap:8px;flex-wrap:wrap}.sx-chip{padding:9px 15px;border-radius:999px;border:1px solid var(--line,#e6e3d8);background:var(--s1,#fff);font-size:14px}.sx-chip.on{background:var(--ac,#c15f3c);border-color:var(--ac,#c15f3c);color:#fff}' +
    '.sx-btn{width:100%;border-radius:12px;padding:13px;font-size:15.5px;font-weight:600;background:var(--ac,#c15f3c);color:#fff;margin-top:6px}.sx-btn[disabled]{opacity:.55}.sx-btn.sec{background:var(--s2,#f0eee6);color:var(--tx,#1f1e1d)}.sx-btn.sm{width:auto;padding:8px 14px;font-size:13.5px;margin:0;border-radius:10px}' +
    '.sx-dpw{display:flex;align-items:center;gap:14px;margin:0 0 14px}.sx-dp{width:76px;height:76px;border-radius:50%;background:var(--s2,#f0eee6) center/cover;display:grid;place-items:center;color:var(--mut,#6f6e69);font-size:12px;border:1px solid var(--line,#e6e3d8);flex:none}' +
    '.sx-top{display:flex;align-items:center;gap:8px;margin-bottom:6px}.sx-top b{font-size:18px;flex:1}.sx-x{width:38px;height:38px;border-radius:12px;font-size:22px;line-height:1}' +
    '.sx-tabs{display:flex;gap:6px;margin:10px 0 14px}.sx-tab{flex:1;padding:9px 6px;border-radius:10px;background:var(--s2,#f0eee6);font-size:14px;position:relative}.sx-tab.on{background:var(--tx,#1f1e1d);color:#fff}.sx-n{display:inline-block;min-width:18px;padding:0 5px;margin-left:5px;border-radius:9px;background:var(--ac,#c15f3c);color:#fff;font-size:11.5px;line-height:18px}' +
    '.sx-row{display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid var(--line,#e6e3d8)}.sx-av{width:44px;height:44px;border-radius:50%;background:var(--s2,#f0eee6) center/cover;flex:none;display:grid;place-items:center;font-weight:700;color:var(--mut,#6f6e69)}' +
    '.sx-who{flex:1;min-width:0}.sx-who b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sx-who small{color:var(--mut,#6f6e69)}.sx-acts{display:flex;gap:6px}.sx-empty{color:var(--mut,#6f6e69);text-align:center;padding:26px 8px;font-size:14px}' +
    '.sx-sw{display:flex;align-items:center;gap:12px;background:var(--s1,#fff);border:1px solid var(--line,#e6e3d8);border-radius:12px;padding:11px 13px;margin-bottom:6px}.sx-sw span{flex:1;font-size:13.5px}.sx-sw input{width:20px;height:20px;accent-color:var(--ac,#c15f3c)}' +
    '.sx-big{display:flex;flex-direction:column;align-items:center;text-align:center;gap:4px;padding:10px 0 14px}.sx-big .sx-av{width:96px;height:96px;font-size:30px}.sx-kv{display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid var(--line,#e6e3d8);font-size:14px}.sx-kv span:first-child{color:var(--mut,#6f6e69)}.sx-kv span:last-child{text-align:right;overflow-wrap:anywhere}' +
    '#sx-pop{position:fixed;z-index:8000;left:12px;right:12px;max-width:420px;background:var(--s1,#fff);border:1px solid var(--line,#e6e3d8);border-radius:14px;box-shadow:0 8px 28px rgba(0,0,0,.14);overflow:hidden}.sx-pi{display:flex;align-items:center;gap:10px;padding:9px 12px;width:100%;text-align:left}.sx-pi:hover,.sx-pi.on{background:var(--s2,#f0eee6)}.sx-pi .sx-av{width:30px;height:30px;font-size:13px}' +
    '.m.bot .sx-tag{font:600 12px system-ui,sans-serif;color:var(--ac,#c15f3c);margin:0 0 4px;display:block}.sx-bd{white-space:pre-wrap;overflow-wrap:anywhere}.sx-dot{position:absolute;top:6px;right:8px;min-width:17px;height:17px;border-radius:9px;background:var(--ac,#c15f3c);color:#fff;font-size:11px;line-height:17px;text-align:center;padding:0 4px}#d-people{position:relative}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var S = { me: null, lists: { incoming: [], outgoing: [], contacts: [] }, complete: false };
  function avatar(p, big) { return '<span class="sx-av"' + (p && p.dp ? ' style="background-image:url(' + esc(p.dp) + ')"' : '') + '>' + (p && p.dp ? '' : esc(((p && p.name) || '?').charAt(0).toUpperCase())) + '</span>' }

  /* ---------- forced profile ---------- */
  var gateOpen = false;
  function openGate() {
    if (gateOpen) return; gateOpen = true;
    var ov = document.createElement('div'); ov.className = 'sx-ov'; ov.id = 'sx-gate';
    ov.innerHTML = '<div class="sx-card"><h1>Complete your profile</h1><p class="sub sx-sub">DAX use karne se pehle profile poori karni hogi. DOB, contact number aur address sirf aapko dikhte hain, kisi aur ko nahi.</p>' +
      '<div class="sx-dpw"><div class="sx-dp" id="sx-dpv">DP</div><div><button type="button" class="sx-btn sec sm" id="sx-dpb">Photo chuno</button><input type="file" id="sx-dpf" accept="image/*" hidden><div class="sx-hint" id="sx-dph">Profile photo zaroori hai</div></div></div>' +
      '<div class="sx-f"><label>Full name</label><input id="sx-name" maxlength="60" autocomplete="name" placeholder="Aapka poora naam"></div>' +
      '<div class="sx-f"><label>Username</label><input id="sx-un" maxlength="20" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="e.g. hilal_k"><div class="sx-hint" id="sx-unh">3-20 letters, numbers ya _ . Ye unique hoga, doosre @username se aapse baat karenge.</div></div>' +
      '<div class="sx-f"><label>Date of birth</label><input id="sx-dob" type="date"></div>' +
      '<div class="sx-f"><label>Contact number</label><input id="sx-ph" type="tel" autocomplete="tel" placeholder="+91 ..."></div>' +
      '<div class="sx-f"><label>Address</label><textarea id="sx-ad" rows="2" maxlength="200" autocomplete="street-address" placeholder="Ghar / office ka address"></textarea></div>' +
      '<div class="sx-f"><label>Category</label><div class="sx-chips" id="sx-cat"><button type="button" class="sx-chip" data-c="personal">Personal</button><button type="button" class="sx-chip" data-c="organization">Organization</button><button type="button" class="sx-chip" data-c="student">Student</button></div></div>' +
      '<div class="sx-hint bad" id="sx-err"></div><button type="button" class="sx-btn" id="sx-save">Save and continue</button></div>';
    document.body.appendChild(ov);
    var dp = '', cat = '', unOk = false, tmr = null, seq = 0;
    $('#sx-dpb', ov).onclick = function () { $('#sx-dpf', ov).click() };
    $('#sx-dpf', ov).onchange = function (e) {
      var f = e.target.files && e.target.files[0]; if (!f) return; var h = $('#sx-dph', ov);
      var img = new Image(), url = URL.createObjectURL(f);
      img.onload = function () { var s = 256, c = document.createElement('canvas'); c.width = c.height = s; var x = c.getContext('2d'), m = Math.min(img.width, img.height); x.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, s, s); dp = c.toDataURL('image/jpeg', .85); URL.revokeObjectURL(url); $('#sx-dpv', ov).style.backgroundImage = 'url(' + dp + ')'; $('#sx-dpv', ov).textContent = ''; h.textContent = 'Photo set'; h.className = 'sx-hint ok' };
      img.onerror = function () { h.textContent = 'Ye photo khul nahi payi'; h.className = 'sx-hint bad' }; img.src = url;
    };
    Array.prototype.forEach.call(ov.querySelectorAll('.sx-chip'), function (b) { b.onclick = function () { cat = b.getAttribute('data-c'); Array.prototype.forEach.call(ov.querySelectorAll('.sx-chip'), function (x) { x.classList.toggle('on', x === b) }) } });
    var un = $('#sx-un', ov), unh = $('#sx-unh', ov);
    un.oninput = function () {
      un.value = un.value.toLowerCase().replace(/[^a-z0-9_]/g, ''); unOk = false; clearTimeout(tmr);
      if (un.value.length < 3) { unh.textContent = 'Kam se kam 3 characters'; unh.className = 'sx-hint'; return }
      unh.textContent = 'Check ho raha hai...'; unh.className = 'sx-hint'; var my = ++seq;
      tmr = setTimeout(function () { api('/api/social/check?u=' + encodeURIComponent(un.value)).then(function (r) { if (my !== seq) return; if (r.j.available) { unOk = true; unh.textContent = '@' + un.value + ' available hai'; unh.className = 'sx-hint ok' } else { unh.textContent = r.j.reason || r.j.error || 'Available nahi'; unh.className = 'sx-hint bad' } }) }, 350);
    };
    $('#sx-save', ov).onclick = function () {
      var err = $('#sx-err', ov), b = $('#sx-save', ov); err.textContent = '';
      var body = { name: $('#sx-name', ov).value, username: un.value, dob: $('#sx-dob', ov).value, phone: $('#sx-ph', ov).value, address: $('#sx-ad', ov).value, category: cat, dp: dp };
      if (!dp) return err.textContent = 'Profile photo (DP) lagao';
      if (!body.name.trim()) return err.textContent = 'Naam likho';
      if (!unOk) return err.textContent = 'Pehle available username chuno';
      if (!body.dob) return err.textContent = 'Date of birth chuno';
      if (!body.phone.trim()) return err.textContent = 'Contact number likho';
      if (!body.address.trim()) return err.textContent = 'Address likho';
      if (!cat) return err.textContent = 'Category chuno';
      b.disabled = true; b.textContent = 'Saving...';
      api('/api/social/profile', body).then(function (r) { b.disabled = false; b.textContent = 'Save and continue'; if (!r.ok) { err.textContent = r.j.error || 'Save nahi hua'; return } ov.remove(); gateOpen = false; S.complete = true; S.profile = { username: body.username, mention: true }; refresh() });
    };
  }

  /* ---------- state ---------- */
  var poll = null;
  function sheetOpen() { var s = $('#sheet'); return s && !s.hidden }
  function boot() {
    api('/api/auth/me').then(function (r) {
      var u = r.j && r.j.user; if (!u) { S.me = null; S.complete = false; return }
      S.me = u; if (S.complete) return;
      api('/api/social/profile').then(function (p) {
        S.complete = !!p.j.complete; S.profile = p.j.profile;
        if (!S.complete) { if (!sheetOpen() && !$('.sx-ov')) openGate() } else refresh();
      });
    });
  }
  function refresh() {
    if (!S.complete) return;
    api('/api/social/lists').then(function (r) { if (!r.ok) return; S.lists = r.j; var n = (r.j.incoming || []).length, d = $('#d-people'); if (d) { var b = d.querySelector('.sx-dot'); if (n) { if (!b) { b = document.createElement('span'); b.className = 'sx-dot'; d.appendChild(b) } b.textContent = n } else if (b) b.remove() } if (panel) drawPanel() });
  }
  function addNav() {
    var nav = $('.dnav'); if (!nav || $('#d-people')) return;
    var b = document.createElement('button'); b.className = 'dbtn'; b.id = 'd-people';
    b.innerHTML = '<svg class="i" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.7a3.5 3.5 0 010 6.6M18 14.3c2.2.6 3.7 2.5 3.7 5.7"/></svg><span>People</span>';
    b.onclick = function () { var sc = $('#scrim'); if (sc) sc.click(); if (!S.me) { var a = $('#d-acc'); if (a) a.click(); return } if (!S.complete) { boot(); return } openPanel('contacts') };
    var anchor = $('#d-conn'); nav.insertBefore(b, anchor || null);
  }

  /* ---------- People panel ---------- */
  var panel = null, tab = 'contacts', view = null;
  function openPanel(t) { tab = t || tab; view = null; if (!panel) { panel = document.createElement('div'); panel.className = 'sx-ov'; panel.id = 'sx-panel'; document.body.appendChild(panel) } drawPanel(); refresh() }
  function closePanel() { if (panel) { panel.remove(); panel = null } }
  function drawPanel() {
    if (!panel) return; var L = S.lists, inc = L.incoming || [], con = L.contacts || [], out = L.outgoing || [];
    var h = '<div class="sx-card"><div class="sx-top"><b>People</b><button class="sx-x" id="sx-close" aria-label="Close">&times;</button></div>';
    if (view) {
      h += '<button class="sx-btn sec sm" id="sx-back">&larr; Back</button><div class="sx-big">' + avatar(view) + '<b style="font-size:19px;margin-top:8px">' + esc(view.name) + '</b><small style="color:var(--mut)">@' + esc(view.username) + '</small></div>' +
        '<div class="sx-kv"><span>Email</span><span>' + (view.email ? esc(view.email) : 'not added') + '</span></div><div class="sx-kv"><span>Category</span><span style="text-transform:capitalize">' + esc(view.category || '') + '</span></div>' +
        '<button class="sx-btn" id="sx-chat">Chat with @' + esc(view.username) + "'s AI</button><button class=\"sx-btn sec\" id=\"sx-rm\">Remove contact</button></div>";
      panel.innerHTML = h; bindPanel(); return;
    }
    h += '<div class="sx-sw"><span>Mera <b>@' + esc((S.profile && S.profile.username) || '') + '</b> on hai: doosre mujhe dhoondh aur @mention kar sakte hain</span><input type="checkbox" id="sx-mt"' + (S.profile && S.profile.mention === false ? '' : ' checked') + '></div>';
    h += '<div class="sx-tabs"><button class="sx-tab' + (tab === 'contacts' ? ' on' : '') + '" data-t="contacts">Contacts</button><button class="sx-tab' + (tab === 'requests' ? ' on' : '') + '" data-t="requests">Requests' + (inc.length ? '<span class="sx-n">' + inc.length + '</span>' : '') + '</button><button class="sx-tab' + (tab === 'find' ? ' on' : '') + '" data-t="find">Find</button></div>';
    if (tab === 'contacts') h += con.length ? con.map(function (p) { return '<div class="sx-row" data-open="' + esc(p.username) + '" style="cursor:pointer">' + avatar(p) + '<div class="sx-who"><b>' + esc(p.name) + '</b><small>@' + esc(p.username) + '</small></div></div>' }).join('') : '<div class="sx-empty">Abhi koi contact nahi. Find me username se dhoondo aur request bhejo.</div>';
    if (tab === 'requests') {
      h += inc.length ? inc.map(function (p) { return '<div class="sx-row">' + avatar(p) + '<div class="sx-who"><b>' + esc(p.name) + '</b><small>@' + esc(p.username) + '</small></div><div class="sx-acts"><button class="sx-btn sm" data-acc="' + esc(p.username) + '">Accept</button><button class="sx-btn sec sm" data-rem="' + esc(p.username) + '">Remove</button></div></div>' }).join('') : '<div class="sx-empty">Koi nayi request nahi.</div>';
      if (out.length) h += '<div class="sx-hint" style="margin-top:16px">Bheji hui requests</div>' + out.map(function (p) { return '<div class="sx-row">' + avatar(p) + '<div class="sx-who"><b>' + esc(p.name) + '</b><small>@' + esc(p.username) + ' &middot; pending</small></div><div class="sx-acts"><button class="sx-btn sec sm" data-rem="' + esc(p.username) + '">Cancel</button></div></div>' }).join('');
    }
    if (tab === 'find') h += '<div class="sx-f"><input id="sx-q" placeholder="@username likho" autocapitalize="none" autocorrect="off" spellcheck="false"></div><div id="sx-res"></div>';
    panel.innerHTML = h + '</div>'; bindPanel();
  }
  function bindPanel() {
    var c = $('#sx-close', panel); if (c) c.onclick = closePanel;
    var bk = $('#sx-back', panel); if (bk) bk.onclick = function () { view = null; drawPanel() };
    var ch = $('#sx-chat', panel); if (ch) ch.onclick = function () { var u = view.username; closePanel(); var i = $('#in'); if (i) { i.value = '@' + u + ' '; i.focus(); i.dispatchEvent(new Event('input')) } };
    var rm = $('#sx-rm', panel); if (rm) rm.onclick = function () { if (!confirm('@' + view.username + ' ko contacts se hatana hai?')) return; api('/api/social/remove', { username: view.username }).then(function () { view = null; tab = 'contacts'; refresh(); drawPanel() }) };
    var mt = $('#sx-mt', panel); if (mt) mt.onchange = function () { api('/api/social/mention', { on: mt.checked }).then(function (r) { if (r.ok && S.profile) S.profile.mention = r.j.mention }) };
    Array.prototype.forEach.call(panel.querySelectorAll('.sx-tab'), function (b) { b.onclick = function () { tab = b.getAttribute('data-t'); drawPanel() } });
    Array.prototype.forEach.call(panel.querySelectorAll('[data-open]'), function (r) { r.onclick = function () { var u = r.getAttribute('data-open'); var p = (S.lists.contacts || []).filter(function (x) { return x.username === u })[0]; if (p) { view = p; drawPanel() } } });
    Array.prototype.forEach.call(panel.querySelectorAll('[data-acc]'), function (b) { b.onclick = function () { b.disabled = true; api('/api/social/accept', { username: b.getAttribute('data-acc') }).then(function () { refresh() }) } });
    Array.prototype.forEach.call(panel.querySelectorAll('[data-rem]'), function (b) { b.onclick = function () { b.disabled = true; api('/api/social/remove', { username: b.getAttribute('data-rem') }).then(function () { refresh() }) } });
    var q = $('#sx-q', panel); if (q) { var t = null; q.oninput = function () { clearTimeout(t); t = setTimeout(function () { doFind(q.value) }, 350) }; q.focus() }
  }
  function doFind(v) {
    var box = $('#sx-res', panel); if (!box) return; v = String(v || '').trim().replace(/^@/, '').toLowerCase();
    if (v.length < 3) { box.innerHTML = '<div class="sx-empty">Poora username likho (kam se kam 3 characters).</div>'; return }
    api('/api/social/find?q=' + encodeURIComponent(v)).then(function (r) {
      if (!$('#sx-res', panel)) return; var p = r.j.results && r.j.results[0];
      if (!p) { box.innerHTML = '<div class="sx-empty">Is username ka koi user nahi mila.</div>'; return }
      var act = p.state === 'contact' ? '<small>Contact</small>' : p.state === 'sent' ? '<small>Request bheji</small>' : p.state === 'incoming' ? '<button class="sx-btn sm" data-fa="1">Accept</button>' : '<button class="sx-btn sm" data-fr="1">Request bhejo</button>';
      box.innerHTML = '<div class="sx-row">' + avatar(p) + '<div class="sx-who"><b>' + esc(p.name) + '</b><small>@' + esc(p.username) + '</small></div><div class="sx-acts">' + act + '</div></div>';
      var b = box.querySelector('[data-fr]'); if (b) b.onclick = function () { b.disabled = true; api('/api/social/request', { username: p.username }).then(function (x) { b.outerHTML = '<small>' + (x.ok ? (x.j.state === 'contact' ? 'Contact ban gaya' : 'Request bhej di') : esc(x.j.error || 'Failed')) + '</small>'; refresh() }) };
      var a = box.querySelector('[data-fa]'); if (a) a.onclick = function () { a.disabled = true; api('/api/social/accept', { username: p.username }).then(function () { a.outerHTML = '<small>Contact ban gaya</small>'; refresh() }) };
    });
  }

  /* ---------- @mention ---------- */
  var pop = null, popIdx = 0, popList = [];
  function hidePop() { if (pop) { pop.remove(); pop = null } }
  function onInput() {
    var i = $('#in'); if (!i || !S.complete) return hidePop();
    var before = i.value.slice(0, i.selectionStart || 0), m = /(?:^|\s)@([a-z0-9_]*)$/i.exec(before); if (!m) return hidePop();
    var q = m[1].toLowerCase(); popList = (S.lists.contacts || []).filter(function (p) { return p.username.indexOf(q) === 0 || p.name.toLowerCase().indexOf(q) === 0 }).slice(0, 5);
    if (!popList.length) return hidePop(); popIdx = 0;
    if (!pop) { pop = document.createElement('div'); pop.id = 'sx-pop'; document.body.appendChild(pop) }
    var r = i.getBoundingClientRect(); pop.style.bottom = (window.innerHeight - r.top + 8) + 'px'; pop.style.left = Math.max(12, r.left) + 'px'; pop.style.right = 'auto'; pop.style.width = Math.min(380, window.innerWidth - 24) + 'px';
    pop.innerHTML = popList.map(function (p, k) { return '<button type="button" class="sx-pi' + (k === 0 ? ' on' : '') + '" data-k="' + k + '">' + avatar(p) + '<span class="sx-who"><b>' + esc(p.name) + '</b><small>@' + esc(p.username) + '</small></span></button>' }).join('');
    Array.prototype.forEach.call(pop.querySelectorAll('.sx-pi'), function (b) { b.onmousedown = b.ontouchstart = function (e) { e.preventDefault(); pick(+b.getAttribute('data-k')) } });
  }
  function pick(k) {
    var p = popList[k], i = $('#in'); if (!p || !i) return; var pos = i.selectionStart || 0, before = i.value.slice(0, pos), after = i.value.slice(pos);
    before = before.replace(/@[a-z0-9_]*$/i, '@' + p.username + ' '); i.value = before + after; i.setSelectionRange(before.length, before.length); hidePop(); i.focus(); i.dispatchEvent(new Event('input'));
  }
  function mentionOf(txt) {
    if (!S.complete) return null; var re = /(^|\s)@([a-z0-9_]{3,20})(?![a-z0-9_])/gi, m;
    while ((m = re.exec(txt || ''))) { var h = m[2].toLowerCase(); var ok = (S.lists.contacts || []).filter(function (p) { return p.username === h })[0]; if (ok) { var t = ((txt || '').slice(0, m.index) + ' ' + (txt || '').slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim(); return { to: ok, text: t || ('@' + h) } } }
    return null;
  }
  function addBubble(cls, html) { var box = $('#msgs'); if (!box) return null; document.body.classList.remove('home'); var d = document.createElement('div'); d.className = 'm ' + cls; d.innerHTML = html; box.appendChild(d); var ch = $('#chat'); if (ch) ch.scrollTop = ch.scrollHeight; return d }
  function sendMention(mn) {
    var i = $('#in'); var orig = i.value.trim(); i.value = ''; i.style.height = 'auto'; hidePop();
    addBubble('user', '<div class="bub">' + esc(orig) + '</div>');
    var bot = addBubble('bot', '<div class="body"><span class="sx-tag">@' + esc(mn.to.username) + "'s AI</span><div class=\"sx-bd\">...</div></div>");
    api('/api/social/ask', { username: mn.to.username, message: mn.text }).then(function (r) {
      var el = bot && bot.querySelector('.sx-bd'); if (!el) return;
      el.textContent = r.ok ? (r.j.reply || '(no reply)') : (r.j.error || 'Failed');
      var ch = $('#chat'); if (ch) ch.scrollTop = ch.scrollHeight;
    });
  }
  function hook() {
    var i = $('#in'), s = $('#send'); if (!i || !s || i.__sx) return; i.__sx = 1;
    i.addEventListener('input', onInput); i.addEventListener('blur', function () { setTimeout(hidePop, 150) });
    i.addEventListener('keydown', function (e) {
      if (pop) { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); popIdx = (popIdx + (e.key === 'ArrowDown' ? 1 : popList.length - 1)) % popList.length; Array.prototype.forEach.call(pop.querySelectorAll('.sx-pi'), function (b, k) { b.classList.toggle('on', k === popIdx) }); return } if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopImmediatePropagation(); pick(popIdx); return } if (e.key === 'Escape') { hidePop(); return } }
      if (e.key === 'Enter' && !e.shiftKey && !/Android|iPhone/i.test(navigator.userAgent)) { var mn = mentionOf(i.value); if (mn) { e.preventDefault(); e.stopImmediatePropagation(); sendMention(mn) } }
    }, true);
    s.addEventListener('click', function (e) { var mn = mentionOf(i.value); if (mn) { e.preventDefault(); e.stopImmediatePropagation(); sendMention(mn) } }, true);
  }

  function start() { addNav(); hook(); boot(); setInterval(function () { addNav(); hook(); if (!S.complete) boot(); else refresh() }, 45000); setInterval(function () { if (!S.complete) boot() }, 6000) }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(start, 400) }); else setTimeout(start, 400);
})();
