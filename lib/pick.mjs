// The weekend: scores both days for every place, picks one and says why in one sentence.
import { BANDS, CACHE, HOME, MODELS, NONE_GOOD_BELOW, PLACES, POINTS, POWDER_CM, RULES_OUT, SAY, SLF_LINK } from './config.mjs';
import { dayFacts } from './day.mjs';
import { placeDay } from './score.mjs';
import { planWeekend, weekday } from './time.mjs';

export const dayName = (date) => (weekday(date) === 6 ? 'Saturday' : 'Sunday');
export const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const factsFor = (points, dates) => dates.map((d) => Object.fromEntries(Object.keys(POINTS).map((p) => [p, dayFacts(points[p], d)])));
export const FIELDS = { tmax: 'temperature', precipMm: 'rain', wetShare: 'rain', rainMm: 'rain', rainShare: 'rain', stormHours: 'storms', nightLow: 'night temperature', nightGust: 'night wind gusts', sun: 'sunshine', gust: 'wind gusts', wind: 'wind', fresh: 'snowfall', older: 'snowfall', during: 'snowfall', flatLight: 'cloud', depth: 'snow depth' };

function weekendOf(place, days, facts) {
  const P = PLACES[place], scores = days.map((d) => d.score);
  const base = { id: place, name: P.name, days };
  if (scores.includes(null)) return { ...base, score: null, out: null };
  // rain for most of both days, where the day is spent (the mountain for snowboarding and touring)
  const wet = days.every((d) => d.facts.rainShare > RULES_OUT.rainShare);
  const out = wet ? 'rain for most of both days' : days.every((d) => d.ruledOut) ? [...new Set(days.map((d) => d.ruledOut))].join('; ') : null;
  const best = Math.max(...scores), other = Math.min(...scores);
  const warm = days.map((_, i) => facts[i][place].tmax).filter((t) => t != null && t >= SAY.emberWarm);
  return { ...base, score: out ? 0 : Math.round(best * P.weekend.best + other * P.weekend.other), out, ember: warm.length ? Math.round(Math.max(...warm)) : null };
}

/** The home base, unless another place beats it by its own margin (the longer the drive, the bigger). */
export function choose(places) {
  const net = (p) => p.score - PLACES[p.id].margin;
  const scored = places.filter((p) => p.score != null);
  const usable = scored.some((p) => !p.out) ? scored.filter((p) => !p.out) : scored;
  return [...usable].sort((a, b) => net(b) - net(a) || (b.id === HOME) - (a.id === HOME) || PLACES[a.id].margin - PLACES[b.id].margin)[0] ?? null;
}

function sentence(pick, places) {
  const best = [...pick.days].sort((a, b) => b.score - a.score)[0], f = best.facts, name = pick.name;
  const both = Math.abs(pick.days[0].score - pick.days[1].score) <= 10;
  const when = both ? 'both days' : `on ${dayName(best.date)}`;
  if (pick.out) return `Nothing looks good this weekend, so ${name} is simply the least travel: ${pick.out}.`;
  const good = [];
  if (best.activity === 'snowboarding' || best.activity === 'ski touring') {
    good.push(f.snow48 >= POWDER_CM ? `${Math.round(f.snow48)} cm of fresh snow` : 'good enough snow conditions');
    if (f.sun >= SAY.sunny) good.push('sun');
    if (f.gust < SAY.calmGust) good.push('light wind');
  } else {
    if (f.sun >= SAY.sunny) good.push('sun');
    if (f.precipMm < SAY.dryMm) good.push('dry weather');
    if (f.tmax >= SAY.mild) good.push(`${Math.round(f.tmax)}°C`);
    if (!good.length) good.push('the least bad weather');
  }
  let text = `${name} has ${list(good)} ${when}`;
  if (pick.score < NONE_GOOD_BELOW) text = `No base looks good, but ${text}`;
  const home = places.find((p) => p.id === HOME);
  if (pick.id !== HOME) {
    if (home.score == null) return `${text}, though Rümlang could not be scored.`;
    if (home.out) return `${text}, while Rümlang is ruled out (${home.out}).`;
    const hf = home.days.find((d) => d.date === best.date).facts;
    return hf.sun <= SAY.grey ? `${text}, while Rümlang stays grey.` : hf.precipMm >= SAY.wetMm ? `${text}, while Rümlang is wet.` : `${text}, clearly better than Rümlang.`;
  }
  const unscored = places.filter((p) => p.score == null).map((p) => p.name);
  if (unscored.length) return `${text}, but ${list(unscored)} could not be scored.`;
  return `${text}, and nowhere else is enough better to be worth the drive.`;
}

