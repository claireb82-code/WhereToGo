// Scores: 0-100 for one place on one day, from its best activity. Pure maths; the numbers are in config.mjs.
import {
  ACTIVITIES, CAMPSITE, CEILING, CURVES, KLOSTERS_SPRING_WITHOUT_TOURING, MAIN_DRAW, MAIN_DRAW_BONUS, MINUSIO_BONUS, MOUNTAIN_ACTIVITIES, MOUNTAINS,
  NEEDS, POINTS, POWDER_CM, RIDE, RULES_OUT, SAY, SEASON_BY_MONTH, STORM, TOURING_OFFSET, WEIGHTS,
} from './config.mjs';

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const ramp = (x, [a, b]) => clamp((x - a) / (b - a), 0, 1);
/** Straight lines through [x, y] points, flat beyond the ends. */
export function curve(x, pts) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (x <= pts[i][0]) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0); }
  }
  return pts.at(-1)[1];
}
export const seasonOf = (date) => SEASON_BY_MONTH[+date.slice(5, 7)];
const pct = (x) => `${Math.round(x * 100)}%`;
const lacks = (f, fields) => fields.some((k) => f[k] == null);

/** KlostersSnow's ride-day score, version 6, standard view (public/ride-core.mjs there). */
export function rideScore({ fresh, older, during, sun, tmax, wind, gust }) {
  const R = RIDE, sunny = ramp(sun, R.sunny), recent = fresh + older, B = R.bluebird;
  const off = Math.max(
    curve(wind, R.windOff) * (1 - R.sunForgives * sunny * (1 - ramp(wind, R.windFade))),
    curve(gust, R.gustOff) * (1 - R.sunForgives * sunny * (1 - ramp(gust, R.gustFade))),
  );
  const cap = (x, c) => curve(x, [[c.full[0] + c.full[1] * sunny, 100], [c.bad[0] + c.bad[1] * sunny, R.badScore], c.worst]);
  const score = R.base + Math.min(fresh, R.freshMaxCm) * R.freshPerCm + Math.min(older, R.olderMaxCm) * R.olderPerCm
    + (sun - 0.5) * R.sun + curve(during, R.during)
    + B.points * ramp(sun, B.sun) * ramp(recent, B.snow) * (1 - ramp(during, B.falling))
    - off - Math.max(0, tmax - R.warmAbove) * R.warmPerDegree;
  return clamp(Math.min(score, cap(wind, R.windCap), cap(gust, R.gustCap), curve(during, R.stormCap), curve(sun, R.greyCap)), 0, 100);
}

/** What helped and what hurt, in a few words, whatever the activity. */
function notes(f, mountain) {
  const helped = [], hurt = [], extra = []; // extra: what the plain weather line does not say yet
  if (mountain && f.snow48 != null) (f.snow48 >= POWDER_CM ? helped : hurt).push(f.snow48 >= POWDER_CM ? `${Math.round(f.snow48)} cm fresh snow` : f.snow48 >= 1 ? `only ${Math.round(f.snow48)} cm fresh snow` : 'no fresh snow');
  if (mountain && f.snow48 != null) extra.push(f.snow48 >= 1 ? `${Math.round(f.snow48)} cm fresh snow` : 'no fresh snow');
  if (f.sun >= SAY.sunny) helped.push(`sun ${pct(f.sun)} of the day`);
  else if (f.sun <= SAY.grey) hurt.push(f.sun < 0.05 ? 'no sun' : `grey, sun only ${pct(f.sun)} of the day`);
  if (mountain) { if (f.during >= 6) { hurt.push(`${Math.round(f.during)} cm of snow falling`); extra.push(hurt.at(-1)); } }
  else if (f.precipMm < SAY.dryMm) helped.push('dry');
  else (f.precipMm >= SAY.wetMm || f.wetShare > 0.3 ? hurt : []).push(`${Math.round(f.precipMm)} mm of ${f.rainMm != null && f.rainMm < f.precipMm / 2 ? 'precipitation, mostly snow' : 'rain'}`);
  if (f.gust >= SAY.breezyGust) hurt.push(`gusts of ${Math.round(f.gust)} km/h`);
  else if (f.gust < SAY.calmGust && mountain) helped.push('light wind');
  if (!mountain && f.stormHours > 0) { hurt.push('thunderstorms possible'); extra.push(hurt.at(-1)); }
  if (!mountain && f.tmax < SAY.cold) hurt.push(`cold, high of ${Math.round(f.tmax)}°C`);
  return { helped, hurt, extra };
}

