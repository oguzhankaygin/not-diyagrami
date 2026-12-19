import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { ayristir, METIN_SINIRI } from '../docs/lib/outline.js';
import { ACIK_SINIR, DOSYA_SINIRI, wordXmlMetni, docxMetni, notDosyasiOku, pdfNotMetni, pdfOgeleriSatirlari } from '../docs/lib/not-dosya.js';

function zip(dosyalar, sikistir = true) {
  const yerel = [];
  const merkez = [];
  let konum = 0;
  for (const [ad, icerik] of Object.entries(dosyalar)) {
    const adB = Buffer.from(ad);
    const ham = Buffer.from(icerik);
    const veri = sikistir ? deflateRawSync(ham) : ham;
    const y = Buffer.alloc(30);
    y.writeUInt32LE(0x04034b50, 0); y.writeUInt16LE(sikistir ? 8 : 0, 8);
    y.writeUInt32LE(veri.length, 18); y.writeUInt32LE(ham.length, 22); y.writeUInt16LE(adB.length, 26);
    const m = Buffer.alloc(46);
    m.writeUInt32LE(0x02014b50, 0); m.writeUInt16LE(sikistir ? 8 : 0, 10);
    m.writeUInt32LE(veri.length, 20); m.writeUInt32LE(ham.length, 24); m.writeUInt16LE(adB.length, 28);
    m.writeUInt32LE(konum, 42);
    yerel.push(y, adB, veri);
    merkez.push(m, adB);
    konum += 30 + adB.length + veri.length;
  }
  const merkezB = Buffer.concat(merkez);
  const son = Buffer.alloc(22);
  son.writeUInt32LE(0x06054b50, 0); son.writeUInt16LE(Object.keys(dosyalar).length, 8);
  son.writeUInt16LE(Object.keys(dosyalar).length, 10); son.writeUInt32LE(merkezB.length, 12); son.writeUInt32LE(konum, 16);
  const tum = Buffer.concat([...yerel, merkezB, son]);
  return tum.buffer.slice(tum.byteOffset, tum.byteOffset + tum.length);
}


const paragraf = (metin, ayar = '') => `<w:p><w:pPr>${ayar}</w:pPr><w:r><w:t>${metin}</w:t></w:r></w:p>`;
const stil = id => `<w:pStyle w:val="${id}"/>`;
const liste = n => `<w:numPr><w:ilvl w:val="${n}"/></w:numPr>`;
const belge = xml => `<w:document><w:body>${xml}</w:body></w:document>`;

test('Word başlıkları, alt maddeler ve tablo hücreleri ağaca aktarılır', async () => {
  const xml = belge(paragraf('Biyoloji', stil('Title')) + '<w:p/>' + paragraf('Hücre', stil('s2'))
    + paragraf('Organeller', liste(0)) + paragraf('Mitokondri', liste(1))
    + '<w:tbl><w:tr><w:tc>' + paragraf('A &amp; B') + '</w:tc><w:tc>' + paragraf('C') + '</w:tc></w:tr></w:tbl>');
  const veri = zip({ 'word/document.xml': xml, 'word/styles.xml': '<w:style w:styleId="s2"><w:name w:val="Başlık 2"/></w:style>' });
  const { metin } = await notDosyasiOku(new File([veri], 'ders.docx'));
  assert.equal(metin, '# Biyoloji\n## Hücre\n- Organeller\n  - Mitokondri\nA & B\nC');
  const { agac } = ayristir(metin);
  assert.equal(agac.cocuklar[0].cocuklar[0].cocuklar[0].etiket, 'Mitokondri');
});

test('stil dosyası olmadan başlık kimliği ve outlineLvl okunur', async () => {
  const xml = belge(paragraf('A', stil('Heading1')) + paragraf('B', stil('Başlık2')) + paragraf('C', '<w:outlineLvl w:val="2"/>'));
  assert.equal(await docxMetni(zip({ 'word/document.xml': xml }, false)), '# A\n## B\n### C');
});

