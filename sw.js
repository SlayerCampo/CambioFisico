const SHELL_CACHE = 'fitcouple-shell-v13';
const VIDEO_CACHE = 'fitcouple-videos-v1';
const FONT_CACHE = 'fitcouple-fonts-v1';

const SHELL_ASSETS = [
  './',
  './manifest.json',
  './css/styles.css',
  './js/icons.js',
  './js/data.js',
  './js/storage.js',
  './js/timer.js',
  './js/confetti.js',
  './js/vendor/supabase.min.js',
  './js/realtime.js',
  './js/report.js',
  './js/app.js',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/photos/banner-boxing.jpg',
  './assets/photos/banner-legs.jpg',
  './assets/photos/banner-pull.jpg',
  './assets/photos/banner-push.jpg',
  './assets/stickers/badge-clock.png',
  './assets/stickers/badge-fire.png',
  './assets/stickers/badge-heart.png',
  './assets/stickers/badge-legs.png',
  './assets/stickers/badge-moon.png',
  './assets/stickers/badge-pull.png',
  './assets/stickers/badge-push.png',
  './assets/stickers/badge-shield.png',
  './assets/stickers/badge-trophy.png',
  './assets/stickers/badge-water.png',
  './assets/stickers/celebration-hug.gif',
  './assets/stickers/couple-abs.gif',
  './assets/stickers/couple-boxing.gif',
  './assets/stickers/couple-hero.gif',
  './assets/stickers/eileen-gym.gif',
  './assets/stickers/eileen-love.gif',
  './assets/stickers/rest-sleep.gif',
  './assets/stickers/eileen/badge-backpack.png',
  './assets/stickers/eileen/badge-core.png',
  './assets/stickers/eileen/badge-glute.png',
  './assets/stickers/eileen/badge-hiit.png',
  './assets/stickers/eileen/badge-rest.png',
  './assets/stickers/eileen/eileen-cardio.gif',
  './assets/stickers/eileen/eileen-celebrate.gif',
  './assets/stickers/eileen/eileen-exercise.gif',
  './assets/stickers/eileen/eileen-yoga.gif'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  const keep = new Set([SHELL_CACHE, VIDEO_CACHE, FONT_CACHE]);
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => !keep.has(k)).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

async function cleanNonRedirectedResponse(res) {
  if (!res || !res.redirected) return res;
  const body = await res.arrayBuffer();
  const headers = new Headers(res.headers);
  return new Response(body, {
    status: res.status,
    statusText: res.statusText,
    headers
  });
}

async function handleVideoRequest(request) {
  const url = new URL(request.url);
  const cacheKey = new Request(url.origin + url.pathname);
  const cache = await caches.open(VIDEO_CACHE);
  const cached = await cache.match(cacheKey);

  if (!cached) {
    return fetch(request);
  }

  const rangeHeader = request.headers.get('range');
  if (!rangeHeader) {
    return cached;
  }

  const buf = await cached.arrayBuffer();
  const total = buf.byteLength;
  const match = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
  if (!match) {
    return new Response(buf, {
      status: 200,
      headers: {
        'Content-Type': 'video/mp4',
        'Content-Length': String(total),
        'Accept-Ranges': 'bytes'
      }
    });
  }

  const start = Number(match[1]);
  const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
  const chunk = buf.slice(start, end + 1);

  return new Response(chunk, {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': 'video/mp4',
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': String(chunk.byteLength)
    }
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Never cache /api/ server endpoints
  if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) return;

  // 1. Local MP4 videos with proper HTTP 206 Range support for iOS & Android
  if (url.origin === self.location.origin && url.pathname.endsWith('.mp4')) {
    event.respondWith(handleVideoRequest(req));
    return;
  }

  // 2. Navigation requests (including legacy /index.html PWA shortcuts):
  // Always serve clean non-redirected "./" shell to prevent Cloudflare 308 ERR_FAILED!
  if (req.mode === 'navigate' && url.origin === self.location.origin) {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const rootUrl = new URL('./', self.registration.scope).href;
        const cached = await cache.match(rootUrl);
        const networkFetch = fetch(rootUrl, { cache: 'no-cache' })
          .then(async (fresh) => {
            if (fresh && fresh.ok && fresh.status === 200) {
              const clean = await cleanNonRedirectedResponse(fresh);
              cache.put(rootUrl, clean.clone());
              return clean;
            }
            return null;
          })
          .catch(() => null);

        if (cached && !cached.redirected) {
          event.waitUntil(networkFetch);
          return cached;
        }
        const fresh = await networkFetch;
        if (fresh) return fresh;
        if (cached) return cleanNonRedirectedResponse(cached);
        return new Response('Sin conexión', { status: 503 });
      })
    );
    return;
  }

  // 3. Google Fonts runtime cache
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.open(FONT_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        try {
          const fresh = await fetch(req);
          if (fresh.ok) cache.put(req, fresh.clone());
          return fresh;
        } catch (_) {
          return new Response('', { status: 504 });
        }
      })
    );
    return;
  }

  // 4. Same-origin static assets: Stale-While-Revalidate (never store redirected responses)
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const cached = await cache.match(req, { ignoreSearch: true });
        const networkFetch = fetch(req)
          .then((fresh) => {
            if (fresh && fresh.ok && fresh.status === 200 && !fresh.redirected) {
              cache.put(req, fresh.clone());
            }
            return fresh;
          })
          .catch(() => null);

        if (cached && !cached.redirected) {
          event.waitUntil(networkFetch);
          return cached;
        }

        const fresh = await networkFetch;
        if (fresh) return fresh;
        return new Response('Sin conexión', { status: 503 });
      })
    );
  }
});