const CACHE_NAME = 'hoc-light-pwa-v10';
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

  // Fingerprinted Vite chunks must come from the current deployment. Returning a
  // cached old chunk after a new HTML shell is installed causes lazy imports to fail.
  if (url.origin === self.location.origin && url.pathname.startsWith('/assets/')) {
    event.respondWith(
      fetch(new Request(event.request, { cache: 'no-cache' })).then((response) => {
        if (response.ok) {
          const responseToCache = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseToCache));
        }
        return response;
      }).catch(() => caches.match(event.request))
    );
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

  // Revalidate mutable CMS logos and startup scenes in installed PWAs. Some browsers keep
  // same-URL uploads in their HTTP cache even after the service worker's network-first fetch.
  const mutableBrandMedia = url.pathname.startsWith('/uploads/') &&
    /(?:hoc_logo|lacto_logo|startup_scene)/i.test(url.pathname);
  if (mutableBrandMedia) {
    event.respondWith(
      fetch(new Request(event.request, { cache: 'no-cache' }))
        .then((response) => {
          if (response && response.status === 200) {
            const responseToCache = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseToCache));
          }
          return response;
        })
        .catch(() => caches.match(event.request))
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

const PUSH_DEDUP_DB = 'hoc-push-dedup-v1';
const PUSH_DEDUP_STORE = 'events';
const PUSH_DEDUP_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

function claimPushOnce(key) {
  return new Promise((resolve) => {
    if (!self.indexedDB) { resolve(true); return; }
    const request = indexedDB.open(PUSH_DEDUP_DB, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PUSH_DEDUP_STORE)) {
        db.createObjectStore(PUSH_DEDUP_STORE, { keyPath: 'key' });
      }
    };
    request.onerror = () => resolve(true);
    request.onsuccess = () => {
      const db = request.result;
      let shouldShow = true;
      const transaction = db.transaction(PUSH_DEDUP_STORE, 'readwrite');
      const store = transaction.objectStore(PUSH_DEDUP_STORE);
      const lookup = store.get(key);
      lookup.onsuccess = () => {
        if (lookup.result) {
          shouldShow = false;
          return;
        }
        const now = Date.now();
        store.put({ key, createdAt: now });
        const cursorRequest = store.openCursor();
        cursorRequest.onsuccess = () => {
          const cursor = cursorRequest.result;
          if (!cursor) return;
          if (now - Number(cursor.value.createdAt || 0) > PUSH_DEDUP_RETENTION_MS) cursor.delete();
          cursor.continue();
        };
      };
      transaction.oncomplete = () => { db.close(); resolve(shouldShow); };
      transaction.onerror = () => { db.close(); resolve(true); };
      transaction.onabort = () => { db.close(); resolve(true); };
    };
  });
}

function releasePushClaim(key) {
  return new Promise((resolve) => {
    if (!self.indexedDB) { resolve(); return; }
    const request = indexedDB.open(PUSH_DEDUP_DB, 1);
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction(PUSH_DEDUP_STORE, 'readwrite');
      transaction.objectStore(PUSH_DEDUP_STORE).delete(key);
      transaction.oncomplete = () => { db.close(); resolve(); };
      transaction.onerror = () => { db.close(); resolve(); };
      transaction.onabort = () => { db.close(); resolve(); };
    };
    request.onerror = () => resolve();
  });
}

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
    const dedupKey = eventKey || notificationId;
    if (!await claimPushOnce(dedupKey)) return;
    try {
      await self.registration.showNotification(data.title || 'HOC Lighting', options);
    } catch (error) {
      await releasePushClaim(dedupKey);
      throw error;
    }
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

