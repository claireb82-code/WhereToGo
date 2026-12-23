import test from 'node:test';
import assert from 'node:assert/strict';
import { weekendAnswer } from '../lib/camp.mjs';
import { CAMPSITES } from '../lib/campsites.mjs';
import { CAMPSITE } from '../lib/config.mjs';
import { campsiteUrl, parseCampsites } from '../lib/openmeteo.mjs';
import { addDays } from '../lib/time.mjs';
import { campsiteHours, forecast, SUNNY, wednesday, WET } from './helpers.mjs';

const JUL = '2027-07-17', JAN = '2027-01-16';
const site = (o = {}) => ({ id: 'dry', name: 'Dry Camp', lat: 47, lon: 8, website: 'https://example.com/', dogs: 'yes', open: 'all-year', drive_min: 100, nearby_km: {}, scooters_and_golf_carts: 'unknown', notes: '', checked: '2027-01-02', ...o });
const wetBases = { all: { ...WET, temp: 17 } }, fine = { ...SUNNY, temp: 21, precip: 0 };
/** weather: { site id: settings }; anything not listed is as wet as the bases. */
async function run(sites, weather, { sat = JUL, bases = wetBases, fail = false, model = 'main' } = {}) {
  const asked = [];
  const r = await weekendAnswer({
    getForecast: async () => forecast(sat, bases, { model }), sites, now: wednesday(sat),
    getCampsites: async (s, key) => { asked.push({ ids: s.map((x) => x.id), key }); if (fail) throw new Error('no answer'); return campsiteHours(sat, s, { all: { ...WET, temp: 17 }, ...weather }); },
  });
  return { r, asked };
}

// ---- the brief's tests -------------------------------------------------------------------------------------------------------
test('all three wet, one dry, open, dog-friendly campsite: the campsite wins', async () => {
  const { r } = await run([site(), site({ id: 'wet', name: 'Wet Camp' })], { dry: fine });
  assert.equal(r.none_good, true);
  assert.equal(r.pick.id, 'dry');
  assert.equal(r.pick.campsite, true);
  assert.match(r.pick.reason, /^Dry Camp has sun, dry weather and 21°C both days, while none of the three bases looks good\.$/);
});

test('same, but the campsite is closed or its dog rules are unknown: it is not suggested', async () => {
  const no = [{ open: [['2027-03-25', '2027-07-17']] }, { open: 'unknown' }, { dogs: 'unknown' }, { no_dogs: [['07-01', '08-31']] }, { drive_min: CAMPSITE.maxDriveMinutes + 1 }, { checked: '2026-01-01' }];
  for (const o of no) {
    const { r, asked } = await run([site(o)], { dry: fine });
    assert.notEqual(r.pick.id, 'dry', JSON.stringify(o));
    assert.equal(r.campsites.best, null);
    assert.equal(r.campsites.compared, 0);
    assert.equal(asked.length, 0); // nothing to ask the weather service
  }
});

// ---- when campsites come into it ---------------------------------------------------------------------------------------------
test('campsites are not looked at when a base is good enough', async () => {
  const { r, asked } = await run([site()], { dry: fine }, { bases: { all: { ...SUNNY, temp: 20 } } });
  assert.equal(r.campsites, null);
  assert.equal(asked.length, 0);
});

test('a base without a forecast is not taken as a poor one', async () => {
  const { r, asked } = await run([site()], { dry: fine }, { bases: { all: { ...WET, temp: 17 }, minusio: { sun: null } } });
  assert.equal(r.none_good, false);
  assert.equal(r.campsites, null);
  assert.equal(asked.length, 0);
  assert.ok(r.gaps.some((g) => /campsites were not compared/i.test(g)));
});

test('campsites poor too: it says so and keeps the best base', async () => {
  const { r } = await run([site()], {});
  assert.equal(r.pick.id, 'rumlang');
  assert.equal(r.campsites.best, null);
  assert.equal(r.campsites.compared, 1);
});

test('a campsite needs two decent days: one great day is not enough', async () => {
  const { r } = await run([site()], { dry: (d) => (d === JUL ? fine : WET) });
  assert.equal(r.campsites.best, null);
});

