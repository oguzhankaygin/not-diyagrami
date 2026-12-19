import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const dosya = yol => new URL(yol, new URL('../docs/', import.meta.url));
const oku = yol => readFileSync(dosya(yol), 'utf8');

test('service worker vendor dışındaki site dosyalarını listeler ve eksik PNG ile kurulabilir', async () => {
  const olaylar = {};
  const onbellekte = [];
  const ekle = async yol => {
    if (!existsSync(dosya(yol))) throw new Error('Eksik dosya');
    onbellekte.push(yol);
  };
  const kod = oku('sw.js');
  runInNewContext(kod, {
    self: { addEventListener: (ad, olay) => { olaylar[ad] = olay; }, skipWaiting: async () => {} },
    caches: { open: async ad => {
      assert.equal(ad, 'not-diyagrami-v2');
      return { addAll: yollar => Promise.all(yollar.map(ekle)), add: ekle };
    } },
  });
  await new Promise((coz, reddet) => olaylar.install({ waitUntil: soz => soz.then(coz, reddet) }));
  const pngler = ['./ikon-192.png', './ikon-512.png'];
  for (const png of pngler) assert.ok(kod.includes(png));
  const liste = ['./', ...readdirSync(dosya('./'), { recursive: true, withFileTypes: true })
    .filter(oge => oge.isFile() && !oge.parentPath.endsWith('/vendor')).map(oge => (oge.parentPath.endsWith('/lib') ? './lib/' : './') + oge.name)];
  assert.deepEqual(onbellekte.sort(), liste.sort());
});

test('manifest, ikonlar ve sayfa bağlantıları GitHub Pages alt yoluna uygundur', () => {
  const manifest = JSON.parse(oku('manifest.webmanifest'));
  assert.equal(manifest.lang, 'tr');
  assert.ok(manifest.name && manifest.description && manifest.theme_color && manifest.background_color);
  assert.ok(manifest.short_name.length <= 15);
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.display, 'standalone');
  assert.deepEqual(manifest.icons.map(({ src, sizes, purpose }) => [src, sizes, purpose]), [
    ['ikon.svg', 'any', 'any'], ['ikon-192.png', '192x192', 'any'],
    ['ikon-512.png', '512x512', 'any'], ['ikon-512.png', '512x512', 'maskable'],
  ]);
  assert.match(oku('ikon.svg'), /viewBox="0 0 512 512"/u);
  assert.doesNotMatch(oku('ikon.svg'), /<text/u);
  for (const [yol, boyut] of [['ikon-192.png', 192], ['ikon-512.png', 512]]) {
    if (!existsSync(dosya(yol))) continue;
    const png = readFileSync(dosya(yol));
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(png.readUInt32BE(16), boyut);
    assert.equal(png.readUInt32BE(20), boyut);
  }
  const html = oku('index.html');
  assert.match(html, /name="theme-color"/u);
  for (const yol of ['./manifest.webmanifest', './ikon.svg', './ikon-192.png']) assert.ok(html.includes(yol));
  assert.doesNotMatch(oku('app.js'), /innerHTML/u);
});

test('service worker ağı önce dener ve yalnızca yerel GET isteklerini karşılar', async () => {
  const olaylar = {};
  const origin = 'https://example.test';
  const istek = { url: origin + '/not-diyagrami/?ornek=1', method: 'GET' };
  const agYaniti = { ok: true, clone: () => 'kopya' };
  let cevrimdisi = false;
  let yazilan;
  runInNewContext(oku('sw.js'), {
    self: { location: { origin }, addEventListener: (ad, olay) => { olaylar[ad] = olay; } },
    URL,
    fetch: async gelen => {
      assert.equal(gelen, istek);
      if (cevrimdisi) throw new Error('Çevrimdışı');
      return agYaniti;
    },
    caches: {
      open: async () => { return { put: async (...gelen) => { yazilan = gelen; } }; },
      match: async (gelen, secenek) => {
        assert.equal(gelen, istek);
        assert.equal(secenek.cacheName, 'not-diyagrami-v2');
        assert.equal(secenek.ignoreSearch, true);
        return 'önbellek';
      },
    },
  });
  const gonder = request => {
    let yanit;
    olaylar.fetch({ request, respondWith: soz => { yanit = soz; } });
    return yanit;
  };
  assert.equal(await gonder(istek), agYaniti);
  assert.deepEqual(yazilan, [istek, 'kopya']);
  istek.url = origin + '/not-diyagrami/lib/vendor/pdf.min.mjs';
  yazilan = null;
  agYaniti.headers = new Headers({ 'content-type': 'text/html; charset=utf-8' });
  await gonder(istek);
  assert.equal(yazilan, null);
  agYaniti.headers.set('content-type', 'text/javascript');
  await gonder(istek);
  assert.deepEqual(yazilan, [istek, 'kopya']);
  cevrimdisi = true;
  assert.equal(await gonder(istek), 'önbellek');
  assert.equal(gonder({ ...istek, method: 'POST' }), undefined);
  assert.equal(gonder({ ...istek, url: 'https://other.test/' }), undefined);
});
