'use strict';
// Dec 6 token connectors (brevo, toggl, bitly, devtoaccount, supabase, neon, cfapi) + per-plugin write grants.
// Fake hosts only (TEST_OK_HOSTS + TEST_MOCK_*): proves wiring, parsing, card-before-write and grant enforcement. NOT a real-provider test.
//   SRC=<built dir> node --test tests/newconnectors.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { boot, chat } = require('./helpers');
const LOCAL = { skip: (!!process.env.TEST_BASE_URL || !process.env.SRC) && 'local only (needs SRC)' };
const TKEY = 'test-only-key-0123456789';
const sha = s => crypto.createHash('sha256').update(s).digest();
const sh = s => sha(s).toString('hex');
const enc = t => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', sha(TKEY), iv); const e = Buffer.concat([c.update(t, 'utf8'), c.final()]); return [iv, c.getAuthTag(), e].map(b => b.toString('base64')).join('.'); };
const sid = crypto.randomBytes(32).toString('hex');
const ck = { cookie: 'pvsid=' + sid };
const post = (S, p, o) => fetch(S.base + p, { method: 'POST', headers: { 'content-type': 'application/json', ...ck }, body: JSON.stringify(o) }).then(async r => ({ status: r.status, j: await r.json().catch(() => ({})) }));
const get = (S, p) => fetch(S.base + p, { headers: ck }).then(async r => ({ status: r.status, j: await r.json().catch(() => ({})) }));
const hostEnv = h => 'TEST_MOCK_' + h.replace(/[^a-z0-9]/gi, '_').toUpperCase();
const MOCKS = {
  'api.brevo.com': '{"email":"mock@brevo.test","companyName":"MockCo","plan":[{"type":"free","credits":300}],"count":2,"contacts":[{"email":"alice@mock.test","createdAt":"2026-12-01T00:00:00Z"}],"id":991}',
  'api.track.toggl.com': '{"email":"mock@toggl.test","default_workspace_id":55,"id":777,"description":"MockTimer"}',
  'api-ssl.bitly.com': '{"login":"mockbitly","default_group_guid":"G1","link":"https://bit.ly/mock1","id":"bit.ly/mock1","long_url":"https://example.com/long","links":[{"link":"https://bit.ly/abc","long_url":"https://example.com/x","title":"MockLink"}]}',
  'dev.to': '{"username":"mockdev","id":42,"url":"https://dev.to/mockdev/draft-42"}',
  'api.supabase.com': '[{"id":"p1","name":"MockSupa","status":"ACTIVE_HEALTHY","region":"eu-west-1"}]',
  'console.neon.tech': '{"projects":[{"id":"n1","name":"MockNeon","region_id":"aws-us-east-2","pg_version":16}]}',
  'tasks.googleapis.com': '{"items":[{"id":"l1","title":"MockList","selfLink":"https://x"}],"id":"t1","title":"MockTaskTitle"}',
  'people.googleapis.com': '{"connections":[{"names":[{"displayName":"Mock Person"}],"emailAddresses":[{"value":"p@mock.test"}]}],"totalPeople":1}',
  'www.googleapis.com': '{"items":[{"id":"UC1","snippet":{"title":"MockChannel"},"statistics":{"subscriberCount":"5","videoCount":"2"}}]}',
  'api.spotify.com': '{"display_name":"MockSpot","id":"pl1","items":[{"name":"MockPlaylist","tracks":{"total":3},"artists":[{"name":"A"}]}],"external_urls":{"spotify":"https://open.spotify.com/playlist/pl1"}}',
  'api.zoom.us': '{"email":"mock@zoom.test","meetings":[{"topic":"MockMeeting","join_url":"https://zoom.us/j/1","start_time":"2026-12-07T10:00:00Z"}]}',
  'api.box.com': '{"login":"mock@box.test","entries":[{"type":"folder","name":"MockFolder"}]}',
  'api.calendly.com': '{"resource":{"name":"MockCal","uri":"https://api.calendly.com/users/U1","scheduling_url":"https://calendly.com/mock"},"collection":[{"name":"MockEvent","start_time":"2026-12-07T10:00:00Z","scheduling_url":"https://calendly.com/e"}]}',
  'public-api.wordpress.com': '{"username":"mockwp","display_name":"MockWpUser","sites":[{"ID":7,"name":"MockWpSite","URL":"https://mock.wordpress.com"}],"posts":[{"title":"MockWpPost","URL":"https://mock.wordpress.com/p","status":"publish"}]}',
  'blog.mock.test': '{"id":1,"name":"MockSelfHosted","roles":["administrator"],"title":{"rendered":"MockSelfPost"},"link":"https://blog.mock.test/p","status":"publish"}',
  'api.typeform.com': '{"total_items":1,"items":[{"title":"MockForm","last_updated_at":"2026-12-01T00:00:00Z"}]}',
  'api.webflow.com': '{"sites":[{"displayName":"MockSite","shortName":"mocksite"}]}',
  'login.mailchimp.com': '{"api_endpoint":"https://us1.api.mailchimp.com","accountname":"MockMC"}',
  'us1.api.mailchimp.com': '{"lists":[{"name":"MockAudience","stats":{"member_count":4}}]}',
  'api.hubapi.com': '{"id":"c1","results":[{"properties":{"email":"h@mock.test","firstname":"Mock"}}],"properties":{"email":"new@mock.test"}}',
  'www.strava.com': '{"firstname":"Mock","lastname":"Runner"}',
  'api.twitch.tv': '{"data":[{"id":"1","login":"mocktw","display_name":"MockTwitch","broadcaster_name":"Streamer"}]}',
  'api.ticktick.com': '[{"id":"p1","name":"MockProj"}]',
  'api.fitbit.com': '{"user":{"displayName":"MockFit"},"summary":{"steps":4321,"caloriesOut":2000,"veryActiveMinutes":10}}',
  'api.cloudflare.com': '{"success":true,"result":[{"id":"z1","name":"mockzone.test","status":"active","type":"A","content":"1.2.3.4"}]}',
};
const READS = [
  ['brevo', 'what is in my brevo?', 'alice@mock.test', 'Brevo'],
  ['toggl', 'what is on my toggl?', 'MockTimer', 'Toggl Track'],
  ['bitly', 'show my bitly links', 'MockLink', 'Bitly'],
  ['supabase', 'show my supabase projects', 'MockSupa', 'Supabase'],
  ['neon', 'show my neon projects', 'MockNeon', 'Neon'],
  ['cfapi', 'show my cloudflare token zones', 'mockzone.test', 'Cloudflare (API token)'],
  ['gtasks', 'show my google tasks', 'MockList', 'Google Tasks'],
  ['gcontacts', 'show my google contacts', 'Mock Person', 'Google Contacts'],
  ['youtube', 'show my youtube channel', 'MockChannel', 'YouTube'],
  ['spotify', 'what is on my spotify?', 'MockPlaylist', 'Spotify'],
  ['zoom', 'what is on my zoom?', 'MockMeeting', 'Zoom'],
  ['box', 'show my box files', 'MockFolder', 'Box'],
  ['calendly', 'what is on my calendly?', 'MockEvent', 'Calendly'],
  ['typeform', 'show my typeform forms', 'MockForm', 'Typeform'],
  ['wordpresscom', 'show my wordpress.com posts', 'MockWpPost', 'WordPress.com'],
  ['webflow', 'show my webflow sites', 'MockSite', 'Webflow'],
  ['mailchimp', 'show my mailchimp audiences', 'MockAudience', 'Mailchimp'],
  ['hubspot', 'show my hubspot contacts', 'h@mock.test', 'HubSpot'],
  ['strava', 'show my strava activities', 'Mock Runner', 'Strava'],
  ['twitch', 'who do I follow on twitch?', 'MockTwitch', 'Twitch'],
  ['ticktick', 'what is on my ticktick?', 'MockProj', 'TickTick'],
  ['fitbit', 'show my fitbit steps', '4321 steps', 'Fitbit'],
];
const OAUTH = ['wordpresscom','gtasks','gcontacts','youtube','spotify','zoom','box','calendly','typeform','webflow','mailchimp','hubspot','strava','twitch','ticktick','fitbit'];
const seedAll = dir => { const o = {}; for (const svc of [...READS.map(r => r[0]), 'devtoaccount', ...OAUTH]) o[sh(sid) + ':' + svc] = { t: enc(JSON.stringify({ u: null, access: 'fake-access-token-0123456789', label: svc })), at: Date.now() }; fs.writeFileSync(path.join(dir, 'conn_tokens.json'), JSON.stringify(o)); };
const READS_V2 = [['devtoaccount_read', 'devtoaccount']];
const baseEnv = () => { const env = { TEST_OK_HOSTS: Object.keys(MOCKS).join(',') }; for (const [h, m] of Object.entries(MOCKS)) env[hostEnv(h)] = m; return env; };

