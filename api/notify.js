// GET /api/notify: called by Vercel Schedules (vercel.json) on Wednesday and Sunday evening, never by the page.
// Vercel sends CRON_SECRET; anyone else gets 401. A second call the same evening sends nothing twice.
import { weekendAnswer } from '../lib/camp.mjs';
import { CAMPSITES } from '../lib/campsites.mjs';
import { runDue } from '../lib/notify.mjs';
import { fetchCampsites, fetchForecast } from '../lib/openmeteo.mjs';
import { same } from '../lib/owner.mjs';
import { sendPush, signingKey } from '../lib/push.mjs';
import { chooseStore } from '../lib/store.mjs';

export async function GET(request) {
  const env = process.env, reply = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
  if (!same(request.headers.get('authorization')?.replace(/^Bearer /, ''), env.CRON_SECRET)) return reply(401, { error: 'Unauthorized' });
  const store = chooseStore(env);
  if (!store) return reply(503, { error: 'Connect the Redis database.' });
  try {
    const privateKey = await signingKey(store);
    return reply(200, await runDue({
      store, send: (s, m) => sendPush(s, m, { privateKey }),
      getAnswer: (now) => weekendAnswer({ getForecast: fetchForecast, getCampsites: fetchCampsites, sites: CAMPSITES, now }),
    }));
  } catch (e) { console.error('notify failed:', e); return reply(500, { error: String(e?.message || e) }); }
}
