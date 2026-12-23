import test from 'node:test';
import assert from 'node:assert/strict';
import { createPublicKey, verify } from 'node:crypto';
import { GET } from '../api/notify.js';
import { NOTIFY } from '../lib/config.mjs';
import { askAbout, runDue, saveFeedback } from '../lib/notify.mjs';
import { ownerAction } from '../lib/owner.mjs';
import { cleanSubscription, encrypt, publicKey, sendPush, signingKey, vapidHeader } from '../lib/push.mjs';
import { makeStore } from '../lib/store.mjs';

const SAT = '2027-01-16', WED = Date.parse('2027-01-13T18:05+01:00'), LATE = Date.parse('2027-01-13T19:05+01:00'), SUN = Date.parse('2027-01-17T18:05+01:00');
const PRIVATE = 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'; // the RFC 8291 example, not a real key
const KEYS = { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' };
const sub = (n) => ({ endpoint: `https://web.push.apple.com/${n}`, keys: KEYS });
const answer = { weekend: [SAT, '2027-01-17'], early_hint: false, pick: { id: 'klosters', name: 'Klosters', score: 89, reason: 'Klosters has sun.' }, places: [] };

function memory(start = {}) {
  const h = structuredClone(start), of = (n) => (h[n] ??= {});
  return { h, get: async (n, f) => of(n)[f] ?? null, set: async (n, f, v) => { of(n)[f] = v; }, add: async (n, f, v) => (f in of(n) ? false : (of(n)[f] = v, true)), remove: async (n, f) => { delete of(n)[f]; }, all: async (n) => ({ ...of(n) }) };
}
function setup({ start = { subs: { a: sub('a') } }, results = {} } = {}) {
  const store = memory(start), out = []; let asked = 0;
  const send = async (s, m) => { out.push({ to: s.endpoint, ...m }); return results[s.endpoint.split('/').pop()] ?? 'sent'; };
  return { store, out, send, asked: () => asked, run: (now, getAnswer = async () => { asked++; return answer; }) => runDue({ store, send, getAnswer, now }) };
}

// ---- what is sent ------------------------------------------------------------------------------------------------------------
test('Wednesday evening: the pick and its reason, once, and the pick is kept', async () => {
  const t = setup();
  assert.equal((await t.run(WED)).state, 'sent');
  assert.equal(t.out[0].title, 'Klosters this weekend');
  assert.equal(t.out[0].body, 'Klosters has sun.');
  assert.deepEqual(t.store.h.picks[SAT], answer);
  assert.equal((await t.run(LATE)).state, 'already sent');
  assert.equal(t.out.length, 1);
  assert.equal(t.asked(), 1);
});

test('nothing at other times, in summer time too', async () => {
  const t = setup();
  for (const s of ['2027-01-13T17:30+01:00', '2027-01-14T18:05+01:00', '2027-01-17T17:00+01:00', '2027-07-14T17:59+02:00']) assert.equal((await t.run(Date.parse(s))).state, 'nothing due', s);
  assert.equal((await t.run(Date.parse('2027-07-14T18:02+02:00'))).state, 'sent');
});

test('no forecast: silent at first, says so on the second call, and never a made-up pick', async () => {
  const t = setup(), broken = async () => { throw new Error('no answer'); };
  await assert.rejects(t.run(WED, broken));
  assert.equal(t.out.length, 0);
  await assert.rejects(t.run(LATE, async () => ({ ...answer, pick: null })));
  assert.equal(t.out[0].title, 'No weekend pick yet');
  assert.equal(t.store.h.picks?.[SAT], undefined);
});

test('nobody reached: the next call tries again, with the same pick', async () => {
  const results = { a: 'failed' }, t = setup({ results });
  await assert.rejects(t.run(WED));
  results.a = 'sent';
  assert.equal((await t.run(LATE)).state, 'sent');
  assert.equal(t.asked(), 1);
});

test('a device that is gone is forgotten; without devices the pick is still kept', async () => {
  const t = setup({ start: { subs: { a: sub('a'), b: sub('b') } }, results: { b: 'gone' } });
  await t.run(WED);
  assert.deepEqual(Object.keys(t.store.h.subs), ['a']);
  const none = setup({ start: {} });
  assert.equal((await none.run(WED)).state, 'no devices');
  assert.ok(none.store.h.picks[SAT]);
});

test('Sunday evening: asks about the pick, not when it was answered already or there was none', async () => {
  const t = setup({ start: { subs: { a: sub('a') }, picks: { [SAT]: answer } } });
  assert.equal((await t.run(SUN)).state, 'sent');
  assert.equal(t.out[0].title, 'Was Klosters right?');
  assert.equal((await setup({ start: { subs: { a: sub('a') }, picks: { [SAT]: answer }, feedback: { [SAT]: { right: true } } } }).run(SUN)).state, 'already answered');
  assert.equal((await setup().run(SUN)).state, 'no pick to ask about');
});

// ---- was this right? ---------------------------------------------------------------------------------------------------------
test('it can be answered from Sunday evening until the next pick', () => {
  const at = (s) => askAbout(Date.parse(`${s}+01:00`));
  assert.equal(at('2027-01-17T17:59'), null);
  for (const s of ['2027-01-17T18:00', '2027-01-18T09:00', '2027-01-19T23:00', '2027-01-20T17:59']) assert.equal(at(s), SAT, s);
  for (const s of ['2027-01-20T18:00', '2027-01-21T09:00', '2027-01-23T09:00']) assert.equal(at(s), null, s);
});

test('yes, or no with a better place; anything else is refused', async () => {
  const store = memory({ picks: { [SAT]: answer } }), save = (o) => saveFeedback(store, { saturday: SAT, ...o }, SUN);
  assert.ok((await save({ right: false })).error);
  assert.ok((await save({ right: false, better: 'klosters' })).error); // that was the pick
  assert.ok((await save({ right: true, saturday: '2027-01-09' })).error);
  assert.equal((await save({ right: false, better: 'minusio' })).answer.better, 'minusio');
  assert.equal((await save({ right: true })).answer.better, null); // changed their mind
  assert.equal(store.h.feedback[SAT].right, true);
});

// ---- who may do what ---------------------------------------------------------------------------------------------------------
const env = { OWNER_CODE: 'a-long-enough-code' };
test('without the right code nothing happens, and the database is not touched', async () => {
  const never = new Proxy({}, { get: () => () => { throw new Error('touched'); } });
  for (const code of [undefined, '', 'wrong', 5]) assert.equal((await ownerAction({ code, action: 'state' }, { env, store: never }))[0], 401);
  assert.equal((await ownerAction({ code: 'short', action: 'state' }, { env: { ...env, OWNER_CODE: 'short' }, store: never }))[0], 401);
  assert.equal((await ownerAction({ code: env.OWNER_CODE, action: 'state' }, { env: {}, store: never }))[0], 503);
  assert.equal((await ownerAction({ code: env.OWNER_CODE, action: 'state' }, { env, store: null }))[0], 503);
});

test('turning notifications on and off', async () => {
  const store = memory({ keys: { vapid: PRIVATE } }), act = (o) => ownerAction({ code: env.OWNER_CODE, ...o }, { env, store, now: SUN, send: async () => 'sent' });
  const s = sub('x');
  assert.equal((await act({ action: 'state', endpoint: s.endpoint }))[1].on, false);
  assert.equal((await act({ action: 'subscribe', subscription: s }))[0], 200);
  const [, state] = await act({ action: 'state', endpoint: s.endpoint });
  assert.equal(state.on, true);
  assert.equal(state.key, publicKey(PRIVATE));
  assert.equal((await act({ action: 'test', subscription: s }))[0], 200);
  for (let i = 1; i < NOTIFY.maxDevices; i++) await act({ action: 'subscribe', subscription: sub(i) });
  assert.equal((await act({ action: 'subscribe', subscription: sub('one-too-many') }))[0], 400);
  await act({ action: 'unsubscribe', endpoint: s.endpoint });
  assert.equal((await act({ action: 'state', endpoint: s.endpoint }))[1].on, false);
});

test('only the push services of the browsers are ever called', () => {
  assert.ok(cleanSubscription(sub('a')));
  for (const endpoint of ['http://web.push.apple.com/a', 'https://example.com/a', 'https://push.apple.com.example.com/a', 'https://fcm.googleapis.com:8080/a', 'https://localhost/', 'x']) assert.equal(cleanSubscription({ endpoint, keys: KEYS }), null, endpoint);
  assert.equal(cleanSubscription({ ...sub('a'), keys: { p256dh: 'x', auth: 'y' } }), null);
});

test('the scheduled call needs its secret', async () => {
  assert.equal((await GET(new Request('https://x/api/notify'))).status, 401);
  process.env.CRON_SECRET = 'a-long-enough-secret';
  try {
    assert.equal((await GET(new Request('https://x/api/notify', { headers: { authorization: 'Bearer wrong' } }))).status, 401);
    assert.equal((await GET(new Request('https://x/api/notify', { headers: { authorization: 'Bearer a-long-enough-secret' } }))).status, 503); // no database here
  } finally { delete process.env.CRON_SECRET; }
});

test('the signing key is made once and then stays', async () => {
  const store = memory(), [a, b] = await Promise.all([signingKey(store), signingKey(store)]);
  assert.equal(a, b);
  assert.equal(await signingKey(store), a);
  assert.equal(Buffer.from(publicKey(a), 'base64url').length, 65);
});

// ---- the push itself ---------------------------------------------------------------------------------------------------------
test('encryption gives exactly the example in RFC 8291', () => {
  const out = encrypt('When I grow up, I want to be a watermelon', KEYS, { salt: Buffer.from('DGv6ra1nlYgDCS1FRnbzlw', 'base64url'), senderKey: PRIVATE });
  assert.equal(out.toString('base64url'), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});

test('the sender is signed for that push service only, for less than a day', () => {
  const [, t, k] = vapidHeader('https://web.push.apple.com/abc', PRIVATE, WED).match(/^vapid t=(.+), k=(.+)$/), [h, p, s] = t.split('.');
  const pub = Buffer.from(k, 'base64url'), xy = { x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') };
  assert.ok(verify('sha256', Buffer.from(`${h}.${p}`), { key: createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', ...xy } }), dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')));
  const claims = JSON.parse(Buffer.from(p, 'base64url'));
  assert.equal(claims.aud, 'https://web.push.apple.com');
  assert.ok(claims.exp - WED / 1000 < 86400);
  assert.doesNotMatch(claims.sub, /mailto/);
});

test('answers of the push service', async () => {
  const say = (status) => sendPush(sub('a'), { title: 'x' }, { privateKey: PRIVATE, fetchFn: async () => new Response(null, { status }) });
  assert.deepEqual([await say(201), await say(410), await say(404), await say(500)], ['sent', 'gone', 'gone', 'failed']);
});

test('the store: own prefix, and a failure throws', async () => {
  const calls = [], reply = (body, status = 200) => async (_u, o) => { calls.push(JSON.parse(o.body)); return Response.json(body, { status }); };
  const mk = (f) => makeStore({ url: 'https://redis.example', token: 't', fetchFn: f });
  assert.deepEqual(await mk(reply({ result: ['a', '{"x":1}'] })).all('subs'), { a: { x: 1 } });
  assert.equal(calls[0][1], 'weekend:subs');
  await assert.rejects(mk(reply({ error: 'down' })).get('subs', 'a'));
  await assert.rejects(mk(reply({}, 500)).add('subs', 'a', 1));
});