test('new connectors: every read handler returns the mocked data (legacy chat path)', LOCAL, async (t) => {
  const S = await boot({ env: { ...baseEnv(), AGENT_V2: null }, preStart: seedAll }); try {
    for (const [svc, msg, marker, name] of READS) await t.test(svc + ' read', async () => {
      const r = await chat(S.base, { model: 'groq:openai/gpt-oss-20b', messages: [{ role: 'user', content: msg }] }, ck);
      assert.equal(r.status, 200);
      assert.ok(!r.text.includes('lookup failed'), svc + ': ' + r.text.slice(0, 200));
      assert.ok(r.text.includes(marker), svc + ': marker "' + marker + '" in reply: ' + r.text.slice(0, 300));
    });
  } finally { await S.stop(); }
});

test('new connectors: devtoaccount read works through the v2 tool (legacy text routing prefers the public Dev.to connector)', LOCAL, async () => {
  const S = await boot({ env: { ...baseEnv(), AGENT_V2: '1', AGENTKIT_GAP_MS: '0' }, preStart: seedAll }); try {
    const r = await chat(S.base, { model: 'groq:openai/gpt-oss-120b', messages: [{ role: 'user', content: 'my dev.to account drafts @@step0=[{"name":"devtoaccount_read","args":{"q":"x"}}] @@say=Done.' }] }, ck);
    assert.equal(r.status, 200); assert.ok(r.text.includes('Read Dev.to account') || r.raw.includes('Dev.to account'), r.raw.slice(0, 400)); assert.ok(!r.raw.includes('not available right now') && !r.raw.includes('lookup failed'), r.raw.slice(0, 400));
  } finally { await S.stop(); }
});

