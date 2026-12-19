import { agacTanTaslak, ayristir, METIN_SINIRI, oneriTur } from './lib/outline.js';
import { yerlesim } from './lib/layout.js';
import { dosyaAdi, SVG_NS, svgDizgisi, svgModeli } from './lib/svg.js';
import { istemOlustur, kaynaklariDogrula, yanitAyristir, yanitTanAgac } from './lib/claude.js';
import { notDosyasiOku } from './lib/not-dosya.js';
import { ORNEKLER } from './lib/ornekler.js';

const al = id => document.getElementById(id);
const notlar = al('notlar');
const yanit = al('yanit');
const diyagram = al('diyagram');
const diyagramDurum = al('diyagram-durum');
const yanitDurum = al('yanit-durum');
const veriDurum = al('veri-durum');
const turler = [...document.querySelectorAll('input[name="tur"]')];
const ciktiDugmeleri = ['svg-indir', 'png-indir', 'yazdir', 'taslak-kopyala'].map(al);
const sakla = al('sakla');
const geriAl = al('geri-al');
const DEPO_ANAHTARI = 'not-diyagrami-notlar-v1';

let sabitTur = null;
let guncel = null;
let oncekiNot = null;
let bekleyenCizim;
let bekleyenDogrulama;
let istemNotu = null;
let dogrulama = null;
let pngHazirlaniyor = false;
let veriSurumu = 0;

function svgOgesi({ ad, nitelikler, icerik }) {
  const eleman = document.createElementNS(SVG_NS, ad);
  for (const [anahtar, deger] of Object.entries(nitelikler)) {
    if (deger === undefined || anahtar === 'xmlns') continue;
    if (anahtar === 'xml:space') eleman.setAttributeNS('http://www.w3.org/XML/1998/namespace', anahtar, deger);
    else eleman.setAttribute(anahtar, deger);
  }
  if (typeof icerik === 'string') eleman.textContent = icerik;
  else eleman.append(...icerik.map(svgOgesi));
  return eleman;
}

function taslakOgesi(dugum) {
  const li = document.createElement('li');
  li.textContent = dugum.etiket;
  if (dugum.cocuklar.length) {
    const ul = document.createElement('ul');
    ul.append(...dugum.cocuklar.map(taslakOgesi));
    li.append(ul);
  }
  return li;
}

function ciz() {
  clearTimeout(bekleyenCizim);
  const { agac, atilan } = ayristir(notlar.value);
  const tur = sabitTur ?? oneriTur(agac, notlar.value);
  turler.forEach(girdi => { girdi.checked = girdi.value === tur; });
  guncel = agac ? { agac, tur, model: yerlesim(agac, tur) } : null;
  diyagram.querySelector('svg')?.remove();
  al('bos-diyagram').hidden = Boolean(guncel);
  al('metin-taslagi').hidden = !guncel;
  al('taslak-secenek').hidden = true;
  al('taslak-panoya').value = '';
  al('taslak-listesi').replaceChildren();
  ciktiDugmeleri.forEach(dugme => { dugme.disabled = !guncel; });
  al('png-indir').disabled = !guncel || pngHazirlaniyor;
  al('claude-ac').disabled = !notlar.value.trim();
  diyagramDurum.textContent = atilan ? `Sınır aşıldığı için ${atilan} düğüm atlandı.` : '';
  diyagram.dataset.tur = tur;
  diyagram.removeAttribute('tabindex');
  if (guncel) {
    const svg = svgOgesi(svgModeli(guncel.model, agac.etiket, tur));
    svg.style.setProperty('--svg-w', `${guncel.model.genislik}px`);
    svg.style.setProperty('--svg-h', `${guncel.model.yukseklik}px`);
    diyagram.append(svg);
    sigdir(svg);
    if (tur === 'zihin') diyagram.scrollLeft = (diyagram.scrollWidth - diyagram.clientWidth) / 2;
    al('taslak-listesi').append(taslakOgesi(agac));
    diyagram.tabIndex = 0;
  }
}

