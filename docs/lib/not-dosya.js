import { METIN_SINIRI } from './outline.js';

export const DOSYA_SINIRI = 15 * 1024 * 1024;
export const PDF_SAYFA_SINIRI = 80;

function sonuc(ham, tur, kip = 'belge', atlananSayfa = 0) {
  const kisaltildi = ham.length > METIN_SINIRI;
  const metin = kisaltildi ? ham.slice(0, METIN_SINIRI).replace(/[\uD800-\uDBFF]$/u, '') : ham;
  return { metin, tur, kip, atlananSayfa, kisaltildi };
}

const VARLIKLAR = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function varlikCoz(metin) {
  return metin.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (tum, ad) => {
    if (ad[0] === '#') {
      const kod = ad[1].toLowerCase() === 'x' ? parseInt(ad.slice(2), 16) : Number(ad.slice(1));
      return kod > 0 && kod <= 0x10ffff ? String.fromCodePoint(kod) : '';
    }
    return VARLIKLAR[ad.toLowerCase()] ?? tum;
  });
}

function baslik(ad = '') {
  if (/^title$/i.test(ad)) return 1;
  return Number(ad.match(/^(?:heading|ba[şs]l[ıi]k)\s*([1-6])$/iu)?.[1]) || 0;
}

function xmlHatasi() {
  throw new Error('Word XML yapısı bozuk veya eksik. Dosyayı yeniden kaydedin.');
}

// Etiketleri tüketirken yalnızca açık etiketleri ve geçerli paragrafı bellekte tut.
function wordTara(xml, stilMi, kontrol, kaydet) {
  const yigin = [];
  const adDeseni = /<\/?([\w:.-]+)/y;
  const nitelik = /\s+([\w:.-]+)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/y;
  const bitis = /\s*(\/?)>/y;
  let konum = 0, kayit, kok;
  const hedef = stilMi ? 'w:style' : 'w:p';
  while (konum < xml.length) {
    const i = xml.indexOf('<', konum);
    const yazi = xml.slice(konum, i < 0 ? xml.length : i);
    if (!yigin.length && yazi.trim()) xmlHatasi();
    if (kayit && yigin.at(-1) === 'w:t') kayit.metin += varlikCoz(yazi);
    if (i < 0) break;
    kontrol(true);
    const son = xml.startsWith('<!--', i) ? '-->' : xml.startsWith('<?', i) ? '?>' : null;
    if (son) {
      const j = xml.indexOf(son, i + 2);
      if (j < 0) xmlHatasi();
      konum = j + son.length;
      continue;
    }
    adDeseni.lastIndex = i;
    const ad = adDeseni.exec(xml)?.[1];
    if (!ad) xmlHatasi();
    const kapanis = xml[i + 1] === '/';
    konum = adDeseni.lastIndex;
    const alan = Object.create(null);
    while (!kapanis) {
      nitelik.lastIndex = konum;
      const es = nitelik.exec(xml);
      if (!es) break;
      if (es[1] in alan) xmlHatasi();
      alan[es[1]] = varlikCoz(es[2] ?? es[3]);
      konum = nitelik.lastIndex;
    }
    bitis.lastIndex = konum;
    const sonEk = bitis.exec(xml);
    if (!sonEk || (kapanis && sonEk[1])) xmlHatasi();
    konum = bitis.lastIndex;
    if (!kapanis) {
      if (!yigin.length) {
        if (kok) xmlHatasi();
        kok = ad;
      }
      const ebeveyn = yigin.at(-1);
      yigin.push(ad);
      const deger = alan['w:val'];
      if (ad === hedef) {
        if (kayit) xmlHatasi();
        kayit = { id: alan['w:styleId'], metin: '', ayar: {} };
      } else if (kayit) {
        const { ayar } = kayit;
        if (ebeveyn === 'w:style' && ad === 'w:name') kayit.ad = deger;
        if (ebeveyn === 'w:style' && ad === 'w:basedOn') kayit.temel = deger;
        if (ebeveyn === 'w:pPr' && yigin.at(-3) === hedef) {
          if (ad === 'w:pStyle') kayit.temel = deger;
          if (ad === 'w:outlineLvl') ayar.derece = /^[0-5]$/.test(deger) ? Number(deger) + 1 : 0;
          if (ad === 'w:numPr') ayar.liste = true;
        }
        if (ebeveyn === 'w:numPr' && yigin.at(-3) === 'w:pPr' && yigin.at(-4) === hedef) {
          if (ad === 'w:ilvl') ayar.ilvl = deger;
          if (ad === 'w:numId') ayar.numId = deger;
        }
        if (ad === 'w:tab') kayit.metin += '\t';
        if (ad === 'w:br' || ad === 'w:cr') kayit.metin += '\n';
      }
    }
    if (kapanis || sonEk[1]) {
      if (yigin.pop() !== ad) xmlHatasi();
      if (ad === hedef) {
        kaydet(kayit);
        kayit = null;
      }
    }
  }
  if (yigin.length || !kok || (stilMi ? !['w:styles', 'w:style'].includes(kok) : kok !== 'w:document')) xmlHatasi();
}

