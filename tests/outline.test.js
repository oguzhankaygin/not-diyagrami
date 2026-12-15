import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agacTanTaslak, ayristir, oneriTur } from '../docs/lib/outline.js';
import { ORNEKLER } from '../docs/lib/ornekler.js';

const d = (etiket, ...cocuklar) => ({ etiket, cocuklar: cocuklar.map(cocuk => typeof cocuk === 'string' ? d(cocuk) : cocuk) });

test('başlık, farklı madde işaretleri, numara ve sekme', () => {
  const metin = '# Ders\n## Bölüm\n- **Kalın**\n\t+ _Eğik_\n    • `Kod`\n* Madde\n### Alt bölüm\n1. Bir\n2) İki\n# Diğer';
  assert.deepEqual(ayristir(metin), { agac: d('Ders', d('Bölüm', d('Kalın', 'Eğik', 'Kod'), 'Madde',
    d('Alt bölüm', 'Bir', 'İki')), 'Diğer'), atilan: 0 });
  assert.deepEqual(ayristir('# Ders\n###### Alt\n####### Düz\n#etiket\n2.yazı\n*işaret').agac,
    d('Ders', d('Alt', '####### Düz', '#etiket', '2.yazı', '*işaret')));
});

test('düz metin, tek dal, birden fazla üst öğe ve iki nokta', () => {
  assert.deepEqual(ayristir('\nKonu\n  Açıklama\r\nSon').agac, d('Konu', 'Açıklama', 'Son'));
  assert.deepEqual(ayristir('- İlk\n- İkinci').agac, d('Notlar', 'İlk', 'İkinci'));
  assert.deepEqual(ayristir('- İlk\n  - Çocuk').agac, d('İlk', 'Çocuk'));
  assert.deepEqual(ayristir('Kavramlar:\n  Başlık:\n    Terim\n  Benzer\nDiğer').agac,
    d('Notlar', d('Kavramlar:', d('Başlık:', 'Terim'), 'Benzer'), 'Diğer'));
  assert.deepEqual(ayristir('Adres: örnek\n  Düz\nSon').agac, d('Adres: örnek', 'Düz', 'Son'));
});

test('yalnızca çitli kod bloklarını atlar', () => {
  assert.deepEqual(ayristir('```js\n# Yok\n- Yok\n```\n# Ders\n- önce `kod` sonra\n```\n- Yok\n```').agac,
    d('Ders', 'önce kod sonra'));
  assert.deepEqual(ayristir(' \n```\n# Yok\n```'), { agac: null, atilan: 0 });
});

test('düğüm, derinlik ve Unicode etiket sınırları', () => {
  const metin = '# ' + '😀'.repeat(121) + '\n' + '- Dal\n'.repeat(155);
  const { agac, atilan } = ayristir(metin);
  assert.equal(agac.etiket, '😀'.repeat(119) + '…');
  assert.equal(agac.cocuklar.length, 149);
  assert.equal(atilan, 6);
  assert.equal(ayristir('Kök:\n' + '  - Dal\n'.repeat(149)).atilan, 0);
  const derin = ayristir('# Kök\n' + Array.from({ length: 8 }, (_, i) => ' '.repeat(i * 2) + '- ' + i).join('\n')).agac;
  let son = derin;
  for (let i = 0; i < 4; i++) son = son.cocuklar[0];
  assert.deepEqual(son.cocuklar.map(cocuk => cocuk.etiket), ['4', '5', '6', '7']);
  assert.ok(son.cocuklar.every(cocuk => !cocuk.cocuklar.length));
});

test('Markdown taslağı gidiş-dönüşte dalları korur', () => {
  for (const { metin } of Object.values(ORNEKLER)) {
    const { agac } = ayristir(metin);
    assert.deepEqual(ayristir(agacTanTaslak(agac)).agac, agac);
  }
  const { agac } = ayristir('- 1. Etiket\n- # İşaret\n- `a`');
  assert.deepEqual(ayristir(agacTanTaslak(agac)).agac, agac);
  assert.equal(agacTanTaslak(null), '');
});

test('tür önerisi işaretlerin çoğunluğuna, ardından derinliğe bakar', () => {
  for (const { metin, tur } of Object.values(ORNEKLER)) assert.equal(oneriTur(ayristir(metin).agac, metin), tur);
  const tur = metin => oneriTur(ayristir(metin).agac, metin);
  assert.equal(tur('# Akış\nA → B\nB -> C\nC => D'), 'akis');
  assert.equal(tur('# Dengeli\n- Düz\n1. Sıra'), 'zihin');
  assert.equal(tur('# Kök\n- A\n  - B\n    - C\n```\n1. Gizli\n2. Gizli\n```'), 'hiyerarsi');
  assert.equal(tur('# Kök\n12.yalnız\nDeğer > 2'), 'zihin');
});

test('100 KB kötü niyetli not ve tür önerisi 200 ms altında tamamlanır', () => {
  for (const metin of ['a'.repeat(100_000), '{'.repeat(100_000), '-\n'.repeat(50_000),
    '- x\n'.repeat(25_000), ' '.repeat(99_998) + '-x',
    '1'.repeat(99_998) + '.x', '# Kök\n' + ' '.repeat(99_990) + '- x']) {
    // Isınma çağrısı: ilk çağrıdaki JIT derlemesi ölçüme girmesin (yük altında yanlış alarm veriyordu).
    oneriTur(ayristir(metin).agac, metin);
    const basla = performance.now();
    const { agac } = ayristir(metin);
    oneriTur(agac, metin);
    const sure = performance.now() - basla;
    assert.ok(sure < 200, `${JSON.stringify(metin.slice(0, 6))}: ${sure.toFixed(1)} ms`);
  }
});

test('sözcük içindeki alt çizgiler eğik yazı sayılmaz', async () => {
  const { ayristir } = await import('../docs/lib/outline.js');
  const { agac } = ayristir('# Kod\n- my_var_name ve _vurgu_');
  assert.equal(agac.cocuklar[0].etiket, 'my_var_name ve vurgu');
});

test('yıl ile başlayan satır madde sayılmaz; kapanmayan kod çiti notu yutmaz', () => {
  const { agac } = ayristir('# Tarih\n- 1923. Cumhuriyet ilan edildi\n- Kod:\n```python\nprint(1)\n- Son madde');
  const etiketler = JSON.stringify(agac);
  assert.match(etiketler, /1923\. Cumhuriyet/u);
  assert.match(etiketler, /Son madde/u);
  const kapali = ayristir('# A\n~~~\n- gizli\n~~~\n- açık').agac;
  assert.deepEqual(kapali.cocuklar.map(c => c.etiket), ['açık']);
});
