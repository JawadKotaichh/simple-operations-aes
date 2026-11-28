self.addEventListener('push', event => {
  event.waitUntil(self.registration.showNotification('HEXFIELD', {
    body: 'You have new activity in the connected workspace.',
    tag: 'hexfield-activity',
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const connected = windows.find(client => new URL(client.url).hash === '');
    if (connected) await connected.focus();
    else await self.clients.openWindow('/');
  })());
});
