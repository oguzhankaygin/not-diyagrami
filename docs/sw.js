const ONBELLEK = 'not-diyagrami-v2';
const ZORUNLU_DOSYALAR = [
  './', './index.html', './stil.css', './app.js', './sw.js',
  './lib/not-dosya.js', './lib/outline.js', './lib/layout.js', './lib/svg.js', './lib/claude.js', './lib/ornekler.js',
  './manifest.webmanifest', './ikon.svg',
];
const ISTEGE_BAGLI_DOSYALAR = ['./.nojekyll', './ikon-192.png', './ikon-512.png'];

self.addEventListener('install', olay => {
  olay.waitUntil((async () => {
    const onbellek = await caches.open(ONBELLEK);
    await onbellek.addAll(ZORUNLU_DOSYALAR);
    await Promise.allSettled(ISTEGE_BAGLI_DOSYALAR.map(dosya => onbellek.add(dosya)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', olay => {
  olay.waitUntil((async () => {
    const adlar = await caches.keys();
    await Promise.all(adlar.filter(ad => ad.startsWith('not-diyagrami-') && ad !== ONBELLEK)
      .map(ad => caches.delete(ad)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', olay => {
  const istek = olay.request;
  const adres = new URL(istek.url);
  if (istek.method !== 'GET' || adres.origin !== self.location.origin) return;
  olay.respondWith((async () => {
    let yanit;
    try {
      yanit = await fetch(istek);
    } catch {
      return (await caches.match(istek, { cacheName: ONBELLEK, ignoreSearch: true })) ?? Response.error();
    }
    const htmlVendor = adres.pathname.includes('/lib/vendor/') && /text\/html/i.test(yanit.headers.get('content-type'));
    if (yanit.ok && !htmlVendor) {
      try {
        const onbellek = await caches.open(ONBELLEK);
        await onbellek.put(istek, yanit.clone());
      } catch {
        // Ağ yanıtı, önbelleğe yazılamadığında da kullanılabilir.
      }
    }
    return yanit;
  })());
});
