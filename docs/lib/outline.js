export const METIN_SINIRI = 100_000;
const DUGUM_SINIRI = 150;
const DERINLIK_SINIRI = 5;
const BASLIK = /^ {0,3}(#{1,6})[ \t]+(.+)$/u;
// Numaralı madde en fazla 3 basamak: "1923. Cumhuriyet ilan edildi" bir yıl, madde değil.
const MADDE = /^[ \t]*([-*+•]|\d{1,3}[.)])[ \t]+(.+)$/u;

function etiket(metin) {
  const temiz = metin.trim()
    .replace(/\*\*([^*]+)\*\*|(?<![\p{L}\p{N}])_([^_]+)_(?![\p{L}\p{N}])|`([^`]+)`/gu, (_, kalin, egik, kod) => kalin ?? egik ?? kod);
  const harfler = Array.from(temiz);
  return harfler.length > 120 ? harfler.slice(0, 119).join('') + '…' : temiz;
}

function satirlariOku(metin) {
  const satirlar = [];
  let kod = false;
  const hamSatirlar = metin.slice(0, METIN_SINIRI).split(/\r?\n/u);
  const cit = satir => /^(?:```|~~~)/u.test(satir.trim());
  // Kapanmayan son kod çiti notun geri kalanını yutmasın: o çit yok sayılır.
  const citSayisi = hamSatirlar.filter(cit).length;
  let sonCit = -1;
  if (citSayisi % 2) for (let i = hamSatirlar.length - 1; i >= 0; i--) if (cit(hamSatirlar[i])) { sonCit = i; break; }
  for (const [sira, satir] of hamSatirlar.entries()) {
    const icerik = satir.trim();
    if (cit(satir)) {
      if (sira !== sonCit) kod = !kod;
      continue;
    }
    if (kod || !icerik) continue;
    const baslik = satir.match(BASLIK);
    const madde = baslik ? null : satir.match(MADDE);
    let girinti = 0;
    for (const karakter of satir) {
      if (karakter === ' ') girinti++;
      else if (karakter === '\t') girinti += 4;
      else break;
    }
    const yazi = (baslik?.[2] ?? madde?.[2] ?? icerik).trim();
    if (yazi) satirlar.push({
      yazi, girinti, baslik: baslik?.[1].length ?? 0, madde: madde?.[1],
      grup: yazi.endsWith(':'),
    });
  }
  return satirlar;
}

export function ayristir(metin) {
  const satirlar = satirlariOku(metin);
  if (!satirlar.length) return { agac: null, atilan: 0 };
  const ilkBaslik = satirlar.find(satir => satir.baslik);
  const yapili = satirlar.some(satir => satir.baslik || satir.madde || satir.grup);
  const ilk = satirlar[0];
  const tekDal = !ilkBaslik && (satirlar.length === 1 ||
    ((ilk.madde || ilk.grup) && satirlar.every(satir => satir === ilk || satir.girinti > ilk.girinti)));
  const kokSatiri = ilkBaslik ?? (!yapili || tekDal ? ilk : null);
  const dugum = yazi => ({ etiket: etiket(yazi), cocuklar: [] });
  const kok = dugum(kokSatiri?.yazi ?? 'Notlar');
  const basliklar = [];
  const girintiler = [];
  let sayi = 1;
  let atilan = 0;

  for (const satir of satirlar) {
    if (satir === kokSatiri) {
      basliklar.length = 0;
      girintiler.length = 0;
      continue;
    }
    if (sayi >= DUGUM_SINIRI) {
      atilan++;
      continue;
    }

    let ebeveyn;
    let yigin;
    if (satir.baslik) {
      girintiler.length = 0;
      while (basliklar.at(-1)?.seviye >= satir.baslik) basliklar.pop();
      ebeveyn = basliklar.at(-1);
      yigin = basliklar;
    } else {
      while (girintiler.at(-1)?.seviye >= satir.girinti) girintiler.pop();
      ebeveyn = girintiler.at(-1) ?? basliklar.at(-1);
      yigin = girintiler;
    }
    // Derin dalları son izin verilen düzeyde kardeş olarak koru.
    while (ebeveyn?.derinlik >= DERINLIK_SINIRI) ebeveyn = ebeveyn.ebeveyn;
    const yeni = dugum(satir.yazi);
    (ebeveyn?.yeni ?? kok).cocuklar.push(yeni);
    sayi++;
    if (satir.baslik || satir.madde || satir.grup) {
      yigin.push({
        yeni, ebeveyn, derinlik: (ebeveyn?.derinlik ?? 0) + 1,
        seviye: satir.baslik || satir.girinti,
      });
    }
  }
  return { agac: kok, atilan };
}

export function oneriTur(agac, metin) {
  const satirlar = satirlariOku(metin).filter(satir => !satir.baslik);
  const akis = satirlar.filter(({ madde, yazi }) => /^\d/u.test(madde ?? '') || /→|->|=>/u.test(yazi)).length;
  if (akis > satirlar.length / 2) return 'akis';
  const derin = (dugum, seviye) => dugum && (seviye >= 3 || dugum.cocuklar.some(cocuk => derin(cocuk, seviye + 1)));
  return derin(agac, 0) ? 'hiyerarsi' : 'zihin';
}

export function agacTanTaslak(agac) {
  if (!agac) return '';
  const satirlar = [];
  const tekSatir = yazi => yazi.replace(/\s+/gu, ' ').trim();
  const ekle = (dugum, girinti) => {
    satirlar.push(' '.repeat(girinti) + '- ' + tekSatir(dugum.etiket));
    dugum.cocuklar.forEach(cocuk => ekle(cocuk, girinti + 2));
  };
  satirlar.push('# ' + tekSatir(agac.etiket));
  agac.cocuklar.forEach(cocuk => ekle(cocuk, 0));
  return satirlar.join('\n');
}
