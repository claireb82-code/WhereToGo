# Weekend Picker

Says where to spend the coming weekend, **Klosters, Rümlang or Minusio**, with a one-sentence reason. Made for a phone.

If none of the three looks good, it suggests a dog-friendly campsite within 3 hours of Rümlang.

On Wednesday evening it sends the pick to the owner's phone, and on Sunday evening it asks "Was this right?". The answers are for tuning the scores.

## How it decides
- **Weather:** Open-Meteo, one request for five points: Klosters village, Parsenn, Madrisa, Minusio, Rümlang. MeteoSwiss ICON-CH2 when it covers the whole weekend (usually from late Tuesday), otherwise ECMWF IFS, labelled "early hint". One model is used for all places.
- **Which weekend:** the coming one; on a Saturday this one, on a Sunday the next.
- **Day score (0-100):** the place's best activity that day, in daylight hours. Snowboarding and touring use KlostersSnow's ride-day score (version 6). Everything else adds up sun, dryness, temperature and wind: sun first from November to March, dry first from April to October.
- **Ruled out:** a high above 32°C (that day only); rain for most of both days; and on the mountain, gusts above 50 km/h in three or more hours, rain, flat light all day, or (for snowboarding and touring in winter) less than 40 cm of snow on the ground. Parsenn and Madrisa are judged apart, and one good one is enough.
- **Weekend score:** 85% better day and 15% worse day, for all three alike, so equal weather never earns a drive.
- **The pick:** Rümlang, unless Minusio beats it by 10 points or Klosters by 5. When a place scores higher but loses on this, the page says so. All three below 50 means no base looks good, and only then are campsites compared.
- **Campsites:** only those on the list (`lib/campsites.mjs`) whose own website confirms dogs and opening for that weekend, checked within the last year. They need two decent days (50 or more each). Ruled out: gusts above 50 km/h for three hours by day or night, possible thunderstorms, a night below -15°C, or rain for most of a day. Each hour of driving costs 3 points. If none qualifies, the page says so and keeps the best base.
- **Missing data:** a place without a complete forecast is not scored, and the page says so.

Every number is in `lib/config.mjs`; those marked ASSUMED are not confirmed yet.

## Notifications and "Was this right?"
- `vercel.json` calls `/api/notify` just after 18:00 Zurich time on Wednesday (the pick; again after 19:00 in case the first call failed) and Sunday (the question). The free plan can be 15 minutes late. If there is still no forecast on the second call, the notification says so.
- The pick is kept as it was sent, with its scores and weather. The question can be answered on the page from Sunday 18:00 until Wednesday 18:00.
- Sent as Web Push straight to the browser's own push service, encrypted, without a package. On an iPhone the page must be on the Home Screen.
- **Setup on Vercel:** connect the Upstash Redis database to the project (`KV_REST_API_URL`, `KV_REST_API_TOKEN`; it may be shared, all keys start with `weekend:`), and set `OWNER_CODE` (12 characters or more; typed once on each device) and `CRON_SECRET` (16 or more; Vercel sends it with the scheduled calls). Without them the page works as before and only the notifications say that they are not set up.

## Limits
- The early hint is rougher. ECMWF shows too much sun over fog, so its sun is limited to the share of the sky without low cloud.
- Thunderstorms (storm energy with rain) and flat light (no sun under thick mid-level cloud) are estimates; the models give neither.
- The page never says whether a ski tour is safe. It links to the SLF bulletin.
- Lift opening is not checked, nor are free pitches at campsites.
- Drive times were calculated once with OSRM: no traffic, no allowance for a camper van.
- Whether a campsite has scooters or golf carts is not known for any of them yet; a golf course close by is mentioned.
- Open-Meteo's free quota is counted per address, and Vercel's addresses are shared, so it can run out. Answers are cached for an hour (then up to three more while a new one is fetched), and the page keeps the last forecast it got on that device. A page left open looks for a new one when you come back to it after an hour.

## Files
`lib/openmeteo.mjs` (weather) → `lib/day.mjs` (numbers of a day) → `lib/score.mjs` (day scores) → `lib/pick.mjs` (weekend, pick, reason) → `lib/camp.mjs` (campsites, when needed) → `api/pick.js` → `public/` (the page, no build step). Notifications: `lib/notify.mjs` (what and when), `lib/push.mjs` (sending), `lib/owner.mjs` (what the code opens), `lib/store.mjs` (Redis), `api/notify.js`, `api/owner.js`, `public/owner.mjs`, `public/sw.js`.

## Run
No dependencies; Node 22 or later.
- `npm test`
- `npm run serve` (real weather) or `npm run serve:sample` (made up, owner code `sample-owner-code`; add `?sample=powder`, `minusio`, `summer`, `wet`, `camp`, `campfail`, `gap`, `early` or `fail`), then http://localhost:3000
- Behind an HTTPS proxy, set `NODE_USE_ENV_PROXY=1`.

Weather data by [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0), from MeteoSwiss and ECMWF.
