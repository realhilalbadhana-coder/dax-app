try { require('dns').setDefaultResultOrder('ipv4first'); } catch {}
// Open-Meteo weather (no key). Free tier is non-commercial. Cached 12 min per location.
const RE = /\b(weather|mausam|mosam|temperature|temp|barish|baarish|rain|forecast|humidity|garmi|sardi|thand|snow|baraf|barf)\b/i;
const CODES = { 0: 'clear sky', 1: 'mainly clear', 2: 'partly cloudy', 3: 'overcast', 45: 'fog', 48: 'rime fog', 51: 'light drizzle', 53: 'drizzle', 55: 'heavy drizzle', 56: 'freezing drizzle', 57: 'freezing drizzle', 61: 'light rain', 63: 'rain', 65: 'heavy rain', 66: 'freezing rain', 67: 'freezing rain', 71: 'light snow', 73: 'snow', 75: 'heavy snow', 77: 'snow grains', 80: 'light showers', 81: 'showers', 82: 'violent showers', 85: 'snow showers', 86: 'heavy snow showers', 95: 'thunderstorm', 96: 'thunderstorm with hail', 99: 'thunderstorm with heavy hail' };
const cache = new Map(); let minute = [], hour = [];
const ok = () => { const n = Date.now(); minute = minute.filter(t => n - t < 6e4); hour = hour.filter(t => n - t < 36e5); if (minute.length >= 300 || hour.length >= 3000) return false; minute.push(n); hour.push(n); return true; };
async function city(text) {
  const m = text.match(/\b(?:in|at|for|of)\s+([A-Za-z][A-Za-z .'-]{1,40}?)(?:\s+(?:today|tomorrow|now|kal|aaj|me|mein|ka|ki|ke|kaisa|how|\?)|[?.!,]|$)/i) || text.match(/\b([A-Za-z][A-Za-z .'-]{1,30}?)\s+(?:ka|ki|ke|me|mein)\s+(?:weather|mausam|mosam|temperature|barish|baarish)/i);
  if (m && !/^(the|my|this|that|india)$/i.test(m[1].trim())) return m[1].trim();
  try { if (process.env.GROQ_API_KEY) { const r = await fetch('https://api.groq.com/openai/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + process.env.GROQ_API_KEY }, signal: AbortSignal.timeout(6000), body: JSON.stringify({ model: 'openai/gpt-oss-120b', reasoning_effort: 'low', max_tokens: 30, temperature: 0, messages: [{ role: 'system', content: 'Reply with only the city name the weather question is about, or NONE if no city is named.' }, { role: 'user', content: text.slice(0, 300) }] }) }); const j = await r.json(); const c = (j.choices[0].message.content || '').trim().replace(/[^\w .'-]/g, ''); if (c && !/^none$/i.test(c)) return c; } } catch {}
  return null;
}
async function context(text) {
  if (!RE.test(text) || text.length > 400) return null;
  let name = await city(text), defaulted = false; if (!name) { name = 'Srinagar'; defaulted = true; }
  const key = name.toLowerCase(), c = cache.get(key); if (c && Date.now() - c.at < 12 * 60 * 1000) return c.v;
  if (!ok()) return { text: 'Weather lookup is rate-limited right now. Say so honestly.', src: [] };
  try {
    const UA = { 'user-agent': 'DAX-assistant/1.0 (personal project; contact via github.com/realhilalbadhana-coder)' };
    let g = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name=' + encodeURIComponent(name), { signal: AbortSignal.timeout(8000) }).then(r => r.json()).catch(() => ({ error: true }));
    let p = g.results && g.results[0];
    if (!p && g.error) { const n = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + encodeURIComponent(name), { headers: UA, signal: AbortSignal.timeout(8000) }).then(r => r.json()).catch(() => []); if (n[0]) p = { name: n[0].display_name.split(',')[0], country: n[0].display_name.split(',').pop().trim(), latitude: +n[0].lat, longitude: +n[0].lon }; } if (!p) return { text: `Could not find a place called "${name}" in the weather geocoder. Ask the user for the city name. Do not guess weather.`, src: [] };
    const f = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto`, { signal: AbortSignal.timeout(8000) }).then(r => r.json()).catch(() => ({}));
    if (!f.current || !f.daily) return await metno(p, defaulted, UA, key, f.reason);
    const cu = f.current, d = f.daily; if (!cu || !d) throw new Error('bad response: ' + String(f.reason || f.error || JSON.stringify(f)).slice(0, 120));
    const days = d.time.slice(0, 4).map((t, i) => `${t}: ${d.temperature_2m_min[i]} to ${d.temperature_2m_max[i]}°C, rain chance ${d.precipitation_probability_max[i]}%`).join(' | ');
    const where = [p.name, p.admin1, p.country].filter(Boolean).join(', ');
    const v = { text: `Live weather for ${where} (Open-Meteo, fetched just now). Now: ${cu.temperature_2m}°C (feels ${cu.apparent_temperature}°C), ${CODES[cu.weather_code] || 'unknown'}, humidity ${cu.relative_humidity_2m}%, wind ${cu.wind_speed_10m} km/h. Daily: ${days}.` + (defaulted ? ' The user named no city, so Srinagar was assumed; mention that and say they can name another city.' : '') + ' End the answer with the line "Weather data by Open-Meteo.com".', src: [{ title: 'Weather data by Open-Meteo.com', url: 'https://open-meteo.com/', source: 'Open-Meteo', kind: 'weather' }] };
    cache.set(key, { at: Date.now(), v }); if (cache.size > 200) cache.delete(cache.keys().next().value); return v;
  } catch (e) { console.log('weather error:', e.message, e.cause && (e.cause.code || e.cause.message)); return { text: 'Weather lookup failed (' + e.message + (e.cause && e.cause.code ? ' ' + e.cause.code : '') + '). Say so honestly; do not invent weather.', src: [] }; }
}
module.exports = { context, RE };

// Fallback when Open-Meteo's shared-IP free quota is used up: MET Norway (free, no key, CC BY 4.0).
async function metno(p, defaulted, UA, key, why) {
  const j = await fetch(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${p.latitude.toFixed(3)}&lon=${p.longitude.toFixed(3)}`, { headers: UA, signal: AbortSignal.timeout(9000) }).then(r => r.json());
  const ts = j.properties.timeseries, c = ts[0].data.instant.details, sym = (ts[0].data.next_1_hours || ts[0].data.next_6_hours || {}).summary;
  const byDay = {}; for (const t of ts) { const d = t.time.slice(0, 10); const x = t.data.instant.details.air_temperature; const o = byDay[d] || (byDay[d] = { lo: 99, hi: -99, rain: 0 }); o.lo = Math.min(o.lo, x); o.hi = Math.max(o.hi, x); o.rain += (t.data.next_1_hours && t.data.next_1_hours.details.precipitation_amount) || 0; }
  const days = Object.entries(byDay).slice(0, 4).map(([d, o]) => `${d}: ${o.lo.toFixed(1)} to ${o.hi.toFixed(1)}°C, rain ${o.rain.toFixed(1)} mm`).join(' | ');
  const where = [p.name, p.admin1, p.country].filter(Boolean).join(', ');
  const v = { text: `Live weather for ${where} (MET Norway, fetched just now). Now: ${c.air_temperature}°C, ${sym ? sym.symbol_code.replace(/_/g, ' ') : 'conditions n/a'}, humidity ${c.relative_humidity}%, wind ${(c.wind_speed * 3.6).toFixed(1)} km/h. Daily: ${days}.` + (defaulted ? ' The user named no city, so Srinagar was assumed; mention that.' : '') + ' End the answer with the line "Weather data by MET Norway (api.met.no)".', src: [{ title: 'Weather data by MET Norway', url: 'https://api.met.no/', source: 'MET Norway', kind: 'weather' }] };
  cache.set(key, { at: Date.now(), v }); return v;
}