test('new connectors: token connect validates against the provider and rejects a bad token', LOCAL, async () => {
  const env = { ...baseEnv(), AGENT_V2: null }; env[hostEnv('api.supabase.com')] = '{"message":"bad"}';
  const S = await boot({ env }); try {
    const bad = await post(S, '/api/conn/token', { service: 'supabase', token: 'x'.repeat(30) });
    assert.ok(bad.status >= 400 || !bad.j.ok, 'a non-list answer is refused: ' + JSON.stringify(bad));
    const ok = await post(S, '/api/conn/token', { service: 'neon', token: 'n'.repeat(30) });
    assert.equal(ok.j.ok, true, JSON.stringify(ok));
  } finally { await S.stop(); }
});

const svcName = { devtoaccount_create_draft: 'dev.to account draft', brevo_create_contact: 'brevo', toggl_start_timer: 'toggl', bitly_shorten: 'bitly', gtasks_create_task: 'google tasks', hubspot_create_contact: 'hubspot', ticktick_create_task: 'ticktick', spotify_create_playlist: 'spotify' };
const W = [
  ['brevo', 'brevo_create_contact', { email: 'new@mock.test', name: 'New' }, 'Brevo contact added', 'api.brevo.com'],
  ['toggl', 'toggl_start_timer', { description: 'MockTimer' }, 'Toggl timer started', 'api.track.toggl.com'],
  ['bitly', 'bitly_shorten', { url: 'https://example.com/long' }, 'https://bit.ly/mock1', 'api-ssl.bitly.com'],
  ['devtoaccount', 'devtoaccount_create_draft', { title: 'My draft', text: 'hi' }, 'DRAFT created (not published)', 'dev.to'],
  ['gtasks', 'gtasks_create_task', { title: 'MockTaskTitle' }, 'Google Tasks task added', 'tasks.googleapis.com'],
  ['hubspot', 'hubspot_create_contact', { email: 'new@mock.test', name: 'New Person' }, 'HubSpot contact created', 'api.hubapi.com'],
  ['ticktick', 'ticktick_create_task', { title: 'Tick it' }, 'TickTick task added', 'api.ticktick.com'],
  ['spotify', 'spotify_create_playlist', { name: 'Mock mix' }, 'PRIVATE playlist created', 'api.spotify.com'],
];
for (const mode of ['1']) test('new connector writes (v2, grants enforced): no grant -> refused; grant -> card; confirm executes once; revoke blocks confirm', LOCAL, async (t) => {
  const S = await boot({ env: { ...baseEnv(), [hostEnv('api.ticktick.com')]: '{"id":"tk1","title":"x"}', AGENT_V2: mode, DAX_WRITE_GRANTS: '1', AGENTKIT_GAP_MS: '0' }, preStart: seedAll }); try {
    const hits = h => S.blocked().filter(x => x === 'OK:' + h).length;
    const ask = (a, args, say) => chat(S.base, { model: 'groq:openai/gpt-oss-120b', messages: [{ role: 'user', content: 'please do it in my ' + (svcName[a] || '') + ' @@step0=' + JSON.stringify([{ name: a, args }]) + ' @@say=' + say }] }, ck);
    const st0 = await get(S, '/api/akit/grants'); assert.equal(st0.j.enforced, true); assert.ok(W.every(([svc]) => st0.j.services.some(z => z.svc === svc && !z.blocked)), 'write services listed: ' + JSON.stringify(st0.j));
    assert.ok(!st0.j.services.some(z => z.svc === 'slack' && !z.blocked), 'slack stays hard-blocked');
    assert.equal((await post(S, '/api/akit/grants', { service: 'slack', on: true })).status, 403, 'a blocked service cannot be granted');
    assert.equal((await post(S, '/api/akit/grants', { service: 'weather', on: true })).status, 400);
    for (const [svc, act, args, marker, host] of W) {
      await t.test(svc, async () => {
        const b0 = hits(host);
        const r1 = await ask(act, args, 'First');
        assert.ok(!r1.frames.some(f => f.action), svc + ': no card without a grant');
        assert.equal(hits(host), b0, svc + ': nothing reached the host without a grant');
        assert.equal((await post(S, '/api/akit/grants', { service: svc, on: true })).j.ok, true);
        const r2 = await ask(act, args, 'Second');
        const card = r2.frames.map(f => f.action).find(Boolean);
        assert.ok(card && /^ak_[a-f0-9]{18}$/.test(card.id), svc + ': card after grant: ' + r2.raw.slice(0, 300));
        const pre = hits(host);
        const ok = await post(S, '/api/akit/confirm', { id: card.id });
        assert.equal(ok.j.ok, true, svc + ': ' + JSON.stringify(ok.j));
        assert.ok(JSON.stringify(ok.j).includes(marker), svc + ': marker "' + marker + '": ' + JSON.stringify(ok.j).slice(0, 300));
        assert.ok(hits(host) > pre, svc + ': write reached the host only at confirm');
        assert.equal((await post(S, '/api/akit/confirm', { id: card.id })).status, 404, svc + ': replay refused');
        // revoke between card and confirm
        const r3 = await ask(act, args, 'Third'); const c3 = r3.frames.map(f => f.action).find(Boolean); assert.ok(c3, svc + ': second card');
        await post(S, '/api/akit/grants', { service: svc, on: false });
        const pre3 = hits(host);
        const rv = await post(S, '/api/akit/confirm', { id: c3.id });
        assert.equal(rv.status, 403, svc + ': confirm after revoke refused'); assert.equal(hits(host), pre3);
      });
    }
  } finally { await S.stop(); }
});