const missing = (f, fields, where) => ({ score: null, activity: null, ruledOut: null, helped: [], hurt: [], extra: [], where, facts: f, missing: fields.filter((k) => f[k] == null) });

const MOUNTAIN_NEEDS = ['fresh', 'older', 'during', 'sun', 'tmax', 'wind', 'gust', 'rainMm', 'flatLight'];
function mountainDay(f, point, activities) {
  const where = POINTS[point].label;
  const board = activities.includes('snowboarding'), needs = board ? [...MOUNTAIN_NEEDS, 'depth'] : MOUNTAIN_NEEDS;
  if (lacks(f, needs)) return missing(f, needs, where);
  const n = { ...notes(f, true), where, facts: f };
  const out = f.gust > RULES_OUT.mountainGust ? `gusts of ${Math.round(f.gust)} km/h on ${where}`
    : f.rainMm >= RULES_OUT.mountainRainMm ? `rain on ${where}`
      : board && f.depth < NEEDS.snowboardingSnowDepthM ? `only ${Math.round(f.depth * 100)} cm of snow on the ground on ${where}`
        : f.flatLight ? `flat light all day on ${where}` : null;
  if (out) return { ...n, score: 0, activity: null, ruledOut: out };
  const touring = activities.includes('ski touring') && f.depth >= NEEDS.touringSnowDepthM;
  const options = activities.filter((a) => a !== 'ski touring' || touring)
    .map((activity) => ({ activity, score: clamp(rideScore(f) + (activity === 'ski touring' ? TOURING_OFFSET : 0), 0, 100) }));
  if (!options.length) return null; // nothing to do up there
  options.sort((a, b) => b.score - a.score);
  return { ...n, ...options[0], touring, ruledOut: null };
}

const VALLEY_NEEDS = ['tmax', 'precipMm', 'wetShare', 'sun', 'gust'];
function valleyDay(place, f, date, activities, { penalty = 0, bonus = null, where = POINTS[place]?.label } = {}) {
  const season = seasonOf(date);
  if (lacks(f, VALLEY_NEEDS)) return missing(f, VALLEY_NEEDS, where);
  const n = { ...notes(f, false), where, facts: f };
  if (f.tmax > RULES_OUT.maxTemp) return { ...n, score: 0, activity: null, ruledOut: `too hot, ${Math.round(f.tmax)}°C` };
  const w = Object.values(WEIGHTS).find((x) => x.months.includes(+date.slice(5, 7)));
  const storms = STORM.points * clamp((f.stormHours ?? 0) / STORM.fullAtHours, 0, 1);
  const options = activities.filter((a) => (a !== 'swimming' || f.tmax >= NEEDS.swimming.minTemp) && (a !== 'climbing' || f.precipMm <= NEEDS.climbing.maxPrecipMm)
    && !(place === 'klosters' && a === 'hiking' && season === 'autumn' && f.depth > NEEDS.hikingMaxSnowDepthM))
    .map((activity) => {
      const raw = w.sun * curve(f.sun, CURVES.sun) + w.dry * Math.min(curve(f.precipMm, CURVES.dryMm), curve(f.wetShare, CURVES.dryShare))
        + w.temp * curve(f.tmax, CURVES.temp[activity]) + w.wind * curve(f.gust, CURVES.gust);
      const draw = MAIN_DRAW[place]?.[season] === activity ? MAIN_DRAW_BONUS : 0;
      return { activity, score: clamp((raw * CEILING[season]) / 100 + draw - storms + penalty + (bonus?.points ?? 0), 0, 100) };
    }).sort((a, b) => b.score - a.score);
  if (bonus) { n.helped.push(bonus.why); if (bonus.grey) n.extra.push(bonus.why); }
  if (!options.length) return { ...n, score: 0, activity: null, ruledOut: 'snow on the trails' };
  return { ...n, ...options[0], ruledOut: null };
}

