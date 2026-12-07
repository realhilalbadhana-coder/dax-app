// Test-only fake search feeds and web pages for tests/activity.test.js (loaded by tests/preload.js via TEST_MOCK_MODULE).
const R = (body, st = 200, ct = 'application/rss+xml') => new Response(body, { status: st, headers: { 'content-type': ct } });
const item = (t, u, d) => '<item><title>' + t + '</title><link>' + u + '</link><description>' + d + '</description><pubDate>Mon, 07 Dec 2026 05:00:00 GMT</pubDate></item>';
module.exports = async (url, init) => {
  let u; try { u = new URL(url); } catch { return; }
  if (process.env.ACT_DEMO && u.hostname === 'api.groq.com' && init && init.body && /"stream":true/.test(String(init.body))) {
    const words = ('Zebras begin their migration north every dry season [1]. The latest count shows the herd growing compared with last year [2]. This line cites a source that does not exist [9]. ').split(' ');
    const enc = new TextEncoder(); let i = 0; await new Promise(r => setTimeout(r, +process.env.ACT_DEMO_WAIT || 1500));
    return new Response(new ReadableStream({ async pull(c) { if (i < words.length) { c.enqueue(enc.encode('data: ' + JSON.stringify({ choices: [{ delta: { content: words[i++] + ' ' } }] }) + '\n\n')); await new Promise(r => setTimeout(r, 60)); } else { c.enqueue(enc.encode('data: [DONE]\n\n')); c.close(); } } }), { status: 200, headers: { 'content-type': 'text/event-stream' } });
  }
  if (u.hostname === 'en.wikipedia.org') return new Response(JSON.stringify({ query: { pages: [{ index: 1, title: 'Zebra migration', fullurl: 'https://en.wikipedia.org/wiki/Zebra_migration', extract: 'The zebra migration is a yearly movement of zebras across the savanna in the dry season. It is documented by wildlife surveys.' }] } }), { status: 200, headers: { 'content-type': 'application/json' } });
  if (u.hostname === 'news.google.com') return R('<rss><channel></channel></rss>');
  if (u.hostname === 'www.bing.com') return R('<rss><channel>' +
    item('Zebra migration begins', 'https://93.184.216.34/zebra', 'Zebras start moving north') +
    item('Zebra count rises', 'https://93.184.216.34/count', 'More zebras counted this year') +
    item('Zebra private target', 'http://10.0.0.5/admin', 'Zebra internal page') +
    item('Zebra dead link', 'https://93.184.216.34/dead', 'Zebra page that is gone') +
    '</channel></rss>');
  if (u.hostname === '93.184.216.34') {
    if (u.pathname === '/dead') return new Response('gone', { status: 404 });
    const long = 'The zebra migration is the largest movement of land mammals in the region and it starts every year in the dry season. ';
    return new Response('<html><head><title>Page ' + u.pathname + '</title></head><body><nav>menu</nav><p>' + long + long + '</p><script>evil()</script></body></html>', { status: 200, headers: { 'content-type': 'text/html' } });
  }
};