test('write grants are per user and opt-in: with enforcement off nothing changes; another session has no grants', LOCAL, async () => {
  const S = await boot({ env: { ...baseEnv(), AGENT_V2: '1', DAX_WRITE_GRANTS: '1' }, preStart: seedAll }); try {
    await post(S, '/api/akit/grants', { service: 'brevo', on: true });
    assert.deepEqual((await get(S, '/api/akit/grants')).j.grants, ['brevo']);
    const other = await fetch(S.base + '/api/akit/grants', { headers: { cookie: 'pvsid=' + crypto.randomBytes(32).toString('hex') } }).then(r => r.json());
    assert.deepEqual(other.grants, [], 'a different user does not inherit grants');
  } finally { await S.stop(); }
  const S2 = await boot({ env: { ...baseEnv(), AGENT_V2: '1' }, preStart: seedAll }); try {
    assert.equal((await get(S2, '/api/akit/grants')).j.enforced, false);
  } finally { await S2.stop(); }
});

test('one-tap connectors: without client keys the connect start is refused (no fake Connect); with keys it redirects to the provider with the right callback', LOCAL, async () => {
  const S = await boot({ env: { ...baseEnv(), AGENT_V2: '1' } }); try {
    const st = await get(S, '/api/conn/status');
    for (const k of OAUTH) assert.equal(st.j[k] && st.j[k].configured, false, k + ' is not configured without keys');
    const r = await fetch(S.base + '/auth/spotify/start', { headers: ck, redirect: 'manual' }); assert.equal(r.status, 302); assert.ok(/conn=unavailable/.test(r.headers.get('location')), 'refused: ' + r.headers.get('location'));
  } finally { await S.stop(); }
  const S2 = await boot({ env: { ...baseEnv(), AGENT_V2: '1', SPOTIFY_CLIENT_ID: 'cid123', SPOTIFY_CLIENT_SECRET: 'sec123', GOOGLE_CLIENT_ID: 'gid', GOOGLE_CLIENT_SECRET: 'gsec' } }); try {
    const r = await fetch(S2.base + '/auth/spotify/start', { headers: ck, redirect: 'manual' }); const loc = r.headers.get('location') || '';
    assert.ok(loc.startsWith('https://accounts.spotify.com/authorize?') && /client_id=cid123/.test(loc) && /redirect_uri=.*%2Fauth%2Fspotify%2Fcallback/.test(loc) && /state=/.test(loc), loc);
    const g = await fetch(S2.base + '/auth/gtasks/start', { headers: ck, redirect: 'manual' }); const gl = g.headers.get('location') || '';
    assert.ok(gl.startsWith('https://accounts.google.com/') && /tasks/.test(decodeURIComponent(gl)) && /auth%2Fgoogle%2Fcallback/.test(gl), gl);
  } finally { await S2.stop(); }
});