const byBest = (a, b) => (b.score ?? -1) - (a.score ?? -1);

function klostersDay(facts, date) {
  const season = seasonOf(date), acts = ACTIVITIES.klosters[season];
  const up = acts.filter((a) => MOUNTAIN_ACTIVITIES.includes(a)), down = acts.filter((a) => !MOUNTAIN_ACTIVITIES.includes(a));
  const mountains = up.length ? MOUNTAINS.map((m) => mountainDay(facts[m], m, up)).filter(Boolean).sort(byBest) : [];
  const top = mountains[0];
  const other = mountains.find((m) => m !== top && (m.ruledOut || m.score == null));
  const extra = other && (other.ruledOut ? [other.ruledOut] : [`no complete forecast for ${other.where}`]);
  if (top && (!down.length || (top.score ?? 0) > 0)) {
    // both mountains ruled out: name both reasons; one of them: say why the other one is not the pick
    if (top.ruledOut) return { ...top, ruledOut: [...new Set(mountains.map((m) => m.ruledOut).filter(Boolean))].join(', ') };
    return extra ? { ...top, hurt: [...top.hurt, ...extra], extra: [...top.extra, ...extra] } : top;
  }
  return valleyDay('klosters', facts.klosters, date, down, { penalty: season === 'spring' ? KLOSTERS_SPRING_WITHOUT_TOURING : 0 });
}

function minusioBonus(south, north) {
  const B = MINUSIO_BONUS;
  if (lacks(south, ['sun', 'precipMm', 'tmax']) || lacks(north, ['sun', 'tmax'])) return null;
  if (south.sun < B.sunAtLeast || south.precipMm > B.maxPrecipMm) return null;
  if (north.sun < B.northGreyBelow) return { points: B.points, why: 'grey north of the Alps', grey: true };
  const warmer = south.tmax - north.tmax;
  return warmer >= B.warmerBy ? { points: B.points, why: `${Math.round(warmer)}°C warmer than Rümlang` } : null;
}

/** "6°C warmer than Rümlang", from the rounded highs the page shows; shown on every day, whether or not it earns the bonus. */
function comparedWithHome(f, home) {
  if (f.tmax == null || home.tmax == null) return null;
  const d = Math.round(f.tmax) - Math.round(home.tmax);
  return d ? `${Math.abs(d)}°C ${d > 0 ? 'warmer' : 'colder'} than Rümlang` : 'as warm as Rümlang';
}

/** facts: { point: dayFacts } for one date. */
export function placeDay(place, facts, date) {
  const day = place === 'klosters' ? klostersDay(facts, date)
    : valleyDay(place, facts[place], date, ACTIVITIES[place][seasonOf(date)], { bonus: place === 'minusio' ? minusioBonus(facts.minusio, facts.rumlang) : null });
  return { ...day, date, score: day.score == null ? null : Math.round(day.score), compared: place === 'minusio' ? comparedWithHome(facts.minusio, facts.rumlang) : null };
}

/** f: dayFacts and nightFacts of one campsite for one date. */
export function campsiteDay(site, f, date) {
  const C = CAMPSITE, needs = [...VALLEY_NEEDS, 'rainShare', 'stormHours', 'nightLow', 'nightGust'];
  if (lacks(f, needs)) return { ...missing(f, needs, site.name), date };
  const lake = site.nearby_km.lake, swim = lake != null && lake <= C.lakeWithinKm;
  const acts = f.depth > NEEDS.hikingMaxSnowDepthM ? C.snowOnGround : C.activities[seasonOf(date)].filter((a) => a !== 'swimming' || swim);
  const day = valleyDay(null, f, date, acts, { where: site.name });
  const gust = Math.max(f.gust, f.nightGust);
  const out = gust > C.maxGust ? `gusts of ${Math.round(gust)} km/h` : f.stormHours >= C.stormHours ? 'thunderstorms possible'
    : f.nightLow < C.minNightTemp ? `a night of ${Math.round(f.nightLow)}°C`
      : f.rainShare > RULES_OUT.rainShare ? 'rain for most of the day' : day.ruledOut;
  return { ...day, date, score: out ? 0 : Math.round(day.score), activity: out ? null : day.activity, ruledOut: out };
}
