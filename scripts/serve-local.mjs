// Local server: http://localhost:3000. With --sample the weather is made up (add ?sample=powder|minusio|summer|wet|camp|campfail|gap|early|fail).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { GET } from '../api/pick.js';
import { weekendAnswer } from '../lib/camp.mjs';
import { CAMPSITES } from '../lib/campsites.mjs';
import { ownerAction } from '../lib/owner.mjs';
import { addDays } from '../lib/time.mjs';
import { campsiteHours, forecast, GREY, SUNNY, wednesday, WET } from '../test/helpers.mjs';

const SAMPLE = process.argv.includes('--sample'), PORT = +process.env.PORT || 3000;
const JAN = '2027-01-16', JUL = '2027-07-17';
const snow = (date, h) => ({ temp: -4, depth: 1.2, ...SUNNY, ...(date === addDays(JAN, -1) && h < 20 ? { snow: 0.7, precip: 1, sun: 0 } : {}) });
const dry = { ...SUNNY, precip: 0, temp: 1, depth: 0.6 };
const sunnyCamps = { 'tcs-flims': dry, 'st-cassian': dry, arosa: { ...dry, temp: -3 }, 'tcs-lugano-muzzano': { ...dry, temp: 9, depth: 0, sun: 0.6 } };
const samples = {
  powder: [JAN, { all: SUNNY, parsenn: (d, h) => ({ ...snow(d, h), gust: 65 }), madrisa: snow, minusio: { temp: 9 }, rumlang: GREY }],
  minusio: [JAN, { all: GREY, parsenn: { temp: -4, depth: 0.8 }, madrisa: { temp: -4, depth: 0.8 }, minusio: { ...SUNNY, temp: 9 }, rumlang: { ...GREY, temp: 3 } }],
  summer: [JUL, { all: { ...SUNNY, temp: 28 }, klosters: { temp: 21 }, minusio: (d) => ({ temp: d === JUL ? 34 : 29 }) }],
  wet: [JUL, { all: { ...WET, temp: 17 } }],
  camp: [JAN, { all: { ...WET, temp: 3 } }],
  campfail: [JUL, { all: { ...WET, temp: 17 } }],
  gap: [JAN, { parsenn: { temp: -4, depth: 0.8 }, madrisa: { temp: -4, depth: 0.8 }, minusio: { sun: null } }],
  early: [JAN, { all: SUNNY, parsenn: { temp: -4, depth: 0.8 }, madrisa: { temp: -4, depth: 0.8 } }, { model: 'early' }],
};
const types = { html: 'text/html', css: 'text/css', mjs: 'text/javascript', js: 'text/javascript', png: 'image/png', webmanifest: 'application/manifest+json' };

// Made up as well: code "sample-owner-code", a store in memory, nothing is really sent. It is Sunday evening, after a pick for Klosters.
const kept = { picks: { [JAN]: { pick: { id: 'klosters', name: 'Klosters' } } } }, of = (n) => (kept[n] ??= {});
const memory = { get: async (n, f) => of(n)[f] ?? null, set: async (n, f, v) => { of(n)[f] = v; }, add: async (n, f, v) => (f in of(n) ? false : (of(n)[f] = v, true)), remove: async (n, f) => { delete of(n)[f]; }, all: async (n) => ({ ...of(n) }) };
const owner = (body) => ownerAction(body, { env: { OWNER_CODE: 'sample-owner-code' }, store: memory, now: Date.parse(`${addDays(JAN, 1)}T18:30+01:00`), send: async (_s, m) => { console.log('would send', m); return 'sent'; } });

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api/pick') {
    const name = new URL(req.headers.referer || 'http://x').searchParams.get('sample') || 'powder';
    let r;
    if (!SAMPLE) r = await GET();
    else if (name === 'fail') r = Response.json({ error: 'Daily API request limit exceeded.' }, { status: 503 });
    else { const s = samples[name]; r = Response.json(await weekendAnswer({ getForecast: async () => forecast(...s), sites: CAMPSITES, now: wednesday(s[0]), getCampsites: async (c) => { if (name === 'campfail') throw new Error('made up'); return campsiteHours(s[0], c, { all: { ...WET, temp: 3 }, ...(name === 'camp' ? sunnyCamps : {}) }); } })); }
    res.writeHead(r.status, { 'Content-Type': 'application/json' }).end(await r.text());
    return;
  }
  if (SAMPLE && url.pathname === '/api/owner') {
    let t = ''; for await (const c of req) t += c;
    const [status, body] = await owner(JSON.parse(t));
    res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
    return;
  }
  const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  if (!/^[a-z0-9-]+\.(html|css|m?js|png|webmanifest)$/.test(file)) { res.writeHead(404).end(); return; }
  try { res.writeHead(200, { 'Content-Type': types[file.split('.').pop()] }).end(await readFile(new URL(`../public/${file}`, import.meta.url))); }
  catch { res.writeHead(404).end(); }
}).listen(PORT, () => console.log(`http://localhost:${PORT}${SAMPLE ? ' (made-up weather)' : ''}`));
