import test from 'node:test';
import assert from 'node:assert/strict';
import { DAYLIGHT, MODELS, POINTS, RULES_OUT, WEIGHTS } from '../lib/config.mjs';
import { hoursOf, forecastUrl, parseForecast } from '../lib/openmeteo.mjs';
import { rideScore } from '../lib/score.mjs';
import { planWeekend } from '../lib/time.mjs';

test('the ride score equals KlostersSnow version 6', () => {
  // expected values worked out with rate() in KlostersSnow's public/ride-core.mjs
  const day = { fresh: 0, older: 0, during: 0, sun: 1, tmax: -3, wind: 10, gust: 20 };
  for (const [change, score] of [[{}, 68], [{ fresh: 12 }, 100], [{ fresh: 12, sun: 0.1 }, 60], [{ sun: 0.1 }, 36], [{ gust: 52 }, 42], [{ fresh: 12, gust: 70 }, 37]]) {
    assert.equal(Math.round(rideScore({ ...day, ...change })), score, JSON.stringify(change));
  }
});

test('which weekend: the coming one, this one on Saturday, the next one on Sunday; in Zurich time', () => {
  const on = (iso) => planWeekend(Date.parse(iso))[0];
  assert.equal(on('2026-12-23T08:00:00Z'), '2026-12-26');
  assert.equal(on('2026-12-26T08:00:00Z'), '2026-12-26');
  assert.equal(on('2026-12-27T08:00:00Z'), '2027-01-02');
  assert.equal(on('2026-12-26T23:30:00Z'), '2027-01-02'); // already Sunday in Zurich
});

test('sums belong to the hour before their label, temperature to its own', () => {
  const m = 'x', h = hoursOf({ time: ['2027-01-16T10:00', '2027-01-16T11:00'], temperature_2m_x: [1, 2], precipitation_x: [9, 1], snowfall_x: [9, 0.35], sunshine_duration_x: [0, 1800], wind_gusts_10m_x: [99, 40] }, m);
  const ten = h.get('2027-01-16T10');
  assert.deepEqual([ten.temp, ten.precip, ten.rain, ten.sun, ten.gust, ten.cape], [1, 1, 0.5, 0.5, 40, null]);
  assert.equal(h.get('2027-01-16T11').precip, null);
});

test('the request asks for every point and both models; an odd answer is an error', () => {
  const u = new URL(forecastUrl());
  assert.equal(u.searchParams.get('latitude').split(',').length, Object.keys(POINTS).length);
  assert.equal(u.searchParams.get('models'), `${MODELS.main.id},${MODELS.early.id}`);
  assert.throws(() => parseForecast({ hourly: {} }), /unexpected/);
});

test('the config adds up', () => {
  for (const w of Object.values(WEIGHTS)) assert.equal(w.sun + w.dry + w.temp + w.wind, 100);
  assert.deepEqual(Object.values(WEIGHTS).flatMap((w) => w.months).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  for (const [from, to] of Object.values(DAYLIGHT)) assert.ok(to - from > RULES_OUT.mountainGustHours);
});

test('the long-range model does not get sun under low cloud; the detailed one is left as it is', () => {
  const of = (id, low) => hoursOf({ time: ['2026-12-26T12:00', '2026-12-26T13:00'], [`sunshine_duration_${id}`]: [0, 3600], [`cloud_cover_low_${id}`]: [low, 0] }, id).get('2026-12-26T12').sun;
  assert.ok(Math.abs(of('ecmwf_ifs', 94) - 0.06) < 1e-9);
  assert.equal(of('ecmwf_ifs', 0), 1);
  assert.equal(of('ecmwf_ifs', null), null); // not known, so not guessed
  assert.equal(of('meteoswiss_icon_ch2', 94), 1);
});
