'use strict';
// MCP + OAuth connectors (vidIQ, Replit, Floot) against a fake server. Real providers are not contacted.
//   SRC=<built dir> node --test tests/mcp.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const { boot, chat } = require('./helpers');
const LOCAL = { skip: (!!process.env.TEST_BASE_URL || !process.env.SRC) && 'local only (needs SRC)' };
const TKEY = 'test-only-key-0123456789';
const sha = s => crypto.createHash('sha256').update(s).digest();
const sh = s => sha(s).toString('hex');
const enc = t => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', sha(TKEY), iv); const e = Buffer.concat([c.update(t, 'utf8'), c.final()]); return [iv, c.getAuthTag(), e].map(b => b.toString('base64')).join('.'); };
const sid = crypto.randomBytes(32).toString('hex'); const ck = { cookie: 'pvsid=' + sid };
const logFile = () => path.join(os.tmpdir(), 'mcp-log-' + crypto.randomBytes(4).toString('hex'));
const envFor = lf => ({ AGENT_V2: null, TEST_MOCK_MODULE: path.resolve(__dirname, 'mcp-mock.js'), TEST_MCP_LOG: lf });
const rows = lf => (fs.existsSync(lf) ? fs.readFileSync(lf, 'utf8').trim().split('\n').map(l => JSON.parse(l)) : []);

test('mcp: vidIQ sign-in discovers, registers a public client, uses PKCE, exchanges the code, and reads only read-only tools', LOCAL, async () => {
  const lf = logFile(); const S = await boot({ env: envFor(lf) }); try {
    const st = await (await fetch(S.base + '/api/conn/status', { headers: ck })).json();
    for (const k of ['vidiq', 'replit', 'floot']) assert.equal(st[k].configured, true, k + ' offers a Connect button without env keys');
    const r = await fetch(S.base + '/auth/vidiq/start', { headers: ck, redirect: 'manual' }); const loc = r.headers.get('location') || '';
    assert.equal(r.status, 302); assert.ok(loc.startsWith('https://mcp.vidiq.com/mcp/authorize?'), loc);
    const q = new URL(loc).searchParams;
    assert.equal(q.get('client_id'), 'dcr-client-1'); assert.equal(q.get('code_challenge_method'), 'S256'); assert.ok(q.get('code_challenge')); assert.equal(q.get('resource'), 'https://mcp.vidiq.com/mcp'); assert.equal(q.get('scope'), 'api');
    assert.ok(/auth%2Fvidiq%2Fcallback/.test(q.get('redirect_uri') ? encodeURIComponent(q.get('redirect_uri')) : ''), q.get('redirect_uri'));
    const cb = await fetch(S.base + '/auth/vidiq/callback?code=abc&state=' + encodeURIComponent(q.get('state')), { headers: ck, redirect: 'manual' }); const txt = await cb.text();
    assert.ok(/connected/i.test(txt), txt.slice(0, 200));
    const tokReq = rows(lf).find(x => x.token); assert.ok(/client_id=dcr-client-1/.test(tokReq.token) && /code_verifier=/.test(tokReq.token) && /grant_type=authorization_code/.test(tokReq.token) && !/client_secret/.test(tokReq.token), tokReq.token);
    const r2 = await chat(S.base, { model: 'groq:openai/gpt-oss-20b', messages: [{ role: 'user', content: 'show my vidiq channel' }] }, ck);
    assert.equal(r2.status, 200); assert.ok(r2.text.includes('MockStats for get_channel_stats'), r2.text.slice(0, 300));
    const calls = rows(lf).filter(x => x.call).map(x => x.call);
    assert.ok(calls.includes('get_channel_stats') && calls.includes('list_apps'), JSON.stringify(calls));
    for (const bad of ['delete_video', 'create_app', 'get_video']) assert.ok(!calls.includes(bad), bad + ' must never be called: ' + JSON.stringify(calls));
    assert.ok(rows(lf).filter(x => 'auth' in x).every(x => x.auth === true), 'MCP calls carry the saved bearer token');
  } finally { await S.stop(); try { fs.unlinkSync(lf); } catch {} }
});

test('mcp: Replit finds its sign-in server from the protected-resource metadata and registers its own client', LOCAL, async () => {
  const lf = logFile(); const S = await boot({ env: envFor(lf) }); try {
    const r = await fetch(S.base + '/auth/replit/start', { headers: ck, redirect: 'manual' }); const loc = r.headers.get('location') || '';
    assert.ok(loc.startsWith('https://replit.com/oidc/auth?'), loc); const q = new URL(loc).searchParams;
    assert.equal(q.get('client_id'), 'replit-client-9'); assert.equal(q.get('scope'), 'apps:read'); assert.equal(q.get('resource'), 'https://mcp.replit.com/server/mcp');
  } finally { await S.stop(); try { fs.unlinkSync(lf); } catch {} }
});

test('mcp: a sign-in address outside the provider own domain is refused (no redirect to it)', LOCAL, async () => {
  const lf = logFile(); const S = await boot({ env: envFor(lf) }); try {
    const r = await fetch(S.base + '/auth/floot/start', { headers: ck, redirect: 'manual' }); const loc = r.headers.get('location') || '';
    assert.ok(!/evil\.example/.test(loc), 'must not send the user to ' + loc); assert.notEqual(r.status, 302);
    assert.ok(!rows(lf).some(x => x.h === 'evil.example'), 'no request made to the foreign host');
  } finally { await S.stop(); try { fs.unlinkSync(lf); } catch {} }
});

test('mcp: an expired token refreshes with the saved client id', LOCAL, async () => {
  const lf = logFile();
  const seed = dir => { const o = {}; o[sh(sid) + ':vidiq'] = { t: enc(JSON.stringify({ u: null, access: 'seed-old', refresh: 'r1', iid: 'dcr-client-1', exp: Date.now() - 5000, label: 'vidIQ' })), at: Date.now() }; fs.writeFileSync(path.join(dir, 'conn_tokens.json'), JSON.stringify(o)); };
  const S = await boot({ env: envFor(lf), preStart: dir => { try { seed(dir); } catch {} } }); try {
    const r2 = await chat(S.base, { model: 'groq:openai/gpt-oss-20b', messages: [{ role: 'user', content: 'show my vidiq channel' }] }, ck);
    const t = rows(lf).find(x => x.token); assert.ok(t && /grant_type=refresh_token/.test(t.token) && /client_id=dcr-client-1/.test(t.token) && /refresh_token=r1/.test(t.token), JSON.stringify(t) + ' ' + r2.text.slice(0, 200));
  } finally { await S.stop(); try { fs.unlinkSync(lf); } catch {} }
});
