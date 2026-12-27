// Draws the answer of /api/pick. When a new forecast cannot be read, the last one this browser saw is shown, with its time.
const app = document.getElementById('app'), KEEP = 'weekend-picker:last';
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter((k) => k != null && k !== false)); return e; };
const zurich = (o) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Zurich', ...o });
const stamp = (iso) => zurich({ weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
const dates = ([a, b]) => {
  const f = zurich({ weekday: 'short', day: 'numeric', month: 'short' });
  return `${f.format(new Date(`${a}T12:00Z`))} to ${f.format(new Date(`${b}T12:00Z`))}`;
};
const cap = (s) => s && s[0].toUpperCase() + s.slice(1);
const activity = (d) => (d.score == null ? 'Not scored' : d.ruled_out ? 'Ruled out' : cap(d.activity) + (['snowboarding', 'ski touring'].includes(d.activity) ? `, ${d.where}` : ''));

function weather(d) {
  const w = d.weather;
  return [w.high_c != null && `${Math.round(w.high_c)}°C`, w.sun_pct != null && `${w.sun_pct}%\u00a0sun`, w.precip_mm != null && `${w.precip_mm}\u00a0mm`, w.gust_kmh != null && `gusts\u00a0${Math.round(w.gust_kmh)}\u00a0km/h`].filter(Boolean).join(', ');
}

function place(p) {
  const bar = el('i'); bar.style.width = `${p.score ?? 0}%`;
  return el('section', 'place',
    el('div', 'head', el('h3', '', p.name), el('span', `score ${p.band}`, p.score == null ? 'no score' : String(p.score), p.score == null ? null : el('small', '', ' / 100'))),
    el('div', `bar ${p.band}`, bar),
    p.ruled_out && el('p', 'out', `Ruled out: ${p.ruled_out}`),
    ...p.days.map((d) => el('div', 'day', el('b', '', d.day.slice(0, 3)),
      el('div', '', el('div', '', activity(d)),
        d.ruled_out && !p.ruled_out && el('p', '', el('span', '', 'Why: '), d.ruled_out),
        d.missing.length > 0 && el('p', '', el('span', '', 'Missing: '), d.missing.join(', ')),
        d.helped.length > 0 && el('p', '', el('span', '', 'Helped: '), d.helped.join(', ')),
        d.hurt.length > 0 && el('p', '', el('span', '', 'Hurt: '), d.hurt.join(', ')),
        weather(d) && el('p', '', weather(d))),
      el('span', `n ${d.band}`, d.score == null ? '–' : String(d.score)))),
    p.ember_warm_c != null && el('p', 'quiet', `Warm for Ember: up to ${p.ember_warm_c}°C`));
}

const drive = (min) => `${Math.floor(min / 60) ? `${Math.floor(min / 60)}\u00a0h\u00a0` : ''}${min % 60 ? `${min % 60}\u00a0min` : ''}`.trim();
const day = (iso) => zurich({ day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${iso}T12:00Z`));
const link = (href, text) => { const a = el('a', '', text); a.href = href; a.rel = 'noopener'; return a; };

function campsite(c) {
  const row = (name, ...text) => el('div', '', el('dt', '', name), el('dd', '', ...text));
  const golf = c.golf_km == null ? '' : c.golf_km < 0.2 ? 'Golf course next to the site. ' : `Golf course ${c.golf_km}\u00a0km away. `;
  return el('dl', 'facts',
    row('Score', el('b', c.band, String(c.score)), ' / 100'),
    row('Drive', `${drive(c.drive_min)} from Rümlang, without traffic such as queues at the Gotthard`),
    row('Nights', c.days.map((d, i) => `${i ? 'Saturday' : 'Friday'} low ${d.night_low_c}°C`).join(', ')),
    row('Ember', `Dogs are allowed. ${c.ember_warm_c != null ? `Warm: up to ${c.ember_warm_c}°C. ` : ''}${golf}${c.scooters_and_golf_carts === 'unknown' ? 'Scooters and golf carts on site: not known.' : c.scooters_and_golf_carts}`),
    c.notes && row('Note', c.notes),
    row('Book', link(c.website, 'Campsite website'), `. Free pitches are not checked. Dog rules and dates checked on ${day(c.checked)}.`));
}

/** What to say about campsites when they were looked at and none is the pick. */
function campsiteText(c) {
  if (c.failed) return 'The weather at the campsites could not be read, so they were not compared.';
  if (!c.compared) return 'No campsite on the list is confirmed as open and dog-friendly this weekend.';
  const n = c.compared - c.unscored, gap = c.unscored ? ` ${c.unscored} could not be scored, because the forecast there is incomplete.` : '';
  return n ? `Two decent days are needed, and none of the ${n} campsites compared has them.${gap}` : 'None could be scored, because the forecast there is incomplete.';
}

const notice = (title, text) => el('p', 'notice', el('b', '', title), ' ', text);
const again = () => { const b = el('button', '', 'Try again'); b.onclick = load; return b; };

function draw(r, problem) {
  const camp = r.campsites?.best, picked = camp || (r.pick && r.places.find((p) => p.id === r.pick.id));
  let slf = null;
  if (r.touring) {
    const a = el('a', '', 'Read the current SLF avalanche bulletin'); a.href = r.touring.link; a.rel = 'noopener';
    slf = el('p', 'notice', 'Touring is an option on snow depth and weather alone. This page cannot tell whether a tour is safe. ', a, '.');
  }
  app.replaceChildren(...[
    el('p', 'quiet', dates(r.weekend)),
    el('h1', camp ? 'long' : '', r.pick ? r.pick.name : 'No pick yet'),
    el('p', 'reason', r.pick ? r.pick.reason : 'The forecast is incomplete, so there is nothing to compare.'),
    problem && notice('Could not get a new forecast.', `${problem} This one is from ${stamp(r.fetched_at)}.`),
    r.early_hint && r.pick && notice('Early hint.', 'This comes from a coarser long-range forecast, because the detailed Swiss one does not cover the whole weekend. It usually does from late Tuesday.'),
    ...r.gaps.map((g) => el('p', 'notice', g)),
    picked && el('h2', '', `What to do ${camp ? 'at' : 'in'} ${picked.name}`),
    picked && el('div', 'plan', ...picked.days.map((d) => el('div', '', el('span', 'quiet', d.day), el('b', '', d.ruled_out || picked.ruled_out ? 'Nothing outdoors' : cap(d.activity)), el('span', 'quiet', weather(d))))),
    camp && campsite(camp),
    camp && r.campsites.others.length > 0 && el('p', 'quiet others', 'Next best: ', ...r.campsites.others.flatMap((o, i) => [i ? ', ' : '', link(o.website, o.name), ` (${o.score}, ${drive(o.drive_min)})`]), '.'),
    r.campsites && !camp && notice('Campsites.', campsiteText(r.campsites)),
    slf,
    el('h2', '', 'The three bases'),
    r.drive_note && el('p', 'quiet drive', r.drive_note),
    ...r.places.map(place),
    el('div', 'foot quiet',
      el('p', '', `Forecast fetched ${stamp(r.fetched_at)}. ${r.model}${r.model_run ? `, run of ${stamp(r.model_run)}` : ''}.`),
      el('p', '', 'Thunderstorms and flat light are estimated from storm energy, rain, sun and cloud.'),
      el('p', '', 'Weather data by Open-Meteo.com (CC BY 4.0), from MeteoSwiss and ECMWF.'),
      camp && el('p', '', 'Drive times by OSRM, from OpenStreetMap data (ODbL).')),
    problem && again(),
  ].filter(Boolean));
}

function kept() {
  try { const r = JSON.parse(localStorage.getItem(KEEP)); return r && Date.parse(`${r.weekend[1]}T20:00Z`) > Date.now() ? r : null; } catch { return null; }
}

let shown = null, busy = false; // the answer on the screen; whether one is being fetched
async function load() {
  if (busy) return;
  busy = true;
  try { await fetchAndDraw(); } finally { busy = false; }
}
async function fetchAndDraw() {
  let r;
  try {
    const res = await fetch('/api/pick', { signal: AbortSignal.timeout(60000) });
    r = await res.json();
    if (!res.ok) throw new Error(r.error);
  } catch (e) {
    const text = /daily/i.test(e.message) ? 'The free weather service has reached its limit for today.' : 'The weather service did not answer.';
    const old = kept();
    shown = old;
    if (old) return draw(old, text);
    app.replaceChildren(el('h1', '', 'No forecast'), el('p', 'reason', `${text} There is no earlier forecast on this device to show.`), again());
    return;
  }
  shown = r;
  draw(r);
  try { if (r.pick) localStorage.setItem(KEEP, JSON.stringify(r)); } catch { /* private window: nothing kept */ }
}
// An app left open on the Home Screen is not loaded again when it is opened, so look for a new forecast then.
const back = () => { if (document.visibilityState === 'visible' && !(Date.parse(shown?.fresh_until) > Date.now())) load(); };
document.addEventListener('visibilitychange', back);
addEventListener('pageshow', (e) => { if (e.persisted) back(); });
load();
