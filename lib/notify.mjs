// What is sent when, and the answers to "Was this right?". The callers pass the store, the sender and the time.
import { createHash } from 'node:crypto';
import { NOTIFY, PLACES } from './config.mjs';
import { addDays, localParts, weekday } from './time.mjs';

export const deviceId = (endpoint) => createHash('sha256').update(endpoint).digest('hex').slice(0, 16);

export const pickMessage = (r) => ({ title: `${r.pick.name} this weekend`, body: `${r.early_hint ? 'Early hint: ' : ''}${r.pick.reason}`, tag: 'pick' });
const NO_FORECAST = { title: 'No weekend pick yet', body: 'The forecast could not be read or is incomplete. Open the page to try again.', tag: 'pick' };

/** The Saturday that can be answered now: from Sunday evening until the next pick on Wednesday evening. Otherwise null. */
export function askAbout(now = Date.now()) {
  const { date, hour } = localParts(now), day = weekday(date), N = NOTIFY;
  if (day === N.askDay) return hour >= N.fromHour ? addDays(date, -1) : null;
  if (day < N.pickDay || (day === N.pickDay && hour < N.fromHour)) return addDays(date, -day - 1);
  return null;
}

/** The places to choose from when the pick was wrong. */
export function betterOptions(pick) {
  return [...Object.entries(PLACES).filter(([id]) => id !== pick.id).map(([id, p]) => ({ id, name: p.name })),
    { id: 'campsite', name: pick.campsite ? 'Another campsite' : 'A campsite' }, { id: 'elsewhere', name: 'Somewhere else' }];
}

/** To every device, once per key. Throws when nobody could be reached, so that the next call tries again. */
async function sendOnce(store, send, key, message, now) {
  const devices = Object.entries(await store.all('subs'));
  if (!devices.length) return { state: 'no devices' };
  if (!await store.add('sent', key, new Date(now).toISOString())) return { state: 'already sent' };
  const results = await Promise.all(devices.map(async ([id, sub]) => {
    const r = await send(sub, message);
    if (r === 'gone') await store.remove('subs', id).catch((e) => console.error('could not remove a device:', e));
    return r;
  }));
  const count = (x) => results.filter((r) => r === x).length;
  if (!count('sent') && count('failed')) { await store.remove('sent', key); throw new Error('no device could be reached'); }
  return { state: 'sent', sent: count('sent'), failed: count('failed'), gone: count('gone') };
}

/** Called by the schedule. getAnswer() -> what /api/pick shows. */
export async function runDue({ store, send, getAnswer, now = Date.now() }) {
  const { date, hour } = localParts(now), day = weekday(date);
  if (hour < NOTIFY.fromHour) return { state: 'nothing due' };
  if (day === NOTIFY.pickDay) {
    const saturday = addDays(date, 6 - day), key = `pick:${saturday}`;
    if (await store.get('sent', key)) return { state: 'already sent' };
    let answer = await store.get('picks', saturday);
    if (!answer) {
      try {
        answer = await getAnswer(now);
        if (!answer.pick) throw new Error('the forecast is incomplete, so there is no pick');
      } catch (e) {
        if (hour >= NOTIFY.lastTryHour) await sendOnce(store, send, `none:${saturday}`, NO_FORECAST, now);
        throw e;
      }
      // kept as it was sent: the scores and the weather behind them are what the answers are compared with later
      await store.add('picks', saturday, answer);
    }
    return sendOnce(store, send, key, pickMessage(answer), now);
  }
  if (day === NOTIFY.askDay) {
    const saturday = addDays(date, -1), saved = await store.get('picks', saturday);
    if (!saved) return { state: 'no pick to ask about' };
    if (await store.get('feedback', saturday)) return { state: 'already answered' };
    return sendOnce(store, send, `ask:${saturday}`, { title: `Was ${saved.pick.name} right?`, body: 'One tap on the page helps to tune the scores.', tag: 'ask', url: '/#was-it-right' }, now);
  }
  return { state: 'nothing due' };
}

/** The question the page shows, or null. */
export async function question(store, now = Date.now()) {
  const saturday = askAbout(now), saved = saturday && await store.get('picks', saturday);
  if (!saved) return null;
  return { saturday, name: saved.pick.name, options: betterOptions(saved.pick), answer: await store.get('feedback', saturday) };
}

/** Returns the saved answer, or an error text. Answering again replaces it. */
export async function saveFeedback(store, { saturday, right, better }, now = Date.now()) {
  const q = await question(store, now);
  if (!q || q.saturday !== saturday) return { error: 'This weekend can no longer be answered.' };
  if (typeof right !== 'boolean' || (!right && !q.options.some((o) => o.id === better))) return { error: 'That answer is not complete.' };
  const answer = { right, better: right ? null : better, at: new Date(now).toISOString() };
  await store.set('feedback', saturday, answer);
  return { answer };
}
