// Open-Meteo forecast (free for non-commercial use, no key; CC BY 4.0): one request for every point and both models.
import { MODELS, POINTS, SNOW_CM_PER_MM } from './config.mjs';
import { getJson } from './http.mjs';

const HOURLY = ['temperature_2m', 'precipitation', 'snowfall', 'sunshine_duration', 'cloud_cover_mid', 'cloud_cover_low', 'wind_speed_10m', 'wind_gusts_10m', 'cape', 'snow_depth'];

export function forecastUrl() {
  const p = Object.values(POINTS);
  return 'https://api.open-meteo.com/v1/forecast?' + new URLSearchParams({
    latitude: p.map((x) => x.lat).join(','), longitude: p.map((x) => x.lon).join(','), elevation: p.map((x) => x.elevation).join(','),
    models: Object.values(MODELS).map((m) => m.id).join(','), hourly: HOURLY.join(','),
    timezone: 'Europe/Zurich', past_days: 2, forecast_days: 9, wind_speed_unit: 'kmh',
  });
}

/**
 * One model at one point -> Map of "YYYY-MM-DDTHH" (the START of the hour, Zurich time) -> values, null where there is none.
 * Open-Meteo labels sums and gusts with the END of the hour, so those come from the next entry (as in KlostersSnow).
 */
export function hoursOf(hourly, model) {
  const col = (v) => hourly[`${v}_${model}`] || hourly[v] || []; // no model name when only one was asked for
  const c = Object.fromEntries(HOURLY.map((v) => [v, col(v)]));
  const limit = Object.values(MODELS).find((m) => m.id === model)?.sunUnderLowCloud;
  const sunOf = (s, low) => (s == null || (limit && low == null) ? null : Math.min(1, s / 3600, limit ? 1 - low / 100 : 1));
  const map = new Map();
  hourly.time.forEach((t, i) => {
    const now = (v) => c[v][i] ?? null, next = (v) => c[v][i + 1] ?? null;
    const precip = next('precipitation'), snow = next('snowfall'), sun = next('sunshine_duration');
    map.set(t.slice(0, 13), {
      temp: now('temperature_2m'), precip, snow,
      rain: precip == null || snow == null ? null : Math.max(0, precip - snow / SNOW_CM_PER_MM),
      sun: sunOf(sun, now('cloud_cover_low')),
      midCloud: now('cloud_cover_mid'), wind: now('wind_speed_10m'), gust: next('wind_gusts_10m'),
      cape: now('cape'), depth: now('snow_depth'),
    });
  });
  return map;
}

/** The API's answer -> { main: { point: Map }, early: { point: Map } }. */
export function parseForecast(answer) {
  const names = Object.keys(POINTS);
  if (!Array.isArray(answer) || answer.length !== names.length || answer.some((a) => !a?.hourly?.time)) throw new Error('unexpected answer from Open-Meteo');
  return Object.fromEntries(Object.entries(MODELS).map(([key, m]) => [key, Object.fromEntries(names.map((n, i) => [n, hoursOf(answer[i].hourly, m.id)]))]));
}

/** When the model run started, or null when that cannot be read (never a reason to fail). */
async function runTime(model) {
  try {
    const d = await getJson(`https://api.open-meteo.com/data/${model}/static/meta.json`, { retries: 0, timeoutMs: 5000 });
    return d.last_run_initialisation_time ? new Date(d.last_run_initialisation_time * 1000).toISOString() : null;
  } catch { return null; }
}

export async function fetchForecast() {
  const [answer, main, early] = await Promise.all([getJson(forecastUrl()), runTime(MODELS.main.id), runTime(MODELS.early.id)]);
  return { models: parseForecast(answer), runs: { main, early } };
}

// ---- Campsites: asked for only when no base looks good, one model only ---------------------------------------------------------
export function campsiteUrl(sites, key) {
  return 'https://api.open-meteo.com/v1/forecast?' + new URLSearchParams({
    latitude: sites.map((s) => s.lat).join(','), longitude: sites.map((s) => s.lon).join(','), // height: Open-Meteo's own terrain model
    models: MODELS[key].id, hourly: HOURLY.join(','), timezone: 'Europe/Zurich', past_days: 1, forecast_days: 9, wind_speed_unit: 'kmh',
  });
}
/** -> { site id: Map of hours }. A single site comes back without a list around it. */
export function parseCampsites(answer, sites, key) {
  const a = Array.isArray(answer) ? answer : [answer];
  if (a.length !== sites.length || a.some((x) => !x?.hourly?.time)) throw new Error('unexpected answer from Open-Meteo');
  return Object.fromEntries(sites.map((s, i) => [s.id, hoursOf(a[i].hourly, MODELS[key].id)]));
}
export const fetchCampsites = async (sites, key) => parseCampsites(await getJson(campsiteUrl(sites, key)), sites, key);
