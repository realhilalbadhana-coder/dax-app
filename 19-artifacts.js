'use strict';
// Phase 8 part 1: artifact extraction, persistence and read API.
// The model writes <dax-artifact id=".." type=".." title=".." version="n" language="..">content</dax-artifact>
// (prompt in server.js ARTIFACT_PROMPT); this module parses completed replies, keeps version history per
// chat (art:<uid>:<chatId>), and serves it back to the app for rendering, preview and export.
const TYPES = new Set(['html', 'code', 'markdown', 'svg', 'mermaid']);
const MAX_IDS = 50, MAX_VERSIONS = 5, MAX_CONTENT = 100000;
const TAG = /<dax-artifact\s+([^>]*)>([\s\S]*?)<\/dax-artifact>/g;

function attrs(s) { const o = {}; const re = /([a-z]+)="([^"]*)"/g; let m; while ((m = re.exec(s))) o[m[1]] = m[2]; return o; }

function parse(text) {
  const out = []; if (!text) return out;
  TAG.lastIndex = 0; let m;
  while ((m = TAG.exec(text))) {
    const a = attrs(m[1]);
    const id = String(a.id || '').toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{0,59}$/.test(id)) continue;
    const type = String(a.type || '');
    if (!TYPES.has(type)) continue;
    const version = parseInt(a.version || '1', 10);
    if (!Number.isInteger(version) || version < 1 || version > 999) continue;
    let content = m[2];
    if (content.startsWith('\n')) content = content.slice(1);
    if (content.endsWith('\n')) content = content.slice(0, -1);
    if (!content.trim()) continue;
    out.push({ id, type, title: String(a.title || id).slice(0, 120), language: type === 'code' ? String(a.language || '').slice(0, 30) : undefined, version, content: content.slice(0, MAX_CONTENT) });
  }
  return out;
}

const key = (uid, chatId) => 'art:' + uid + ':' + chatId;
async function load(rc, uid, chatId) {
  try { const raw = await rc(['GET', key(uid, chatId)]); const j = raw ? JSON.parse(raw) : null; return j && j.items && typeof j.items === 'object' && !Array.isArray(j.items) ? j : { items: {} }; }
  catch { return { items: {} } };
}

// Parse one completed reply and merge what it declared. Returns the number of tags found (0 = nothing stored).
async function save(rc, uid, chatId, text) {
  const found = parse(text); if (!found.length) return 0;
  const st = await load(rc, uid, chatId);
  for (const a of found) {
    const cur = st.items[a.id];
    if (!cur) {
      st.items[a.id] = { id: a.id, type: a.type, title: a.title, language: a.language, latest: a.version, updatedAt: Date.now(), versions: [{ v: a.version, content: a.content, at: Date.now() }] };
    } else {
      if (a.version <= cur.latest) continue; // stale repeat or lower version: ignore
      cur.latest = a.version; cur.type = a.type; cur.title = a.title; cur.language = a.language; cur.updatedAt = Date.now();
      cur.versions.push({ v: a.version, content: a.content, at: Date.now() });
      cur.versions = cur.versions.slice(-MAX_VERSIONS);
    }
  }
  const ids = Object.keys(st.items);
  if (ids.length > MAX_IDS) { ids.sort((x, y) => (st.items[x].updatedAt || 0) - (st.items[y].updatedAt || 0)); for (const id of ids.slice(0, ids.length - MAX_IDS)) delete st.items[id]; }
  try { await rc(['SET', key(uid, chatId), JSON.stringify(st)]); } catch { return 0; }
  return found.length;
}

function latestContent(x) { const v = x.versions.find(v => v.v === x.latest) || x.versions[x.versions.length - 1]; return v ? v.content : ''; }
function listItems(st) {
  return Object.values(st.items)
    .map(x => ({ id: x.id, type: x.type, title: x.title, language: x.language, latest: x.latest, updatedAt: x.updatedAt, versions: x.versions.map(v => v.v), content: latestContent(x) }))
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

// GET /api/artifacts?chatId=X -> { items: [...] } (latest content included)
// GET /api/artifacts?chatId=X&id=Y&v=N -> one version { id, type, title, language, version, content } or 404
async function route(req, res, owner, rc) {
  const u = new URL(req.url, 'http://x');
  const chatId = String(u.searchParams.get('chatId') || '').replace(/[^a-z0-9]/gi, '').slice(0, 20);
  const j = (c, o) => { res.writeHead(c, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (!chatId) return j(400, { error: 'chatId required' });
  const st = await load(rc, owner, chatId);
  const id = String(u.searchParams.get('id') || '').toLowerCase();
  if (!id) return j(200, { items: listItems(st) });
  const it = st.items[id];
  if (!it) return j(404, { error: 'no such artifact' });
  const v = parseInt(u.searchParams.get('v') || String(it.latest), 10);
  const ver = it.versions.find(x => x.v === v);
  if (!ver) return j(404, { error: 'no such version' });
  return j(200, { id: it.id, type: it.type, title: it.title, language: it.language, version: ver.v, latest: it.latest, versions: it.versions.map(x => x.v), content: ver.content });
}

module.exports = { save, route, _parse: parse, MAX_IDS, MAX_VERSIONS, MAX_CONTENT };
