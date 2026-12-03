<?php
// Service worker. Served by PHP so the cache name follows the published app version:
// when a developer publishes a release, phones notice the new worker and show "Update now".
declare(strict_types=1);
require __DIR__ . '/lib/bootstrap.php';
require __DIR__ . '/lib/layout.php';

header('Content-Type: application/javascript; charset=utf-8');
header('Cache-Control: no-cache');
header('Service-Worker-Allowed: ' . (app_path() ?: '') . '/');
$version = app_version() . '-' . ASSET_VERSION;
?>
/* KAITHI service worker, version <?= $version ?> */
const VERSION = <?= json_encode($version) ?>;
const CACHE = 'kaithi-' + VERSION;
const SHELL = [
  'offline.html',
  'assets/style.css?v=<?= ASSET_VERSION ?>',
  'assets/icons.js?v=<?= ASSET_VERSION ?>',
  'assets/app.js?v=<?= ASSET_VERSION ?>',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/icons/favicon-32.png',
];

self.addEventListener('install', (e) => {
  // wait for the player to tap "Update now" instead of switching mid-game
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('kaithi-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data === 'skipWaiting') self.skipWaiting();
  if (e.data === 'version' && e.source) e.source.postMessage({ version: VERSION });
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.endsWith('/api.php') || url.pathname.endsWith('/sw.php') || url.pathname.endsWith('/download.php')) return;

  if (req.mode === 'navigate') {
    // pages: always fresh from the network, the offline page if there is none
    e.respondWith(fetch(req).catch(() => caches.match('offline.html')));
    return;
  }
  if (url.pathname.includes('/assets/')) {
    // versioned files: cache first
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    })));
  }
});

// Pushes arrive empty; fetch the newest notification text (the cookie identifies the player).
self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    let n = { title: 'KAITHI', text: '', url: 'index.php', tag: 'kaithi' };
    try {
      const r = await fetch('api.php?action=notif_latest', { credentials: 'include', headers: { 'X-KG': '1' } });
      const j = await r.json();
      if (j.ok) n = j;
    } catch (err) { /* show the generic one */ }
    await self.registration.showNotification(n.title, {
      body: n.text, tag: n.tag, renotify: true,
      icon: 'assets/icons/icon-192.png', badge: 'assets/icons/maskable-192.png',
      data: { url: n.url },
    });
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = new URL(e.notification.data && e.notification.data.url || 'index.php', self.registration.scope).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (w.url === target && 'focus' in w) return w.focus();
    }
    if (wins[0] && 'navigate' in wins[0]) { await wins[0].navigate(target); return wins[0].focus(); }
    return self.clients.openWindow(target);
  })());
});
