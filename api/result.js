// Finds one runner's 5 km result for the Tiberias race page.
// The timing site sends no CORS headers, so the page cannot read it directly.
const DATE = '08.01.2027';
const TIMING = 'https://www.4sport-live.com';
const SITE = 'https://tiberiasmarathon.gold-fish.co.il/goldfish/content/19957';

const get = async (url) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(6000), headers: { 'User-Agent': 'Mozilla/5.0 (race-result-page)' } });
  if (!r.ok) throw new Error('upstream ' + r.status);
  return r.text();
};
const ENT = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
const text = (h) => h.replace(/<[^>]+>/g, ' ')
  .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (m, d, x, n) => (d ? String.fromCodePoint(+d) : x ? String.fromCodePoint(parseInt(x, 16)) : ENT[n] || m))
  .replace(/\s+/g, ' ').trim();
const secs = (t) => { const m = /^(?:(\d+):)?(\d{1,2}):(\d{2})/.exec(t || ''); return m ? (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] : 0; };

function findEvent(html) {
  for (const card of html.split('class="event-card"').slice(1)) {
    const id = /go\((\d+)\)/.exec(card);
    const title = /event-card-title">([^<]*)/.exec(card);
    if (id && title && card.includes(DATE) && /טבריה|tiberias/i.test(title[1])) return id[1];
  }
  return null;
}

// A results link on the official site, whoever the timing company is
function findLink(html) {
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const url = text(m[1]);
    if (/^https:\/\//.test(url) && (/תוצאות|results/i.test(text(m[2])) || /4sport-live\.com\/results|raceresult\.com\/\d|realtiming\.co\.il\/events\/.*results/i.test(url))) return url;
  }
  return null;
}

let found = null;
let checked = 0;
async function locate() {
  if (found && found.event) return found;
  if (Date.now() - checked < 30000) return found;
  checked = Date.now();
  const list = (q) => get(`${TIMING}/?activeTab=ALL_EVENTS&lan=H&search=${encodeURIComponent(q)}`).then(findEvent).catch(() => null);
  const [a, b, link] = await Promise.all([list('טבריה'), list('Tiberias'), get(SITE).then(findLink).catch(() => null)]);
  const ev = a || b || (/4sport-live\.com.*[?&]event=(\d+)/.exec(link || '') || [])[1];
  if (ev) found = { event: ev, link: `${TIMING}/results/home2?event=${ev}&lan=H` };
  else if (link) found = { event: null, link };
  return found;
}

function parse(html) {
  const table = /<table id="resultsTable"[\s\S]*?<\/table>/.exec(html);
  if (!table) return [];
  const heads = [...table[0].matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g)].map((m) => text(m[1]));
  const col = (re) => heads.findIndex((h) => re.test(h));
  const c = { name: col(/^שם/), cat: col(/^קטגוריה/), gun: col(/^תוצאה/), net: col(/זמן אישי/), place: col(/מיקום כללי/), catPlace: col(/מיקום קטגוריה/) };
  return [...table[0].matchAll(/<tr[^>]*goHome3\(\d+,\s*(\d+)\)[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => {
    const td = [...m[2].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map((x) => text(x[1]));
    const v = (k) => (c[k] >= 0 && td[c[k]]) || '';
    return { bib: m[1], name: v('name'), category: v('cat'), gun: v('gun'), net: v('net'), place: v('place'), catPlace: v('catPlace') };
  });
}

async function lookup(q, event) {
  const at = event ? { event, link: `${TIMING}/results/home2?event=${event}&lan=H` } : await locate();
  if (!at) return { state: 'no-link' };
  if (!at.event) return { state: 'link-only', link: at.link };
  const link = `${at.link}&search=${encodeURIComponent(q)}`;
  const words = q.split(/\s+/);
  const rows = parse(await get(link))
    .filter((r) => (/^\d+$/.test(q) ? r.bib === q : words.every((w) => r.name.split(' ').includes(w))))
    // 15 to 50 minutes: skips other distances and the halfway split
    .map((r) => ({ ...r, time: secs(r.net) || secs(r.gun) }))
    .filter((r) => r.time >= 900 && r.time <= 3000 && !/21|10 ?km|marathon/i.test(r.category));
  if (rows.length !== 1) return { state: rows.length ? 'many' : 'waiting', link };
  const r = rows[0];
  return { state: 'finished', link, name: r.name, bib: r.bib, seconds: r.time, place: r.place, category: r.category, catPlace: r.catPlace };
}

module.exports = async (req, res) => {
  const p = new URL(req.url, 'http://x').searchParams;
  const q = (p.get('q') || '').replace(/[^\p{L}\p{N} '׳״-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 60);
  const event = /^\d{1,6}$/.test(p.get('event') || '') ? p.get('event') : null;
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const send = (code, body, cache) => { res.statusCode = code; res.setHeader('Cache-Control', cache); res.end(JSON.stringify(body)); };
  if (q.length < 2 && !/^\d$/.test(q)) return send(400, { state: 'error' }, 'no-store');
  try {
    const out = await lookup(q, event);
    // shared cache: many open pages still mean one upstream request per few seconds
    send(200, out, `public, max-age=0, s-maxage=${out.state === 'finished' ? 30 : 4}`);
  } catch (e) {
    send(502, { state: 'error' }, 'no-store');
  }
};
