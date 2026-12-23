// Made-up weather for the tests: every hour of every point, from a few plain settings.
import { POINTS } from '../lib/config.mjs';
import { addDays, at } from '../lib/time.mjs';

const CALM = { temp: 5, precip: 0, snow: 0, sun: 0.6, midCloud: 20, wind: 8, gust: 18, cape: 0, depth: 0 };
export const GREY = { sun: 0, midCloud: 60 };
export const SUNNY = { sun: 0.9, midCloud: 0 };
export const WET = { precip: 1.5, sun: 0, midCloud: 95 };

const hoursFor = (saturday, ids, weather) => Object.fromEntries(ids.map((p) => {
  const map = new Map();
  for (let d = -2; d < 2; d++) for (let h = 0; h < 24; h++) {
    const date = addDays(saturday, d), of = (x) => (typeof x === 'function' ? x(date, h) : x) || {};
    const v = { ...CALM, ...of(weather.all), ...of(weather[p]) };
    map.set(at(date, h), { ...v, rain: v.rain ?? (v.precip == null || v.snow == null ? null : Math.max(0, v.precip - v.snow / 0.7)) });
  }
  return [p, map];
}));
/** The same for campsites: { site id: Map of hours }. */
export const campsiteHours = (saturday, sites, weather) => hoursFor(saturday, sites.map((s) => s.id), weather);

/** weather: { point: settings | (date, hour) => settings }; `all` applies to every point first. saturday: "YYYY-MM-DD". */
export function forecast(saturday, weather, { model = 'main' } = {}) {
  const build = () => hoursFor(saturday, Object.keys(POINTS), weather);
  const none = () => Object.fromEntries(Object.keys(POINTS).map((p) => [p, new Map()]));
  return { models: { main: model === 'main' ? build() : none(), early: model === 'early' ? build() : none() }, runs: {} };
}
/** Wednesday 08:00 UTC before that weekend. */
export const wednesday = (saturday) => Date.parse(`${addDays(saturday, -3)}T08:00:00Z`);
