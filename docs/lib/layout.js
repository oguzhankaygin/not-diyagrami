const KENAR_BOSLUGU = 24;
const SATIR_YUKSEKLIGI = 19;
export const YAZI_BOYUTU = 14;
const KUTU_BOSLUGU = 16;
const DAL_ARALIGI = 54;
const DIKEY_ARALIK = 14;

function sar(metin) {
  const satirlar = [];
  let satir = '';
  for (const sozcuk of metin.split(/\s+/u)) {
    const harfler = Array.from(sozcuk);
    if (Array.from(satir).length + harfler.length + 1 > 24 && satir) {
      satirlar.push(satir);
      satir = '';
    }
    for (let i = 0; i < harfler.length; i += 24) {
      const parca = harfler.slice(i, i + 24).join('');
      if (i > 0) {
        satirlar.push(satir);
        satir = '';
      }
      satir = satir ? satir + ' ' + parca : parca;
    }
  }
  return [...satirlar, satir];
}

function dalSatirlari(dugum, seviye = 0) {
  const girinti = '  '.repeat(seviye);
  return dugum.cocuklar.flatMap(cocuk => [
    ...sar(cocuk.etiket).map((satir, i) => girinti + (i === 0 ? '• ' : '  ') + satir),
    ...dalSatirlari(cocuk, seviye + 1),
  ]);
}

export function yerlesim(agac, tur) {
  const dugumler = [];
  const kenarlar = [];
  let dengeGenisligi = 0;
  if (!agac) return { genislik: 0, yukseklik: 0, dugumler, kenarlar };

  function kutu(dugum, derinlik, dal) {
    const satirlar = sar(dugum.etiket);
    if (tur === 'akis' && derinlik) satirlar.push(...dalSatirlari(dugum));
    const w = Math.max(90, Math.ceil(Math.max(...satirlar.map(satir =>
      Array.from(satir).length * 0.58 * YAZI_BOYUTU)) + 2 * KUTU_BOSLUGU));
    const kutuModeli = {
      id: dugumler.length, x: 0, y: 0, w,
      h: satirlar.length * SATIR_YUKSEKLIGI + 20, satirlar, derinlik, dal,
    };
    dugumler.push(kutuModeli);
    const cocuklar = tur === 'akis' && derinlik ? [] : dugum.cocuklar.map((cocuk, i) =>
      kutu(cocuk, derinlik + 1, derinlik ? dal : i));
    return { kutu: kutuModeli, cocuklar };
  }

  const kok = kutu(agac, 0, -1);
  const merkezY = dugum => dugum.y + dugum.h / 2;
  const merkezX = dugum => dugum.x + dugum.w / 2;

  function bagla(kimden, kime, yol) {
    kenarlar.push({ kimden: kimden.id, kime: kime.id, yol });
  }

  if (tur === 'akis') {
    const w = Math.max(...dugumler.map(dugum => dugum.w));
    let y = KENAR_BOSLUGU;
    dugumler.forEach((dugum, i) => {
      dugum.x = KENAR_BOSLUGU;
      dugum.y = y;
      dugum.w = w;
      y += dugum.h + 34;
      if (i) {
        const onceki = dugumler[i - 1];
        const x = merkezX(dugum);
        bagla(onceki, dugum, `M ${x} ${onceki.y + onceki.h} V ${dugum.y - 4}`);
      }
    });
  } else if (tur === 'hiyerarsi') {
    let y = KENAR_BOSLUGU;
    function diz({ kutu: dugum, cocuklar }, ebeveyn) {
      dugum.x = KENAR_BOSLUGU + 26 * dugum.derinlik;
      dugum.y = y;
      y += dugum.h + DIKEY_ARALIK;
      if (ebeveyn) {
        const x = ebeveyn.x + 11;
        bagla(ebeveyn, dugum, `M ${x} ${ebeveyn.y + ebeveyn.h} V ${merkezY(dugum)} H ${dugum.x}`);
      }
      cocuklar.forEach(cocuk => diz(cocuk, dugum));
    }
    diz(kok);
  } else {
    const sutunlar = [];
    for (const dugum of dugumler) {
      sutunlar[dugum.derinlik] = Math.max(sutunlar[dugum.derinlik] ?? 0, dugum.w);
    }
    const uzakliklar = sutunlar.map((_, i) =>
      sutunlar.slice(0, i).reduce((toplam, w) => toplam + w + DAL_ARALIGI, -kok.kutu.w / 2));
    function boyut(dal) {
      const toplam = dal.cocuklar.reduce((y, cocuk) => y + boyut(cocuk) + DIKEY_ARALIK, -DIKEY_ARALIK);
      dal.boyut = Math.max(dal.kutu.h, toplam);
      return dal.boyut;
    }
    const yonler = [{ yon: -1, boyut: 0, dallar: [] }, { yon: 1, boyut: 0, dallar: [] }];
    for (const dal of kok.cocuklar) {
      const taraf = yonler[0].boyut < yonler[1].boyut ? yonler[0] : yonler[1];
      taraf.boyut += boyut(dal) + DIKEY_ARALIK;
      taraf.dallar.push(dal);
    }
    const yatayAlan = Math.max(0, ...uzakliklar.slice(1).map((x, i) => x + sutunlar[i + 1]));
    const x = KENAR_BOSLUGU + (kok.cocuklar.length > 1 ? yatayAlan : kok.kutu.w / 2);
    if (kok.cocuklar.length > 1) dengeGenisligi = 2 * x;
    const y = KENAR_BOSLUGU + Math.max(kok.kutu.h, ...yonler.map(taraf => taraf.boyut - DIKEY_ARALIK)) / 2;
    kok.kutu.x = x - kok.kutu.w / 2;
    kok.kutu.y = y - kok.kutu.h / 2;

    function diz(dal, ust, yon, ebeveyn) {
      const { kutu: dugum, cocuklar } = dal;
      dugum.x = x + yon * uzakliklar[dugum.derinlik] - (yon < 0 ? dugum.w : 0);
      dugum.y = ust + (dal.boyut - dugum.h) / 2;
      const bas = yon < 0 ? ebeveyn.x : ebeveyn.x + ebeveyn.w;
      const son = yon < 0 ? dugum.x + dugum.w : dugum.x;
      const orta = (bas + son) / 2;
      const basY = merkezY(ebeveyn);
      const sonY = merkezY(dugum);
      bagla(ebeveyn, dugum, `M ${bas} ${basY} C ${orta} ${basY} ${orta} ${sonY} ${son} ${sonY}`);
      const toplam = cocuklar.reduce((h, cocuk) => h + cocuk.boyut + DIKEY_ARALIK, -DIKEY_ARALIK);
      let y = ust + (dal.boyut - toplam) / 2;
      for (const cocuk of cocuklar) {
        diz(cocuk, y, yon, dugum);
        y += cocuk.boyut + DIKEY_ARALIK;
      }
    }
    for (const taraf of yonler) {
      let ust = y - (taraf.boyut - DIKEY_ARALIK) / 2;
      for (const dal of taraf.dallar) {
        diz(dal, ust, taraf.yon, kok.kutu);
        ust += dal.boyut + DIKEY_ARALIK;
      }
    }
  }

  return {
    genislik: Math.ceil(Math.max(dengeGenisligi, Math.max(...dugumler.map(d => d.x + d.w)) + KENAR_BOSLUGU)),
    yukseklik: Math.ceil(Math.max(...dugumler.map(d => d.y + d.h)) + KENAR_BOSLUGU),
    dugumler, kenarlar,
  };
}
