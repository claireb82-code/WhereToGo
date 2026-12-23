// GET /api/pick: the weekend's pick. Vercel's CDN keeps the answer for an hour, because
// Open-Meteo limits shared addresses. The page also keeps the last answer it got.
import { weekendAnswer } from '../lib/camp.mjs';
import { CAMPSITES } from '../lib/campsites.mjs';
import { CACHE } from '../lib/config.mjs';
import { fetchCampsites, fetchForecast } from '../lib/openmeteo.mjs';

export async function GET() {
  try {
    const body = await weekendAnswer({ getForecast: fetchForecast, getCampsites: fetchCampsites, sites: CAMPSITES });
    const keep = body.campsites?.failed ? `s-maxage=${CACHE.afterFailureSeconds}` : `s-maxage=${CACHE.freshSeconds}, stale-while-revalidate=${CACHE.staleSeconds}`;
    return Response.json(body, { headers: { 'Cache-Control': `public, max-age=0, ${keep}` } });
  } catch (e) {
    console.error('pick failed:', e);
    return Response.json({ error: String(e?.message || e) }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
