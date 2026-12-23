# Tarayıcı Verisi Aktarımı

## Ürün davranışı

## İlk Gecko entegrasyonu

- `gecko/app/KuytuMigration.sys.mjs` Kuytu'nun ayrıcalıklı browser-chrome giriş modülüdür. Araçlar menüsüne “Başka tarayıcıdan veri aktar…” öğesi ekler ve Firefox'un `MigrationUtils.showMigrationWizard` akışını açar.
- `scripts/gecko-prepare-migration.py`, yalnızca `gecko/UPSTREAM.lock` içindeki commit ile eşleşen kaynak ağacına modülü kopyalar ve `browser.xhtml` dosyasına tekil modül yükleme satırı ekler. Beklenmeyen kaynak SHA'sında, belirsiz XHTML yapısında veya farklı bir yerel dosya mevcutsa işlemi durdurur.
- `scripts/gecko-build.sh` derlemeden önce bu hazırlığı otomatik uygular.
- Sabitlenen Firefox ESR 153.9.0 commit'inde `MigrationUtils.sys.mjs` Linux için `BraveProfileMigrator` kaydını içeriyor; `ChromeProfileMigrator.sys.mjs` içinde Brave profil yolu ve Brave anahtarlık adları tanımlı. `scripts/gecko-verify-migrators.py` her derleme öncesinde bunu kontrol ediyor. Araçlar menüsüne yerleşik migrasyon sihirbazına ek olarak Firefox oturum dosyası içe aktarma ve Brave/Chromium `Session_*` dosyası içe aktarma komutları eklendi.

Kuytu, ilk kurulumda veya Ayarlar > İçe/Dışa Aktar bölümünden başka tarayıcılardaki verileri kullanıcı onayıyla içe aktarabilmelidir. Kaynak tarayıcılar en azından Brave, Firefox ve Chromium tabanlı tarayıcılar olmalıdır. Kaynak tarayıcı algılama yalnızca öneri üretir; aktarım başlamadan önce kullanıcı kaynak profili ve veri türlerini kendisi seçer.

### Veri türleri

- Yer imleri ve klasör yapısı.
- Gezinme geçmişi.
- Kayıtlı kullanıcı adları ve parolalar.
- Çerezler; mümkün olan kaynaklarda oturum çerezleri, sona erme zamanı, güvenli/HTTP-only/SameSite nitelikleri ve destekleniyorsa partition bilgisi.
- Açık pencereler ve sekmeler.
- Firefox oturum dosyalarından açık sekmeler ve yerel sekme grupları: ad, renk, daraltılmış durumu ve sekme eşleşmesi.
- Brave/Chromium SNSS `Session_*` dosyalarından açık sekmeler ve sekme grupları: grup başlığı, renk, daraltılmış durumu ve sekme eşleşmesi. Kaynak pencereler tek Kuytu penceresinde birleştirilir.
- Destekleniyorsa form otomatik doldurma verileri ve arama motorları.

Her veri türü ayrı bir onay kutusu olmalı. Önizleme; kaynak tarayıcı/profil, aktarılacak öğe sayıları ve atlanacak/uyumsuz kayıtları göstermeli. Aynı aktarım tekrar çalıştırılırsa yer imleri ve geçmiş için yinelenen kayıtları azaltmalı; çerez/parola birleştirme davranışı açıkça gösterilmeli.

## Güvenlik ve gizlilik şartları

- Aktarım tamamen yerel cihazda yapılır. Tarayıcı profili, çerez, parola, geçmiş veya sekme URL'leri ağa gönderilmez.
- Kaynak tarayıcı dosyaları salt okunur açılır; kaynak profilde değişiklik yapılmaz.
- Kullanıcı onayı olmadan hiçbir aktarım başlamaz. Parola ve çerez aktarımı varsayılan olarak seçili gelmez; ayrı ve açık onay ister.
- Chromium tabanlı tarayıcıların çerez/parola verileri işletim sistemi anahtarlığı ve tarayıcı sürümüne bağlı olarak şifrelenmiş olabilir. Yalnızca işletim sisteminin/kurulu tarayıcının yetkili yerel çözme mekanizması kullanılmalı. Anahtarlık kilitliyse, erişim reddedildiyse veya çözme başarısızsa veri atlanmalı ve kullanıcıya sebebi bildirilmeli; şifrelemeyi atlatma, anahtar çıkarma veya düz metin yedekleme yapılmamalı.
- Firefox NSS/SQLite profili ile Chromium/Brave profilleri farklı veri biçimlerine sahiptir; tek bir genel SQLite kopyalama işlemi yeterli değildir.
- Çerezler ve parolalar loglara, hata raporlarına, geçici dosyalara veya test fixture'larına düz metin olarak yazılmamalı.
- Gizli pencere/özel gezinme oturumları ve geçici profiller içe aktarılmamalı.
- Hedef Kuytu profili ayrı tutulmalı; mevcut verinin üzerine yazmadan önce çakışma/çoğaltma politikası uygulanmalı.
- Aktarım özeti; başarılı, atlanan ve başarısız kayıt sayılarını verir, hassas değerleri göstermez.

## Gecko entegrasyonu

Bu özellik sıradan WebExtension API'leriyle gerçekleştirilemez: uzantı başka tarayıcıların profil dizinlerini, OS anahtarlığını veya Gecko'nun geçmiş/çerez/parola veritabanlarını doğrudan yönetemez. Aktarımın ana yürütücüsü Gecko'nun ayrıcalıklı browser-chrome migration katmanı olmalıdır. Firefox'un yerleşik migrator altyapısı desteklenen kaynaklarda yeniden kullanılmalı; Kuytu'nun UI katmanı yalnızca kaynak/profil seçimi, veri türleri, onay ve sonuç raporlamasını sağlamalı.

