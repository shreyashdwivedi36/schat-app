/**
 * ============================================================================
 * SChat - Real-Time Messaging Platform
 * Copyright (c) 2026 Shreyash Dwivedi (@shreyashdwivedi36). All Rights Reserved.
 * ============================================================================
 */
const CACHE_NAME = 'schat-v167-diagonal-wipe';

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/offline.html',
  '/app.js?v=167',
  '/style.css?v=167',
  '/motion-fx.js',
  '/logo.png',
  '/maskable-logo.png',
  '/badge.png',
  '/favicon.ico',
  '/avatars/cosmic-astronaut.svg',
  '/avatars/cyber-samurai.svg',
  '/avatars/mecha-robot.svg',
  '/avatars/neon-wolf.svg',
  '/avatars/liquid-chrome.svg',
  '/avatars/phantom-ninja.svg',
  '/avatars/synthwave-sun.svg',
  '/avatars/phoenix-flame.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(keys.map((key) => key !== CACHE_NAME ? caches.delete(key) : null));
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  event.respondWith(fetch(request, { cache: 'no-cache' }).catch(async () => {
    if (request.mode === 'navigate') return caches.match('/offline.html');
    return await caches.match(request) || Response.error();
  }));
});

// PURE ZERO-NETWORK HIGH-PRIORITY PUSH LISTENER
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { body: event.data ? event.data.text() : 'New message received' };
  }

  const title = data.title || 'SChat';
  const options = {
    body: data.body || 'New message received',
    icon: data.icon || '/logo.png',
    badge: '/badge.png',
    vibrate: [300, 150, 300, 150, 300],
    silent: false,
    renotify: true,
    requireInteraction: true,
    tag: data.message_id ? `msg-${data.message_id}` : `msg-${Date.now()}`,
    data: data.url || '/'
  };

  const notificationPromise = self.registration.showNotification(title, options);
  
  if (data.message_id) {
    event.waitUntil(
      Promise.all([
        notificationPromise,
        fetch('/api/messages/mark-delivered', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message_id: data.message_id,
            delivery_token: data.delivery_token || null
          })
        }).catch(err => console.error('Delivery ACK failed', err))
      ])
    );
  } else {
    event.waitUntil(notificationPromise);
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (let i = 0; i < windowClients.length; i++) {
        const client = windowClients[i];
        if (client.url.includes('/') && 'focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow('/');
      }
    })
  );
});
