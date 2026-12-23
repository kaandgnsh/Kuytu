# Tarayıcı Verisi Aktarımı

## Ürün davranışı

## İlk Gecko entegrasyonu

- `gecko/app/KuytuMigration.sys.mjs` Kuytu'nun ayrıcalıklı browser-chrome giriş modülüdür. Araçlar menüsüne “Başka tarayıcıdan veri aktar…” öğesi ekler ve Firefox'un `MigrationUtils.showMigrationWizard` akışını açar.
- `scripts/gecko-prepare-migration.py`, yalnızca `gecko/UPSTREAM.lock` içindeki commit ile eşleşen kaynak ağacına modülü kopyalar ve `browser.xhtml` dosyasına tekil modül yükleme satırı ekler. Beklenmeyen kaynak SHA'sında, belirsiz XHTML yapısında veya farklı bir yerel dosya mevcutsa işlemi durdurur.
- `scripts/gecko-build.sh` derlemeden önce bu hazırlığı otomatik uygular.
- Sabitlenen Firefox ESR 153.9.0 commit'inde `MigrationUtils.sys.mjs` Linux için `BraveProfileMigrator` kaydını içeriyor; `ChromeProfileMigrator.sys.mjs` içinde Brave profil yolu ve Brave anahtarlık adları tanımlı. `scripts/gecko-verify-migrators.py` artık her Gecko derlemesinden önce bu gerçek kaynak kodunu kontrol ediyor. Bu doğrulama Brave profil migrator'ının varlığını kanıtlar; bütün veri türlerinin aktarıldığını kanıtlamaz.

Kuytu, ilk kurulumda veya Ayarlar > İçe/Dışa Aktar bölümünden başka tarayıcılardaki verileri kullanıcı onayıyla içe aktarabilmelidir. Kaynak tarayıcılar en azından Brave, Firefox ve Chromium tabanlı tarayıcılar olmalıdır. Kaynak tarayıcı algılama yalnızca öneri üretir; aktarım başlamadan önce kullanıcı kaynak profili ve veri türlerini kendisi seçer.

### Veri türleri

- Yer imleri ve klasör yapısı.
- Gezinme geçmişi.
- Kayıtlı kullanıcı adları ve parolalar.
- Çerezler; mümkün olan kaynaklarda oturum çerezleri, sona erme zamanı, güvenli/HTTP-only/SameSite nitelikleri ve destekleniyorsa partition bilgisi.
- Açık pencereler ve sekmeler.
- Brave sekme grupları: grup başlığı, renk, sıralama ve her grubun içindeki sekmeler. Grup dışındaki sekmeler de ayrı korunur.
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

ESR 153.9.0 kaynağı üzerinde yapılan incelemede Chromium/Brave `ChromeProfileMigrator.getResources()` yer imleri, geçmiş, form otomatik doldurma, desteklenen platformlarda parolalar ve ödeme yöntemleri gibi kaynakları hazırlıyor; bu fonksiyonda `COOKIES` veya `SESSION` kaynağı yok. Dolayısıyla yerleşik Brave migrator'ı tek başına çerezleri veya açık sekmeleri aktarmıyor. Çerez aktarımı ayrı, OS anahtarlığına bağlı güvenli bir Chromium cookie okuyucusu gerektirir. Açık sekmeler ve Brave sekme grupları için `Sessions` SNSS kayıtları ve tab-group metadata'sı ayrı bir sürüm kontrollü okuyucuyla çözülmeli; doğrulanmamış/bozuk oturum verisinde sekme kaybı olmamalı.

### Kaynak tarayıcı matrisi

| Kaynak | Standart profil verisi | Açık sekmeler | Sekme grupları |
|---|---|---|---|
| Firefox | Gecko Firefox migrator üzerinden; gerçek ESR sürümünde doğrulanmalı | Yerel migrator kabiliyetine göre doğrulanmalı | Kaynak Firefox sürümünün grup metadata desteği doğrulanmalı |
| Brave | Yerleşik migrator: yer imleri/geçmiş/form verisi/parola (OS anahtarlığına bağlı) | Henüz ek okuyucu gerekli | Henüz ek SNSS + grup metadata okuyucusu gerekli |
| Chromium / Chrome | Chromium migrator + profil keşfi; çerez/parola çözme OS anahtarlığına bağlı | Yerel migrator kabiliyetine göre doğrulanmalı | Chromium sürümüne göre destek araştırılmalı |
| Diğer Chromium tabanlılar | Tanınan profil ve migrator desteği varsa; aksi halde desteklenmiyor olarak göster | Aynı | Grup metadata biçimi doğrulanmadan vaat edilmez |

## Uygulama sırası ve kabul kriterleri

1. Ayrıcalıklı Gecko migration UI'si: kaynak tarayıcı/profil keşfi, veri türü seçimi, onay ve sonuç özeti.
2. Yerleşik Firefox/Brave migrator'larını bağlama; sabitlenen ESR'de Brave kayıt doğrulaması derleme öncesi otomatik.
3. Chromium/Brave çerezlerini OS anahtarlığına bağlı, salt-okunur ve fail-closed aktarma.
4. Brave SNSS oturum dosyalarından açık sekmeleri ve grup adı/renk/sıra/sekme eşleşmesini sürüm kontrollü çözümleme.
5. Test profilleriyle her veri türünü doğrulama; gerçek kullanıcı profilinde test yerine kopya profiller kullanma.

Tamamlandı sayılması için her kaynak tarayıcıda yer imleri, geçmiş, parolalar, çerezler, açık sekmeler ve Brave grup içeriği ayrı ayrı doğrulanmalı; eksik/şifreli/uyumsuz kayıtlar raporlanmalı. Yalnızca UI veya profil algılama eklemek aktarım özelliğinin tamamlandığı anlamına gelmez.
