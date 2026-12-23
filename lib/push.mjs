// Web Push without a package: VAPID (RFC 8292) says who sends, aes128gcm (RFC 8188, RFC 8291) hides the text from the push service.
import { createCipheriv, createECDH, createPrivateKey, hkdfSync, randomBytes, sign } from 'node:crypto';
import { NOTIFY, SITE } from './config.mjs';

const b64 = (b) => Buffer.from(b).toString('base64url'), raw = (s) => Buffer.from(s, 'base64url');
// Only the push services of the browsers: nothing else may be called with an address a page sent.
const HOSTS = [/(^|\.)push\.apple\.com$/, /^fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/];

/** A subscription as the browser gives it, checked and trimmed; null when it is not one. */
export function cleanSubscription(s) {
  try {
    const u = new URL(s.endpoint), p256dh = raw(s.keys.p256dh), auth = raw(s.keys.auth);
    if (u.protocol !== 'https:' || u.port || s.endpoint.length > 1000 || !HOSTS.some((h) => h.test(u.hostname)) || p256dh.length !== 65 || p256dh[0] !== 4 || auth.length !== 16) return null;
    return { endpoint: u.href, keys: { p256dh: b64(p256dh), auth: b64(auth) } };
  } catch { return null; }
}

function ecdh(privateKey) {
  const e = createECDH('prime256v1');
  if (privateKey) e.setPrivateKey(raw(privateKey)); else e.generateKeys();
  return e;
}
export const publicKey = (privateKey) => b64(ecdh(privateKey).getPublicKey());

/** The key that signs our pushes: made once, on first use, and kept in the database. A new one would silence every device. */
export async function signingKey(store) {
  const kept = await store.get('keys', 'vapid');
  if (kept) return kept;
  await store.add('keys', 'vapid', b64(ecdh().getPrivateKey()).padStart(43, 'A'));
  return store.get('keys', 'vapid'); // the one that won, if two calls came at once
}

/** `salt` and `senderKey` are only given by the test with the RFC's example. */
export function encrypt(text, { p256dh, auth }, { salt = randomBytes(16), senderKey } = {}) {
  const e = ecdh(senderKey), mine = e.getPublicKey(), theirs = raw(p256dh);
  const ikm = hkdfSync('sha256', e.computeSecret(theirs), raw(auth), Buffer.concat([Buffer.from('WebPush: info\0'), theirs, mine]), 32);
  const derive = (info, n) => Buffer.from(hkdfSync('sha256', Buffer.from(ikm), salt, Buffer.from(`Content-Encoding: ${info}\0`), n));
  const c = createCipheriv('aes-128-gcm', derive('aes128gcm', 16), derive('nonce', 12));
  const size = Buffer.alloc(4); size.writeUInt32BE(4096);
  return Buffer.concat([salt, size, Buffer.from([mine.length]), mine, c.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), c.final(), c.getAuthTag()]);
}

export function vapidHeader(endpoint, privateKey, now = Date.now()) {
  const pub = ecdh(privateKey).getPublicKey();
  const key = createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', d: b64(Buffer.from(privateKey, 'base64url')), x: b64(pub.subarray(1, 33)), y: b64(pub.subarray(33)) } });
  const part = (o) => b64(JSON.stringify(o));
  const body = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: SITE })}`;
  return `vapid t=${body}.${b64(sign('sha256', Buffer.from(body), { key, dsaEncoding: 'ieee-p1363' }))}, k=${b64(pub)}`;
}

/** 'sent', 'gone' (the device no longer wants it) or 'failed'. */
export async function sendPush(sub, message, { privateKey, fetchFn = (...a) => fetch(...a) }) {
  try {
    const res = await fetchFn(sub.endpoint, {
      method: 'POST', body: encrypt(JSON.stringify(message), sub.keys), redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: { Authorization: vapidHeader(sub.endpoint, privateKey), 'Content-Type': 'application/octet-stream', 'Content-Encoding': 'aes128gcm', TTL: String(NOTIFY.ttlSeconds), Urgency: 'normal' },
    });
    if (res.ok) return 'sent';
    console.error('push refused:', res.status, (await res.text().catch(() => '')).slice(0, 200));
    return res.status === 404 || res.status === 410 ? 'gone' : 'failed';
  } catch (e) { console.error('push failed:', e?.message); return 'failed'; }
}
