
// A basic service worker for handling push notifications

self.addEventListener('install', event => {
  console.log('Service Worker installing.');
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  console.log('Service Worker activating.');
});

self.addEventListener('push', event => {
  console.log('[Service Worker] Push Received.');
  const data = event.data.json(); // Assuming you send a JSON payload
  
  const title = data.title || 'Posture Companion';
  const options = {
    body: data.body || 'A gentle reminder to check your posture.',
    icon: data.icon || '/icons/icon-192x192.svg',
    badge: '/icons/icon-192x192.svg'
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

// This is just to demonstrate receiving push events.
// A full implementation would need a push service and subscription management.
