# Kuytu Yeni Sekme

Kuytu'nun yerel yeni sekme arayüzü `gecko/newtab/` altında bir Firefox WebExtension olarak tutulur.

## Özellikler

- Arama çubuğu en üstte, ortada, en altta veya gizli (Düzenle > Yeni sekme görünümü ya da Kuytu Ayarları > Ana ekran).
- Kısayollar sitenin kendi logosunu gösterir. Logo bir kez bulunur ve profilde saklanır; yeni sekme bunun için ağa çıkmaz.
- Sonraki dört görsel önceden indirilir ve yeni sekme sayfası arka planda hazırlanır; görsel sekmeyle birlikte görünür. İlk açılışta ve ağ yokken paketteki tablo gösterilir.
- Arama, hızlı erişim ve yer imleri ayrı ayrı gösterilip gizlenebilir. Görsel yer imleri varsayılan olarak kapalıdır.
- Arka plan görseli olduğu gibi gösterilir; karartma isteğe bağlıdır ve varsayılan olarak kapalıdır.
- **Tam ekran** düğmesi yalnızca görseli gösterir; ok tuşları görseli değiştirir.
- Firefox'un kurulu arama motorlarını listeleyen seçim alanı; Wikipedia (Türkçe) seçeneği ve varsayılan motorla arama.
- GitHub, YouTube, ChatGPT, MDN, Wikipedia ve Reddit başlangıç kısayolları.
- En fazla 12 hızlı erişim bağlantısı ekleme ve kaldırma.
- Kısayolları `browser.storage.local` ile yalnızca geçerli Firefox profiline kaydetme.
- `/` tuşuyla arama alanına odaklanma.
- İşletim sistemi açık/koyu tema tercihi ve azaltılmış hareket desteği.
- Harici font, analitik, reklam, izleyici veya uzak JavaScript yüklemesi yok.

## Paketleme

Depo kökünden:

```bash
python3 scripts/verify-gecko-profile.py
python3 scripts/package-newtab.py
```

XPI çıktısı `dist/kuytu-newtab.xpi` olur. Ana CI başarılı olduğunda ve bağımsız `New Tab Validation` iş akışı geçtiğinde `kuytu-newtab-xpi` adlı 14 günlük Actions artifact'i olarak da yayımlanır. Bağımsız iş akışı yalnızca yeni sekme kaynaklarını, profil izinlerini, XPI paketini ve ilgili sözleşme testlerini çalıştırır. Bu artifact imzasız geliştirme paketidir; normal Firefox dağıtımında kurulabilir imzalı sürüm yerine geçmez. Paketleyici dosya listesini ve ZIP bütünlüğünü denetler; manifest izinlerini allowlist ile karşılaştırır, CSP'nin yerel script sınırını, HTML'de yinelenen ID ve uzaktaki script bulunmadığını, yerel kaynakların pakete dahil edildiğini ve kritik kontrol dinleyicisinin tekil olduğunu doğrular.

## İmza ve etkinleştirme

`scripts/gecko-build.sh`, bu eklentiyi `scripts/gecko-prepare-addons.py` ile tarayıcının yerleşik eklentisi olarak derlemeye katar. Yerleşik eklentiler uygulamanın parçasıdır; indirilen eklentiler için imza denetimi açık kalır. Eklenti hem yeni sekmeyi hem ana sayfayı sağlar.

`dist/kuytu-newtab.xpi` ayrı bir geliştirme paketidir ve imzasızdır.

## Görsel arka plan ve lisans

Görseller Wikimedia Commons'taki elle seçilmiş kategorilerden rastgele gelir: tablolar Monet, Van Gogh, Ayvazovski, Friedrich, Corot ve Bierstadt gibi klasik ressamlardan; fotoğraflar topluluğun “öne çıkan” ve “kaliteli” seçkilerinden. Taslak, çizim ve kesitler alınmaz. Yalnızca yatay, en az 1800×900 piksel olan, JPEG/PNG/WebP ve lisans alanı Public domain, CC0, CC BY veya CC BY-SA olan görseller gösterilir. Tablolar kategorisinde yalnızca Public domain ve CC0 alınır: başka bir lisans, eserin kendisini değil müze salonunu gösteren bir fotoğraf anlamına gelir. Alt kısımdaki “Görselin Wiki sayfası” bağlantısı doğrudan ilgili Wikimedia Commons dosya sayfasını açar. Otomatik filtre hukuki lisans incelemesinin yerine geçmez; dosya sayfasındaki lisans ve atıf bilgisi esas alınmalıdır.

