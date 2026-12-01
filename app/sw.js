/* App shell for /app/ only. Does not control the rest of the site. */
'use strict';

var CACHE = 'zoplab-app-v5';
var SHELL = [
  '/app/',
  '/app/index.html',
  '/app/app.css',
  '/app/app.js',
  '/app/manifest.json',
  '/app/manifest.webmanifest',
  '/app/icons/icon-192.png',
  '/app/icons/icon-512.png',
  '/app/icons/icon-maskable-192.png',
  '/app/icons/icon-maskable-512.png',
  '/app/icons/apple-touch-icon.png',
  '/app/reader/reader.css',
  '/app/reader/reader.js',
  '/app/reader/data/vol1.json',
  '/app/reader/data/vol2.json',
  '/app/reader/data/vol3.json',
  '/app/reader/data/vol4.json',
  '/app/reader/data/vol5.json',
  '/app/reader/data/vol6.json',
  '/app/reader/data/vol7.json'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(SHELL);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (key) {
        return key !== CACHE;
      }).map(function (key) {
        return caches.delete(key);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;

  var url;
  try {
    url = new URL(req.url);
  } catch (err) {
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/app/') !== 0) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (cache) {
            cache.put('/app/index.html', copy);
          });
        }
        return res;
      }).catch(function () {
        return caches.match('/app/index.html').then(function (cached) {
          return cached || new Response('이 화면을 아직 이 기기에 저장하지 못했어요.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' }
          });
        });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (cached) {
      var network = fetch(req).then(function (res) {
        if (res && res.ok && res.type === 'basic') {
          var copy = res.clone();
          caches.open(CACHE).then(function (cache) {
            cache.put(req, copy);
          });
        }
        return res;
      }).catch(function () {
        return cached;
      });
      return cached || network;
    })
  );
});
