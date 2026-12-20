// Firebase Cloud Messaging background notification handler for UniLife Algeciras.
// Served at /firebase-messaging-sw.js (kept separate from /sw.js offline cache).

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json() || {};
    } catch {
      payload = { notification: { body: event.data.text() } };
    }
  }

  const notif = payload.notification || {};
  const data = payload.data || {};
  const title = notif.title || data.title || 'UniLife Algeciras';
  const body = notif.body || data.body || 'Tienes una nueva novedad en el campus.';
  const targetUrl =
    typeof data.url === 'string' && data.url.startsWith('/') ? data.url : '/';

  const options = {
    body,
    icon: notif.icon || '/icon-192.png',
    badge: '/icon-192.png',
    tag: data.tag || data.targetId || 'unilife-push',
    renotify: false,
    data: { url: targetUrl, type: data.type || '', targetId: data.targetId || '' },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl =
    event.notification.data && typeof event.notification.data.url === 'string'
      ? event.notification.data.url
      : '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client && client.url.startsWith(self.location.origin)) {
          if ('navigate' in client) {
            client.navigate(targetUrl).catch(() => undefined);
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
