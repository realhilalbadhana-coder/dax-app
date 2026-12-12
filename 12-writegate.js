'use strict';
// Central write gateway. ONE server-side approval path for every connector write (legacy chat path and AGENT_V2).
//   propose()  -> runs the real writer in PREVIEW mode: its read-only lookups really run, the first mutating request is
//                 captured and stopped before it is sent. The card shows that exact request and the resources it resolved to.
//   confirm()  -> checks user + session ownership, expiry, the block list (again), claims the id (single use), then runs the
//                 writer in EXECUTE mode: the first mutating request must be identical to the one shown on the card.
//   cancel()   -> owner-only reject.
// Every step is audited (propose, approve, reject, expired, blocked, executed, failed). Nothing here executes before confirm.
const crypto = require('crypto');
const { AsyncLocalStorage } = require('async_hooks');

const TTL_S = 900;
const KEY = 'agentkit:prop:'; // same keyspace as the v2 cards, so a card id stays valid for one confirm path only
const als = new AsyncLocalStorage();

// Policy: every connector write must be classified here. Unclassified writes are refused (fail closed).
const TIER = {
  todoist_add_task: 1, raindrop_save_bookmark: 1, trello_create_card: 1, trello_move_card: 1, asana_create_task: 1, linear_create_issue: 1,
  clickup_create_task: 1, monday_create_item: 1, airtable_create_record: 1, gitlab_create_issue: 1, jira_create_issue: 1,
  dropbox_upload: 2, canva_create_design: 2, miro_create_board: 2, bitbucket_create_repo: 2, sentry_create_project: 2, vercel_create_project: 2,
  brevo_create_contact: 1, toggl_start_timer: 1, bitly_shorten: 1, devtoaccount_create_draft: 1, gtasks_create_task: 1, hubspot_create_contact: 1, ticktick_create_task: 1, spotify_create_playlist: 1,
  slack_post_message: 3, telegram_send_message: 3, discord_post_message: 3, notion_create_page: 3, // tier 3 is blocked by default
};

// Per-plugin write grants (Dec 6). The user switches write access on per plugin (Connections > plugin > Write access).
// Enforcement is opt-in by env (DAX_WRITE_GRANTS=1) so deploying the code changes nothing until the owner enables it.
// A grant never replaces the Confirm card: every write still shows its card. Redis down => fail closed.
const GKEY = 'wgrant:';
const grantsEnforced = () => process.env.DAX_WRITE_GRANTS === '1';
async function getGrants(uid) { try { const r = await deps.rc(['GET', GKEY + uid]); const o = r ? JSON.parse(r) : {}; return o && typeof o === 'object' ? o : {}; } catch { return null; } }
async function setGrant(uid, svc, on) {
  const X = I(); const ok = Object.values(X.WSVC).includes(svc) && X.services[svc];
  if (!ok) return { status: 400, body: { error: 'This plugin has no write actions.' } };
  if (on && Object.entries(X.WSVC).some(([a, s]) => s === svc && !X.BLOCKED_WRITES.has(a)) === false) return { status: 403, body: { error: 'Write access for this plugin is switched off by a server safety rule.' } };
  const g = await getGrants(uid); if (g === null) return { status: 503, body: { error: 'The settings store is unavailable. Try again in a minute.' } };
  if (on) g[svc] = Date.now(); else delete g[svc];
  try { await deps.rc(['SET', GKEY + uid, JSON.stringify(g)]); } catch { return { status: 503, body: { error: 'The settings store is unavailable. Try again in a minute.' } }; }
  await audit(uid, { kind: 'grant', svc, on: !!on });
  return { status: 200, body: { ok: true, svc, on: !!on } };
}
async function grantState(uid) {
  const X = I(); const g = await getGrants(uid); const svcs = {};
  for (const [a, s] of Object.entries(X.WSVC)) { if (!TIER[a]) continue; const e = svcs[s] || (svcs[s] = { svc: s, name: X.services[s].name, actions: [], blocked: true }); e.actions.push(a); if (!X.BLOCKED_WRITES.has(a)) e.blocked = false; }
  return { status: g === null ? 503 : 200, body: { enforced: grantsEnforced(), grants: g ? Object.keys(g) : [], services: Object.values(svcs) } };
}
async function grantOk(uid, svc) { if (!grantsEnforced()) return true; const g = await getGrants(uid); return !!(g && g[svc]); }

