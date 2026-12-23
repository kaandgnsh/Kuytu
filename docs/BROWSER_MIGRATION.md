# Tarayıcı Verisi Aktarımı

## Ürün davranışı

## İlk Gecko entegrasyonu

- `gecko/app/KuytuMigration.sys.mjs` Kuytu'nun ayrıcalıklı browser-chrome giriş modülüdür. Araçlar menüsüne “Başka tarayıcıdan veri aktar…” öğesi ekler ve Firefox'un `MigrationUtils.showMigrationWizard` akışını açar.
- `scripts/gecko-prepare-migration.py`, yalnızca `gecko/UPSTREAM.lock` içindeki commit ile eşleşen kaynak ağacına modülü kopyalar ve `browser.xhtml` dosyasına tekil modül yükleme satırı ekler. Beklenmeyen kaynak SHA'sında, belirsiz XHTML yapısında veya farklı bir yerel dosya mevcutsa işlemi durdurur.
- `scripts/gecko-build.sh` derlemeden önce bu hazırlığı otomatik uygular.
- Firefox'un güncel migration belgelerinde Chrome varyantları ve BraveProfileMigrator tanımlıdır. Kuytu yerleşik migrator kataloğunu kullanır; ancak sabitlenen ESR 153.9.0 kaynağında Brave anahtarının gerçekten kayıtlı olup olmadığı derlemede kontrol edilmelidir. Brave'in sekme grupları ve grup-sekme eşlemesi için henüz ek okuyucu/aktarım katmanı yoktur. Kaynakların ve veri türlerinin gerçek ESR 153.9.0 derlemesinde görünmesi runtime testiyle doğrulanmalıdır.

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

Brave için Chromium tabanlı ortak aktarım desteği kullanılabilir; ancak Brave sekme grupları standart Chromium yer imi/çerez aktarımının parçası değildir. Grup meta verisi ve grup-sekme ilişkisi ayrı bir Brave oturum okuyucusuyla alınmalı ve Gecko'nun yerel tab group API'sine aktarılmalıdır. Oturum dosyası biçimi sürüme bağlı olduğundan okuyucu sürüm kontrollü, salt okunur ve bozuk/kısmi oturumlarda güvenli biçimde başarısız olmalıdır. Grup kimliği eşleştirilemezse sekmeler kaybolmamalı; grup dışı sekmeler olarak açılıp raporlanmalıdır.

### Kaynak tarayıcı matrisi

| Kaynak | Standart profil verisi | Açık sekmeler | Sekme grupları |
|---|---|---|---|
| Firefox | Gecko Firefox migrator üzerinden; gerçek ESR sürümünde doğrulanmalı | Yerel migrator kabiliyetine göre doğrulanmalı | Kaynak Firefox sürümünün grup metadata desteği doğrulanmalı |
| Brave | Chromium tabanlı migrator + Brave profil keşfi; çerez/parola çözme OS anahtarlığına bağlı | Yerel migrator veya Brave oturum okuyucusu | Özel Brave oturum metadata okuyucusu gerekli |
| Chromium / Chrome | Chromium migrator + profil keşfi; çerez/parola çözme OS anahtarlığına bağlı | Yerel migrator kabiliyetine göre doğrulanmalı | Chromium sürümüne göre destek araştırılmalı |
| Diğer Chromium tabanlılar | Tanınan profil ve migrator desteği varsa; aksi halde desteklenmiyor olarak göster | Aynı | Grup metadata biçimi doğrulanmadan vaat edilmez |

## Uygulama sırası ve kabul kriterleri

1. Ayrıcalıklı Gecko migration UI'si: kaynak tarayıcı/profil keşfi, veri türü seçimi, onay ve sonuç özeti.
2. Firefox ve Chromium/Brave standart veri migrator'larını bağlama; kaynak profil salt okunur.
3. Brave oturum dosyalarından grup ve sekme ilişkisini sürüm kontrollü çözümleme; grup adı/renk/sıra ve sekmeleri koruma.
4. Çerez ve parola çözümlemesini OS anahtarlığına bağlı, yerel ve hata durumunda fail-closed uygulama.
5. Test profilleriyle her veri türünü doğrulama; gerçek kullanıcı profilinde test yerine kopya profiller kullanma.

Tamamlandı sayılması için her kaynak tarayıcıda yer imleri, geçmiş, parolalar, çerezler, açık sekmeler ve Brave grup içeriği ayrı ayrı doğrulanmalı; eksik/şifreli/uyumsuz kayıtlar raporlanmalı. Yalnızca UI veya profil algılama eklemek aktarım özelliğinin tamamlandığı anlamına gelmez.
