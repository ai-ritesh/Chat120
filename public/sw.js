self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('push', event => {
  let data;
  try { data = event.data?.json().data; } catch { return; }
  if (data?.kind !== 'chat120-message' || typeof data.chatId !== 'string') return;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    // Visible tabs handle alerts per conversation, even when the address bar has focus.
    if (windows.some(client => client.visibilityState === 'visible' || client.focused)) return;
    await self.registration.showNotification('Chat120', {
      body: 'You have a new message.',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: 'chat120-' + data.chatId + '/' + (data.messageId || event.data.json().fcmMessageId || crypto.randomUUID()),
      data: { chatId: data.chatId, sentAt: Number(data.sentAt) },
    });
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const chatId = event.notification.data?.chatId;
  const url = new URL('/', self.location.origin);
  if (typeof chatId === 'string' && chatId) {
    url.searchParams.set('chat', chatId);
  }
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = clients.find(client => new URL(client.url).origin === url.origin);
    if (existing) {
      await existing.focus();
      if (typeof chatId === 'string' && chatId) {
        existing.postMessage({ type: 'chat120-open', chatId });
      }
    } else {
      await self.clients.openWindow(url.href);
    }
  })());
});