test('token-to-Connect (Dec 6): converted services use OAuth Connect, hidden ones refuse tokens, Discord stores the channel webhook', LOCAL, async () => {
  const S = await boot({ env: { TEST_OK_HOSTS: '', AGENT_V2: '1' } }); try {
    const st = await get(S, '/api/conn/status');
    for (const k of ['todoist', 'figma', 'netlify', 'supabase', 'discord']) { assert.equal(st.j[k].configured, false, k + ' not configured without keys'); assert.ok(!st.j[k].tokenType, k + ' no longer a token connector'); }
    for (const k of ['vercel', 'render', 'neon', 'cfapi', 'toggl', 'devtoaccount', 'stripe', 'brevo']) { assert.equal(st.j[k].hidden, true, k + ' hidden'); assert.equal(st.j[k].configured, false); }
    for (const k of ['telegram', 'ics']) assert.equal(st.j[k].tokenType, true, k + ' stays a guided paste');
    for (const k of ['todoist', 'figma', 'vercel', 'neon', 'render']) { const r = await post(S, '/api/conn/token', { service: k, token: 'a'.repeat(40) }); assert.equal(r.status, 400, k + ' token route refused'); }
    const r0 = await fetch(S.base + '/auth/todoist/start', { headers: ck, redirect: 'manual' }); assert.ok(/conn=unavailable/.test(r0.headers.get('location')));
  } finally { await S.stop(); }
  const env = { TEST_OK_HOSTS: 'discord.com', AGENT_V2: '1', TODOIST_CLIENT_ID: 'tid', TODOIST_CLIENT_SECRET: 'tsec', FIGMA_CLIENT_ID: 'fid', FIGMA_CLIENT_SECRET: 'fsec', NETLIFY_CLIENT_ID: 'nid', NETLIFY_CLIENT_SECRET: 'nsec', SUPABASE_CLIENT_ID: 'sid1', SUPABASE_CLIENT_SECRET: 'ssec', DISCORD_CLIENT_ID: 'did', DISCORD_CLIENT_SECRET: 'dsec' };
  env[hostEnv('discord.com')] = '{"access_token":"user-oauth-token","token_type":"Bearer","webhook":{"url":"https://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz0123456789","name":"general"}}';
  const S2 = await boot({ env }); try {
    const want = { todoist: 'https://todoist.com/oauth/authorize?', figma: 'https://www.figma.com/oauth?', netlify: 'https://app.netlify.com/authorize?', supabase: 'https://api.supabase.com/v1/oauth/authorize?', discord: 'https://discord.com/oauth2/authorize?' };
    let dloc = '';
    for (const [k, u] of Object.entries(want)) { const r = await fetch(S2.base + '/auth/' + k + '/start', { headers: ck, redirect: 'manual' }); const loc = r.headers.get('location') || ''; assert.ok(loc.startsWith(u) && /state=/.test(loc) && new RegExp('redirect_uri=.*%2Fauth%2F' + k + '%2Fcallback').test(loc), k + ': ' + loc); if (k === 'discord') dloc = loc; }
    assert.ok(/scope=webhook\.incoming/.test(dloc), dloc);
    const stt = new URL(dloc).searchParams.get('state');
    const cb = await fetch(S2.base + '/auth/discord/callback?code=abc&state=' + encodeURIComponent(stt), { headers: ck, redirect: 'manual' }); const txt = await cb.text(); assert.ok(/connected/i.test(txt) && !/failed/i.test(txt), txt.slice(0, 200));
    const st2 = await get(S2, '/api/conn/status'); assert.equal(st2.j.discord.connected, true); assert.ok(/Channel general/.test(st2.j.discord.label), JSON.stringify(st2.j.discord));
  } finally { await S2.stop(); }
});