ESR 153.9.0 kaynağı üzerinde yapılan incelemede Chromium/Brave `ChromeProfileMigrator.getResources()` yer imleri, geçmiş, form otomatik doldurma, desteklenen platformlarda parolalar ve ödeme yöntemleri gibi kaynakları hazırlıyor; bu fonksiyonda `COOKIES` veya `SESSION` kaynağı yok. Bu nedenle çerez aktarımı hâlâ ayrı, OS anahtarlığına bağlı güvenli bir okuyucu gerektiriyor. Kuytu'nun Chromium oturum okuyucusu SNSS sürüm 1 ve 3 dosyalarını işler; güncel Chromium'da kullanılan şifreli SNSS sürüm 5'i çözmez ve bunu açıkça reddeder. Kaynak tarayıcı kapalı olmalı; oturum dosyası salt okunur açılır. Firefox oturum okuyucusu `.jsonlz4` (IOUtils LZ4 decompression) ve düz JSON/JS dosyalarını işler. İki okuyucu da yalnızca HTTP/HTTPS sekmelerini ve grup metadata'sını açar; parola/çerez aktarımı yapmaz. Oturum dosyaları kaynakta çerez alanları barındırabileceği için Firefox JSON parse aşamasında dosya belleğe alınır, ancak bu alanlar kullanılmaz, dışarı yazılmaz veya loglanmaz.

### Açık sekmeleri içe aktarma

- **Firefox:** Araçlar > Firefox açık sekmelerini ve gruplarını aktar. Kaynak profilin `sessionstore-backups/recovery.jsonlz4` (tarayıcı açıkken) veya `sessionstore.jsonlz4` (tarayıcı kapandıktan sonra) dosyasını seç. Düz `sessionstore.js` / JSON yedekleri de kabul edilir. LZ4 çözme Gecko'nun `IOUtils` mekanizmasıyla yapılır.
- **Brave / Chromium:** Araçlar > Brave / Chromium açık sekmelerini ve gruplarını aktar. Kaynak profilindeki `Sessions/Session_*` dosyasını seç. Linux'ta Brave profili çoğunlukla `~/.config/BraveSoftware/Brave-Browser/Default/Sessions/` altındadır; farklı profillerde `Default` yerine ilgili profil klasörünü seç.
- Dosya seçmeden önce kaynak tarayıcıyı tamamen kapatmak tutarlı bir oturum kopyası sağlar. Kuytu dosyayı salt okunur açar, en fazla 64 MiB ve 500 sekme kabul eder. Yalnızca HTTP/HTTPS adresleri açılır.
- Chromium SNSS v1/v3 desteklenir. SNSS v5 şifreli dosyalar için okuyucu henüz OS anahtarlığı çözümlemesi yapmaz; güvenli biçimde hata verir. Bu durumda yerleşik migrasyon sihirbazı kullanılabilir verileri aktarır; açık sekme/grup içe aktarımı tamamlanmış sayılmaz.
- Firefox kaynak pencereleri tek Kuytu penceresinde birleştirilir. Sekme gruplarının adı, rengi ve daraltılmış durumu korunur; grup yeniden oluşturulamazsa sekmeler açık ve gruplandırılmamış kalır.

### Kaynak tarayıcı matrisi

| Kaynak | Standart profil verisi | Açık sekmeler | Sekme grupları |
|---|---|---|---|
| Firefox | Yerleşik sihirbaz + `.jsonlz4` / JSON oturum dosyası okuyucusu | Destekleniyor; güvenli HTTP/HTTPS URL'leri | Destekleniyor; ad/renk/daraltılmış durumu |
| Brave | Yerleşik migrator: yer imleri/geçmiş/form verisi/parola (OS anahtarlığına bağlı) | SNSS v1/v3 dosyalarında destekleniyor; v5 şifreli sürüm desteklenmiyor | SNSS v1/v3 metadata'sı destekleniyor; v5 şifreli sürüm desteklenmiyor |
| Chromium / Chrome | Chromium migrator + profil keşfi; çerez/parola çözme OS anahtarlığına bağlı | Yerel migrator kabiliyetine göre doğrulanmalı | Chromium sürümüne göre destek araştırılmalı |
| Diğer Chromium tabanlılar | Tanınan profil ve migrator desteği varsa; aksi halde desteklenmiyor olarak göster | Aynı | Grup metadata biçimi doğrulanmadan vaat edilmez |

## Uygulama sırası ve kabul kriterleri

1. Ayrıcalıklı Gecko migration UI'si: kaynak tarayıcı/profil keşfi, veri türü seçimi, onay ve sonuç özeti.
2. Yerleşik Firefox/Brave migrator'larını bağlama; sabitlenen ESR'de Brave kayıt doğrulaması derleme öncesi otomatik.
3. Chromium/Brave v5 şifreli SNSS oturumlarını yalnızca resmi OS anahtarlığı mekanizması üzerinden çözümleme; başarısızsa güvenli ret.
4. Chromium/Brave çerezlerini OS anahtarlığına bağlı, salt-okunur ve fail-closed aktarma.
5. Firefox/Brave oturum dosyalarını gerçek kopya profillerle ve çoklu pencere/grup senaryolarıyla runtime doğrulama.

Tamamlandı sayılması için her kaynak tarayıcıda yer imleri, geçmiş, parolalar, çerezler, açık sekmeler ve Brave grup içeriği ayrı ayrı doğrulanmalı; eksik/şifreli/uyumsuz kayıtlar raporlanmalı. Yalnızca UI veya profil algılama eklemek aktarım özelliğinin tamamlandığı anlamına gelmez.
