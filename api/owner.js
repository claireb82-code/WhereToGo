// POST /api/owner { code, action, ... }: see lib/owner.mjs.
import { ownerAction } from '../lib/owner.mjs';
import { sendPush, signingKey } from '../lib/push.mjs';
import { chooseStore } from '../lib/store.mjs';

export async function POST(request) {
  const reply = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
  let body;
  try { const t = await request.text(); if (t.length > 5000) throw new Error('too long'); body = JSON.parse(t); } catch { return reply(400, { error: 'Unknown request.' }); }
  try {
    const store = chooseStore();
    return reply(...await ownerAction(body, { env: process.env, store, send: async (s, m) => sendPush(s, m, { privateKey: await signingKey(store) }) }));
  } catch (e) { console.error('owner request failed:', e); return reply(500, { error: 'The server could not do that. Try again later.' }); }
}
