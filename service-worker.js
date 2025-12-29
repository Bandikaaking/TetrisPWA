const CACHE_NAME = 'tetris-pwa-v2';
const ASSETS = [
    './',
    './index.html',
    './ui.css',
    './tetris.js',
    './manifest.json'
];

// Telepítéskor elmentjük a fájlokat offline használatra
self.addEventListener('install', (e) => {
    e.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            return cache.addAll(ASSETS);
        })
    );
});

// Hálózati kérés esetén először a cache-ből próbáljuk betölteni
self.addEventListener('fetch', (e) => {
    e.respondWith(
        caches.match(e.request).then((response) => {
            return response || fetch(e.request);
        })
    );
});