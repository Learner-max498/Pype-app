// Service Worker for Pype PWA - PRODUCTION READY
const CACHE_NAME = 'pype-v3';

// ✅ ONLY INTERNAL FILES - no external CDNs
const urlsToCache = [
  '/',
  '/index.html',
  '/home.html',
  '/send.html',
  '/share-handler.html',
  '/style.css',
  '/manifest.json'
];

// ✅ Install event - only cache internal files
self.addEventListener('install', event => {
  console.log('Service Worker installing...');
  
  // Force immediate activation
  self.skipWaiting();
  
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        console.log('Caching internal files');
        return cache.addAll(urlsToCache);
      })
      .catch(error => {
        console.error('Cache installation failed:', error);
        // Still continue - don't let cache failure break the SW
      })
  );
});

// ✅ Activate event - clean up old caches
self.addEventListener('activate', event => {
  console.log('Service Worker activating...');
  
  // Take control of all clients immediately
  event.waitUntil(
    Promise.all([
      // Clean up old caches
      caches.keys().then(cacheNames => {
        return Promise.all(
          cacheNames.map(cacheName => {
            if (cacheName !== CACHE_NAME) {
              console.log('Deleting old cache:', cacheName);
              return caches.delete(cacheName);
            }
          })
        );
      }),
      // Claim any open clients
      clients.claim()
    ])
  );
});

// ✅ Smart fetch handler - CDNs go to network first
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  
  // Special handling for share-handler POST
  if (event.request.method === 'POST' && url.pathname === '/share-handler') {
    event.respondWith(handleSharePost(event.request));
    return;
  }
  
  // ✅ EXTERNAL CDNs: Network-first strategy
  if (url.hostname.includes('cloudflare') || 
      url.hostname.includes('jsdelivr') ||
      url.hostname.includes('supabase.co')) {
    
    event.respondWith(
      fetch(event.request)
        .then(response => {
          // Cache successful responses for offline use
          if (response.status === 200) {
            const responseClone = response.clone();
            caches.open(CACHE_NAME).then(cache => {
              cache.put(event.request, responseClone);
            });
          }
          return response;
        })
        .catch(() => {
          // Fallback to cache if network fails
          return caches.match(event.request);
        })
    );
    return;
  }
  
  // ✅ INTERNAL FILES: Cache-first with network fallback
  if (event.request.mode === 'navigate') {
    // Handle navigation (HTML pages) - network first
    event.respondWith(
      fetch(event.request)
        .then(response => {
          // Cache HTML pages
          if (response.status === 200) {
            const responseClone = response.clone();
            caches.open(CACHE_NAME).then(cache => {
              cache.put(event.request, responseClone);
            });
          }
          return response;
        })
        .catch(() => {
          // Fallback to cached index.html for offline
          return caches.match('/index.html');
        })
    );
  } else {
    // For other internal files (CSS, JS) - cache first
    event.respondWith(
      caches.match(event.request)
        .then(response => {
          if (response) {
            return response;
          }
          return fetch(event.request).then(response => {
            if (response.status === 200) {
              const responseClone = response.clone();
              caches.open(CACHE_NAME).then(cache => {
                cache.put(event.request, responseClone);
              });
            }
            return response;
          });
        })
    );
  }
});

// Helper function for share handler
async function handleSharePost(request) {
  try {
    const formData = await request.formData();
    const files = formData.getAll('sharedFiles');
    
    const clients = await self.clients.matchAll();
    clients.forEach(client => {
      client.postMessage({
        type: 'STORE_FILES',
        files: files.map(f => ({
          name: f.name,
          size: f.size,
          type: f.type
        }))
      });
    });
    
    return Response.redirect('/share-handler.html', 303);
  } catch (error) {
    console.error('Share handling error:', error);
    return Response.redirect('/', 303);
  }
}