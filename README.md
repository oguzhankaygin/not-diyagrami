# Not Diyagramı

Ders notlarından zihin haritası, hiyerarşi veya akış şeması oluştur. Çıktıyı SVG ya da PNG olarak indirebilir, yazdırabilir veya Markdown taslağını kopyalayabilirsin.

[Tarayıcıda kullan](https://oguzhankaygin.github.io/not-diyagrami/)

## Kullanım

1. **Çevrimdışı kural modu.** Notlarını yaz veya yapıştır. Başlıklar, maddeler ve girintilerden otomatik bir diyagram oluşur. Önerilen türü değiştirebilir veya örneklerden birini yükleyebilirsin.
2. **Claude'da aç.** Araç notlarından bir istem üretir ve panoya kopyalar. İstemi Claude'a kendin yapıştır. Panoya erişilemezse seçilebilir istem alanını ve Claude bağlantısını kullan. Bu adım internet ve kendi Claude hesabını gerektirir.
3. **Claude'un yanıtını yapıştır.** Araç alıntıları, istemi ürettiğin andaki notlarla karşılaştırır. Varsayılan olarak yalnızca alıntısı bulunan düğümler uygulanır. Alıntısı bulunmayan bir düğümün doğrulanmış çocukları üst düzeye taşınır. Uygulama öncesindeki notlarına **Geri al** ile dönebilirsin.

## Gizlilik

Kural modu ve Claude yanıtını doğrulama tarayıcıda çalışır. Araç notlarını ağ üzerinden göndermez. İstemi Claude'a yapıştırırsan notları Claude ile paylaşmış olursun. Yerel kayıt varsayılan olarak kapalıdır. **Notlarımı bu tarayıcıda sakla** kutusu kaydı açar. **Verilerimi sil** düğmesi kaydı ve açık araçtaki notları temizler.

## Yerel çalıştırma

```sh
python3 -m http.server -d docs
```

Tarayıcıda `http://localhost:8000` adresini aç. Bağımlılık, uygulama sunucusu ve API anahtarı gerekmez.

## Test

Node.js 22 ile:

```sh
npm test
for dosya in docs/*.js docs/lib/*.js; do node --check "$dosya" || exit; done
```

## Sınırlamalar

- Not ve yanıt alanları 100.000 karakterle sınırlıdır. Kural modu kök dahil 150 düğüme izin verir. Kökün altındaki beşinci düzeyden daha derin içerik beşinci düzeyde tutulur. Etiketler 120 karaktere kısaltılır.
- Kural modu notların biçimine bakar. Otomatik anlam çıkarımı için Claude kullanılabilir. Alıntı doğrulaması yalnızca alıntının notta geçtiğini kontrol eder.
- Çevrimdışı kullanım için sayfanın ilk çevrimiçi açılışında önbelleğe alınması gerekir. Çok büyük diyagramlarda tarayıcı PNG üretme sınırına ulaşırsa SVG indirilebilir.

## Gerekli bilgiler

Yok.