class PreviewStop extends Error { constructor(sig) { super('preview stop'); this.sig = sig; } }

const redactUrl = u => { try { const x = new URL(u); for (const k of [...x.searchParams.keys()]) if (/token|key|secret|auth|password/i.test(k)) x.searchParams.set(k, '***'); return x.origin + x.pathname + (x.search || ''); } catch { return String(u).slice(0, 200); } };
const sigOf = (method, url, init) => {
  const b = init && init.body; const h = (init && init.headers) || {};
  return { method, url: String(url), body: b == null ? '' : (typeof b === 'string' ? b : '[bytes:' + (b.length || b.byteLength || 0) + ']'), extra: String(h['Dropbox-API-Arg'] || h['dropbox-api-arg'] || '') };
};
const hashOf = s => crypto.createHash('sha256').update(JSON.stringify([s.method, s.url, s.body, s.extra])).digest('hex');
const isGraphqlRead = (url, body) => { if (!/graphql|api\.monday\.com/i.test(url) || typeof body !== 'string') return false; try { const q = String(JSON.parse(body).query || '').trim(); return q.startsWith('{') || /^query\b/i.test(q); } catch { return false; } };

let installed = false;
function installFetch() {
  if (installed) return; installed = true;
  const base = globalThis.fetch;
  globalThis.fetch = function (input, init) {
    const st = als.getStore(); if (!st) return base.apply(this, arguments);
    const url = typeof input === 'string' ? input : (input && input.url) || String(input);
    const method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    if (method === 'GET' || method === 'HEAD' || isGraphqlRead(url, init && init.body)) {
      return base.apply(this, arguments).then(r => { if (r && r.ok) { st.pend.push(r.clone().json().then(j => { st.reads.push(j); }).catch(() => {})); } return r; });
    }
    const sig = sigOf(method, url, init);
    if (st.mode === 'preview') { st.sent = sig; throw new PreviewStop(sig); }
    if (st.mode === 'execute') {
      if (st.used) { st.mismatch = true; throw new Error('This approval covers exactly one request; a second mutating request was stopped before it was sent. Ask DAX to prepare a fresh confirmation if another one is really needed.'); }
      if (st.expect !== hashOf(sig)) { st.mismatch = true; throw new Error('The request changed since the card was shown, so nothing was done. Ask DAX to prepare it again.'); }
      st.used = true; st.sent = sig;
    }
    return base.apply(this, arguments);
  };
  // Alternate-client guard (boss, Dec 5): inside a propose/confirm run, a mutating request through ANY other client
  // (raw http/https, undici) is stopped before it is sent. GET/HEAD lookups stay allowed, like fetch GETs.
  const guardRaw = (mod, fname) => {
    if (!mod || !mod[fname]) return; const baseFn = mod[fname];
    mod[fname] = function (url, opts) {
      const st = als.getStore();
      if (st) {
        const o = (typeof url === 'object' && url) ? url : (opts || {});
        const m = String(o.method || 'GET').toUpperCase();
        if (m !== 'GET' && m !== 'HEAD') throw new Error('A connector write tried to send a mutating request through a raw http/https/undici client instead of the guarded fetch path. It was stopped before anything was sent.');
      }
      return baseFn.apply(this, arguments);
    };
  };
  for (const mod of [require('http'), require('https')]) { guardRaw(mod, 'request'); guardRaw(mod, 'get'); }
  try { guardRaw(require('undici'), 'request'); } catch {}
}

