import { YAZI_BOYUTU } from './layout.js';

export const SVG_NS = 'http://www.w3.org/2000/svg';
const RENKLER = [
  ['#efe7ff', '#6843a6'], ['#ffe9d6', '#a34a18'], ['#dff2eb', '#216956'],
  ['#e3edff', '#365b9d'], ['#fbe5ee', '#943b66'], ['#f6efce', '#79601b'],
];
const TUR_ADLARI = { zihin: 'Zihin haritası', hiyerarsi: 'Hiyerarşi', akis: 'Akış şeması' };

function dalRengi(dal) {
  if (dal < 0) return ['#392467', '#392467'];
  const ton = (dal * 137.508) % 360;
  return RENKLER[dal] ?? [`hsl(${ton}, 60%, 91%)`, `hsl(${ton}, 50%, 30%)`];
}

export function xmlKacis(deger) {
  const kodlar = { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' };
  return String(deger)
    .replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '�')
    .replace(/[<>&"']/gu, karakter => kodlar[karakter]);
}

function oge(ad, nitelikler = {}, icerik = []) {
  return { ad, nitelikler, icerik };
}

export function svgModeli(yerlesim, baslik, tur) {
  const { genislik, yukseklik, dugumler, kenarlar } = yerlesim;
  const ok = tur === 'akis' ? [oge('defs', {}, [
    oge('marker', { id: 'diyagram-ok', viewBox: '0 0 10 10', refX: 9, refY: 5,
      markerWidth: 5, markerHeight: 5, orient: 'auto' }, [
      oge('path', { d: 'M 0 0 L 10 5 L 0 10 Z', fill: '#6843a6' }),
    ]),
  ])] : [];
  return oge('svg', {
    xmlns: SVG_NS, width: genislik, height: yukseklik, viewBox: `0 0 ${genislik} ${yukseklik}`,
    role: 'img', 'aria-labelledby': 'diyagram-baslik diyagram-aciklama',
  }, [
    oge('title', { id: 'diyagram-baslik' }, baslik),
    oge('desc', { id: 'diyagram-aciklama' }, `${TUR_ADLARI[tur]} · ${dugumler.length} kutu`),
    ...ok,
    oge('rect', { width: genislik, height: yukseklik, fill: '#fffdf9' }),
    ...kenarlar.map(({ kime, yol }) => oge('path', {
      d: yol, fill: 'none', stroke: dalRengi(dugumler[kime].dal)[1],
      'stroke-width': 2, ...(tur === 'akis' ? { 'marker-end': 'url(#diyagram-ok)' } : {}),
    })),
    ...dugumler.map(({ x, y, w, h, dal, satirlar }) => {
      const [fill, stroke] = dalRengi(dal);
      return oge('g', {}, [
        oge('rect', { x, y, width: w, height: h, rx: 10, fill, stroke, 'stroke-width': 1 }),
        ...satirlar.map((satir, i) => oge('text', {
          x: x + 16, y: y + 24 + i * 19, fill: dal < 0 ? '#fff' : '#221a32',
          'font-family': 'system-ui, sans-serif', 'font-size': YAZI_BOYUTU,
          'font-weight': dal < 0 ? 650 : 400, 'xml:space': 'preserve',
        }, satir)),
      ]);
    }),
  ]);
}

export function svgDizgisi(yerlesim, baslik, tur) {
  function yaz({ ad, nitelikler, icerik }) {
    const nitelik = Object.entries(nitelikler).filter(([, deger]) => deger !== undefined)
      .map(([anahtar, deger]) => ` ${anahtar}="${xmlKacis(deger)}"`).join('');
    const icerikXML = typeof icerik === 'string' ? xmlKacis(icerik) : icerik.map(yaz).join('');
    return `<${ad}${nitelik}>${icerikXML}</${ad}>`;
  }
  return yaz(svgModeli(yerlesim, baslik, tur));
}

export function dosyaAdi(baslik) {
  const temiz = baslik.toLocaleLowerCase('tr').normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, '-');
  const ad = Array.from(temiz).slice(0, 64).join('').replace(/^-|-$/gu, '');
  if (/^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])$/u.test(ad)) return 'not-' + ad;
  return ad || 'not-diyagrami';
}
