// Vyoma OTT Service Worker - Push Notifications, Offline App Shell & Offline Video Caching
const OFFLINE_APP_CACHE = 'vyoma-offline-app-v14';
const OFFLINE_VIDEO_CACHE = 'vyoma-offline-video-v1';
const OFFLINE_EBOOK_CACHE = 'vyoma-offline-ebook-v1';
// Script/style/font files of the /offline page. Without them the cached page opens offline but
// fails with "ChunkLoadError" and shows "Something went wrong".
const OFFLINE_ASSETS_CACHE = 'vyoma-offline-assets-v1';

const NEXT_ASSET_RE = /\/_next\/static\/[^"'\\\s)<>]+\.(?:js|css|woff2?)/g;

/**
 * Saves the /offline page and every build file it references, then drops files from older
 * builds. Build files have content-hashed names, so a cached copy never goes stale.
 */
async function saveOfflinePage(response) {
  const appCache = await caches.open(OFFLINE_APP_CACHE);
  await appCache.put('/offline', response.clone());
  const html = await response.text();
  const urls = Array.from(new Set(html.match(NEXT_ASSET_RE) || []));
  if (!urls.length) return;
  const assets = await caches.open(OFFLINE_ASSETS_CACHE);
  await Promise.allSettled(urls.map(async (u) => {
    if (await assets.match(u)) return;
    const res = await fetch(u);
    if (res.ok) await assets.put(u, res);
  }));
  const keep = new Set(urls.map((u) => new URL(u, self.location.origin).href));
  for (const key of await assets.keys()) {
    if (!keep.has(key.url) && !key.url.includes('/_next/static/media/') && !key.url.includes('/_next/static/css/')) {
      await assets.delete(key);
    }
  }
}

/** Fetches /offline (online) and saves it with its files. */
async function refreshOfflinePage() {
  const res = await fetch('/offline', { cache: 'no-store' });
  if (res.ok) await saveOfflinePage(res);
}

// 1. INSTALL: Pre-cache the standalone Offline Player application shell
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(OFFLINE_APP_CACHE).then((cache) => {
      return cache.addAll([
        '/offline.html',
        '/favicon.ico',
      ]).catch((err) => {
        console.warn('[SW] Offline app pre-cache warning:', err);
      });
    }).then(() => refreshOfflinePage().catch((err) => {
      console.warn('[SW] Offline page pre-cache warning:', err);
    }))
  );
  self.skipWaiting();
});

