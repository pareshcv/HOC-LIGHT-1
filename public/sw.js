const CACHE_NAME = 'hoc-light-pwa-v9';
const STATIC_ASSETS = [
  '/',
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable.png',
  '/apple-touch-icon.png',
  '/favicon-32x32.png',
  '/favicon-16x16.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch((err) => {
        console.warn('Failed to pre-cache some assets:', err);
      });
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Do not cache API routes, WebSockets, or non-GET requests
  if (event.request.method !== 'GET' || url.pathname.startsWith('/api') || url.pathname.startsWith('/ws')) {
    return;
  }

  // Network-first strategy for manifest, icons and branding assets so custom logos update immediately
  if (url.pathname === '/manifest.json' || url.pathname.startsWith('/icons/') || url.pathname.includes('apple-touch-icon') || url.pathname.includes('favicon')) {
    event.respondWith(
      fetch(event.request, { cache: 'no-cache' })
        .then((response) => {
          if (response && response.status === 200) {
            const responseToCache = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseToCache);
            });
          }
          return response;
        })
        .catch(() => {
          return caches.match(event.request);
        })
    );
    return;
  }

  // Fetch the current deployment HTML on every navigation; only use the cached
  // shell when offline so new JS and auth fixes reach existing PWA installs.
  const navigationRequest = event.request.mode === 'navigate';
  event.respondWith(
    fetch(navigationRequest ? new Request(event.request, { cache: 'no-cache' }) : event.request)
      .then((response) => {
        if (!navigationRequest && response && response.status === 200 && response.type === 'basic') {
          const responseToCache = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
        }
        return response;
      })
      .catch(() => {
        return caches.match(event.request).then((cachedResponse) => {
          if (cachedResponse) {
            return cachedResponse;
          }
          if (event.request.mode === 'navigate') {
            return caches.match('/');
          }
        });
      })
  );
});

self.addEventListener('push', (event) => {
  let data = { title: 'HOC Lighting', body: 'New notification update', url: '/' };
  if (event.data) {
    try {
      data = event.data.json();
    } catch {
      data.body = event.data.text();
    }
  }

  const metadata = data.metadata || {};
  const notificationId = String(data.id || metadata.id || `hoc-notif-${Date.now()}`);
  const eventKey = String(metadata.eventKey || '');
  const notificationTag = eventKey || notificationId;
  const options = {
    body: data.body || 'New notification update',
    icon: '/icons/icon-192.png',
    badge: '/favicon-32x32.png',
    tag: notificationTag,
    renotify: false,
    vibrate: [200, 100, 200],
    requireInteraction: true,
    data: {
      url: data.url || '/',
      metadata,
      id: notificationId,
      eventKey
    }
  };

  event.waitUntil((async () => {
    try {
      const existing = await self.registration.getNotifications();
      if (existing.some(notification =>
        notification.data?.id === notificationId
        || (eventKey && notification.data?.eventKey === eventKey)
      )) return;
    } catch {
      // Push delivery still works if the browser cannot enumerate notices.
    }
    await self.registration.showNotification(data.title || 'HOC Lighting', options);
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const notifData = event.notification.data || {};
  const targetUrl = new URL(notifData.url || '/', self.location.origin).href;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      let matchedClient = null;
      for (const client of windowClients) {
        if (client.url.includes(self.location.origin)) {
          matchedClient = client;
          break;
        }
      }

      if (matchedClient) {
        matchedClient.navigate(targetUrl);
        if ('focus' in matchedClient) matchedClient.focus();
        if ('postMessage' in matchedClient) {
          matchedClient.postMessage({
            type: 'HOC_NOTIFICATION_CLICK',
            url: targetUrl,
            metadata: notifData.metadata || {},
            id: notifData.id
          });
        }
        return matchedClient;
      }

      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});

