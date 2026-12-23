// One point, one day: the hourly values turned into the numbers the scores use. Anything missing stays null, never a guess.
import { CAMPSITE, DAYLIGHT, MAX_MISSING_HOURS, RULES_OUT, STORM } from './config.mjs';
import { addDays, at } from './time.mjs';

const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const sum = (a) => a.reduce((x, y) => x + y, 0);

/** Values of a field at the given hours, or null when more than `allowed` hours have none. */
function values(hours, labels, field, allowed = MAX_MISSING_HOURS) {
  const v = labels.map((l) => hours.get(l)?.[field]).filter((x) => x != null);
  return labels.length - v.length > allowed || !v.length ? null : v;
}
const on = (v, fn) => (v ? fn(v) : null);
const range = (date, from, to) => Array.from({ length: to - from }, (_, i) => at(date, from + i));

export function dayFacts(hours, date) {
  const [from, to] = DAYLIGHT[+date.slice(5, 7)];
  const light = range(date, from, to);
  const get = (f) => values(hours, light, f);
  const temp = get('temp'), precip = get('precip'), rain = get('rain'), sun = get('sun'), gust = get('gust'), wind = get('wind'), cape = get('cape'), depth = get('depth');

  // snow already down when the day starts: the 24 hours before, and the 24 before those
  const before = (d) => values(hours, [...range(addDays(d, -1), from, 24), ...range(d, 0, from)], 'snow');
  const fresh = on(before(date), sum), older = on(before(addDays(date, -1)), sum);

  const sorted = gust && [...gust].sort((a, b) => b - a);
  const flat = RULES_OUT.flatLight;
  const mid = get('midCloud');
  const flatHours = !sun || !mid ? null : light.filter((l) => hours.get(l)?.sun < flat.sunBelow && hours.get(l)?.midCloud >= flat.cloudAtLeast).length;
  const rainShare = on(rain, (v) => v.filter((x) => x >= RULES_OUT.rainHourMm).length / v.length);
  return {
    date,
    tmax: on(temp, (v) => Math.max(...v)),
    precipMm: on(precip, sum),
    wetShare: on(precip, (v) => v.filter((x) => x >= RULES_OUT.rainHourMm).length / v.length),
    rainMm: on(rain, sum), rainShare,
    sun: on(sun, mean),
    gust: sorted && sorted[Math.min(RULES_OUT.mountainGustHours, sorted.length) - 1], // reached in that many hours
    wind: on(wind, mean),
    stormHours: !cape || !precip ? null : light.filter((l) => hours.get(l)?.cape >= STORM.cape && hours.get(l)?.precip >= STORM.rainMm).length,
    flatLight: flatHours == null ? null : flatHours / light.length >= flat.hourShare,
    fresh, older, snow48: fresh == null || older == null ? null : fresh + older,
    during: on(get('snow'), sum),
    depth: on(depth, (v) => v[0]),
  };
}

/** The night before `date`: its low, and the gust reached in CAMPSITE.maxGustHours hours. */
export function nightFacts(hours, date) {
  const [from, to] = CAMPSITE.night, labels = [...range(addDays(date, -1), from, 24), ...range(date, 0, to)];
  const temp = values(hours, labels, 'temp'), gust = values(hours, labels, 'gust');
  return { nightLow: on(temp, (v) => Math.min(...v)), nightGust: on(gust, (v) => [...v].sort((a, b) => b - a)[CAMPSITE.maxGustHours - 1]) };
}