// Names of the resources the request points at: any object seen in a lookup whose id appears as a whole token in the request.
function labelsFor(reads, sig) {
  const hay = sig.url + ' ' + sig.body + ' ' + sig.extra; const out = []; const seen = new Set(); let n = 0;
  const has = id => { const s = String(id); if (s.length < 3) return false; return new RegExp('(^|[^A-Za-z0-9])' + s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^A-Za-z0-9]|$)').test(hay); };
  const walk = (o, d) => {
    if (!o || typeof o !== 'object' || d > 6 || n++ > 4000) return;
    if (Array.isArray(o)) { for (const x of o) walk(x, d + 1); return; }
    const nm = o.name || o.title || o.path_with_namespace;
    if (typeof nm === 'string') for (const k of ['id', 'gid', 'key', 'slug']) if (o[k] !== undefined && has(o[k])) { const l = nm.slice(0, 80) + ' [' + o[k] + ']'; if (!seen.has(l)) { seen.add(l); out.push(l); } break; }
    for (const v of Object.values(o)) walk(v, d + 1);
  };
  for (const r of reads) walk(r, 0);
  return out.slice(0, 4);
}

let deps = null; // { rc, ident, I: () => connectors internal }
function init(d) { deps = d; installFetch(); }
const I = () => deps.I();

async function audit(uid, rec) {
  try { const k = 'agentkit:audit:' + (uid || 'anon'); await deps.rc(['RPUSH', k, JSON.stringify({ t: Date.now(), ...rec })]); await deps.rc(['LTRIM', k, -50, -1]); await deps.rc(['EXPIRE', k, '86400']); } catch {}
}
const bitsOf = a => { const bits = []; for (const k of ['title', 'name', 'content', 'text', 'desc', 'channel', 'list', 'card', 'board', 'url', 'due']) if (a && a[k]) bits.push(k + ': "' + String(a[k]).slice(0, 120) + '"'); return bits; };
const bodyPreview = b => { if (!b) return ''; try { return JSON.parse(b); } catch { return String(b).slice(0, 600); } };

async function propose({ uid, sid, action, args, source }) {
  const X = I(); const a = args && typeof args === 'object' ? args : {};
  if (!uid) { try { uid = await deps.ident(sid); } catch {} }
  const fail = async (code, message, extra) => { await audit(uid, { kind: 'reject', phase: 'propose', code, action, source }); return { ok: false, code, message, ...(extra || {}) }; };
  if (!sid || !uid) return fail('no_session', 'No valid session, so nothing was prepared.');
  if (!X.WA[action] || !X.WSVC[action]) return fail('unknown', 'Unknown action. Nothing was done.');
  const svc = X.WSVC[action]; const name = X.services[svc].name;
  if (X.BLOCKED_WRITES.has(action)) return fail('blocked', name + ' actions that post, send or create from chat are switched off by a server safety rule. Nothing was done.');
  if (!TIER[action]) return fail('unclassified', 'This write is not classified in the approval gateway, so it is refused. Nothing was done.');
  if (!(await grantOk(uid, svc))) return fail('no_grant', 'Write access for ' + name + ' is off. Switch it on in Connections > ' + name + ' > Write access, then ask again. Nothing was done.');
  const t0 = X.tok(sid, svc); if (!t0) return fail('not_connected', name + ' is not connected. Connect it in Connections first. Nothing was done.');
  let t; try { t = await X.refresh(sid, svc, t0); } catch { t = null; } if (!t) return fail('session_expired', name + ' session expired. Reconnect it in Connections. Nothing was done.');
  const st = { mode: 'preview', reads: [], pend: [], sent: null };
  try { await als.run(st, () => X.WA[action](t, a)); } catch (e) { if (!(e instanceof PreviewStop) && !st.sent) return fail('preview_failed', 'I could not prepare the ' + name + ' action: ' + String(e.message).slice(0, 200) + '. Nothing was done.'); }
  await Promise.all(st.pend);
  if (!st.sent) return fail('no_request', 'I could not determine what the ' + name + ' action would send, so it is refused. Nothing was done.');
  const labels = labelsFor(st.reads, st.sent);
  const id = 'ak_' + crypto.randomBytes(9).toString('hex');
  const rec = { v: 2, uid, sid, action, svc, args: a, sig: hashOf(st.sent), at: Date.now(), tier: TIER[action], source: source || '' };
  try { await deps.rc(['SET', KEY + id, JSON.stringify(rec), 'EX', String(TTL_S), 'NX']); } catch { return fail('store_down', 'The confirmation store is unavailable right now, so nothing was done. Please try again in a minute.'); }
  const bits = bitsOf(a);
  const summary = name + ' -> ' + action.replace(/_/g, ' ') + (bits.length ? ' (' + bits.join(', ') + ')' : '') + (labels.length ? ' | target: ' + labels.join('; ') : '');
  const preview = JSON.stringify({ target: labels, request: { method: st.sent.method, url: redactUrl(st.sent.url), body: bodyPreview(st.sent.body) }, args: a }, null, 2).slice(0, 1500);
  await audit(uid, { kind: 'propose', id, action, tier: TIER[action], source, target: labels.join('; ').slice(0, 200) });
  return { ok: true, id, summary, labels, card: { id, kind: 'tool', title: 'Confirm ' + name + ' action', summary, preview } };
}

