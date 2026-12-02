import assert from 'node:assert/strict';
import { test } from 'node:test';
import { yerlesim } from '../docs/lib/layout.js';
import { ayristir } from '../docs/lib/outline.js';
import { ORNEKLER } from '../docs/lib/ornekler.js';

function sinirlariKontrolEt({ genislik, yukseklik, dugumler }) {
  for (const [i, a] of dugumler.entries()) {
    assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= genislik && a.y + a.h <= yukseklik);
    for (const b of dugumler.slice(i + 1)) {
      assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y,
        `Çakışan düğümler: ${a.id}, ${b.id}`);
    }
  }
}

test('zihin haritasında dallar kökün iki yanında, kenarlar eğridir', () => {
  const { agac } = ayristir(ORNEKLER.hucre.metin);
  const model = yerlesim(agac, 'zihin');
  const [kok, ...digerleri] = model.dugumler;
  const dallar = digerleri.filter(d => d.derinlik === 1);
  assert.ok(Math.abs(kok.x + kok.w / 2 - model.genislik / 2) <= 1);
  assert.ok(dallar.some(d => d.x + d.w < kok.x));
  assert.ok(dallar.some(d => d.x > kok.x + kok.w));
  assert.ok(model.kenarlar.every(k => k.yol.includes(' C ')));
  sinirlariKontrolEt(model);
});

test('hiyerarşi derinliğe göre girinti ve dirsekli kenar kullanır', () => {
  const { agac } = ayristir(ORNEKLER.fotosentez.metin);
  const model = yerlesim(agac, 'hiyerarsi');
  assert.ok(model.dugumler.every(d => d.x === 24 + d.derinlik * 26));
  assert.ok(model.kenarlar.every(k => k.yol.includes(' V ') && k.yol.includes(' H ')));
  sinirlariKontrolEt(model);
});

test('akışta alt maddeler kutu içinde ve sıra yukarıdan aşağıdır', () => {
  const { agac } = ayristir(ORNEKLER.odev.metin);
  const model = yerlesim(agac, 'akis');
  assert.equal(model.dugumler.length, agac.cocuklar.length + 1);
  assert.ok(model.dugumler.some(d => d.satirlar.some(s => s.includes('• Adı'))));
  assert.ok(model.kenarlar.every(({ kimden, kime, yol }) => kime === kimden + 1 && yol.includes(' V ')));
  sinirlariKontrolEt(model);
});

test('sarma sözcük sınırına uyar ve uzun bir sözcüğü böler', () => {
  const { agac } = ayristir('# Kısa sözcükler ile bir etiket\n- ' + 'W'.repeat(100));
  const { dugumler } = yerlesim(agac, 'zihin');
  assert.deepEqual(dugumler[0].satirlar, ['Kısa sözcükler ile bir', 'etiket']);
  assert.equal(dugumler[1].satirlar.join(''), 'W'.repeat(100));
  assert.ok(dugumler[1].satirlar.every(satir => satir.length <= 24));
});

test('üç türde 150 düğüm 200 ms altında ve sınırlar içinde', () => {
  const { agac } = ayristir('# Kök\n' + Array.from({ length: 149 }, (_, i) =>
    '  '.repeat(i % 5) + '- ' + 'Uzun bir etiket '.repeat(i % 7 + 1) + i).join('\n'));
  for (const tur of ['zihin', 'hiyerarsi', 'akis']) {
    const basla = performance.now();
    const model = yerlesim(agac, tur);
    assert.ok(performance.now() - basla < 200);
    if (tur !== 'akis') assert.equal(model.dugumler.length, 150);
    sinirlariKontrolEt(model);
  }
});