Arka plan varsayılan olarak açıktır; Düzenle > Yeni sekme görünümü bölümünden kapatılabilir. Görsel istekleri kimlik bilgisi ve referrer göndermeden yapılır. Ayar ve son gösterilen eser başlığı profilin yerel depolamasında tutulur.

## Wikipedia arama motoru

Yeni sekme arama alanındaki seçim listesinden Wikipedia (Türkçe) seçilebilir. Bu seçenek yeni sekme içinde doğrudan Türkçe Wikipedia araması yapar; tarayıcının varsayılan motorunu değiştirmez. Kurulu Firefox arama motorları da listelenir; Varsayılan seçeneği tarayıcının o anki varsayılan arama motorunu kullanır. Wikipedia seçimi Türkçe Wikipedia'nın arama sonuçlarına gider. wikipedia-opensearch.xml dosyası, Firefox'un OpenSearch keşif mekanizmasına Wikipedia'yı ayrıca sunar. Yeni sekme uzantısı tarayıcının varsayılan arama motorunu sessizce değiştirmez.


### Arama önerileri ve görsel kontrolleri

Wikipedia (Türkçe) seçiliyken iki veya daha fazla karakter yazıldığında Wikipedia OpenSearch önerileri gösterilir. İstekler kısa gecikmeyle gönderilir ve yeni sorgu geldiğinde önceki istek iptal edilir. Öneriler klavyeyle seçilebilir; Enter aramayı, Escape önerileri kapatmayı sağlar. Öneri sorguları yalnızca Wikipedia motoru seçiliyken Wikipedia'ya gönderilir.

Tablo kontrollerindeki önceki/sonraki düğmeleri aynı sekmede alınan kalite görselleri arasında geçiş yapar. Görsel yüklenirken bulanık geçiş kullanılır; azaltılmış hareket tercihi korunur.


### Kişisel görsel, kategori ve yenileme tercihleri

Düzenle > Yeni sekme görünümü altında tablolar, manzaralar, mimari ve doğa kategorileri seçilebilir. Yenileme sıklığı her yeni sekme, saatte bir veya günde bir olarak ayarlanabilir. Saatlik/günlük seçeneklerde kategoriye ait sonuç listesi profil deposunda önbelleğe alınır.

Kullanıcı JPEG, PNG veya WebP dosyasını kişisel arka plan olarak seçebilir. Kaynak dosya en fazla 15 MB ve 40 megapiksel olabilir. Orijinal dosya baytları aynen saklanır; yeniden boyutlandırma, format dönüştürme veya yeniden kodlama yapılmaz. Böylece kalite ve çözünürlük kaybı oluşmaz. Depolama için WebExtension unlimitedStorage izni kullanılır. Görsel yalnızca geçerli Firefox profilinin `browser.storage.local` alanında saklanır; uzak sunucuya gönderilmez. “Wikipedia görsellerine dön” seçeneği kişisel görseli kaldırır. Arka planı kapatmak kişisel görseli silmez; yeniden açıldığında tekrar kullanılır.


### Özel arama motorları

Düzenle bölümünden en fazla 12 özel arama motoru eklenebilir. Arama URL'sinde `{searchTerms}` tam bir kez bulunmalı; yalnızca HTTPS ve kimlik bilgisi içermeyen URL'ler kabul edilir. Arama terimi URL kodlamasıyla yerleştirilir. Eklenen motorlar yeni sekme arama seçicisinde görünür; kullanıcı bunları düzenleyebilir veya kaldırabilir. Düzenleme sırasında motor kimliği korunur ve aynı isimli ikinci motor engellenir. Seçilen motor tercihi geçerli profile kaydedilir ve yeni sekmelerde korunur. Bu özellik tarayıcının genel varsayılan arama motorunu değiştirmez; yalnızca Kuytu yeni sekme alanını etkiler.
