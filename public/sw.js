// Shows the notifications and opens the page when one is tapped. It keeps no copy of the page.
self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data.json(); } catch { /* shown without details */ }
  e.waitUntil(self.registration.showNotification(m.title || 'Weekend Picker', { body: m.body || 'Tap to open the page.', tag: m.tag, icon: '/icon-192.png', data: { url: m.url || '/' } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const url = new URL(e.notification.data?.url || '/', self.location.origin).href;
    const [open] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (!open) return self.clients.openWindow(url);
    await open.focus();
    open.postMessage('refresh');
  })());
});
