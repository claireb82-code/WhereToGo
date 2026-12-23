// Upstash Redis over HTTPS (after KlostersSnow). The database is shared with other apps, so every key starts with "weekend:".
// Hashes: keys (signs the pushes), subs (devices), picks (what was recommended, per Saturday), feedback (was it right, per Saturday), and sent (no doubles).
export function makeStore({ url, token, fetchFn = (...a) => fetch(...a), prefix = 'weekend:' }) {
  const cmd = async (name, key, ...rest) => {
    const res = await fetchFn(url, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify([name, prefix + key, ...rest]), signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(`Redis ${name} failed: HTTP ${res.status}`);
    const j = await res.json();
    if (j.error) throw new Error(`Redis ${name} failed: ${j.error}`);
    return j.result;
  };
  return {
    async get(hash, field) { const v = await cmd('HGET', hash, field); return v == null ? null : JSON.parse(v); },
    async set(hash, field, value) { await cmd('HSET', hash, field, JSON.stringify(value)); },
    /** Only if it is not there yet: true if it was added. */
    async add(hash, field, value) { return (await cmd('HSETNX', hash, field, JSON.stringify(value))) === 1; },
    async remove(hash, field) { await cmd('HDEL', hash, field); },
    async all(hash) {
      const flat = (await cmd('HGETALL', hash)) || [], out = {};
      for (let i = 0; i < flat.length; i += 2) out[flat[i]] = JSON.parse(flat[i + 1]);
      return out;
    },
  };
}

/** null when the database is not connected: the callers say so. */
export function chooseStore(env = process.env) {
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL, token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? makeStore({ url, token }) : null;
}
