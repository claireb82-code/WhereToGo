// GET /api/pick: the weekend's pick. Vercel's CDN keeps the answer for an hour, because
// Open-Meteo limits shared addresses. The page also keeps the last answer it got.
import { CACHE } from '../lib/config.mjs';
import { fetchForecast } from '../lib/openmeteo.mjs';
import { pickWeekend } from '../lib/pick.mjs';

export async function GET() {
  try {
    const body = pickWeekend(await fetchForecast());
    return Response.json(body, { headers: { 'Cache-Control': `public, max-age=0, s-maxage=${CACHE.freshSeconds}, stale-while-revalidate=${CACHE.staleSeconds}` } });
  } catch (e) {
    console.error('pick failed:', e);
    return Response.json({ error: String(e?.message || e) }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