export function wordXmlMetni(xml, stiller = '') {
  const sonAn = performance.now() + 1000;
  let etiket = 0, paragraf = 0;
  function kontrol(yeniEtiket = false) {
    if (yeniEtiket) etiket++;
    if (etiket > 500_000 || paragraf > 50_000 || performance.now() > sonAn)
      throw new Error('Word belgesi işlem sınırını aştı. Daha küçük bir belge seçin.');
  }
  const tanimlar = new Map(), cozulmus = new Map();
  if (stiller) wordTara(stiller, true, kontrol, stil => {
    const derece = baslik(stil.ad) || baslik(stil.id);
    if (derece) stil.ayar.derece ??= derece;
    if (stil.id) tanimlar.set(stil.id, stil);
  });
  function miras(id) {
    const zincir = new Set();
    while (tanimlar.has(id) && !cozulmus.has(id) && !zincir.has(id)) {
      zincir.add(id);
      id = tanimlar.get(id).temel;
    }
    let ayar = cozulmus.get(id) ?? { derece: baslik(id) };
    for (const anahtar of [...zincir].reverse()) {
      ayar = { ...ayar, ...tanimlar.get(anahtar).ayar };
      cozulmus.set(anahtar, ayar);
    }
    return ayar;
  }
  const satirlar = [];
  wordTara(xml, false, kontrol, p => {
    paragraf++;
    let metin = p.metin.trim();
    if (!metin) return;
    const { derece, liste, ilvl, numId } = { ...miras(p.temel), ...p.ayar };
    if (derece) metin = '#'.repeat(derece) + ' ' + metin;
    else if (liste && numId !== '0') metin = '  '.repeat(/^[0-8]$/.test(ilvl) ? Number(ilvl) : 0) + '- ' + metin;
    satirlar.push(metin);
  });
  const metin = satirlar.join('\n');
  kontrol();
  return metin;
}

export const ACIK_SINIR = 20 * 1024 * 1024;