test('ZIP açma sınırı sahte boyutla da aşılamaz', async () => {
  const veri = zip({ 'word/document.xml': 'a'.repeat(ACIK_SINIR + 1) });
  await assert.rejects(docxMetni(veri), /Word/);
  const konum = new DataView(veri).getUint32(veri.byteLength - 6, true);
  new DataView(veri).setUint32(konum + 24, 100, true);
  await assert.rejects(docxMetni(veri), /Word/);
});

test('desteklenmeyen, bozuk, boş ve büyük dosyalar reddedilir', async () => {
  for (const ad of ['a.doc', 'a.pptx']) await assert.rejects(notDosyasiOku(new File([], ad)), /PowerPoint/);
  await assert.rejects(notDosyasiOku(new File(['x'], 'x.docx')), /Word/);
  await assert.rejects(notDosyasiOku(new File([], 'x.txt')), /metin bulunamadı/);
  await assert.rejects(notDosyasiOku({ name: 'x.pdf', size: DOSYA_SINIRI + 1 }), /15 MB/);
});

test('UTF-8 BOM atılır, boşluklar korunur, kesme bildirilir', async () => {
  const ham = '# Not\r\n  - Çığ  \n';
  const veri = await notDosyasiOku(new File(['\uFEFF' + ham], 'x.MD'));
  assert.equal(veri.metin, ham);
  assert.equal(veri.kisaltildi, false);
  const uzun = await notDosyasiOku(new File(['ü'.repeat(METIN_SINIRI + 1)], 'x.txt'));
  assert.equal(uzun.metin.length, METIN_SINIRI);
  assert.equal(uzun.kisaltildi, true);
});

const satir = (yazi, x = 10, yukseklik = 12) => ({ yazi, x, yukseklik });
const sayfa = (...yazilar) => yazilar.map(yazi => satir(yazi));

test('PDF öğeleri konum, yükseklik ve satır sonuyla gruplanır', () => {
  const oge = (str, x, y) => ({ str, transform: [1, 0, 0, 1, x, y], height: 12, width: 7 });
  assert.deepEqual(pdfOgeleriSatirlari([oge('•', 10, 60), oge('Dal', 20, 60), oge('Alt', 30, 40)]),
    [{ ...satir('• Dal'), y: 60 }, { ...satir('Alt', 30), y: 40 }]);
});

test('belge kenarları temizlenir, iletişim, girinti ve devam satırları korunur', () => {
  const sayfalar = [1, 2, 3].map(i => [
    satir('Üniversite'), satir('Konu ' + i), satir('• Hüc-'), satir('renin', 30), satir('yapısı', 30),
    satir('◦ Zar', 30), ...sayfa(...Array.from({ length: 14 }, (_, n) => 'Örnek ' + n)),
    satir('ders@okul.edu'), satir(String(i)),
  ]);
  const { metin, kip } = pdfNotMetni(sayfalar);
  assert.equal(kip, 'belge');
  assert.match(metin, /^Konu 1\n- Hücrenin yapısı\n  - Zar/);
  assert.doesNotMatch(metin, /Üniversite|^\d+$/m);
  assert.equal(metin.match(/ders@okul.edu/g).length, 3);
});

test('slayt kapağı, büyük başlık ve devam sayfaları tek ağaç oluşturur', () => {
  const { kip, metin } = pdfNotMetni([sayfa('Ders'), [satir('Giriş'), satir('Enerji', 10, 26), satir('✓ Isı')],
    [satir('Enerji (devam)', 10, 26), satir('• Işık')], [satir('Madde', 10, 26), satir('– Katı')]]);
  assert.equal(kip, 'slayt');
  assert.equal(metin, '# Ders\n## Enerji\n- Giriş\n- Isı\n- Işık\n## Madde\n- Katı');
  assert.deepEqual(ayristir(metin).agac.cocuklar.map(d => d.etiket), ['Enerji', 'Madde']);
});

