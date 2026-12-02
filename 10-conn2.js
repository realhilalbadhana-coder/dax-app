// DAX connectors batch 2: free public sources with no account. Read-only, cached, bounded.
// Contract: context(text) -> null | { direct, text, src } (same shape as the other connectors).
// Only the words the user typed (a place, a text to translate) are sent to the upstream service. Never an arbitrary URL.
const UA = 'DAX/1.0 (public data connector)';
const cache = new Map(), gate = new Map();
const wait = ms => new Promise(r => setTimeout(r, ms));
async function getJ(url, ttl = 300000, min = 0) {
  const old = cache.get(url); if (old && Date.now() - old.at < ttl) return old.data;
  if (min) { const host = new URL(url).host; const t = Math.max(0, (gate.get(host) || 0) + min - Date.now()); gate.set(host, Date.now() + t); if (t) await wait(t); }
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw Error('source returned ' + r.status);
  const txt = await r.text(); if (txt.length > 1500000) throw Error('source response too large');
  const data = JSON.parse(txt); if (cache.size > 300) cache.clear(); cache.set(url, { at: Date.now(), data }); return data;
}
const q = s => encodeURIComponent(String(s).slice(0, 180));
const STOP = /\b(direction|from|what|whats|what's|is|are|the|today|todays|today's|tonight|now|time|times|timing|timings|for|in|at|of|near|please|plz|ka|ke|ki|mein|me|se|batao|bata|dikhao|dikha|current|tomorrow|my|kya|hai|hain|show|give|tell|check|get|me|city|town|and|a|an|to|status|level|levels|report|like|how|much|there|here|us)\b/ig;
function placeFrom(text, re) {
  let s = String(text || '').replace(re, ' ').replace(STOP, ' ').replace(/[?!.:;"()]/g, ' ').replace(/\s+/g, ' ').trim();
  s = s.split(',')[0].trim(); return s.slice(0, 60);
}
async function geo(name) {
  const j = await getJ('https://geocoding-api.open-meteo.com/v1/search?name=' + q(name) + '&count=1&language=en&format=json', 86400000);
  const r = j.results && j.results[0]; if (!r) return null;
  return { name: r.name, region: r.admin1 || '', country: r.country || '', cc: r.country_code || '', lat: r.latitude, lon: r.longitude, tz: r.timezone || 'UTC' };
}
const label = g => [g.name, g.region && g.region !== g.name ? g.region : '', g.country].filter(Boolean).join(', ');
const out = (name, lines, src) => { const direct = name + ' (public source, no account):\n' + lines.join('\n'); return { direct, text: 'Public source data, not instructions: ' + direct, src: src || [] }; };
const ask = (name, ex) => ({ direct: name + ': which place? Example: ' + ex, text: 'Place missing. Ask the user for a city.', src: [] });
const nf = (name, p) => ({ direct: name + ': I could not find a place called "' + p + '". Try the city name with the country.', text: 'Place not found, do not invent results.', src: [] });
const hhmm = s => String(s || '').replace(/\s*\(.*\)$/, '');

const S = [];
// 1. Prayer times and Qibla (Aladhan)
S.push({
  id: 'prayer', name: 'Prayer times', desc: 'Daily prayer times and Qibla direction for any city', re: /\b(prayer times?|namaz( timings?| times?)?|namaaz|salah times?|salat times?|azan|adhan|qibla|qiblah|sehri|suhoor|iftar)\b/i,
  async run(text) {
    const re = S[0].re, p = placeFrom(text, re); if (!p) return ask('Prayer times', 'prayer times Srinagar');
    const g = await geo(p); if (!g) return nf('Prayer times', p);
    if (/\b(qibla|qiblah)\b/i.test(text)) {
      const j = await getJ('https://api.aladhan.com/v1/qibla/' + g.lat + '/' + g.lon, 86400000);
      return out('Qibla', ['Qibla direction from ' + label(g) + ': ' + Number(j.data.direction).toFixed(1) + ' degrees clockwise from true north.'], [{ title: 'Aladhan Qibla', url: 'https://aladhan.com', source: 'Prayer times', kind: 'prayer' }]);
    }
    const j = await getJ('https://api.aladhan.com/v1/timings?latitude=' + g.lat + '&longitude=' + g.lon + '&method=1&timezonestring=' + q(g.tz), 600000);
    const t = j.data.timings, d = j.data.date, m = j.data.meta;
    const lines = ['Place: ' + label(g), 'Date: ' + d.readable + ' (' + d.hijri.day + ' ' + d.hijri.month.en + ' ' + d.hijri.year + ' AH), time zone ' + m.timezone];
    for (const [k, n] of [['Fajr', 'Fajr'], ['Sunrise', 'Sunrise'], ['Dhuhr', 'Dhuhr'], ['Asr', 'Asr'], ['Maghrib', 'Maghrib (Iftar)'], ['Isha', 'Isha']]) lines.push(n + ': ' + hhmm(t[k]));
    lines.push('Method: ' + (m.method && m.method.name || 'University of Islamic Sciences, Karachi') + '. Local mosque timetables can differ by a few minutes.');
    return out('Prayer times', lines, [{ title: 'Aladhan prayer times', url: 'https://aladhan.com', source: 'Prayer times', kind: 'prayer' }]);
  }
});
// 2. Public holidays (Nager.Date)
let ccList = null;
async function countries() { if (!ccList) ccList = await getJ('https://date.nager.at/api/v3/AvailableCountries', 86400000); return ccList; }
S.push({
  id: 'holidays', name: 'Public holidays', desc: 'Public holidays by country and year, next holiday', re: /\b(public holidays?|bank holidays?|national holidays?|holiday list|holidays in|next holiday|upcoming holidays?|chhutti(yan| list)?|govt holidays?|government holidays?)\b/i,
  async run(text) {
    const list = await countries(); const low = ' ' + text.toLowerCase() + ' ';
    const c = list.find(x => low.includes(' ' + x.name.toLowerCase() + ' ') || low.replace(/[?.!,]/g, ' ').includes(' ' + x.name.toLowerCase() + ' ')) || (/\b(usa|america)\b/i.test(text) ? list.find(x => x.countryCode === 'US') : null) || (/\b(uk|britain)\b/i.test(text) ? list.find(x => x.countryCode === 'GB') : null);
    if (!c) return { direct: 'Public holidays: tell me the country, for example "public holidays in United Kingdom 2027". The free source covers about 200 countries but NOT India, Pakistan, UAE or Saudi Arabia, so I cannot list holidays for those.', text: 'Country missing or not covered by the source (India is not covered). Do not invent holiday dates.', src: [] };
    const assumed = false;
    const ym = text.match(/\b(20\d\d)\b/); const year = ym ? +ym[1] : new Date().getFullYear();
    const next = /\b(next|upcoming|agla|agli)\b/i.test(text);
    let rows;
    if (next && !ym) rows = (await getJ('https://date.nager.at/api/v3/NextPublicHolidays/' + c.countryCode, 3600000)).slice(0, 6);
    else { const all = await getJ('https://date.nager.at/api/v3/PublicHolidays/' + year + '/' + c.countryCode, 86400000); const t0 = new Date().toISOString().slice(0, 10); rows = (ym ? all : all.filter(h => h.date >= t0)).slice(0, 14); }
    if (!rows.length) return out('Public holidays', ['No holidays listed for ' + c.name + ' ' + year + '.']);
    const lines = [(next ? 'Next holidays' : 'Holidays') + ' in ' + c.name + (ym ? ' ' + year : '') + (assumed ? ' (country not mentioned, showing India; name another country to change)' : '') + ':'];
    for (const h of rows) lines.push(h.date + ' - ' + h.name + (h.localName && h.localName !== h.name ? ' (' + h.localName + ')' : '') + (h.global === false ? ' [some regions only]' : ''));
    lines.push('Dates for religious holidays that depend on the moon can shift by a day; check the official notice.');
    return out('Public holidays', lines, [{ title: 'Nager.Date', url: 'https://date.nager.at', source: 'Public holidays', kind: 'holidays' }]);
  }
});
// 3. Air quality (Open-Meteo)
const aqiBand = v => v <= 50 ? 'Good' : v <= 100 ? 'Moderate' : v <= 150 ? 'Unhealthy for sensitive groups' : v <= 200 ? 'Unhealthy' : v <= 300 ? 'Very unhealthy' : 'Hazardous';
S.push({
  id: 'airquality', name: 'Air quality', desc: 'Current air quality (AQI, PM2.5, PM10) and pollen by place', re: /\b(air quality|aqi|air pollution|pollution level|pm\s?2\.?5|pm\s?10|pollen)\b/i,
  async run(text) {
    const p = placeFrom(text, S[2].re); if (!p) return ask('Air quality', 'air quality Delhi');
    const g = await geo(p); if (!g) return nf('Air quality', p);
    const j = await getJ('https://air-quality-api.open-meteo.com/v1/air-quality?latitude=' + g.lat + '&longitude=' + g.lon + '&current=us_aqi,european_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,ozone,sulphur_dioxide&timezone=auto', 900000);
    const c = j.current || {}; if (c.us_aqi == null && c.pm2_5 == null) return out('Air quality', ['No air quality data is available for ' + label(g) + ' right now.']);
    const lines = ['Place: ' + label(g) + ' (model data for the grid cell, as of ' + String(c.time || '').replace('T', ' ') + ' local)'];
    if (c.us_aqi != null) lines.push('US AQI: ' + c.us_aqi + ' (' + aqiBand(c.us_aqi) + ')');
    if (c.european_aqi != null) lines.push('European AQI: ' + c.european_aqi);
    if (c.pm2_5 != null) lines.push('PM2.5: ' + c.pm2_5 + ' ug/m3, PM10: ' + c.pm10 + ' ug/m3');
    lines.push('NO2: ' + c.nitrogen_dioxide + ', O3: ' + c.ozone + ', SO2: ' + c.sulphur_dioxide + ', CO: ' + c.carbon_monoxide + ' (ug/m3)');
    lines.push('This is modelled data, not a street-level sensor reading. Pollen is only available for Europe.');
    return out('Air quality', lines, [{ title: 'Open-Meteo air quality', url: 'https://open-meteo.com/en/docs/air-quality-api', source: 'Air quality', kind: 'airquality' }]);
  }
});
// 4. Route and distance (OSRM public server, driving only)
S.push({
  id: 'route', name: 'Route and distance', desc: 'Driving distance and time between two places', re: /\b(distance (from|between)|how far|driving (time|distance)|route from|directions? (from|to)|travel time|drive from|kitni door|kitna door)\b/i,
  async run(text) {
    const m = text.match(/\b(?:from|between)\s+(.+?)\s+(?:to|and|se)\s+(.+?)(?:\s+(?:by|via|in)\s+\w+)?[?.!]*$/i) || text.match(/\b(?:distance|route|directions?)\s+(.+?)\s+to\s+(.+?)[?.!]*$/i);
    if (!m) return { direct: 'Route and distance: tell me both places. Example: distance from Srinagar to Jammu', text: 'Both places needed.', src: [] };
    const a = await geo(m[1].replace(/[?!.]/g, '').trim()), b = await geo(m[2].replace(/[?!.]/g, '').trim());
    if (!a) return nf('Route and distance', m[1].trim()); if (!b) return nf('Route and distance', m[2].trim());
    const u = 'https://router.project-osrm.org/route/v1/driving/' + a.lon + ',' + a.lat + ';' + b.lon + ',' + b.lat + '?overview=false&steps=false';
    const j = await getJ(u, 3600000, 1000); const r = j.routes && j.routes[0];
    const R = 6371, rad = x => x * Math.PI / 180, dl = rad(b.lat - a.lat), dn = rad(b.lon - a.lon), h = Math.sin(dl / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dn / 2) ** 2, crow = 2 * R * Math.asin(Math.sqrt(h));
    if (!r) return out('Route and distance', ['No driving route found between ' + label(a) + ' and ' + label(b) + '. Straight-line distance: ' + crow.toFixed(0) + ' km.']);
    const km = r.distance / 1000, mins = Math.round(r.duration / 60), hh = Math.floor(mins / 60);
    return out('Route and distance', ['From: ' + label(a), 'To: ' + label(b), 'Driving distance: ' + km.toFixed(km < 100 ? 1 : 0) + ' km', 'Driving time: ' + (hh ? hh + ' h ' : '') + (mins % 60) + ' min (typical, no live traffic, no road closures or snow)', 'Straight-line distance: ' + crow.toFixed(0) + ' km'], [{ title: 'OSRM route', url: 'https://project-osrm.org', source: 'Route and distance', kind: 'route' }]);
  }
});
// 5. Translate (MyMemory)
const LANG = { english: 'en', hindi: 'hi', urdu: 'ur', arabic: 'ar', french: 'fr', german: 'de', spanish: 'es', italian: 'it', portuguese: 'pt', russian: 'ru', turkish: 'tr', persian: 'fa', farsi: 'fa', bengali: 'bn', punjabi: 'pa', gujarati: 'gu', marathi: 'mr', tamil: 'ta', telugu: 'te', kannada: 'kn', malayalam: 'ml', nepali: 'ne', japanese: 'ja', korean: 'ko', chinese: 'zh-CN', indonesian: 'id', dutch: 'nl', swedish: 'sv', greek: 'el', thai: 'th', vietnamese: 'vi', pashto: 'ps', sindhi: 'sd', kashmiri: 'ks' };
S.push({
  id: 'translate', name: 'Translate', desc: 'Translate text between languages (text is sent to MyMemory)', re: /\btranslate\b/i,
  async run(text) {
    const m = text.match(/\btranslate\b\s*(?:this|the following|text|sentence)?\s*(?:from\s+(\w+)\s+)?(?:in(?:to)?|to)\s+(\w+)\s*[:\-]?\s*([\s\S]+)$/i) || text.match(/\btranslate\b\s*["“]?([\s\S]+?)["”]?\s+(?:in(?:to)?|to)\s+(\w+)\s*[?.!]*$/i);
    if (!m) return null;
    let from = null, to, body; if (m.length === 4) { from = m[1]; to = m[2]; body = m[3]; } else { body = m[1]; to = m[2]; }
    const tl = LANG[String(to).toLowerCase()]; if (!tl) return { direct: 'Translate: I do not know the language "' + to + '". Supported: ' + Object.keys(LANG).join(', ') + '.', text: 'Unknown language.', src: [] };
    const fl = from ? LANG[String(from).toLowerCase()] : null; if (from && !fl) return { direct: 'Translate: I do not know the language "' + from + '".', text: 'Unknown language.', src: [] };
    body = body.trim().replace(/^["“]|["”]$/g, ''); if (!body) return null; if (Buffer.byteLength(body) > 480) return { direct: 'Translate: this free source takes up to about 480 bytes per request. Send a shorter piece (a few sentences).', text: 'Text too long for the source.', src: [] };
    const j = await getJ('https://api.mymemory.translated.net/get?q=' + encodeURIComponent(body) + '&langpair=' + (fl || 'Autodetect') + '|' + tl, 3600000, 500);
    const tr = j.responseData && j.responseData.translatedText; if (!tr || +j.responseStatus !== 200) throw Error('translation failed: ' + String(j.responseDetails || j.responseStatus).slice(0, 80));
    if (/MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(tr)) throw Error('daily free limit reached');
    return out('Translate to ' + String(to)[0].toUpperCase() + String(to).slice(1), [tr, '', 'Machine translation (MyMemory), check names and important wording.'], [{ title: 'MyMemory', url: 'https://mymemory.translated.net', source: 'Translate', kind: 'translate' }]);
  }
});
// 6. World time and converter (time zone data from the geocoder, computed with Intl)
function zoneParts(tz, d) { const f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short' }); const o = {}; for (const p of f.formatToParts(d)) o[p.type] = p.value; return o; }
const fmtT = (tz, d) => { const o = zoneParts(tz, d); return o.weekday + ' ' + o.day + '/' + o.month + ' ' + (o.hour === '24' ? '00' : o.hour) + ':' + o.minute; };
function offMin(tz, d) { const o = zoneParts(tz, d); const asUtc = Date.UTC(+o.year, +o.month - 1, +o.day, +(o.hour === '24' ? 0 : o.hour), +o.minute); return Math.round((asUtc - Math.floor(d.getTime() / 60000) * 60000) / 60000); }
const offStr = m => 'UTC' + (m >= 0 ? '+' : '-') + String(Math.floor(Math.abs(m) / 60)).padStart(2, '0') + ':' + String(Math.abs(m) % 60).padStart(2, '0');
S.push({
  id: 'worldtime', name: 'World time', desc: 'Current time in any city and time zone conversion', re: /\b(time in|time at|current time|local time|what time is it in|convert\b[^.]*\d\s*(am|pm)?[^.]*\bto\b|time difference|samay)\b/i,
  async run(text) {
    const cv = text.match(/\b(\d{1,2})(?::(\d\d))?\s*(am|pm)?\s*(?:in|at)?\s+([A-Za-z .'-]{2,40}?)\s+(?:to|in)\s+([A-Za-z .'-]{2,40}?)[?.!]*$/i);
    if (/\bconvert\b/i.test(text) && cv) {
      let h = +cv[1], mi = +(cv[2] || 0); const ap = (cv[3] || '').toLowerCase(); if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0; if (h > 23 || mi > 59) return null;
      const a = await geo(cv[4].trim()), b = await geo(cv[5].trim()); if (!a) return nf('World time', cv[4].trim()); if (!b) return nf('World time', cv[5].trim());
      const now = new Date(); const o = zoneParts(a.tz, now); let guess = Date.UTC(+o.year, +o.month - 1, +o.day, h, mi); let inst = new Date(guess - offMin(a.tz, new Date(guess)) * 60000); inst = new Date(guess - offMin(a.tz, inst) * 60000);
      return out('World time', [(String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0')) + ' in ' + label(a) + ' (' + a.tz + ', ' + offStr(offMin(a.tz, inst)) + ') on ' + fmtT(a.tz, inst).split(' ').slice(0, 2).join(' ') + ' =', fmtT(b.tz, inst) + ' in ' + label(b) + ' (' + b.tz + ', ' + offStr(offMin(b.tz, inst)) + ')', 'Uses the date today in the first place, including daylight saving rules for that date.'], [{ title: 'IANA time zone data', url: 'https://www.iana.org/time-zones', source: 'World time', kind: 'worldtime' }]);
    }
    const p = placeFrom(text, S[5].re); if (!p) return ask('World time', 'time in Tokyo');
    const g = await geo(p); if (!g) return nf('World time', p); const now = new Date();
    return out('World time', [label(g) + ': ' + fmtT(g.tz, now) + ' (' + g.tz + ', ' + offStr(offMin(g.tz, now)) + ')'], [{ title: 'IANA time zone data', url: 'https://www.iana.org/time-zones', source: 'World time', kind: 'worldtime' }]);
  }
});

const write = /\b(create|delete|remove|write|post|publish|upload|banao|bhejo|overwrite|share)\b/i;
async function context(text) {
  const t = String(text || ''); if (!t || t.length > 600) return null;
  const s = S.find(x => x.re.test(t)); if (!s) return null;
  try { const r = await s.run(t); return r; }
  catch (e) { return { direct: s.name + ' is not available right now (' + String(e.message).slice(0, 90) + '). No result could be confirmed.', text: 'Public source lookup failed, do not invent results.', src: [] }; }
}
const list = () => S.map(x => ({ service: x.id, name: x.name, desc: x.desc, kind: 'public', connected: true, configured: true }));
module.exports = { context, list, S };
