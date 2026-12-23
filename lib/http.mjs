// GET JSON with a time limit and one retry (after KlostersSnow). A spent daily quota is not worth a retry.
const UA = 'weekend-picker/1.0';

export async function getJson(url, { retries = 1, retryMs = 3000, timeoutMs = 20000 } = {}) {
  for (let i = 0; ; i++) {
    let last, again = true;
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(timeoutMs) });
      if (res.ok) return await res.json();
      const reason = (await res.json().catch(() => null))?.reason;
      last = new Error(reason || `${res.status} from ${new URL(url).host}`);
      again = (res.status === 429 && !/daily/i.test(reason || '')) || res.status >= 500;
    } catch (e) {
      last = e?.name === 'TimeoutError' ? new Error(`no answer within ${timeoutMs / 1000} s from ${new URL(url).host}`) : e;
    }
    if (!again || i >= retries) throw last;
    await new Promise((r) => setTimeout(r, retryMs));
  }
}
