// Every threshold and weight lives here, and nowhere else. "ASSUMED" marks a value not confirmed yet.
// Curves are [x, y] points with straight lines between them, flat beyond the ends.

// ---- Places ------------------------------------------------------------------------------------------------------------------
// Heights checked against the Copernicus 30 m terrain model. The mountain points are the ones KlostersSnow uses.
export const POINTS = {
  klosters: { lat: 46.8652, lon: 9.8897, elevation: 1186, label: 'Klosters village' },
  parsenn: { lat: 46.8587, lon: 9.8457, elevation: 2280, label: 'Parsenn' }, // Gotschnagrat
  madrisa: { lat: 46.9177, lon: 9.8701, elevation: 2372, label: 'Madrisa' },
  minusio: { lat: 46.178, lon: 8.815, elevation: 244, label: 'Minusio' },
  rumlang: { lat: 47.4505, lon: 8.5325, elevation: 440, label: 'Rümlang' },
};

export const PLACES = {
  klosters: { name: 'Klosters', margin: 5, weekend: { best: 0.85, other: 0.15 } }, // one great day is enough (Claire, 23 Dec 2026)
  minusio: { name: 'Minusio', margin: 10, weekend: { best: 0.85, other: 0.15 } }, // margin ASSUMED
  rumlang: { name: 'Rümlang', margin: 0, weekend: { best: 0.85, other: 0.15 } }, // as the others, so equal weather never earns a drive (Claire, 27 Dec 2026)
};
export const HOME = 'rumlang'; // the default; another place must beat it by its margin
export const NONE_GOOD_BELOW = 50; // ASSUMED: all three below this means no base looks good (the campsite trigger)
export const CAMPSITE = {
  maxDriveMinutes: 180, // from Rümlang, without traffic
  decentDay: 50, // ASSUMED: both days must reach this
  weekend: { best: 0.5, other: 0.5 }, // ASSUMED
  pointsPerDriveHour: 3, // ASSUMED: so of two equally good ones the nearer wins
  maxGust: 50, maxGustHours: 3, // ASSUMED: km/h above this in so many hours of a day or a night rules it out
  stormHours: 1, // ASSUMED: this many hours with thunderstorms possible rules it out
  minNightTemp: -15, night: [18, 8], // C, from the evening before to the morning
  lakeWithinKm: 1, golfWithinKm: 2, // ASSUMED: close enough to swim; close enough to mention for Ember
  others: 2, // how many runners-up to list
  recheckDays: 365, // ASSUMED: older checks of dog rules and dates no longer count
  activities: { winter: ['winter walk'], spring: ['hiking', 'cycling', 'climbing'], summer: ['hiking', 'cycling', 'climbing', 'swimming'], autumn: ['hiking', 'cycling', 'climbing'] }, // ASSUMED; the first wins a tie
  snowOnGround: ['winter walk'], // instead, in any season, above NEEDS.hikingMaxSnowDepthM
};

// ---- Calendar ----------------------------------------------------------------------------------------------------------------
export const SEASON_BY_MONTH = { 12: 'winter', 1: 'winter', 2: 'winter', 3: 'winter', 4: 'spring', 5: 'spring', 6: 'summer', 7: 'summer', 8: 'summer', 9: 'summer', 10: 'autumn', 11: 'autumn' };
// Hours that count, [from, to) in Zurich time: inside daylight all month.
export const DAYLIGHT = { 1: [9, 16], 2: [8, 17], 3: [8, 18], 4: [8, 19], 5: [8, 20], 6: [8, 20], 7: [8, 20], 8: [8, 20], 9: [8, 19], 10: [8, 17], 11: [8, 16], 12: [9, 16] };

// Klosters is judged on the mountain for these, and in the village for everything else.
export const MOUNTAIN_ACTIVITIES = ['snowboarding', 'ski touring'];
export const MOUNTAINS = ['parsenn', 'madrisa']; // either one is enough

export const ACTIVITIES = {
  klosters: { winter: ['snowboarding', 'ski touring'], spring: ['ski touring', 'hiking'], summer: ['hiking', 'mountain biking', 'climbing'], autumn: ['hiking'] },
  minusio: { winter: ['hiking', 'climbing', 'cycling'], spring: ['hiking', 'climbing', 'cycling'], summer: ['swimming', 'hiking', 'climbing', 'cycling'], autumn: ['hiking', 'climbing', 'cycling'] },
  rumlang: { winter: ['hiking', 'cycling'], spring: ['hiking', 'cycling'], summer: ['hiking', 'cycling', 'swimming'], autumn: ['hiking', 'cycling'] },
};
// The main draw gets a small bonus, so it wins when two activities are about equal. ASSUMED
export const MAIN_DRAW = {
  klosters: { winter: 'snowboarding', summer: 'hiking' },
  minusio: { winter: 'hiking', summer: 'swimming' },
  rumlang: { winter: 'cycling', spring: 'cycling', summer: 'cycling', autumn: 'cycling' },
};
export const MAIN_DRAW_BONUS = 3;
export const KLOSTERS_SPRING_WITHOUT_TOURING = -15; // ASSUMED: "otherwise low priority"

// ---- Rules out ---------------------------------------------------------------------------------------------------------------
export const RULES_OUT = {
  maxTemp: 32, // C; the daytime high above this rules out that day only
  rainShare: 0.5, rainHourMm: 0.2, // rain in more than half of the hours of BOTH days rules out the place
  mountainGust: 50, // km/h
  mountainGustHours: 3, // reached in this many hours of the day (one strong gust is not enough)
  mountainRainMm: 1, // rain (not snow) at riding altitude over the day
  flatLight: { sunBelow: 0.05, cloudAtLeast: 90, hourShare: 1 }, // no sun under thick mid-level cloud, all day (an estimate)
};

