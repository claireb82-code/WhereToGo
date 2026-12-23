// What only the owner's code opens: notifications on a device, and "Was this right?".
import { createHash, timingSafeEqual } from 'node:crypto';
import { NOTIFY } from './config.mjs';
import { deviceId, question, saveFeedback } from './notify.mjs';
import { cleanSubscription, publicKey, signingKey } from './push.mjs';

const hash = (s) => createHash('sha256').update(String(s)).digest();
/** Compares without giving away how much was right. An unset or short expected value never matches. */
export const same = (given, expected) => typeof expected === 'string' && expected.length >= NOTIFY.minCodeLength && typeof given === 'string' && timingSafeEqual(hash(given), hash(expected));

/** -> [status, body]. env: OWNER_CODE. The code is checked before the database is touched. */
export async function ownerAction(body, { env, store, send, now = Date.now() }) {
  if (!store || !env.OWNER_CODE) return [503, { error: 'Notifications are not set up on the server yet.' }];
  if (!same(body?.code, env.OWNER_CODE)) return [401, { error: 'That code is not right.' }];
  if (body.action === 'state') {
    const on = typeof body.endpoint === 'string' && !!await store.get('subs', deviceId(body.endpoint));
    return [200, { key: publicKey(await signingKey(store)), on, question: await question(store, now) }];
  }
  if (body.action === 'answer') {
    const r = await saveFeedback(store, body, now);
    return [r.error ? 400 : 200, r];
  }
  if (body.action === 'unsubscribe' && typeof body.endpoint === 'string') { await store.remove('subs', deviceId(body.endpoint)); return [200, { on: false }]; }
  const sub = cleanSubscription(body.subscription);
  if (!sub) return [400, { error: 'This browser gave no usable address for notifications.' }];
  if (body.action === 'subscribe') {
    const id = deviceId(sub.endpoint), all = await store.all('subs');
    if (!all[id] && Object.keys(all).length >= NOTIFY.maxDevices) return [400, { error: `Notifications are already on for ${NOTIFY.maxDevices} devices.` }];
    await store.set('subs', id, sub);
    return [200, { on: true }];
  }
  if (body.action === 'test') {
    const r = await send(sub, { title: 'Weekend Picker', body: 'Notifications work on this device.', tag: 'test' });
    return r === 'sent' ? [200, { sent: true }] : [502, { error: 'The test notification could not be sent.' }];
  }
  return [400, { error: 'Unknown request.' }];
}
