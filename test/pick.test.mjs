import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays } from '../lib/time.mjs';
import { pickWeekend } from '../lib/pick.mjs';
import { forecast, GREY, SUNNY, wednesday, WET } from './helpers.mjs';

const JAN = '2027-01-16', JUL = '2027-07-17', APR = '2027-04-17', OCT = '2027-10-16';
const run = (sat, w, o) => pickWeekend(forecast(sat, w, o), { now: wednesday(sat) });
const place = (r, id) => r.places.find((p) => p.id === id);
const cold = { temp: -4, depth: 1.2 };
// 14 cm on Friday, dry from Saturday
const powder = (extra) => (date, h) => ({ ...cold, ...SUNNY, ...(date === addDays(JAN, -1) && h < 20 ? { snow: 0.7, precip: 1, sun: 0 } : {}), ...extra });

// ---- the brief's tests -------------------------------------------------------------------------------------------------------
test('powder then sun in Klosters: Klosters wins', () => {
  const r = run(JAN, { all: SUNNY, parsenn: powder(), madrisa: powder(), minusio: { temp: 9 } });
  assert.equal(r.pick.id, 'klosters');
  assert.match(r.pick.reason, /14 cm of fresh snow/);
  assert.equal(place(r, 'klosters').days[0].activity, 'snowboarding');
});

test('grey in Rümlang, sunny in Minusio, in January: Minusio wins', () => {
  const r = run(JAN, { all: GREY, parsenn: cold, madrisa: cold, minusio: { ...SUNNY, temp: 9 } });
  assert.equal(r.pick.id, 'minusio');
  assert.match(r.pick.reason, /Rümlang stays grey/);
});

test('all three similar and dry: Rümlang wins, in every season', () => {
  for (const sat of [JAN, APR, JUL, OCT]) assert.equal(run(sat, { all: { ...SUNNY, temp: sat === JAN ? 5 : 18 } }).pick.id, 'rumlang', sat);
});

test('gusts of 70 km/h on Parsenn: snowboarding is ruled out there, and Madrisa still counts', () => {
  const both = run(JAN, { parsenn: powder({ gust: 70 }), madrisa: powder({ gust: 70 }) });
  assert.match(place(both, 'klosters').ruled_out, /70 km\/h on Parsenn/);
  assert.equal(place(both, 'klosters').score, 0);
  const one = place(run(JAN, { parsenn: powder({ gust: 70 }), madrisa: powder() }), 'klosters');
  assert.equal(one.days[0].where, 'Madrisa');
  assert.ok(one.score > 80);
  assert.ok(one.days[0].hurt.some((x) => /Parsenn/.test(x)));
});

test('33°C in Minusio: Minusio is ruled out', () => {
  const r = run(JUL, { all: { ...SUNNY, temp: 24 }, minusio: { temp: 33 } });
  assert.match(place(r, 'minusio').ruled_out, /too hot/);
  assert.notEqual(r.pick.id, 'minusio');
});

// ---- Claire's answers --------------------------------------------------------------------------------------------------------
test('gusts rule out a mountain only from three hours above 50 km/h', () => {
  const gusty = (n) => { const w = (date, h) => ({ ...powder()(date, h), gust: h >= 10 && h < 10 + n ? 60 : 18 }); return place(run(JAN, { parsenn: w, madrisa: w }), 'klosters'); };
  assert.equal(gusty(2).ruled_out, null);
  assert.match(gusty(3).ruled_out, /60 km\/h/);
});

test('one day above 32°C rules out only that day', () => {
  const m = place(run(JUL, { all: { ...SUNNY, temp: 28 }, minusio: (d) => ({ temp: d === JUL ? 34 : 28 }) }), 'minusio');
  assert.equal(m.ruled_out, null);
  assert.equal(m.days[0].score, 0);
  assert.ok(m.days[1].score > 80 && m.score > 60);
});

test('the same weather everywhere: Rümlang wins, also when only one of the two days is good (Claire, 27 Dec 2026)', () => {
  for (const sat of [JAN, APR, JUL, OCT]) for (const bad of [{ precip: 0.6, sun: 0.05 }, { precip: 0.15, sun: 0.3 }, { sun: 0.15 }]) for (const badDay of [sat, addDays(sat, 1)]) {
    const temp = sat === JAN ? 6 : sat === JUL ? 24 : 15;
    const r = run(sat, { all: (d) => ({ temp, ...(d === badDay ? bad : { sun: 0.9 }) }) });
    assert.equal(r.pick.id, 'rumlang', `${sat} ${JSON.stringify(bad)} ${badDay}`);
  }
});