test('PDF ilk 80 sayfayla sınırlanır', () => {
  const veri = pdfNotMetni(Array.from({ length: 83 }, (_, i) => sayfa('Konu ' + i)));
  assert.equal(veri.atlananSayfa, 3);
  assert.ok(veri.metin.endsWith('\nKonu 79'));
});

test('kısa slaytlarda tutarlı sayfa numarası silinir, sabit yıl korunur', () => {
  const veri = pdfNotMetni([1, 2, 3].map(i => [satir('Tarih', 10, 26), ...sayfa('2024', String(i))]));
  assert.equal(veri.metin, '## Tarih\n- 2024\n- 2024\n- 2024');
});

test('tekrarlanan büyük slayt başlığı üst bilgi sayılmaz', () => {
  const veri = pdfNotMetni([1, 2, 3].map(i => [satir('Fen', 10, 24), ...sayfa('Dal ' + i, '• B', '• C', '• D', '• E')]));
  assert.equal(veri.metin.match(/## Fen/g)?.length, 1);
  assert.match(veri.metin, /- Dal 3/);
});

test('iki sayfada yıllar ve salt numaralar, üç sayfada iç konumdaki sayılar kalır', () => {
  assert.equal(pdfNotMetni([sayfa('2023', 'Gelir', '1'), sayfa('2024', 'Gider', '2')]).metin,
    '2023\nGelir\n1\n2024\nGider\n2');
  const sayfalar = [1, 2, 3].map(i => pdfOgeleriSatirlari([String(i), 'Üst', 'Alt'].map((str, j) =>
    ({ str, height: 10, transform: [1, 0, 0, 1, 0, [50, 90, 10][j]] }))));
  assert.equal(pdfNotMetni(sayfalar).metin.match(/^\d$/gm).length, 3);
});

test('tekrarlanan maddeler ve dış satırı kalan iç satırlar silinmez', () => {
  for (const yazi of ['1. Giriş', '123) Giriş', 'ç) Giriş', 'b. Giriş', '• Giriş', '– Giriş']) {
    const { metin } = pdfNotMetni([1, 2, 3].map(i => sayfa('Ders', yazi, 'A', 'B', 'İç', 'Son ' + i)));
    assert.doesNotMatch(metin, /Ders/);
    assert.equal(metin.match(/Giriş/g).length, 3);
    assert.equal(metin.match(/İç/g).length, 3);
  }
  const { metin } = pdfNotMetni([1, 2, 3].map(i => sayfa('A', 'B', 'C', 'D', i === 3 ? 'Farklı' : 'İç', String(i))));
  assert.equal(metin.match(/İç/g).length, 2);
});

test('bozuk Word XML ve kapanmamış paragraf yığınları hızla reddedilir', () => {
  for (const n of [8000, 50000]) {
    const xml = belge('<w:p>'.repeat(n));
    const baslangic = performance.now();
    assert.throws(() => wordXmlMetni(xml), /Word XML yapısı bozuk/);
    assert.ok(performance.now() - baslangic < 200);
  }
  for (const xml of [belge('<w:p><w:t>X</w:p>'), '<w:document>', belge('<w:p x=">')])
    assert.throws(() => wordXmlMetni(xml), /bozuk/);
  assert.throws(() => wordXmlMetni(belge('<w:p/>'.repeat(50001))), /sınır/);
  assert.throws(() => wordXmlMetni(belge(''), '<w:styles><w:style>'), /bozuk/);
});

test('Word stil zincirinde liste, başlık, doğrudan ayarlar ve döngü çözülür', () => {
  const stiller = `<w:styles>
    <w:style w:styleId="alt"><w:basedOn w:val="ana"/></w:style>
    <w:style w:styleId="ana"><w:pPr><w:numPr><w:ilvl w:val="1"/><w:numId w:val="2"/></w:numPr></w:pPr></w:style>
    <w:style w:styleId="bas"><w:name w:val="Başlık 2"/></w:style>
    <w:style w:styleId="turev"><w:basedOn w:val="bas"/></w:style>
    <w:style w:styleId="a"><w:basedOn w:val="b"/></w:style>
    <w:style w:styleId="b"><w:basedOn w:val="a"/></w:style>
  </w:styles>`;
  const xml = belge(paragraf('Alt', stil('alt')) + paragraf('Derin', stil('alt') + liste(2))
    + paragraf('Düz', stil('alt') + '<w:numPr><w:numId w:val="0"/></w:numPr>')
    + paragraf('Konu', stil('turev')) + paragraf('Üst', stil('turev') + '<w:outlineLvl w:val="0"/>')
    + paragraf('Son', stil('a')));
  assert.equal(wordXmlMetni(xml, stiller), '  - Alt\n    - Derin\nDüz\n## Konu\n# Üst\nSon');
});

test('kısa liste belgedir, slayt için sayfaların en az yüzde 60’ında punto farkı gerekir', () => {
  const liste = sayfa('• A', '• B');
  assert.equal(pdfNotMetni([liste, sayfa('• C', '• D')]).metin, '- A\n- B\n- C\n- D');
  const buyuk = [satir('Başlık', 10, 13), satir('A', 10, 10), satir('B', 10, 10)];
  assert.equal(pdfNotMetni([buyuk, liste]).kip, 'belge');
  assert.equal(pdfNotMetni([buyuk, buyuk, buyuk, liste, liste]).kip, 'slayt');
  assert.equal(pdfNotMetni([[{ yazi: 'A' }], [{ yazi: 'B' }]]).kip, 'belge');
});

test('en büyük başlık seçilir, eşitlikte ilk aday kazanır, salt maddeler başlıksız kalır', () => {
  const ilk = [satir('Üniversite', 10, 10), satir('Bölüm', 10, 14), satir('Fotosentez', 10, 28)];
  const ikinci = [satir('A', 10, 24), satir('B', 10, 24), ...sayfa('• C', '• D', '• E')];
  const son = [satir('• X', 10, 36), ...sayfa('a) Y', '1. Z')];
  const { metin } = pdfNotMetni([ilk, ikinci, son]);
  assert.deepEqual(metin.match(/^## .+$/gm), ['## Fotosentez', '## A']);
  assert.match(metin, /- X\n- a\) Y\n- 1\. Z$/);
});

test('harfli ve sayılı maddeler ayrılır, o yalnızca bağlamla işarettir', () => {
  const { metin } = pdfNotMetni([sayfa('• Ana', 'a) ilk', 'b. ikinci', '1) sıra', 'o gün'), sayfa('o Bir', 'o İki')]);
  assert.equal(metin, '- Ana\n- a) ilk\n- b. ikinci\n- 1) sıra o gün\n- Bir\n- İki');
  assert.equal(pdfNotMetni([sayfa('Bitti.', 'o gün')]).metin, 'Bitti.\no gün');
  const ogeler = ['o', 'Tek'].map((str, i) => ({ str, transform: [1, 0, 0, 1, i * 5, 20], width: 5, height: 12 }));
  assert.equal(pdfNotMetni([pdfOgeleriSatirlari(ogeler)]).metin, '- Tek');
});

test('dosya açma sabit türü sıfırlar, geciken okuma yeni notu ve mesajı ezmez', async t => {
  const eleman = () => ({
    value: '', dataset: {}, style: { setProperty() {} }, olaylar: {},
    addEventListener(ad, islev) { this.olaylar[ad] = islev; },
    querySelector() {}, querySelectorAll() { return []; }, append() {}, replaceChildren() {},
    setAttribute() {}, setAttributeNS() {}, removeAttribute() {},
  });
  const alanlar = new Map();
  function al(id) {
    if (!alanlar.has(id)) alanlar.set(id, eleman());
    return alanlar.get(id);
  }
  globalThis.document = { getElementById: al, querySelectorAll: () => [], createElement: eleman, createElementNS: eleman };
  globalThis.window = { confirm: () => true, addEventListener() {} };
  t.after(() => { delete globalThis.document; delete globalThis.window; });
  await import('../docs/app.js');
  al('ornek').olaylar.change({ currentTarget: { value: 'odev' } });
  assert.equal(al('diyagram').dataset.tur, 'akis');
  const ac = dosya => al('not-dosya').olaylar.change({ currentTarget: { files: [dosya] } });
  const { promise, resolve } = Promise.withResolvers();
  const eski = ac({ name: 'eski.txt', size: 1, arrayBuffer: () => promise });
  const xml = belge(paragraf('Ders', stil('Title')) + paragraf('Dal', liste(0))
    + paragraf('Alt', liste(1)) + paragraf('Yaprak', liste(2)));
  await ac(new File([zip({ 'word/document.xml': xml })], 'yeni.docx'));
  resolve(new TextEncoder().encode('Eski'));
  await eski;
  assert.equal(al('diyagram').dataset.tur, 'hiyerarsi');
  assert.match(al('notlar').value, /^# Ders/);
  assert.equal(al('dosya-durum').textContent, 'Notlar dosyadan açıldı.');
});

function pdfSayfasi(...satirlar) {
  return pdfOgeleriSatirlari(satirlar.map(([str, height = 10, x = 40], i) => ({
    str, height, width: 100, transform: [height, 0, 0, height, x, 750 - i * 30], hasEOL: true,
  })));
}

test('PDF belge başlıkları ve çizim işaretli listeler bölüm ağacına dönüşür', () => {
  const { kip, metin } = pdfNotMetni([pdfSayfasi(
    ['Mikroekonomi Ders Notları', 24], ['Arz', 16], ['Bu bölüm arz konusunu özetler.'],
    ['Birinci önemli nokta 0', 10, 70], ['İkinci önemli nokta 0', 10, 70.2],
    ['Alt ayrıntı 0', 10, 100], ['Talep', 15],
  )]);
  assert.equal(kip, 'belge');
  assert.equal(metin, '# Mikroekonomi Ders Notları\n## Arz\nBu bölüm arz konusunu özetler.\n- Birinci önemli nokta 0\n- İkinci önemli nokta 0\n  - Alt ayrıntı 0\n## Talep');
  const dugum = (etiket, ...cocuklar) => ({ etiket, cocuklar });
  assert.deepEqual(ayristir(metin).agac, dugum('Mikroekonomi Ders Notları',
    dugum('Arz', dugum('Bu bölüm arz konusunu özetler.'), dugum('Birinci önemli nokta 0'),
      dugum('İkinci önemli nokta 0', dugum('Alt ayrıntı 0'))), dugum('Talep')));
});

test('belge genelinde başlık eşiği, boy kümeleri ve üç kademe sınırı uygulanır', () => {
  const uzun = 'A'.repeat(91);
  const { metin } = pdfNotMetni([
    pdfSayfasi(['Ders', 24], ['Konu', 20], ['Dal', 16], ['Alt', 12], ['Cümle.', 30],
      ['Ara,', 30], [uzun, 30], ['• Madde', 30]),
    pdfSayfasi(['Diğer', 19], ['Normal', 11.9], ...Array(12).fill(['Metin.'])),
  ]);
  assert.ok(metin.startsWith('# Ders\n## Konu\n### Dal\n### Alt\nCümle.\nAra,\n' + uzun + '\n- Madde\n## Diğer\nNormal\n'));
});

test('eşit puntoda en sık x, girinti eşiği ve madde devamları korunur', () => {
  const { metin } = pdfNotMetni([pdfSayfasi(
    ['Sol', 10, 20], ['Giriş.'], ['Metin.'], ['Özet.'], ['Yakın', 10, 46],
    ['Üretim ve', 10, 49], ['Türkiye', 10, 50], ['örneği.', 10, 49],
    ['Maliyet', 10, 49], ['Alt', 10, 83], ['Son.'], ['Bitti.'],
  )]);
  assert.equal(metin, 'Sol\nGiriş.\nMetin.\nÖzet.\nYakın\n- Üretim ve Türkiye örneği.\n- Maliyet\n  - Alt\nSon.\nBitti.');
});