// Yerleşim yazı genişliğini tahmin eder; gerçek yazı kutuya sığmıyorsa yalnızca o satırı sıkıştır.
function sigdir(svg) {
  for (const grup of svg.querySelectorAll('g')) {
    const kutu = grup.querySelector('rect');
    const sinir = Number(kutu?.getAttribute('width')) - 28;
    for (const yazi of grup.querySelectorAll('text')) {
      let uzunluk = 0;
      try { uzunluk = yazi.getComputedTextLength(); } catch { continue; }
      if (uzunluk > sinir && sinir > 0) {
        yazi.setAttribute('textLength', String(sinir));
        yazi.setAttribute('lengthAdjust', 'spacingAndGlyphs');
      }
    }
  }
}

function saklamayiGuncelle(sil = false) {
  if (!sil && !sakla.checked) return true;
  try {
    if (sil) localStorage.removeItem(DEPO_ANAHTARI);
    else localStorage.setItem(DEPO_ANAHTARI, notlar.value);
    veriDurum.textContent = '';
    return true;
  } catch {
    veriDurum.textContent = sil ? 'Tarayıcı kayıtlı verilere erişim izni vermedi.' : 'Tarayıcı notların saklanmasına izin vermedi.';
    return false;
  }
}

const dosyaDurum = al('dosya-durum');
let okumaSirasi = 0;

function okumayiIptalEt() {
  okumaSirasi++;
  dosyaDurum.textContent = '';
}

al('not-dosya').addEventListener('change', async olay => {
  const secim = olay.currentTarget;
  const dosya = secim.files[0];
  if (!dosya) return;
  secim.value = '';
  const sira = ++okumaSirasi;
  dosyaDurum.textContent = 'Dosya okunuyor…';
  try {
    const veri = await notDosyasiOku(dosya);
    if (sira !== okumaSirasi) return;
    if (notlar.value && !window.confirm('Mevcut notların dosyadaki metinle değiştirilsin mi?')) {
      dosyaDurum.textContent = 'Mevcut notların korundu.';
      return;
    }
    notuDegistir(veri.metin);
    const mesajlar = [veri.kip === 'slayt' ? 'PDF slayt olarak açıldı.' :
      veri.tur === 'pdf' ? 'PDF belge olarak açıldı.' : 'Notlar dosyadan açıldı.'];
    if (veri.atlananSayfa) mesajlar.push(veri.atlananSayfa + ' sayfa atlandı.');
    if (veri.kisaltildi) mesajlar.push('Metin 100.000 karakterle sınırlandı.');
    dosyaDurum.textContent = mesajlar.join(' ');
  } catch (hata) {
    if (sira === okumaSirasi) dosyaDurum.textContent = hata.message;
  }
});

function notuDegistir(metin, tur = null) {
  okumayiIptalEt();
  notlar.value = metin;
  sabitTur = tur;
  saklamayiGuncelle();
  ciz();
}

try {
  const kayitliNot = localStorage.getItem(DEPO_ANAHTARI);
  if (kayitliNot !== null) {
    sakla.checked = true;
    notlar.value = kayitliNot.slice(0, METIN_SINIRI);
  }
} catch {
  // Depolama kapalıyken editör bellek içindeki notlarla çalışır.
}

