# Weekend Picker

Says where to spend the coming weekend, **Klosters, Rümlang or Minusio**, with a one-sentence reason. Made for a phone.

Phase 1 of 3 (three bases). In progress: 2, a dog-friendly campsite when no base looks good (the list, `lib/campsites.mjs`, is there but not used yet). Still to come: 3, a Wednesday notification and a "was this right?" button.

## How it decides
- **Weather:** Open-Meteo, one request for five points: Klosters village, Parsenn, Madrisa, Minusio, Rümlang. MeteoSwiss ICON-CH2 when it covers the whole weekend (usually from late Tuesday), otherwise ECMWF IFS, labelled "early hint". One model is used for all places.
- **Which weekend:** the coming one; on a Saturday this one, on a Sunday the next.
- **Day score (0-100):** the place's best activity that day, in daylight hours. Snowboarding and touring use KlostersSnow's ride-day score (version 6). Everything else adds up sun, dryness, temperature and wind: sun first from November to March, dry first from April to October.
- **Ruled out:** a high above 32°C (that day only); rain for most of both days; and on the mountain, gusts above 50 km/h in three or more hours, rain, or flat light all day. Parsenn and Madrisa are judged apart, and one good one is enough.
- **Weekend score:** Klosters and Minusio 85% better day and 15% worse day, Rümlang the average.
- **The pick:** Rümlang, unless Minusio beats it by 10 points or Klosters by 5. When a place scores higher but loses on this, the page says so. All below 50 means no base looks good.
- **Missing data:** a place without a complete forecast is not scored, and the page says so.

Every number is in `lib/config.mjs`; those marked ASSUMED are not confirmed yet.

## Limits
- Thunderstorms (storm energy with rain) and flat light (no sun under thick mid-level cloud) are estimates; the models give neither.
- The page never says whether a ski tour is safe. It links to the SLF bulletin.
- Lift opening is not checked.
- Open-Meteo's free quota is counted per address, and Vercel's addresses are shared, so it can run out. Answers are cached for an hour (then up to three more while a new one is fetched), and the page keeps the last forecast it got on that device.

## Files
`lib/openmeteo.mjs` (weather) → `lib/day.mjs` (numbers of a day) → `lib/score.mjs` (day scores) → `lib/pick.mjs` (weekend, pick, reason) → `api/pick.js` → `public/` (the page, no build step).

## Run
No dependencies; Node 22 or later.
- `npm test`
- `npm run serve` (real weather) or `npm run serve:sample` (made up; add `?sample=powder`, `minusio`, `summer`, `wet`, `gap`, `early` or `fail`), then http://localhost:3000
- Behind an HTTPS proxy, set `NODE_USE_ENV_PROXY=1`.

Weather data by [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0), from MeteoSwiss and ECMWF.