/** Why a place with a higher score is not the pick, or null when the pick has the highest score. */
function driveNote(pick, places) {
  const higher = places.filter((p) => !p.out && p.score != null && p.score > pick.score);
  if (!higher.length) return null;
  const costs = Object.values(PLACES).filter((p) => p.margin > 0).sort((a, b) => b.margin - a.margin).map((p) => `${p.margin} points for ${p.name}`);
  return `${list(higher.map((p) => p.name))} ${higher.length > 1 ? 'score' : 'scores'} higher, but not by enough for the longer drive, which counts as ${list(costs)}.`;
}

export const band = (s) => (s == null ? 'unknown' : s >= BANDS.good ? 'good' : s >= BANDS.fair ? 'fair' : 'poor');
const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);
/** The weather in a few plain words, only what is known: "8°C", "87% sun", "dry", "gusts 34 km/h". */
function summary(f, compared) {
  const mm = f.precipMm, snowy = f.rainMm != null && f.rainMm < mm / 2;
  return [f.tmax != null && `${Math.round(f.tmax)}°C`, compared, f.sun != null && `${Math.round(f.sun * 100)}% sun`,
    mm != null && (mm < SAY.dryMm ? 'dry' : `${Math.round(mm)} mm ${snowy ? 'of mostly snow' : 'of rain'}`), f.gust != null && `gusts ${Math.round(f.gust)} km/h`].filter(Boolean);
}
export const publicDay = (d) => ({
  date: d.date, day: dayName(d.date), score: d.score, band: band(d.score), activity: d.activity, where: d.where, ruled_out: d.ruledOut, helped: d.helped, hurt: d.hurt, summary: summary(d.facts), details: [...summary(d.facts, d.compared), ...d.extra],
  missing: [...new Set((d.missing || []).map((k) => FIELDS[k]))],
  weather: { high_c: r1(d.facts.tmax), sun_pct: d.facts.sun == null ? null : Math.round(d.facts.sun * 100), precip_mm: r1(d.facts.precipMm), gust_kmh: r1(d.facts.gust) },
});

/** forecast: { models: { main, early }, runs }, each model { point: Map of hours }. Returns what the page shows. */
export function pickWeekend(forecast, { now = Date.now() } = {}) {
  const dates = planWeekend(now);
  const score = (key) => {
    const facts = factsFor(forecast.models[key], dates);
    return Object.keys(PLACES).map((p) => weekendOf(p, dates.map((d, i) => placeDay(p, facts[i], d)), facts));
  };
  // one model for the whole weekend, so the places are compared like with like: the detailed one when it covers everything
  let model = 'main', places = score('main');
  if (places.some((p) => p.score == null)) {
    const early = score('early'), known = (a) => a.filter((p) => p.score != null).length;
    if (known(early) > known(places)) { model = 'early'; places = early; }
  }
  const pick = choose(places);
  const gaps = places.filter((p) => p.score == null).map((p) => {
    const what = [...new Set(p.days.flatMap((d) => (d.missing || []).map((k) => FIELDS[k])))];
    return `${p.name} is not scored: no complete forecast for ${list(what)}.`;
  });
  const poor = (p) => p.score != null && p.score < NONE_GOOD_BELOW;
  if (gaps.length && pick && places.every((p) => p.score == null || poor(p))) gaps.push('Campsites were not compared, because that needs a score for all three bases.');
  return {
    weekend: dates, fetched_at: new Date(now).toISOString(), fresh_until: new Date(now + CACHE.freshSeconds * 1000).toISOString(), model: MODELS[model].name, model_run: forecast.runs?.[model] ?? null, early_hint: model === 'early',
    pick: pick && { id: pick.id, name: pick.name, score: pick.score, reason: sentence(pick, places) },
    drive_note: pick && driveNote(pick, places),
    none_good: places.every(poor),
    places: [...places].sort((a, b) => (b.id === pick?.id) - (a.id === pick?.id) || (b.score ?? -1) - (a.score ?? -1))
      .map((p) => ({ id: p.id, name: p.name, score: p.score, band: band(p.score), ruled_out: p.out, ember_warm_c: p.ember ?? null, days: p.days.map(publicDay) })),
    touring: places.some((p) => p.days.some((d) => d.touring)) ? { link: SLF_LINK } : null,
    gaps,
  };
}