notlar.addEventListener('input', () => {
  okumayiIptalEt();
  saklamayiGuncelle();
  clearTimeout(bekleyenCizim);
  bekleyenCizim = setTimeout(ciz, 300);
});
turler.forEach(girdi => girdi.addEventListener('change', () => {
  sabitTur = girdi.value;
  ciz();
}));
al('ornek').addEventListener('change', olay => {
  const secim = olay.currentTarget;
  const ornek = ORNEKLER[secim.value];
  if (ornek) notuDegistir(ornek.metin, ornek.tur);
  secim.value = '';
});
geriAl.addEventListener('click', () => {
  if (!oncekiNot) return;
  notuDegistir(oncekiNot.metin, oncekiNot.tur);
  oncekiNot = null;
  geriAl.hidden = true;
  notlar.focus();
});
sakla.addEventListener('change', () => {
  const aktif = sakla.checked;
  const basarili = saklamayiGuncelle(!aktif);
  if (!basarili && aktif) sakla.checked = false;
  if (basarili) veriDurum.textContent = aktif ? 'Notların bu tarayıcıda saklanıyor.' : 'Tarayıcıdaki not kaydı silindi.';
});
al('veri-sil').addEventListener('click', () => {
  const silindi = saklamayiGuncelle(true);
  sakla.checked = false;
  veriSurumu++;
  oncekiNot = null;
  geriAl.hidden = true;
  istemNotu = null;
  yanit.value = '';
  al('istem').value = '';
  al('istem-secenek').hidden = true;
  al('claude-baglanti').hidden = true;
  al('tumunu-ekle').checked = false;
  notuDegistir('');
  yanitiDogrula();
  if (silindi) veriDurum.textContent = 'Notlar ve yanıt bu araçtan silindi.';
});