// ---- Scores for everything except snowboarding and touring: the four parts add up to 100 -------------------------------------
export const WEIGHTS = { // sun first in Nov-Mar, dry first in Apr-Oct
  sunFirst: { months: [11, 12, 1, 2, 3], sun: 50, dry: 20, temp: 15, wind: 15 },
  dryFirst: { months: [4, 5, 6, 7, 8, 9, 10], sun: 25, dry: 45, temp: 15, wind: 15 },
};
export const CURVES = {
  sun: [[0.05, 0], [0.7, 1]], // share of the daylight hours with sun
  dryMm: [[0.3, 1], [6, 0]], // rain and snow over the day, mm
  dryShare: [[0.05, 1], [0.5, 0]], // share of the hours that are wet
  gust: [[30, 1], [65, 0]], // the gust reached in 3 hours, km/h
  temp: { // daytime high, C
    hiking: [[-10, 0], [6, 1], [23, 1], [32, 0]],
    'winter walk': [[-10, 0], [6, 1], [23, 1], [32, 0]],
    climbing: [[2, 0], [12, 1], [24, 1], [32, 0]],
    cycling: [[0, 0], [12, 1], [26, 1], [33, 0]],
    'mountain biking': [[2, 0], [10, 1], [25, 1], [33, 0]],
    swimming: [[22, 0], [27, 1], [32, 1]],
  },
};
// How good a perfect day of this can be: a winter walk never beats a powder day.
export const CEILING = { winter: 85, spring: 100, summer: 100, autumn: 100 };
export const NEEDS = { // an activity is not offered on a day that does not meet these
  swimming: { minTemp: 23 },
  climbing: { maxPrecipMm: 1 },
  snowboardingSnowDepthM: 0.4, // ASSUMED: at riding altitude
  touringSnowDepthM: 0.4, // at riding altitude
  hikingMaxSnowDepthM: 0.05, // Klosters village, autumn: "until snow arrives"
};
export const STORM = { cape: 500, rainMm: 0.5, points: 25, fullAtHours: 3 }; // hours with this much storm energy (J/kg) and rain: an estimate
export const MINUSIO_BONUS = { points: 5, sunAtLeast: 0.5, maxPrecipMm: 1, northGreyBelow: 0.25, warmerBy: 5 }; // once, for either reason

// ---- Snowboarding and touring: KlostersSnow's ride-day score, version 6, standard view -----------------------------------------
export const RIDE = {
  base: 50, freshPerCm: 2, freshMaxCm: 15, olderPerCm: 1, olderMaxCm: 10, sun: 36,
  during: [[0, 0], [1, 6], [4, 6], [10, -12], [20, -30]], // cm falling while you ride
  bluebird: { points: 14, sun: [0.6, 0.8], snow: [2.5, 5], falling: [0.5, 2] },
  windOff: [[20, 0], [25, 18], [40, 38], [55, 60]], gustOff: [[32, 0], [40, 18], [55, 38], [75, 60]],
  sunForgives: 0.5, sunny: [0.4, 0.8], windFade: [30, 40], gustFade: [45, 58],
  warmAbove: 3, warmPerDegree: 2,
  windCap: { full: [20, 10], bad: [25, 13], worst: [50, 30] }, gustCap: { full: [32, 12], bad: [40, 14], worst: [75, 30] }, badScore: 59, // [grey, extra when sunny]
  stormCap: [[6, 100], [10, 59]], greyCap: [[0.4, 65], [0.6, 100]],
};
export const TOURING_OFFSET = -5; // touring is as good as the snow, a little behind the lifts
export const POWDER_CM = 10; // fresh snow in the previous 48 hours worth naming

// ---- Words -------------------------------------------------------------------------------------------------------------------
export const BANDS = { good: 65, fair: 50 };
export const SAY = { sunny: 0.55, grey: 0.25, dryMm: 1, wetMm: 3, breezyGust: 45, calmGust: 35, cold: 0, mild: 8, emberWarm: 27 };
export const SLF_LINK = 'https://www.slf.ch/en/avalanche-bulletin-and-snow-situation/';

// ---- Weather data ------------------------------------------------------------------------------------------------------------
export const MODELS = {
  main: { id: 'meteoswiss_icon_ch2', name: 'MeteoSwiss ICON-CH2' },
  // It calls an hour sunny even under nearly full low cloud (24 Dec 2026: 100% sun in Rümlang with 94% low cloud, MeteoSwiss 1%),
  // so its sun is never more than the share of the sky without low cloud. ASSUMED
  early: { id: 'ecmwf_ifs', name: 'ECMWF IFS', sunUnderLowCloud: true },
};
export const SNOW_CM_PER_MM = 0.7; // Open-Meteo's own conversion; used to take the snow out of the precipitation
export const MAX_MISSING_HOURS = 1; // per day and value; more than this and the place is not scored
export const CACHE = { freshSeconds: 3600, staleSeconds: 10800, afterFailureSeconds: 600 }; // Open-Meteo limits shared addresses: ask rarely

// ---- Notifications and "Was this right?" (Zurich time; the times themselves are in vercel.json) --------------------------------
export const NOTIFY = {
  pickDay: 3, askDay: 0, // weekday, 0 = Sunday (Claire, 23 Dec 2026: Wednesday about 18:00, and a reminder on Sunday evening)
  fromHour: 18, // nothing is sent earlier on those days, and the question can be answered from then until the next pick
  lastTryHour: 19, // the second Wednesday call: if there is still no forecast then, say so instead of staying silent
  ttlSeconds: 43200, // a phone that is off gets it up to this much later
  maxDevices: 5,
  minCodeLength: 12,
};
export const SITE = 'https://wheretogo-claireb82.vercel.app/';