test('one great powder day still beats two average days in Rümlang', () => {
  const r = run(JAN, { all: { sun: 0.3 }, parsenn: (d, h) => ({ ...powder()(d, h), ...(d > JAN ? { gust: 70 } : {}) }), madrisa: { ...cold, gust: 70 } });
  assert.equal(r.pick.id, 'klosters');
});

test('snowboarding needs 40 cm on the ground, on at least one mountain', () => {
  const at = (p, m) => place(run(JAN, { all: SUNNY, parsenn: { ...cold, depth: p }, madrisa: { ...cold, depth: m } }), 'klosters');
  assert.match(at(0, 0.39).ruled_out, /only 0 cm of snow on the ground on Parsenn/);
  assert.equal(at(0, 0.39).score, 0);
  const one = at(0.1, 0.4);
  assert.equal(one.days[0].where, 'Madrisa');
  assert.ok(one.days[0].hurt.some((x) => /only 10 cm/.test(x)));
  assert.equal(at(null, null).score, null); // not known, so not guessed
  assert.deepEqual(at(null, null).days[0].missing, ['snow depth']);
});

test('the answer says until when it counts as fresh', () => {
  const r = run(JAN, {});
  assert.equal(Date.parse(r.fresh_until) - Date.parse(r.fetched_at), 3600e3);
});

// ---- the other rules ---------------------------------------------------------------------------------------------------------
test('rain at riding altitude and flat light rule out snowboarding, light snow does not', () => {
  const day = (w) => place(run(JAN, { parsenn: { ...cold, ...w }, madrisa: { ...cold, ...w } }), 'klosters');
  assert.match(day({ precip: 0.4, temp: 2 }).ruled_out, /rain/);
  assert.match(day({ sun: 0, midCloud: 100 }).ruled_out, /flat light/);
  assert.equal(day({ snow: 0.2, precip: 0.28, sun: 0.4, midCloud: 60 }).ruled_out, null);
});

test('rain on both days rules out a place; when all are wet it says that nothing looks good', () => {
  const r = run(JUL, { all: { ...WET, temp: 18 } });
  assert.equal(r.none_good, true);
  assert.match(r.pick.reason, /Nothing looks good/);
  assert.equal(place(run(JUL, { minusio: (d) => (d === JUL ? WET : { temp: 26 }) }), 'minusio').ruled_out, null);
});

test('one great and one poor day beat two average days in Minusio', () => {
  const uneven = place(run(JUL, { minusio: (d) => (d === JUL ? { ...SUNNY, temp: 28 } : { ...WET, temp: 18 }) }), 'minusio');
  const average = place(run(JUL, { minusio: { temp: 18, sun: 0.1, precip: 0.15 } }), 'minusio');
  assert.ok(average.score > 40 && average.score < 70, String(average.score));
  assert.ok(uneven.score > average.score);
});

test('summer thunderstorms in Klosters cost points; swimming needs warmth', () => {
  const storm = (d, h) => ({ temp: 20, ...(h >= 14 && h < 17 ? { cape: 900, precip: 0.6 } : {}) });
  const calm = place(run(JUL, { klosters: { temp: 20 } }), 'klosters'), bad = place(run(JUL, { klosters: storm }), 'klosters');
  assert.ok(bad.score < calm.score - 20);
  assert.ok(bad.days[0].hurt.includes('thunderstorms possible'));
  assert.equal(place(run(JUL, { minusio: { ...SUNNY, temp: 28 } }), 'minusio').days[0].activity, 'swimming');
  assert.notEqual(place(run(JUL, { minusio: { ...SUNNY, temp: 19 } }), 'minusio').days[0].activity, 'swimming');
});

test('touring: the SLF link shows when it is an option, never without enough snow', () => {
  assert.match(run(JAN, { parsenn: cold }).touring.link, /slf\.ch/);
  assert.equal(run(JAN, { all: { depth: 0.1 } }).touring, null);
  assert.equal(run(JAN, { all: { depth: null } }).touring, null);
  assert.equal(place(run(APR, { parsenn: cold }), 'klosters').days[0].activity, 'ski touring');
  assert.equal(place(run(APR, {}), 'klosters').days[0].activity, 'hiking');
});

