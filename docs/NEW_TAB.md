# Kuytu Yeni Sekme

Kuytu'nun yerel yeni sekme arayüzü `gecko/newtab/` altında bir Firefox WebExtension olarak tutulur.

## Özellikler

- Türkçe tarih ve günün saatine göre kısa karşılama.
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

XPI çıktısı `dist/kuytu-newtab.xpi` olur. Paketleyici dosya listesini ve ZIP bütünlüğünü denetler.

## İmza ve etkinleştirme

Bu kaynak kodunun depoda bulunması, eklentinin derlenmiş tarayıcıya kurulduğu anlamına gelmez. Firefox dağıtım derlemeleri eklenti imza denetimi uygular. Kuytu bu güvenlik denetimini kapatmayacak ve imzasız XPI'yi sessizce zorla yüklemeye çalışmayacak. Dağıtıma entegrasyon için XPI'nin Mozilla'nın uygun imzalama sürecinden geçmesi, ardından imzalı paketin politika/kurulum akışına bağlanması gerekir.

İmza ve ESR çalışma zamanı testi tamamlanana kadar yol haritasında özellik kaynak/paketleme aşamasında işaretlidir; çalışan tarayıcı özelliği olarak sunulmaz.


## Görsel arka plan ve lisans

Wikimedia Commons API, Quality images of paintings (Kaliteli tablo görselleri) kategorisinden seçim yapar. Yalnızca en az 1800×900 piksel çözünürlük koşulunu geçen, JPEG/PNG/WebP ve lisans alanı Public domain, CC0, CC BY veya CC BY-SA olan görseller gösterilir. Alt kısımdaki “Görselin Wiki sayfası” bağlantısı doğrudan ilgili Wikimedia Commons dosya sayfasını açar. Otomatik filtre hukuki lisans incelemesinin yerine geçmez; dosya sayfasındaki lisans ve atıf bilgisi esas alınmalıdır.

Arka plan varsayılan olarak açıktır; Düzenle > Yeni sekme görünümü bölümünden kapatılabilir. Görsel istekleri kimlik bilgisi ve referrer göndermeden yapılır. Ayar ve son gösterilen eser başlığı profilin yerel depolamasında tutulur.

## Wikipedia arama motoru

Yeni sekme arama alanındaki seçim listesinden Wikipedia (Türkçe) seçilebilir. Bu seçenek yeni sekme içinde doğrudan Türkçe Wikipedia araması yapar; tarayıcının varsayılan motorunu değiştirmez. Kurulu Firefox arama motorları da listelenir; Varsayılan seçeneği tarayıcının o anki varsayılan arama motorunu kullanır. Wikipedia seçimi Türkçe Wikipedia'nın arama sonuçlarına gider. wikipedia-opensearch.xml dosyası, Firefox'un OpenSearch keşif mekanizmasına Wikipedia'yı ayrıca sunar. Yeni sekme uzantısı tarayıcının varsayılan arama motorunu sessizce değiştirmez.


### Arama önerileri ve görsel kontrolleri

Wikipedia (Türkçe) seçiliyken iki veya daha fazla karakter yazıldığında Wikipedia OpenSearch önerileri gösterilir. İstekler kısa gecikmeyle gönderilir ve yeni sorgu geldiğinde önceki istek iptal edilir. Öneriler klavyeyle seçilebilir; Enter aramayı, Escape önerileri kapatmayı sağlar. Öneri sorguları yalnızca Wikipedia motoru seçiliyken Wikipedia'ya gönderilir.

Tablo kontrollerindeki önceki/sonraki düğmeleri aynı sekmede alınan kalite görselleri arasında geçiş yapar. Görsel yüklenirken bulanık geçiş kullanılır; azaltılmış hareket tercihi korunur.


### Kişisel görsel, kategori ve yenileme tercihleri

Düzenle > Yeni sekme görünümü altında tablolar, manzaralar, mimari ve doğa kategorileri seçilebilir. Yenileme sıklığı her yeni sekme, saatte bir veya günde bir olarak ayarlanabilir. Saatlik/günlük seçeneklerde kategoriye ait sonuç listesi profil deposunda önbelleğe alınır.

Kullanıcı JPEG, PNG veya WebP dosyasını kişisel arka plan olarak seçebilir. Dosya 8 MB ile sınırlandırılır; en az 1000×600 piksel ve en fazla 40 megapiksel olmalıdır. Görsel, uzantı origin'ine ait IndexedDB içinde yerel olarak saklanır; başka bir servise yüklenmez. Kişisel görsel seçmek, arka plan ana ayarını otomatik olarak açar. Kişisel görsel seçildiğinde Commons görseli yerine o gösterilir. “Kişisel görseli kaldır” ile silinip seçili Commons kategorisine dönülür.

### Kendi arka plan görselin

Görünüm ayarlarından JPEG, PNG veya WebP dosyası seçilebilir. Kaynak dosya 15 MB ve çözünürlük 40 megapiksel sınırıyla doğrulanır; görsel en fazla 2560 piksel uzun kenara küçültülüp WebP olarak sıkıştırılır. Sıkıştırılmış veri 3,5 milyon karakteri aşarsa kayıt reddedilir. Görsel yalnızca geçerli Firefox profilinin yerel depolamasında tutulur; uzak sunucuya gönderilmez. “Wikipedia görsellerine dön” seçeneği yerel görseli kaldırır. Arka planı kapatmak yerel görseli silmez; yeniden açıldığında tekrar kullanılır.


### Özel arama motorları

Düzenle bölümünden en fazla 12 özel arama motoru eklenebilir. Arama URL'sinde `{searchTerms}` tam bir kez bulunmalı; yalnızca HTTPS ve kimlik bilgisi içermeyen URL'ler kabul edilir. Arama terimi URL kodlamasıyla yerleştirilir. Eklenen motorlar yeni sekme arama seçicisinde görünür ve kullanıcı tarafından kaldırılabilir. Bu özellik tarayıcının genel varsayılan arama motorunu değiştirmez; yalnızca Kuytu yeni sekme alanını etkiler.
