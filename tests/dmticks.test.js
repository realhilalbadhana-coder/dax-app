'use strict';
// Friend chat: seen/delivered ticks, forward by message id, deleted tombstone. Fake in-memory redis, no network.
// Run: SRC=<built dir> node --test tests/dmticks.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict'); const path = require('path');
const SRC = process.env.SRC || path.join(__dirname, '..'); const SOC = require(path.join(SRC, fs_exists('social.js') ? 'social.js' : '3-social.js'));
function fs_exists(f) { return require('fs').existsSync(path.join(SRC, f)) }
const kv = new Map(); const g = (k, t) => { if (!kv.has(k)) kv.set(k, t === 'h' ? new Map() : t === 'z' ? [] : t === 's' ? new Set() : null); return kv.get(k) };
async function rc(a) {
  const [c, k, ...r] = a;
  switch (c) {
    case 'GET': return kv.has(k) ? kv.get(k) : null; case 'SET': kv.set(k, String(r[0])); return 'OK'; case 'EXPIRE': return 1; case 'DEL': kv.delete(k); return 1;
    case 'INCR': { const n = (+kv.get(k) || 0) + 1; kv.set(k, String(n)); return n }
    case 'HSET': g(k, 'h').set(r[0], r[1]); return 1; case 'HGET': return g(k, 'h').get(r[0]) ?? null;
    case 'HMGET': return r.map(x => g(k, 'h').get(x) ?? null); case 'HDEL': r.forEach(x => g(k, 'h').delete(x)); return 1;
    case 'HGETALL': { const o = []; for (const [a1, b] of g(k, 'h')) o.push(a1, b); return o }
    case 'ZADD': { const z = g(k, 'z'); z.push([+r[0], r[1]]); z.sort((a1, b) => a1[0] - b[0]); return 1 }
    case 'ZRANGE': { const z = g(k, 'z').map(x => x[1]); let s = +r[0], e = +r[1]; if (s < 0) s = Math.max(0, z.length + s); if (e < 0) e = z.length + e; return z.slice(s, e + 1) }
    case 'ZREM': { const z = g(k, 'z'); r.forEach(x => { const i = z.findIndex(y => y[1] === x); if (i >= 0) z.splice(i, 1) }); return 1 } case 'ZCARD': return g(k, 'z').length;
    case 'SADD': g(k, 's').add(r[0]); return 1; case 'SREM': g(k, 's').delete(r[0]); return 1; case 'SMEMBERS': return [...g(k, 's')]; case 'SISMEMBER': return g(k, 's').has(r[0]) ? 1 : 0;
    default: throw new Error('fake redis: ' + c);
  }
}
SOC.init(rc, { tokenOf: req => req.headers.tok, sessUid: async t => t || null }, {}, null);
const call = async (uid, method, url, body) => { const req = { method, url, headers: { tok: uid } }; let code = 0, out = ''; const res = { writeHead(c) { code = c }, end(b) { out = b } }; await SOC.handle(req, res, body ? JSON.stringify(body) : ''); return { code, j: out ? JSON.parse(out) : null } };
test('ticks, forward, tombstone', async () => {
  for (const [id, h] of [['A', 'alice'], ['B', 'bob'], ['C', 'carol']]) { kv.set('handle:' + h, id); kv.set('prof:' + id, JSON.stringify({ handle: h, name: h, updated: 1, dob: '2000-01-01', phone: '1', address: 'x', category: 'c', dp: '1' })); }
  for (const [a, b] of [['A', 'B'], ['A', 'C']]) { g('scon:' + a, 's').add(b); g('scon:' + b, 's').add(a) }
  let r = await call('A', 'POST', '/api/social/dm/send', { username: 'bob', text: 'hi' }); assert.equal(r.code, 200, JSON.stringify(r.j)); assert.equal(r.j.message.status, 'sent'); const id1 = r.j.message.id;
  r = await call('A', 'GET', '/api/social/dm/list?u=bob'); assert.equal(r.j.messages[0].status, 'sent');
  r = await call('B', 'POST', '/api/social/dm/delivered', { username: 'alice' }); assert.equal(r.j.changed, true);
  r = await call('A', 'GET', '/api/social/dm/list?u=bob'); assert.equal(r.j.messages[0].status, 'delivered'); assert.equal(r.j.messages[0].me, true);
  r = await call('B', 'GET', '/api/social/dm/list?u=alice'); assert.equal(r.j.messages[0].status, undefined);
  const vB = r.j.v; r = await call('B', 'GET', '/api/social/dm/list?u=alice&v=' + vB); assert.equal(r.j.same, 1, 'no version churn after seen');
  r = await call('A', 'GET', '/api/social/dm/list?u=bob'); assert.equal(r.j.messages[0].status, 'seen');
  // forward a voice note + photo from bob chat to carol
  const img = 'data:image/jpeg;base64,AAAA', aud = 'data:audio/mp4;base64,BBBB';
  r = await call('B', 'POST', '/api/social/dm/send', { username: 'alice', img }); const imgId = r.j.message.id;
  r = await call('B', 'POST', '/api/social/dm/send', { username: 'alice', aud }); const audId = r.j.message.id;
  r = await call('A', 'POST', '/api/social/dm/forward', { username: 'carol', from: 'bob', id: imgId }); assert.equal(r.code, 200); assert.equal(r.j.message.img, true); assert.equal(r.j.message.fw, true);
  const nid = r.j.message.id; assert.equal(kv.get('dmi:A_C:' + nid), img);
  r = await call('A', 'POST', '/api/social/dm/forward', { username: 'carol', from: 'bob', id: audId }); assert.equal(r.j.message.aud, true); assert.equal(kv.get('dma:A_C:' + r.j.message.id), aud);
  r = await call('A', 'POST', '/api/social/dm/forward', { username: 'carol', from: 'bob', id: 'nope' }); assert.equal(r.code, 404);
  r = await call('A', 'POST', '/api/social/dm/forward', { username: 'alice', from: 'bob', id: imgId }); assert.equal(r.code, 403);
  // tombstone
  r = await call('B', 'POST', '/api/social/dm/unsend', { username: 'alice', id: imgId }); assert.equal(r.j.message.deleted, true); assert.equal(r.j.message.placeholder, 'You deleted this message');
  assert.equal(kv.has('dmi:A_B:' + imgId), false);
  r = await call('A', 'GET', '/api/social/dm/list?u=bob'); const t = r.j.messages.find(m => m.id === imgId); assert.equal(t.deleted, true); assert.equal(t.placeholder, 'This message was deleted'); assert.equal(t.img, false);
  r = await call('A', 'POST', '/api/social/dm/forward', { username: 'carol', from: 'bob', id: imgId }); assert.equal(r.code, 404);
  r = await call('A', 'POST', '/api/social/dm/react', { username: 'bob', id: imgId, emoji: 'x' }); assert.equal(r.code, 409);
  r = await call('A', 'POST', '/api/social/dm/unsend', { username: 'bob', id: id1 }); assert.equal(r.j.message.placeholder, 'You deleted this message');
});