// ---- ruled out ---------------------------------------------------------------------------------------------------------------
test('strong wind, storms or a night below -15°C rule a campsite out', async () => {
  const at = (days, hours, extra) => (d, h) => ({ ...fine, ...(days.includes(d) && hours.includes(h) ? extra : {}) });
  const out = async (w, o) => (await run([site()], { dry: w }, o)).r.campsites.best === null;
  assert.equal(await out(fine), false);
  assert.equal(await out(at([JUL], [12, 13, 14], { gust: 60 })), true);
  assert.equal(await out(at([JUL], [12, 13], { gust: 60 })), false);
  assert.equal(await out(at([addDays(JUL, -1)], [20, 21, 22], { gust: 60 })), true); // the Friday night counts
  assert.equal(await out(at([JUL], [15], { cape: 900, precip: 0.6 })), true);
  const winter = { sat: JAN, bases: { all: { ...WET, temp: 3 } } }, night = (t) => (d, h) => ({ ...fine, temp: h < 8 ? t : 0 });
  assert.equal(await out(night(-14), winter), false);
  assert.equal(await out(night(-16), winter), true);
});

test('rain for most of a day rules a campsite out, even with sun in the forecast', async () => {
  const { r } = await run([site()], { dry: { ...fine, precip: 1 } });
  assert.equal(r.campsites.best, null);
});

test('missing weather: that campsite is not suggested, and is counted', async () => {
  for (const hole of [{ sun: null }, { cape: null }]) {
    const { r } = await run([site()], { dry: { ...fine, ...hole } });
    assert.equal(r.campsites.best, null);
    assert.equal(r.campsites.unscored, 1);
  }
});

test('the campsite weather cannot be read: the bases are still shown', async () => {
  const { r } = await run([site()], {}, { fail: true });
  assert.equal(r.pick.id, 'rumlang');
  assert.equal(r.campsites.failed, true);
});

// ---- choosing ----------------------------------------------------------------------------------------------------------------
test('equally good: the nearer one; the others are listed', async () => {
  const { r } = await run([site({ id: 'far', name: 'Far', drive_min: 170 }), site({ id: 'near', name: 'Near', drive_min: 60 })], { far: fine, near: fine });
  assert.equal(r.pick.id, 'near');
  assert.deepEqual(r.campsites.others.map((o) => o.id), ['far']);
});

test('swimming only with a lake close by', async () => {
  const warm = { ...fine, temp: 28 }, does = async (o) => (await run([site(o)], { dry: warm })).r.campsites.best.days[0].activity;
  assert.equal(await does({ nearby_km: { lake: 0.2 } }), 'swimming');
  assert.notEqual(await does({ nearby_km: { lake: 4 } }), 'swimming');
  assert.notEqual(await does({}), 'swimming');
});

test('snow on the ground makes it a winter walk, also in April', async () => {
  const sat = '2027-04-17';
  const { r } = await run([site()], { dry: { ...fine, temp: 6, depth: 0.5 } }, { sat });
  assert.equal(r.campsites.best.days[0].activity, 'winter walk');
});

test('the early hint uses the same long-range model for campsites', async () => {
  const { r, asked } = await run([site()], { dry: fine }, { model: 'early' });
  assert.equal(asked[0].key, 'early');
  assert.equal(r.early_hint, true);
});

// ---- the request -------------------------------------------------------------------------------------------------------------
test('one request for the campsites, and one site comes back without a list', () => {
  const u = new URL(campsiteUrl(CAMPSITES.slice(0, 2), 'main'));
  assert.equal(u.searchParams.get('latitude').split(',').length, 2);
  assert.equal(u.searchParams.get('models'), 'meteoswiss_icon_ch2');
  const answer = { hourly: { time: ['2027-07-17T00:00', '2027-07-17T01:00'], temperature_2m: [11, 12] } };
  assert.equal(parseCampsites(answer, [site()], 'main').dry.get('2027-07-17T00').temp, 11); // one model: no model name in the fields
  assert.throws(() => parseCampsites([answer], [site(), site({ id: 'b' })], 'main'));
});
