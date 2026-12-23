// The whole answer: the bases first, then, only when all three score low, the campsites.
import { CAMPSITE, SAY } from './config.mjs';
import { confirmed } from './campsites.mjs';
import { dayFacts, nightFacts } from './day.mjs';
import { band, list, pickWeekend, publicDay } from './pick.mjs';
import { campsiteDay } from './score.mjs';

function scoreSite(site, hours, dates) {
  const days = dates.map((d) => campsiteDay(site, { ...dayFacts(hours, d), ...nightFacts(hours, d) }, d));
  if (days.some((d) => d.score == null)) return { site, days, score: null };
  const s = days.map((d) => d.score), W = CAMPSITE.weekend;
  return { site, days, score: Math.round(Math.max(...s) * W.best + Math.min(...s) * W.other), decent: Math.min(...s) >= CAMPSITE.decentDay };
}

/** Only what holds on both days. */
function reason({ site, days }) {
  const all = (fn) => days.every((d) => fn(d.facts)), low = Math.min(...days.map((d) => d.facts.tmax)), good = [];
  if (all((f) => f.sun >= SAY.sunny)) good.push('sun');
  if (all((f) => f.precipMm < SAY.dryMm)) good.push('dry weather');
  if (low >= SAY.mild) good.push(all((f) => Math.round(f.tmax) === Math.round(low)) ? `${Math.round(low)}°C` : `at least ${Math.round(low)}°C`);
  return `${site.name} has ${good.length ? list(good) : 'decent weather'} both days, while none of the three bases looks good.`;
}

const short = ({ site, score }) => ({ id: site.id, name: site.name, score, band: band(score), drive_min: site.drive_min, website: site.website });
function full(x) {
  const { site, days } = x, golf = site.nearby_km.golf_course, warm = Math.max(...days.map((d) => d.facts.tmax));
  return {
    ...short(x), days: days.map((d) => ({ ...publicDay(d), night_low_c: Math.round(d.facts.nightLow) })), notes: site.notes, checked: site.checked,
    golf_km: golf != null && golf <= CAMPSITE.golfWithinKm ? golf : null, scooters_and_golf_carts: site.scooters_and_golf_carts,
    ember_warm_c: warm >= SAY.emberWarm ? Math.round(warm) : null,
  };
}

/** getForecast() -> the bases' weather; getCampsites(sites, model key) -> { site id: Map of hours }. */
export async function weekendAnswer({ getForecast, getCampsites, sites, now = Date.now() }) {
  const r = pickWeekend(await getForecast(), { now });
  if (!r.none_good) return { ...r, campsites: null };
  const open = sites.filter((s) => confirmed(s, r.weekend).ok), none = { compared: open.length, unscored: 0, failed: false, best: null, others: [] };
  if (!open.length) return { ...r, campsites: none };
  let hours;
  try { hours = await getCampsites(open, r.early_hint ? 'early' : 'main'); } catch (e) {
    console.error('campsites failed:', e);
    return { ...r, campsites: { ...none, failed: true } };
  }
  const net = (x) => x.score - (x.site.drive_min / 60) * CAMPSITE.pointsPerDriveHour;
  const scored = open.map((s) => scoreSite(s, hours[s.id], r.weekend));
  const good = scored.filter((x) => x.decent).sort((a, b) => net(b) - net(a));
  const campsites = { ...none, unscored: scored.filter((x) => x.score == null).length };
  if (!good.length) return { ...r, campsites };
  const [best, ...rest] = good;
  return {
    ...r, drive_note: null,
    pick: { id: best.site.id, name: best.site.name, score: best.score, reason: reason(best), campsite: true },
    campsites: { ...campsites, best: full(best), others: rest.slice(0, CAMPSITE.others).map(short) },
  };
}
