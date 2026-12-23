// Notifications and "Was this right?". Both need the owner's code, typed once and kept on this device.
const CODE = 'weekend-picker:code', ask = document.getElementById('ask'), box = document.getElementById('owner');
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter(Boolean)); return e; };
const stored = () => { try { return localStorage.getItem(CODE); } catch { return null; } };
const keep = (c) => { try { if (c) localStorage.setItem(CODE, c); else localStorage.removeItem(CODE); } catch { /* private window: asked again next time */ } };
let code = stored(), key = null, open = false;

async function call(action, more = {}) {
  let res, r;
  try {
    res = await fetch('/api/owner', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, action, ...more }), signal: AbortSignal.timeout(20000) });
    r = await res.json();
  } catch { throw new Error('The server did not answer. Try again.'); }
  if (res.status === 401) { code = null; keep(null); }
  if (!res.ok) throw new Error(r.error || 'That did not work. Try again.');
  return r;
}

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const apple = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
const subscription = async () => (supported() ? (await (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription()) ?? null : null);

/** A button that is off while it works and shows what went wrong under it. */
function button(text, fn, cls = '') {
  const b = el('button', cls, text), say = el('p', 'quiet say'); b.type = 'button'; say.setAttribute('role', 'status');
  b.onclick = async () => {
    b.disabled = true; say.textContent = '';
    try { say.textContent = (await fn()) || ''; } catch (e) { say.textContent = e.message; if (!code) show(e.message); }
    b.disabled = false;
  };
  return el('div', '', b, say);
}

async function turnOn() {
  // asked first: iPhones only allow the question straight after a tap
  if (await Notification.requestPermission() !== 'granted') throw new Error('Notifications are blocked for this page. Allow them in the settings of your phone or browser, then try again.');
  await navigator.serviceWorker.register('/sw.js');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    try { sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }); } catch { throw new Error('This browser could not turn on notifications.'); }
  }
  await call('subscribe', { subscription: sub.toJSON() });
  await load();
}

async function turnOff() {
  const sub = await subscription();
  if (sub) { await call('unsubscribe', { endpoint: sub.endpoint }); await sub.unsubscribe(); }
  await load();
}

function showQuestion(q) {
  if (!q) return ask.replaceChildren();
  const send = (right, better) => async () => { const { answer } = await call('answer', { saturday: q.saturday, right, better }); showQuestion({ ...q, answer }); };
  const card = (...kids) => { const c = el('section', 'notice ask', ...kids); c.id = 'was-it-right'; ask.replaceChildren(c); };
  if (q.answer && !q.change) {
    const better = q.options.find((o) => o.id === q.answer.better)?.name;
    return card(el('p', '', q.answer.right ? `Saved: ${q.name} was the right pick.` : `Saved: ${q.name} was not the right pick. Better: ${better}.`), button('Change', () => showQuestion({ ...q, change: true }), 'plain'));
  }
  const yes = button('Yes', send(true)), no = button('No', () => {
    const choices = el('div', 'choices', ...q.options.map((o) => button(o.name, send(false, o.id), 'plain')));
    card(el('h2', '', 'Where would have been better?'), choices, button('Back', () => showQuestion(q), 'link'));
  });
  card(el('h2', '', `Was ${q.name} the right pick?`), el('div', 'choices', yes, no));
}

function panel(...kids) {
  const d = el('details', '', el('summary', '', 'Notifications'), ...kids);
  d.open = open; d.ontoggle = () => { open = d.open; };
  box.replaceChildren(d);
}

function show(problem, on) {
  if (!code) {
    const input = el('input'); input.type = 'password'; input.autocomplete = 'current-password'; input.id = 'code';
    const label = el('label', '', 'Owner code'); label.htmlFor = 'code';
    const form = el('form', '', label, input, el('button', '', 'Continue')), say = el('p', 'quiet say', problem || ''); say.setAttribute('role', 'status');
    form.onsubmit = async (e) => { e.preventDefault(); code = input.value.trim(); if (!code) return; say.textContent = 'Checking…'; const c = code; await load(); if (code) keep(c); };
    return panel(el('p', 'quiet', 'The weekend pick on Wednesday evening, and “Was this right?” on Sunday evening. Only for the owner of this page.'), form, say);
  }
  if (problem) return panel(el('p', 'quiet', problem), button('Try again', load));
  if (!supported()) return panel(el('p', 'quiet', apple ? 'On an iPhone or iPad, notifications only work from the Home Screen: tap Share, then Add to Home Screen, and open the page from there. It asks for the code once more.' : 'This browser cannot show notifications.'));
  if (!on) return panel(el('p', 'quiet', 'Off on this device.'), button('Turn on notifications', turnOn));
  panel(el('p', 'quiet', 'On for this device: Wednesday and Sunday, shortly after 18:00.'),
    button('Send a test', async () => { await call('test', { subscription: (await subscription()).toJSON() }); return 'Sent. It should appear within a minute.'; }),
    button('Turn off', turnOff, 'plain'));
}

async function load() {
  if (!code) return show();
  try {
    const sub = await subscription(), r = await call('state', { endpoint: sub?.endpoint });
    key = r.key;
    show(null, r.on && Notification.permission === 'granted');
    showQuestion(r.question);
  } catch (e) { show(e.message); }
}
navigator.serviceWorker?.addEventListener('message', () => location.reload());
load();