test('wordpress self-hosted: token must be an https public site, user and application password; reads work', LOCAL, async () => {
  const S = await boot({ env: { ...baseEnv(), AGENT_V2: null } }); try {
    for (const bad of ['http://blog.mock.test user abcd efgh ijkl mnop', 'https://localhost user abcd efgh ijkl mnop', 'https://10.0.0.5 user abcd efgh ijkl mnop', 'https://blog.mock.test user short', 'https://user:pw@blog.mock.test user abcd efgh ijkl mnop', 'not a url']) {
      const r = await post(S, '/api/conn/token', { service: 'wordpress', token: bad });
      assert.ok(r.status >= 400 || !r.j.ok, 'refused: ' + bad + ' ' + JSON.stringify(r));
    }
    const ok = await post(S, '/api/conn/token', { service: 'wordpress', token: 'https://blog.mock.test admin abcd efgh ijkl mnop qrst uvwx' });
    assert.equal(ok.j.ok, true, JSON.stringify(ok));
    const r = await chat(S.base, { model: 'groq:openai/gpt-oss-20b', messages: [{ role: 'user', content: 'show my wordpress site posts' }] }, ck);
    assert.equal(r.status, 200); assert.ok(r.text.includes('MockSelfPost') || r.text.includes('MockSelfHosted'), r.text.slice(0, 300));
  } finally { await S.stop(); }
});
