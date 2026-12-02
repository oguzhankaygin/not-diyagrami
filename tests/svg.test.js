import assert from 'node:assert/strict';
import { test } from 'node:test';
import { svgDizgisi, svgModeli, xmlKacis, dosyaAdi } from '../docs/lib/svg.js';
import { ayristir } from '../docs/lib/outline.js';
import { yerlesim } from '../docs/lib/layout.js';

test('SVG erişilebilir başlık ve açıklama içerir, kullanıcı metnini kaçırır', () => {
  const { agac } = ayristir('# <&"\'\n1. <script>alert(1)</script>\n2. Son');
  const svg = svgDizgisi(yerlesim(agac, 'akis'), agac.etiket, 'akis');
  assert.match(svg, /<title id="diyagram-baslik">&lt;&amp;&quot;&apos;<\/title>/u);
  assert.match(svg, /<desc id="diyagram-aciklama">Akış şeması/u);
  assert.match(svg, /role="img" aria-labelledby="diyagram-baslik diyagram-aciklama"/u);
  assert.match(svg, /marker-end="url\(#diyagram-ok\)"/u);
  assert.match(svg, /fill="#fffdf9"/u);
  assert.match(svg, /&lt;script&gt;/u);
  assert.doesNotMatch(svg, /<script>/u);
  assert.equal(xmlKacis('\u0000\ud800😀'), '��😀');
});

test('çok dallı diyagramda dal renkleri ayrıdır', () => {
  const { agac } = ayristir('# Kök\n' + '- Dal\n'.repeat(10));
  const model = svgModeli(yerlesim(agac, 'zihin'), agac.etiket, 'zihin');
  const renkler = model.icerik.filter(oge => oge.ad === 'g').map(oge => oge.icerik[0].nitelikler.fill);
  assert.equal(new Set(renkler).size, 11);
});

test('dosya adı Türkçe harfleri korur ve yol işaretlerini temizler', () => {
  assert.equal(dosyaAdi('.. / İŞ IŞIK * < ?'), 'iş-ışık');
  assert.equal(dosyaAdi('..'), 'not-diyagrami');
  assert.equal(dosyaAdi('CON'), 'not-con');
});