// Açılan veri boyutu akış sırasında sınırlanır (ZIP bombasına karşı).
async function inflate(veri, sinir = ACIK_SINIR) {
  const okuyucu = new Blob([veri]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const parcalar = [];
  let toplam = 0;
  for (;;) {
    const { done, value } = await okuyucu.read();
    if (done) break;
    toplam += value.length;
    if (toplam > sinir) {
      await okuyucu.cancel();
      throw new Error('çok büyük');
    }
    parcalar.push(value);
  }
  const sonuc = new Uint8Array(toplam);
  let konum = 0;
  for (const parca of parcalar) { sonuc.set(parca, konum); konum += parca.length; }
  return sonuc;
}

// Belgeyi ve varsa stilleri okuyan küçük bir ZIP okuyucu.
export async function docxMetni(arabellek) {
  const bayt = new Uint8Array(arabellek);
  const gorunum = new DataView(arabellek);
  const hata = new Error('Word dosyası okunamadı. Dosyayı .docx olarak yeniden kaydedin veya metni yapıştırın.');
  let eocd = -1;
  for (let i = bayt.length - 22; i >= Math.max(0, bayt.length - 65_557); i--) {
    if (gorunum.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw hata;
  const kayitSayisi = gorunum.getUint16(eocd + 10, true);
  let konum = gorunum.getUint32(eocd + 16, true);
  const cozucu = new TextDecoder();
  const girdiler = new Map();
  let kalan = ACIK_SINIR;
  for (let i = 0; i < kayitSayisi; i++) {
    if (konum + 46 > bayt.length || gorunum.getUint32(konum, true) !== 0x02014b50) throw hata;
    const yontem = gorunum.getUint16(konum + 10, true);
    const sikisik = gorunum.getUint32(konum + 20, true);
    const acik = gorunum.getUint32(konum + 24, true);
    const adUzunlugu = gorunum.getUint16(konum + 28, true);
    const ekUzunlugu = gorunum.getUint16(konum + 30, true);
    const yorumUzunlugu = gorunum.getUint16(konum + 32, true);
    const yerel = gorunum.getUint32(konum + 42, true);
    const ad = cozucu.decode(bayt.subarray(konum + 46, konum + 46 + adUzunlugu));
    konum += 46 + adUzunlugu + ekUzunlugu + yorumUzunlugu;
    if (ad !== 'word/document.xml' && ad !== 'word/styles.xml') continue;
    if (girdiler.has(ad) || acik > kalan || yerel + 30 > bayt.length || gorunum.getUint32(yerel, true) !== 0x04034b50) throw hata;
    const basla = yerel + 30 + gorunum.getUint16(yerel + 26, true) + gorunum.getUint16(yerel + 28, true);
    if (basla + sikisik > bayt.length) throw hata;
    const veri = bayt.subarray(basla, basla + sikisik);
    let xml;
    if (yontem === 0) xml = veri;
    else if (yontem === 8) {
      try {
        xml = await inflate(veri, acik);
      } catch {
        throw hata;
      }
    } else throw hata;
    if (xml.length !== acik) throw hata;
    kalan -= acik;
    girdiler.set(ad, cozucu.decode(xml));
  }
  const belge = girdiler.get('word/document.xml');
  if (!belge) throw hata;
  return wordXmlMetni(belge, girdiler.get('word/styles.xml'));
}

export function pdfOgeleriSatirlari(ogeler) {
  const satirlar = [];
  let satir, sonX, sonY;
  function bitir() {
    if (satir?.yazi.trim()) satirlar.push({ ...satir, yazi: satir.yazi.trim().replace(/\s+/gu, ' ').normalize('NFC') });
    satir = null;
  }
  for (const { str, transform, height, width, hasEOL } of ogeler) {
    const x = transform?.[4], y = transform?.[5];
    if (str?.trim()) {
      if (satir && Math.abs(y - sonY) > Math.max(3, satir.yukseklik * .55)) bitir();
      if (!satir) satir = { yazi: '', x: x ?? 0, y, yukseklik: 0 };
      else if (x - sonX > 1.5 || (satir.oGlif && satir.yazi === 'o')) satir.yazi += ' ';
      if (!satir.yazi && str.trim() === 'o') satir.oGlif = true;
      satir.yazi += str;
      satir.yukseklik = Math.max(satir.yukseklik, height || 0);
      sonX = x + width;
      sonY = y;
    } else if (str && satir) satir.yazi += ' ';
    if (hasEOL) bitir();
  }
  bitir();
  return satirlar;
}

const SAYFA_NO = /^(?:[-–]\s*)?\d{1,4}(?:\s*[-–])?$|^sayfa\s+\d{1,4}(?:\s*(?:\/|de|den)\s*\d{1,4})?$/iu;
const ISARET = /^(?:[•◦▪‣●○■✓✔➢►◆\uf0b7]\s*|[-–—*+]\s+)/u;
const SIRALI = /^(?:\d{1,3}|[a-zçğıöşü])[.)](?:\s|$)/iu;

function sayfayiHazirla(sayfa) {
  const cokluO = sayfa.filter(s => /^o\s/u.test(s.yazi)).length >= 2;
  const konumlar = sayfa.map(s => s.y).filter(Number.isFinite);
  const ust = konumlar.reduce((a, b) => Math.max(a, b), -Infinity);
  const alt = konumlar.reduce((a, b) => Math.min(a, b), Infinity);
  return sayfa.map((s, i) => {
    const oMadde = (cokluO || s.oGlif) && /^o\s/u.test(s.yazi);
    const dis = i === 0 || i === sayfa.length - 1;
    return {
      ...s, yukseklik: s.yukseklik ?? s.height ?? 0,
      dis: dis && (!Number.isFinite(s.y) || s.y === ust || s.y === alt),
      madde: oMadde || ISARET.test(s.yazi) || SIRALI.test(s.yazi),
      icerik: oMadde ? s.yazi.slice(2).trimStart() : s.yazi.replace(ISARET, ''),
    };
  });
}

function kenarlariTemizle(sayfalar) {
  const uygun = sayfa => sayfa.length >= 6;
  const esik = Math.max(3, Math.ceil(sayfalar.filter(uygun).length / 2));
  const noEsigi = Math.max(3, Math.ceil(sayfalar.filter(s => s.length >= 2).length / 2));
  const iletisim = /@|https?:\/\/|www\.|\.(?:com|org|net|gov|edu|tr)\b|\d[\d ()-]{8,}\d/iu;
  const tekrar = [new Map(), new Map(), new Map(), new Map()];
  const farklar = new Map();
  const artir = (harita, ad) => harita.set(ad, (harita.get(ad) ?? 0) + 1);
  const kenarlar = sayfa => [sayfa[0], sayfa[1], sayfa.at(-1), sayfa.at(-2)];
  sayfalar.forEach((sayfa, s) => {
    if (sayfa.length < 2) return;
    const goruldu = new Set();
    kenarlar(sayfa).forEach((satir, i) => {
      const { yazi, madde, dis } = satir;
      if (madde) return;
      if (uygun(sayfa) && yazi.length <= 80 && !/^madde\s+\d/iu.test(yazi) && !iletisim.test(yazi) && !SAYFA_NO.test(yazi))
        artir(tekrar[i], yazi);
      if (!dis || i % 2) return;
      const es = /^([-–]\s*)?(\d{1,4})(\s*[-–])?$/u.exec(yazi);
      if (es && (!es[1] || es[3]) && !/^(?:19|20)\d{2}$/.test(yazi)) {
        satir.fark = Number(es[2]) - s;
        goruldu.add(satir.fark);
      }
    });
    for (const fark of goruldu) artir(farklar, fark);
  });
  return sayfalar.map(sayfa => {
    if (sayfa.length < 2) return sayfa;
    const kenar = kenarlar(sayfa);
    const tekrarlanan = i => uygun(sayfa) && !kenar[i].madde && tekrar[i].get(kenar[i].yazi) >= esik;
    const at = new Set();
    for (const i of [0, 2]) {
      const satir = kenar[i];
      const numara = satir.dis && (farklar.get(satir.fark) >= noEsigi || /^sayfa\s/iu.test(satir.yazi) && SAYFA_NO.test(satir.yazi));
      if (!numara && (!tekrarlanan(i) || (i === 0 && satir.yukseklik > sayfa[1].yukseklik * 1.2))) continue;
      at.add(satir);
      if (tekrarlanan(i + 1)) at.add(kenar[i + 1]);
    }
    return sayfa.filter(s => !at.has(s));
  });
}

function slaytBasligi(sayfa) {
  return sayfa.slice(0, 3).reduce((en, s) => !s.madde && (!en || s.yukseklik > en.yukseklik) ? s : en, null);
}

function ortanca(boylar) {
  boylar.sort((a, b) => a - b);
  const orta = Math.floor(boylar.length / 2);
  return (boylar[orta] + boylar[Math.floor((boylar.length - 1) / 2)]) / 2;
}

function belirginBaslik(sayfa) {
  const medyan = ortanca(sayfa.map(s => s.yukseklik));
  return medyan > 0 && slaytBasligi(sayfa)?.yukseklik >= medyan * 1.3;
}

function belgeBasliklari(sayfalar) {
  const satirlar = sayfalar.flat();
  const medyan = ortanca(satirlar.map(s => s.yukseklik).filter(h => h > 0));
  const adaylar = satirlar.filter(s => !s.madde && s.yukseklik >= medyan * 1.2 &&
    s.yazi.length <= 90 && !/[.,]$/u.test(s.yazi));
  let boy = Infinity, derece = 0;
  for (const satir of adaylar.sort((a, b) => b.yukseklik - a.yukseklik)) {
    if (satir.yukseklik < boy * .92) {
      boy = satir.yukseklik;
      derece = Math.min(3, derece + 1);
    }
    satir.derece = derece;
  }
}

function belgeGirintileri(sayfa) {
  const siklik = new Map();
  let sol = Infinity, enSik = 0;
  for (const satir of sayfa) {
    const x = Math.round(satir.x ?? 0);
    const adet = (siklik.get(x) ?? 0) + 1;
    siklik.set(x, adet);
    if (adet > enSik || (adet === enSik && x < sol)) {
      sol = x;
      enSik = adet;
    }
  }
  const maddeler = sayfa.filter(s => !s.derece && (s.madde || Math.round(s.x ?? 0) - sol >= 8));
  let konum = -Infinity, seviye = -1;
  for (const satir of maddeler.sort((a, b) => (a.x ?? 0) - (b.x ?? 0))) {
    const x = satir.x ?? 0;
    if (x - konum > 3) {
      konum = x;
      seviye = Math.min(8, seviye + 1);
    }
    satir.seviye = seviye;
  }
}

function birlestir(onceki, yazi) {
  return /\p{Ll}[-‐­]$/u.test(onceki) ? onceki.slice(0, -1) + yazi : onceki + ' ' + yazi;
}

function belgeDevami(son, satir, onceki) {
  if (!son || son.derece || satir.madde) return false;
  const kucuk = /^\p{Ll}/u.test(satir.yazi);
  if (son.seviye != null && son.seviye === satir.seviye) {
    // Noktalamasız kısa maddeler birbirinin devamı olmayabilir.
    return kucuk || /(?:[-‐­,;]| (?:ve|veya|ile|ya da))$/u.test(onceki);
  }
  const paragraf = son.seviye == null && satir.seviye == null;
  const asiliGirinti = son.madde && (satir.x ?? 0) >= (son.x ?? 0) - 3;
  return (paragraf || asiliGirinti) && kucuk && !/[.!?…:]$/u.test(onceki);
}

function belgeSatirlari(sayfa) {
  belgeGirintileri(sayfa);
  const satirlar = [];
  let son;
  for (const s of sayfa) {
    const onceki = satirlar.at(-1);
    if (s.derece) {
      satirlar.push('#'.repeat(s.derece) + ' ' + s.yazi);
    } else if (belgeDevami(son, s, onceki)) {
      satirlar[satirlar.length - 1] = birlestir(onceki, s.yazi);
      continue;
    } else {
      satirlar.push((s.seviye == null ? '' : '  '.repeat(s.seviye) + '- ') + s.icerik);
    }
    son = s;
  }
  return satirlar;
}

function slaytSatirlari(sayfa) {
  const sol = sayfa.reduce((min, satir) => Math.min(min, satir.x ?? 0), Infinity);
  const satirlar = [];
  let sonSeviye = 0;
  for (const { yazi, x, madde, icerik } of sayfa) {
    const seviye = Math.min(8, Math.round(((x ?? 0) - sol) / 20));
    const onceki = satirlar.at(-1);
    if (onceki && !madde && !/[.!?…:]$/u.test(onceki) && seviye >= sonSeviye && /^\p{Ll}/u.test(yazi)) {
      satirlar[satirlar.length - 1] = birlestir(onceki, yazi);
    } else {
      satirlar.push('  '.repeat(seviye) + '- ' + icerik);
      sonSeviye = seviye;
    }
  }
  return satirlar;
}

export function pdfNotMetni(sayfalar, toplam = sayfalar.length) {
  const okunan = sayfalar.slice(0, PDF_SAYFA_SINIRI);
  const temiz = kenarlariTemizle(okunan.map(sayfayiHazirla)).filter(sayfa => sayfa.length);
  const slayt = temiz.length >= 2 && temiz.reduce((n, s) => n + s.length, 0) <= temiz.length * 15 &&
    temiz.filter(belirginBaslik).length >= temiz.length * .6;
  const satirlar = [];
  if (!slayt) belgeBasliklari(temiz);
  let sonBaslik;
  for (const [i, sayfa] of temiz.entries()) {
    let govde = sayfa;
    const baslik = slayt && slaytBasligi(sayfa);
    if (baslik) {
      const ad = baslik.yazi.replace(ISARET, '').replace(/(?:\s+|[-–—:]\s*|\()\(?devam\)?$/iu, '').replace(/\s+[-–—:]$/, '').trim() || baslik.yazi;
      const anahtar = ad.toLocaleLowerCase('tr');
      if (anahtar !== sonBaslik) satirlar.push((i === 0 && sayfa.length === 1 ? '# ' : '## ') + ad);
      sonBaslik = anahtar;
      govde = sayfa.filter(s => s !== baslik);
    }
    for (const satir of slayt ? slaytSatirlari(govde) : belgeSatirlari(govde)) satirlar.push(satir);
  }
  return sonuc(satirlar.join('\n'), 'pdf', slayt ? 'slayt' : 'belge', Math.max(0, toplam - okunan.length));
}

let pdfjs;
async function pdfMetni(arabellek) {
  try {
    pdfjs ??= await import('./vendor/pdf.min.mjs');
  } catch {
    const hata = new Error('PDF okuyucu yüklenemedi. PDF okuyucu ilk kullanımda internetten bir kez indirilir; Word (.docx), .md ve .txt dosyaları ile yapıştırma çevrimdışı da çalışır.');
    hata.name = 'PdfOkuyucuYok';
    throw hata;
  }
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.min.mjs', import.meta.url).href;
  const belge = await pdfjs.getDocument({ data: new Uint8Array(arabellek), isEvalSupported: false }).promise;
  try {
    const sayfalar = [];
    for (let i = 1; i <= Math.min(belge.numPages, PDF_SAYFA_SINIRI); i++) {
      const sayfa = await belge.getPage(i);
      sayfalar.push(pdfOgeleriSatirlari((await sayfa.getTextContent()).items));
    }
    return pdfNotMetni(sayfalar, belge.numPages);
  } finally {
    await belge.destroy();
  }
}

export async function notDosyasiOku(dosya) {
  const tur = dosya.name.toLowerCase().match(/\.(pdf|docx|md|txt)$/u)?.[1];
  if (!tur) throw new Error('PDF, Word (.docx), .md veya .txt seçin. PowerPoint’i PDF olarak dışa aktarın.');
  if (dosya.size > DOSYA_SINIRI) throw new Error('Dosya 15 MB’tan büyük. Metni kopyalayıp yapıştırın.');
  let arabellek;
  try {
    arabellek = await dosya.arrayBuffer();
  } catch {
    throw new Error('Dosya okunamadı. Dosyayı yeniden seçin.');
  }
  let veri;
  if (tur === 'docx') veri = sonuc(await docxMetni(arabellek), tur);
  else if (tur !== 'pdf') veri = sonuc(new TextDecoder().decode(arabellek), tur);
  else {
    try {
      veri = await pdfMetni(arabellek);
    } catch (hata) {
      if (hata?.name === 'PdfOkuyucuYok') throw hata;
      throw new Error(hata?.name === 'PasswordException'
        ? 'PDF parola korumalı. Parolasız bir kopya açın veya metni yapıştırın.'
        : 'PDF okunamadı. Metni kopyalayıp yapıştırın.');
    }
  }
  if (!veri.metin.trim()) {
    throw new Error(tur === 'pdf'
      ? 'PDF’te seçilebilir metin bulunamadı (taranmış görüntü olabilir). Metni elle yazın veya yapıştırın.'
      : 'Dosyada metin bulunamadı.');
  }
  return veri;
}