function indir(blob, ad) {
  const url = URL.createObjectURL(blob);
  const baglanti = document.createElement('a');
  baglanti.href = url;
  baglanti.download = ad;
  document.body.append(baglanti);
  baglanti.click();
  baglanti.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function svgBlob({ model, agac, tur }) {
  const ekrandaki = diyagram.querySelector('svg');
  let metin = svgDizgisi(model, agac.etiket, tur);
  if (ekrandaki) {
    const kopya = ekrandaki.cloneNode(true);
    kopya.removeAttribute('style');
    metin = new XMLSerializer().serializeToString(kopya);
  }
  return new Blob([metin], { type: 'image/svg+xml;charset=utf-8' });
}

al('svg-indir').addEventListener('click', () => {
  ciz();
  if (guncel) indir(svgBlob(guncel), dosyaAdi(guncel.agac.etiket) + '.svg');
});

al('png-indir').addEventListener('click', async () => {
  ciz();
  if (!guncel || pngHazirlaniyor) return;
  const cikti = guncel;
  const surum = veriSurumu;
  pngHazirlaniyor = true;
  al('png-indir').disabled = true;
  diyagramDurum.textContent = 'PNG hazırlanıyor.';
  const url = URL.createObjectURL(svgBlob(cikti));
  try {
    const resim = new Image();
    resim.src = url;
    await resim.decode();
    const canvas = document.createElement('canvas');
    canvas.width = cikti.model.genislik * 2;
    canvas.height = cikti.model.yukseklik * 2;
    const baglam = canvas.getContext('2d');
    baglam.drawImage(resim, 0, 0, canvas.width, canvas.height);
    const png = await new Promise(coz => canvas.toBlob(coz, 'image/png'));
    if (!png) throw new Error('PNG');
    if (surum !== veriSurumu) return;
    indir(png, dosyaAdi(cikti.agac.etiket) + '.png');
    diyagramDurum.textContent = 'PNG hazır.';
  } catch {
    if (surum === veriSurumu) diyagramDurum.textContent = 'PNG oluşturulamadı. Diyagramı SVG olarak indirebilirsin.';
  } finally {
    URL.revokeObjectURL(url);
    pngHazirlaniyor = false;
    al('png-indir').disabled = !guncel;
  }
});

al('yazdir').addEventListener('click', () => {
  ciz();
  if (guncel) window.print();
});
window.addEventListener('beforeprint', ciz);

function secilebilirMetin(kapsayici, alan, metin) {
  al(kapsayici).hidden = false;
  const girdi = al(alan);
  girdi.value = metin;
  girdi.focus();
  girdi.select();
}

al('taslak-kopyala').addEventListener('click', async () => {
  ciz();
  if (!guncel) return;
  const metin = agacTanTaslak(guncel.agac);
  const surum = veriSurumu;
  try {
    await navigator.clipboard.writeText(metin);
    if (surum === veriSurumu) diyagramDurum.textContent = 'Taslak panoya kopyalandı.';
  } catch {
    if (surum !== veriSurumu) return;
    secilebilirMetin('taslak-secenek', 'taslak-panoya', metin);
    diyagramDurum.textContent = 'Panoya erişilemedi. Seçili taslağı kendin kopyalayabilirsin.';
  }
});

al('claude-ac').addEventListener('click', async () => {
  if (!notlar.value.trim()) return;
  const anlik = { metin: notlar.value.slice(0, METIN_SINIRI) };
  istemNotu = anlik;
  al('tumunu-ekle').checked = false;
  const istem = istemOlustur(anlik.metin);
  al('claude-baglanti').hidden = false;
  al('istem-secenek').hidden = true;
  al('istem').value = '';
  yanitiDogrula();
  try {
    await navigator.clipboard.writeText(istem);
  } catch {
    if (istemNotu !== anlik) return;
    secilebilirMetin('istem-secenek', 'istem', istem);
    if (!yanit.value.trim()) yanitDurum.textContent = 'Panoya erişilemedi. Seçili istemi kopyalayıp Claude’u yeni sekmede açabilirsin.';
    return;
  }
  if (istemNotu !== anlik) return;
  window.open('https://claude.ai/new', '_blank', 'noopener');
  if (!yanit.value.trim()) yanitDurum.textContent = 'İstem kopyalandı. Claude’a yapıştır ve yanıtı bu alana getir.';
});

function yanitiDogrula() {
  clearTimeout(bekleyenDogrulama);
  dogrulama = null;
  al('dogrulama').hidden = true;
  al('dogrulanamayanlar').replaceChildren();
  yanitDurum.textContent = '';
  if (!yanit.value.trim()) return;
  if (!istemNotu) {
    yanitDurum.textContent = 'Kaynakları kontrol edebilmek için önce notlarından bir Claude istemi oluştur.';
    return;
  }
  const sonuc = yanitAyristir(yanit.value);
  if (!sonuc) {
    yanitDurum.textContent = 'Beklenen yapıda JSON bulunamadı. Claude’un tam yanıtını yapıştır.';
    return;
  }
  dogrulama = kaynaklariDogrula(sonuc, istemNotu.metin);
  const { dogrulanan, dogrulanamayanlar } = dogrulama;
  yanitDurum.textContent = `${dogrulanan} düğüm doğrulandı. ${dogrulanamayanlar.length} düğüm doğrulanamadı.` +
    (dogrulama.atilan ? ` Yapısı bozuk ya da sınırı aşan ${dogrulama.atilan} düğüm atıldı.` : '');
  al('dogrulanamayanlar').append(...dogrulanamayanlar.map(etiket => {
    const li = document.createElement('li');
    li.textContent = etiket;
    return li;
  }));
  al('dogrulanamayanlar').hidden = !dogrulanamayanlar.length;
  al('tumunu-ekle-etiket').hidden = !dogrulanamayanlar.length;
  al('dogrulama').hidden = false;
}
yanit.addEventListener('input', () => {
  al('dogrulama').hidden = true;
  al('tumunu-ekle').checked = false;
  clearTimeout(bekleyenDogrulama);
  bekleyenDogrulama = setTimeout(yanitiDogrula, 300);
});
al('uygula').addEventListener('click', () => {
  if (!dogrulama) return;
  oncekiNot = { metin: notlar.value, tur: sabitTur };
  const agac = yanitTanAgac(dogrulama, al('tumunu-ekle').checked);
  notuDegistir(agacTanTaslak(agac), dogrulama.tur);
  geriAl.hidden = false;
  diyagramDurum.textContent = 'Claude yanıtı diyagrama uygulandı.';
});

ciz();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