test('a note for Ember from 27°C', () => {
  assert.equal(place(run(JUL, { minusio: { temp: 27 } }), 'minusio').ember_warm_c, 27);
  assert.equal(place(run(JUL, { minusio: { temp: 26 } }), 'minusio').ember_warm_c, null);
});

// ---- missing data and the early hint -----------------------------------------------------------------------------------------
test('missing data is said, never filled in', () => {
  const r = run(JAN, { minusio: { sun: null } });
  assert.equal(place(r, 'minusio').score, null);
  assert.match(r.gaps[0], /Minusio is not scored: no complete forecast for sunshine/);
  assert.equal(r.pick.id, 'rumlang');
  assert.match(r.pick.reason, /Minusio could not be scored/);
});

test('no data at all: no pick', () => {
  const r = run(JAN, {}, { model: 'neither' });
  assert.equal(r.pick, null);
  assert.equal(r.gaps.length, 3);
});

test('the longer-range model is used, and labelled, when the detailed one does not cover the weekend', () => {
  const r = run(JAN, {}, { model: 'early' });
  assert.equal(r.early_hint, true);
  assert.equal(r.model, 'ECMWF IFS');
  assert.equal(run(JAN, {}).early_hint, false);
});

test('an ideal powder Saturday in Klosters beats two sunny days in Minusio, even with a grey Sunday (Claire, 26-27 Dec 2026)', () => {
  const SAT = '2026-12-26';
  const mountain = (d, h) => (d === '2026-12-25' ? { ...cold, snow: h < 20 ? 0.9 : 0, precip: h < 20 ? 1.3 : 0, sun: 0 }
    : d === SAT ? { ...cold, temp: 2.9, sun: 0.99, gust: 29 } : { ...cold, sun: 0, midCloud: 70, gust: 23 });
  const r = run(SAT, { all: GREY, parsenn: mountain, madrisa: mountain, minusio: (d) => ({ temp: 11, sun: d === SAT ? 0.85 : 0.65 }) });
  assert.ok(place(r, 'klosters').days[1].score < 50 && place(r, 'minusio').score > 90);
  assert.equal(r.pick.id, 'klosters');
  assert.match(r.drive_note, /^Minusio scores higher, but not by enough for the longer drive, which counts as 10 points for Minusio and 5 points for Klosters\.$/);
});

test('no drive note when the pick has the highest score', () => {
  assert.equal(run(JAN, { all: GREY, parsenn: cold, madrisa: cold, minusio: { ...SUNNY, temp: 9 } }).drive_note, null);
});

test('each day says its facts once, in plain words', () => {
  const r = run(JAN, { all: GREY, parsenn: powder({ gust: 70 }), madrisa: powder(), minusio: { ...SUNNY, temp: 9 }, rumlang: { sun: 0.4, temp: 2 } });
  assert.deepEqual(place(r, 'minusio').days[0].details, ['9°C', '7°C warmer than Rümlang', '90% sun', 'dry', 'gusts 18 km/h']);
  const south = (m, z) => place(run(JAN, { all: GREY, minusio: { ...SUNNY, temp: m }, rumlang: { temp: z } }), 'minusio').days[0].details;
  assert.deepEqual(south(9, 3), ['9°C', '6°C warmer than Rümlang', '90% sun', 'dry', 'gusts 18 km/h', 'grey north of the Alps']); // both, not one or the other
  for (const [m, z] of [[7, 3], [5, 5], [4, 6], [9, null]]) assert.ok(!south(m, z).some((x) => /Rümlang/.test(x)), `${m} ${z}`); // only from 5°C warmer (Claire, 28 Dec 2026)
  assert.equal(south(8, 3)[1], '5°C warmer than Rümlang');
  assert.deepEqual(place(r, 'klosters').days[0].details, ['-4°C', '90% sun', 'dry', 'gusts 18 km/h', '14 cm fresh snow', 'gusts of 70 km/h on Parsenn']);
  assert.deepEqual(place(run(JUL, { all: { ...WET, temp: 18 } }), 'rumlang').days[0].summary, ['18°C', '0% sun', '18 mm of rain', 'gusts 18 km/h']);
  const gap = place(run(JAN, { minusio: { sun: null } }), 'minusio').days[0];
  assert.deepEqual([gap.details, gap.missing], [['5°C', 'dry', 'gusts 18 km/h'], ['sunshine']]);
});
