'use strict';
// Saving generated files to the user's own Google Drive ("DAX Files" folder): private, no permission calls, honest skips.
//   SRC=<built dir> node --test tests/drive-save.test.js
const { test } = require('node:test'); const assert = require('node:assert/strict'); const path = require('path');
process.env.TOKEN_KEY = process.env.TOKEN_KEY || 'test-only-key-0123456789';
const CN = require(process.env.SRC ? path.join(process.env.SRC, 'connectors.js') : path.join(__dirname, '..', '5-connectors.js'));
const save = CN.internal.driveSave; const T = { access: 'tok' }; const rec = { name: 'Report.pdf', ctype: 'application/pdf', buf: Buffer.from('%PDF-test') };
const mk = (folder, status) => { const calls = []; const f = async (url, init) => { init = init || {}; calls.push({ url: String(url), method: init.method || 'GET', body: init.body, headers: init.headers });
  const R = (code, j) => ({ ok: code < 300, status: code, json: async () => j });
  if (status && status !== 200) return R(status, {});
  if (/\/drive\/v3\/files\?q=/.test(url)) return R(200, { files: folder ? [{ id: 'F1' }] : [] });
  if (/\/drive\/v3\/files\?fields=id/.test(url) && init.method === 'POST') return R(200, { id: 'F2' });
  if (/upload\/drive\/v3\/files/.test(url)) return R(200, { id: 'D1', name: 'Report.pdf', webViewLink: 'https://drive.google.com/file/d/D1/view' });
  return R(404, {}); }; return { f, calls }; };
test('creates the folder when missing, uploads inside it, never changes sharing', async () => {
  const { f, calls } = mk(false); const r = await save('sid', rec, { t: T, fetch: f });
  assert.equal(r.ok, true); assert.match(r.link, /drive\.google\.com/);
  assert.ok(calls.some(c => c.method === 'POST' && /files\?fields=id/.test(c.url)), 'folder created');
  const up = calls.find(c => /upload\/drive/.test(c.url)); assert.ok(up, 'uploaded'); assert.match(Buffer.from(up.body).toString('latin1'), /"parents":\["F2"\]/);
  assert.ok(!calls.some(c => /permissions/.test(c.url)), 'no permission or sharing call'); assert.ok(calls.every(c => /^https:\/\/www\.googleapis\.com\//.test(c.url)), 'only Google hosts');
});
test('reuses an existing folder', async () => {
  const { f, calls } = mk(true); const r = await save('sid', rec, { t: T, fetch: f });
  assert.equal(r.ok, true); assert.ok(!calls.some(c => c.method === 'POST' && /files\?fields=id/.test(c.url)), 'no second folder'); assert.match(Buffer.from(calls.find(c => /upload\/drive/.test(c.url)).body).toString('latin1'), /"parents":\["F1"\]/);
});
test('old connection without the new permission: honest skip, nothing uploaded', async () => {
  const { f, calls } = mk(true, 403); const r = await save('sid', rec, { t: T, fetch: f });
  assert.equal(r.skipped, 'scope'); assert.ok(!calls.some(c => /upload\/drive/.test(c.url)));
});
test('not connected and kill switch', async () => {
  assert.equal((await save('nobody-sid', rec, { fetch: async () => { throw new Error('must not call'); } })).skipped, 'not_connected');
  process.env.DRIVE_SAVE = '0'; try { assert.equal((await save('sid', rec, { t: T, fetch: async () => { throw new Error('must not call'); } })).skipped, 'off'); } finally { delete process.env.DRIVE_SAVE; }
});
test('server error is reported as an error, not as saved', async () => {
  const { f } = mk(true, 500); const r = await save('sid', rec, { t: T, fetch: f }); assert.equal(r.skipped, 'error'); assert.ok(!r.ok);
});
test('wiring: gdrive asks for drive.file, create_file reports the Drive result', () => {
  const fs = require('fs'); const c = fs.readFileSync(path.join(__dirname, '..', '5-connectors.js'), 'utf8'); const a = fs.readFileSync(path.join(__dirname, '..', '11-agentkit.js'), 'utf8');
  assert.match(c, /gdrive:[^\n]*auth\/drive\.file/); assert.match(a, /driveSave/); assert.match(a, /NOT saved to Google Drive/);
});
test('wiring: attachments are copied to Drive without blocking, kill switch present', () => {
  const fs = require('fs'); const a = fs.readFileSync(path.join(__dirname, '..', '7-attach.js'), 'utf8');
  assert.match(a, /driveSave/); assert.match(a, /DRIVE_SAVE_UPLOADS/); assert.match(a, /out\.drive/);
});