// 2. ACTIVATE: Clean up stale caches while strictly keeping downloaded videos intact
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (
            key !== OFFLINE_VIDEO_CACHE &&
            key !== OFFLINE_EBOOK_CACHE &&
            key !== OFFLINE_APP_CACHE &&
            key !== OFFLINE_ASSETS_CACHE
          ) {
            console.log('[SW] Deleting old cache version:', key);
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// 3. FETCH INTERCEPTOR (Ultra-Fast Zero-Latency Offline Delivery)
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = req.url;

  // Only handle GET requests
  if (req.method !== 'GET') return;

  // A. OFFLINE STANDALONE SHELL DELIVERY (Bug #15 fix: Only intercept actual navigation requests, never RSC/static assets)
  let parsedReqUrl;
  try {
    parsedReqUrl = new URL(url);
  } catch {
    return;
  }

  // Never intercept Admin, Auth, or API requests in Service Worker
  if (
    parsedReqUrl.pathname.startsWith('/admin') ||
    parsedReqUrl.pathname.startsWith('/api/') ||
    parsedReqUrl.pathname.startsWith('/login') ||
    parsedReqUrl.pathname.startsWith('/register')
  ) {
    return;
  }

  // Offline E-Book HTML Flipbook Package Assets (must run before navigate handler)
  if (parsedReqUrl.origin === self.location.origin && parsedReqUrl.pathname.startsWith('/offline-ebook/')) {
    event.respondWith(
      (async () => {
        const ebookCache = await caches.open(OFFLINE_EBOOK_CACHE);
        const cleanUrl = `${parsedReqUrl.origin}${parsedReqUrl.pathname}`;
        const match =
          (await ebookCache.match(cleanUrl)) ||
          (await ebookCache.match(req, { ignoreSearch: true })) ||
          (await ebookCache.match(decodeURIComponent(cleanUrl)));
        if (match) return match;
        return new Response('Offline E-Book asset not cached.', { status: 404 });
      })()
    );
    return;
  }

  // Graceful offline bridge stub for flipbooks inside offline reader
  if (parsedReqUrl.origin === self.location.origin && parsedReqUrl.pathname === '/vyoma-progress.js') {
    event.respondWith(
      fetch(req).catch(
        () => new Response('/* offline bridge noop */', { status: 200, headers: { 'Content-Type': 'application/javascript' } })
      )
    );
    return;
  }

  // Build files (content-hashed): cached copy first. Files the /offline page loads later (lazy
  // chunks, fonts) are saved too, so the page also works with no connection.
  if (parsedReqUrl.origin === self.location.origin && parsedReqUrl.pathname.startsWith('/_next/static/')) {
    event.respondWith(
      (async () => {
        const assets = await caches.open(OFFLINE_ASSETS_CACHE);
        const cached = await assets.match(req, { ignoreSearch: true });
        if (cached) return cached;
        const res = await fetch(req);
        if (res.ok && event.clientId) {
          const client = await self.clients.get(event.clientId);
          if (client && new URL(client.url).pathname === '/offline') {
            assets.put(req, res.clone()).catch(() => {});
          }
        }
        return res;
      })()
    );
    return;
  }

  const isOfflineRoute = parsedReqUrl.pathname === '/offline' || parsedReqUrl.pathname === '/offline.html';
  if (isOfflineRoute && req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        // If device is strictly offline, serve cached app shell immediately
        if (typeof self.navigator !== 'undefined' && self.navigator.onLine === false) {
          const appCache = await caches.open(OFFLINE_APP_CACHE);
          const cached = (await appCache.match('/offline')) || (await appCache.match('/offline.html'));
          if (cached) return cached;
        }

        // When online, load from network first to let live Next.js SSR render cleanly without tab freeze
        try {
          const fresh = await fetch(req);
          if (fresh && fresh.status === 200 && parsedReqUrl.pathname === '/offline') {
            // Keep the saved copy and its script files in step with the current build
            event.waitUntil(saveOfflinePage(fresh.clone()).catch(() => {}));
          }
          return fresh;
        } catch (err) {
          // Network failed: fallback to cached offline shell
          const appCache = await caches.open(OFFLINE_APP_CACHE);
          const fallback = (await appCache.match('/offline')) || (await appCache.match('/offline.html'));
          if (fallback) return fallback;
          return new Response('Offline Library Ready', { status: 200, headers: { 'Content-Type': 'text/html' } });
        }
      })()
    );
    return;
  }

  // B. BROWSER PAGE NAVIGATION (Offline Fallback with Instant 0ms Offline Detection & Fast-Race)
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const reqUrl = new URL(req.url);
        const isReconnect = reqUrl.searchParams.has('reconnect') || reqUrl.searchParams.has('force');

        // 1. Instant check: If device is reported offline AND this is NOT an explicit reconnect attempt,
        // return offline.html IMMEDIATELY (0ms delay)
        if (!isReconnect && typeof self.navigator !== 'undefined' && self.navigator.onLine === false) {
          const appCache = await caches.open(OFFLINE_APP_CACHE);
          const cachedShell = await appCache.match('/offline.html');
          if (cachedShell) return cachedShell;
        }

        // 2. If online or reconnecting, fetch from network.
        // We race with a 4-second timeout to handle blackholed/dead TCP connections gracefully
        // while allowing live Next.js SSR / cold-starts to load the real homepage cleanly.
        try {
          const timeoutPromise = new Promise((_, reject) => {
            setTimeout(() => reject(new Error('NetworkTimeout')), 4000);
          });
          const networkPromise = fetch(req);

          const response = await Promise.race([networkPromise, timeoutPromise]);
          if (response && (response.ok || response.status < 400)) {
            return response;
          }
          return response;
        } catch (networkError) {
          // Network failed or timed out! Serve Vyoma Offline Library fallback
          console.log('[SW] Network unreachable. Serving instant offline fallback shell.');
          const appCache = await caches.open(OFFLINE_APP_CACHE);
          const cachedShell = await appCache.match('/offline.html');
          if (cachedShell) {
            return cachedShell;
          }

          return new Response(
            `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Vyoma OTT - Offline</title></head><body style="background:#080c16;color:#fff;font-family:sans-serif;text-align:center;padding:50px;"><h2>📶 Offline Mode</h2><p><a href="/offline.html" style="color:#f26422;font-weight:bold;">Open Offline Video Player &rarr;</a></p></body></html>`,
            { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
          );
        }
      })()
    );
    return;
  }

  // C. OFFLINE VIDEO FETCH INTERCEPTOR (YouTube-Style Offline Playback)
  event.respondWith(
    (async () => {
      try {
        const cache = await caches.open(OFFLINE_VIDEO_CACHE);
        let cachedResponse = (await cache.match(url)) || (await cache.match(req));

        if (!cachedResponse) {
          const keys = await cache.keys();
          const decodedTarget = decodeURIComponent(url);
          const encodedTarget = encodeURI(decodedTarget);
          const urlFilename = decodedTarget.split('/').pop()?.split('?')[0] || '';

          const matchKey = keys.find(k => {
            const kUrl = k.url;
            if (kUrl === url || kUrl === decodedTarget || kUrl === encodedTarget) return true;
            if (decodeURIComponent(kUrl) === decodedTarget) return true;
            if (urlFilename && urlFilename.length > 3 && decodeURIComponent(kUrl).includes(urlFilename)) return true;
            return false;
          });
          if (matchKey) cachedResponse = await cache.match(matchKey);
        }

        if (cachedResponse) {
          const rawMime = cachedResponse.headers.get('Content-Type');
          const cleanPath = url.split('#')[0].split('?')[0].toLowerCase();
          const fallbackMime = cleanPath.endsWith('.pdf')
            ? 'application/pdf'
            : (cleanPath.endsWith('.m4a') || cleanPath.endsWith('.mp3'))
              ? 'audio/mp4'
              : 'video/mp4';
          const mimeType = (rawMime && rawMime.includes('/')) ? rawMime : fallbackMime;

          // HTML5 Video Range request handling (Range: bytes=start-end)
          const rangeHeader = req.headers.get('range');
          if (rangeHeader && cachedResponse.status === 200) {
            const blob = await cachedResponse.blob();
            const bytes = rangeHeader.replace(/bytes=/, '').split('-');
            const start = parseInt(bytes[0], 10) || 0;
            const end = bytes[1] ? parseInt(bytes[1], 10) : blob.size - 1;

            const chunk = blob.slice(start, end + 1);
            return new Response(chunk, {
              status: 206,
              statusText: 'Partial Content',
              headers: {
                'Content-Range': `bytes ${start}-${end}/${blob.size}`,
                'Accept-Ranges': 'bytes',
                'Content-Length': String(chunk.size),
                'Content-Type': mimeType,
              },
            });
          }
          return cachedResponse;
        }

        // If not in cache, attempt network fetch
        return await fetch(req);
      } catch (networkErr) {
        // Network failed (Device is offline / airplane mode / no internet)
        // Fallback: Check offline cache again
        try {
          const cache = await caches.open(OFFLINE_VIDEO_CACHE);
          let fallback = (await cache.match(url)) || (await cache.match(req));
          if (!fallback) {
            const keys = await cache.keys();
            const decodedTarget = decodeURIComponent(url);
            const urlFilename = decodedTarget.split('/').pop()?.split('?')[0] || '';
            const matchKey = keys.find(k => {
              const kUrl = k.url;
              return kUrl === url || decodeURIComponent(kUrl) === decodedTarget || (urlFilename && urlFilename.length > 3 && decodeURIComponent(kUrl).includes(urlFilename));
            });
            if (matchKey) fallback = await cache.match(matchKey);
          }
          if (fallback) return fallback;
        } catch (e) {}

        throw networkErr;
      }
    })()
  );
});

// 4. PUSH NOTIFICATIONS: handled by OneSignal's own worker at /push/onesignal/ (separate scope).