async function load(uid, sid, id, op) {
  let raw = null; try { raw = await deps.rc(['GET', KEY + id]); } catch { return { status: 503, body: { error: 'confirmation store unavailable' } }; }
  if (!raw) { await audit(uid, { kind: 'expired', id, op }); return { status: 404, body: { error: 'This action expired or was already used. Ask DAX again to prepare a fresh one.' } }; }
  let p; try { p = JSON.parse(raw); } catch { return { status: 400, body: { error: 'corrupt proposal' } }; }
  if (p.uid !== uid || p.sid !== sid) { await audit(uid, { kind: 'reject', phase: op, code: 'ownership', id, action: p.action }); return { status: 403, body: { error: 'This confirmation belongs to a different session.', dbg: { pu: String(p.uid || '').slice(0, 12), cu: String(uid || '').slice(0, 12), ps: String(p.sid || '').slice(0, 14), cs: String(sid || '').slice(0, 14) } } }; } // the record is NOT consumed by a stranger
  return { p };
}

async function confirm(uid, sid, id) {
  const X = I(); const L = await load(uid, sid, id, 'confirm'); if (L.status) return L; const p = L.p;
  if (p.kind === 'webform') return webConfirm(uid, sid, id, p);
  if (p.kind === 'browseract') return browserConfirm(uid, sid, id, p);
  if (Date.now() - p.at > TTL_S * 1000) { try { await deps.rc(['DEL', KEY + id]); } catch {} await audit(uid, { kind: 'expired', id, action: p.action }); return { status: 404, body: { error: 'This action expired. Ask DAX again to prepare a fresh one.' } }; }
  if (!X.WA[p.action] || !X.services[p.svc]) return { status: 400, body: { error: 'unknown action' } };
  if (X.BLOCKED_WRITES.has(p.action) || !TIER[p.action] || TIER[p.action] === 3 && X.BLOCKED_WRITES.has(p.action)) { try { await deps.rc(['DEL', KEY + id]); } catch {} await audit(uid, { kind: 'confirm', id, action: p.action, ok: 'blocked' }); return { status: 403, body: { error: 'This write is switched off by a server safety rule. Nothing was done.' } }; }
  if (!(await grantOk(uid, p.svc))) { try { await deps.rc(['DEL', KEY + id]); } catch {} await audit(uid, { kind: 'confirm', id, action: p.action, ok: 'no_grant' }); return { status: 403, body: { error: 'Write access for this plugin was switched off. Nothing was done.' } }; }
  let n = 0; try { n = Number(await deps.rc(['DEL', KEY + id])); } catch { return { status: 503, body: { error: 'confirmation store unavailable' } }; }
  if (n !== 1) { await audit(uid, { kind: 'reject', phase: 'confirm', code: 'replay', id, action: p.action }); return { status: 404, body: { error: 'This action expired or was already used. Ask DAX again to prepare a fresh one.' } }; }
  await audit(uid, { kind: 'approve', id, action: p.action });
  const name = X.services[p.svc].name; const t0 = X.tok(sid, p.svc);
  if (!t0) { await audit(uid, { kind: 'confirm', id, action: p.action, ok: 'failed', err: 'not connected' }); return { status: 400, body: { error: name + ' is not connected any more. Reconnect it in Connections and ask again.' } }; }
  const st = { mode: 'execute', expect: p.sig, reads: [], pend: [], sent: null };
  try {
    const t = await X.refresh(sid, p.svc, t0);
    if (!t) { await audit(uid, { kind: 'confirm', id, action: p.action, ok: 'failed', err: 'session expired' }); return { status: 400, body: { error: name + ' session expired. Reconnect it in Connections.' } }; }
    const msg = await als.run(st, () => X.WA[p.action](t, p.args || {}));
    await audit(uid, { kind: 'confirm', id, action: p.action, ok: 'executed' });
    const um = String(msg).match(/https?:\/\/[^\s)"']+/);
    return { status: 200, body: { ok: true, text: String(msg).slice(0, 500), url: um ? um[0] : '' } };
  } catch (e) {
    await audit(uid, { kind: 'confirm', id, action: p.action, ok: 'failed', err: String(e.message).slice(0, 120), mismatch: !!st.mismatch });
    return { status: 200, body: { ok: false, error: name + ' action could not be completed: ' + String(e.message).slice(0, 200) } };
  }
}

// ---- web form submits (the light path) --------------------------------------------------------
// A public form POST is a write. This approval is bound to one destination and one payload: the exact URL and the exact
// field values are stored with the proposal, the card shows them in plain words, and the send uses only those stored
// values. A changed destination or a changed payload therefore cannot ride an older approval - the model has to prepare
// a fresh card. No approval, no send: the submit runs only through the runner below, which runs only from confirm().
let webRunner = null; // set by 11-agentkit.js: { check({url,fields,sid}) -> {ok,msg}, run({url,fields,sid}) -> {ok,text,url,msg} }
function setWebRunner(fn) { webRunner = fn; }
const WEB_TTL_S = 480; // shorter than the 10 minute read window, so an approved card can still run its submit

async function proposeWeb({ uid, sid, url, fields, pageFields }) {
  const fail = async (code, message) => { await audit(uid, { kind: 'reject', phase: 'propose', code, action: 'browse_submit' }); return { ok: false, code, message }; };
  if (!sid || !uid) return fail('no_session', 'No valid session, so nothing was prepared.');
  if (!webRunner || !webRunner.check) return fail('off', 'The form submit path is switched off. Nothing was sent.');
  const u = String(url || ''); const f = fields && typeof fields === 'object' && !Array.isArray(fields) ? fields : {};
  const chk = await webRunner.check({ url: u, fields: f, sid });
  if (!chk || !chk.ok) return fail('guard', (chk && chk.msg) || 'This form cannot be submitted. Nothing was sent.');
  const id = 'ak_' + crypto.randomBytes(9).toString('hex');
  const rec = { v: 3, kind: 'webform', uid, sid, url: u, fields: f, at: Date.now() };
  try { await deps.rc(['SET', KEY + id, JSON.stringify(rec), 'EX', String(WEB_TTL_S), 'NX']); } catch { return fail('store_down', 'The confirmation store is unavailable right now, so nothing was sent. Please try again in a minute.'); }
  const full = u.length > 300 ? u.slice(0, 300) + '...' : u; // scheme, host, path and query, exactly as it will be called
  let host = full; try { host = new URL(u).host; } catch {}
  const fromPage = Array.isArray(pageFields) ? pageFields.map(String) : [];
  const rows = Object.entries(f).map(([k, v]) => k + ': ' + String(v).replace(/\s+/g, ' ').slice(0, 160) + (fromPage.includes(k) ? ' (from the page)' : ''));
  const summary = 'This sends a form to ' + host + ' with ' + rows.length + ' value' + (rows.length === 1 ? '' : 's') + '. Check the address and every value below, then press Confirm.';
  const preview = 'Where it goes\n  ' + full + '\n\nWhat will be sent\n' + (rows.length ? rows.map(r => '  ' + r).join('\n') : '  (no values)') + '\n\nPress Confirm to send exactly this. Nothing is sent before you do.';
  await audit(uid, { kind: 'propose', id, action: 'browse_submit', target: full.slice(0, 200), fields: Object.keys(f).join(',').slice(0, 200) });
  return { ok: true, id, host, summary, card: { id, kind: 'tool', title: 'Confirm form submit', summary, preview } };
}

async function webConfirm(uid, sid, id, p) {
  if (p.via === 'browser') return browserConfirm(uid, sid, id, p); // same record, same confirm path, different runner
  if (Date.now() - p.at > WEB_TTL_S * 1000) { try { await deps.rc(['DEL', KEY + id]); } catch {} await audit(uid, { kind: 'expired', id, action: 'browse_submit' }); return { status: 404, body: { error: 'This approval expired, so nothing was sent. Ask DAX again to prepare a fresh one.' } }; }
  if (!webRunner || !webRunner.run) return { status: 503, body: { error: 'The form submit path is switched off. Nothing was sent.' } };
  const chk = webRunner.check ? await webRunner.check({ url: p.url, fields: p.fields, sid }) : { ok: true };
  if (!chk || !chk.ok) { try { await deps.rc(['DEL', KEY + id]); } catch {} await audit(uid, { kind: 'confirm', id, action: 'browse_submit', ok: 'refused' }); return { status: 403, body: { error: (chk && chk.msg) || 'This form cannot be submitted any more. Nothing was sent.' } }; }
  let n = 0; try { n = Number(await deps.rc(['DEL', KEY + id])); } catch { return { status: 503, body: { error: 'confirmation store unavailable' } }; }
  if (n !== 1) { await audit(uid, { kind: 'reject', phase: 'confirm', code: 'replay', id, action: 'browse_submit' }); return { status: 404, body: { error: 'This approval expired or was already used, so nothing was sent. Ask DAX again to prepare a fresh one.' } }; }
  await audit(uid, { kind: 'approve', id, action: 'browse_submit', target: String(p.url).slice(0, 200) });
  let r; try { r = await webRunner.run({ url: p.url, fields: p.fields, sid }); } catch (e) { r = { ok: false, msg: String((e && e.message) || 'failed').slice(0, 200) }; }
  await audit(uid, { kind: 'confirm', id, action: 'browse_submit', ok: r && r.ok ? 'executed' : 'failed' });
  if (r && r.ok) return { status: 200, body: { ok: true, text: r.text, url: r.url || '', cont: 'The approved form submit has already been sent, so do not submit it again. Here is the result:\n\n' + String(r.text || '').slice(0, 1200) } };
  return { status: 200, body: { ok: false, error: (r && r.msg) || 'The form submit did not complete.' } };
}

// ---- browser form submits ---------------------------------------------------------------------
// A click that submits a form in the real browser is the same write as a light form post, so it goes behind the same
// card: destination, the values the page currently holds, one use, and the click runs only from here.
let browserRunner = null; // set by 11-agentkit.js: { run({sid, action, index}) -> {ok, text, url, msg} }
function setBrowserRunner(fn) { browserRunner = fn; }

async function proposeBrowser({ uid, sid, host, url, label, fields, action, index }) {
  const fail = async (code, message) => { await audit(uid, { kind: 'reject', phase: 'propose', code, action: 'browser_submit' }); return { ok: false, code, message }; };
  if (!sid || !uid) return fail('no_session', 'No valid session, so nothing was prepared.');
  if (!browserRunner || !browserRunner.run) return fail('off', 'The browser submit path is switched off. Nothing was pressed.');
  const h = String(host || '').toLowerCase();
  if (!h) return fail('no_host', 'I could not tell where that click would send, so nothing was pressed. Tell the user plainly.');
  const f = fields && typeof fields === 'object' && !Array.isArray(fields) ? fields : {};
  const id = 'ak_' + crypto.randomBytes(9).toString('hex');
  const rec = { v: 3, kind: 'webform', via: 'browser', uid, sid, url: String(url || '').slice(0, 500), host: h, label: String(label || 'submit').replace(/\s+/g, ' ').slice(0, 60), fields: f, action: String(action || 'click'), index: index == null ? null : Number(index), at: Date.now() };
  try { await deps.rc(['SET', KEY + id, JSON.stringify(rec), 'EX', String(WEB_TTL_S), 'NX']); } catch { return fail('store_down', 'The confirmation store is unavailable right now, so nothing was pressed. Please try again in a minute.'); }
  const rows = Object.entries(f).map(([k, v]) => k + ': ' + String(v).replace(/\s+/g, ' ').slice(0, 160));
  const summary = 'This presses "' + rec.label + '" on ' + h + ', which sends the form on that page. Check the page and every value below, then press Confirm.';
  const preview = 'Where it goes\n  ' + h + (rec.url ? ' - ' + rec.url : '') + '\n\nWhat will be sent\n' + (rows.length ? rows.map(r => '  ' + r).join('\n') : '  (the form on that page, with no values I can list)') + '\n\nPress Confirm to send exactly this. Nothing is sent before you do.';
  await audit(uid, { kind: 'propose', id, action: 'browser_submit', target: h.slice(0, 200) });
  return { ok: true, id, host: h, summary, card: { id, kind: 'tool', title: 'Confirm form submit', summary, preview } };
}

async function browserConfirm(uid, sid, id, p) {
  if (Date.now() - p.at > WEB_TTL_S * 1000) { try { await deps.rc(['DEL', KEY + id]); } catch {} await audit(uid, { kind: 'expired', id, action: 'browser_submit' }); return { status: 404, body: { error: 'This approval expired, so nothing was pressed. Ask DAX again to prepare a fresh one.' } }; }
  if (!browserRunner || !browserRunner.run) return { status: 503, body: { error: 'The browser submit path is switched off. Nothing was pressed.' } };
  let n = 0; try { n = Number(await deps.rc(['DEL', KEY + id])); } catch { return { status: 503, body: { error: 'confirmation store unavailable' } }; }
  if (n !== 1) { await audit(uid, { kind: 'reject', phase: 'confirm', code: 'replay', id, action: 'browser_submit' }); return { status: 404, body: { error: 'This approval expired or was already used, so nothing was pressed. Ask DAX again to prepare a fresh one.' } }; }
  await audit(uid, { kind: 'approve', id, action: 'browser_submit', target: String(p.host || '').slice(0, 200) });
  let r; try { r = await browserRunner.run({ sid, action: p.action, index: p.index }); } catch (e) { r = { ok: false, msg: String((e && e.message) || 'failed').slice(0, 200) }; }
  await audit(uid, { kind: 'confirm', id, action: 'browser_submit', ok: r && r.ok ? 'executed' : 'failed' });
  if (r && r.ok) return { status: 200, body: { ok: true, text: String(r.text || ''), url: r.url || '', cont: 'The approved form submit has already been sent, so do not press it again. Here is the result:\n\n' + String(r.text || '').slice(0, 1200) } };
  return { status: 200, body: { ok: false, error: (r && r.msg) || 'The form submit did not complete.' } };
}

async function cancel(uid, sid, id) {
  const L = await load(uid, sid, id, 'cancel'); if (L.status === 403 || L.status === 503) return L; if (L.status) return { status: 200, body: { ok: true } };
  try { await deps.rc(['DEL', KEY + id]); } catch {}
  await audit(uid, { kind: 'reject', phase: 'cancel', code: 'user_cancel', id, action: L.p.action });
  return { status: 200, body: { ok: true } };
}

module.exports = { init, propose, proposeWeb, proposeBrowser, setBrowserRunner, setWebRunner, confirm, cancel, grantState, setGrant, grantsEnforced, TIER, TTL_S, WEB_TTL_S, _internal: { als, hashOf, labelsFor, sigOf } };
