# Tarayıcı Verisi Aktarımı

## Ürün davranışı

## İlk Gecko entegrasyonu

- `gecko/app/KuytuMigration.sys.mjs` Kuytu'nun ayrıcalıklı browser-chrome giriş modülüdür. Araçlar menüsüne “Başka tarayıcıdan veri aktar…” öğesi ekler ve Firefox'un `MigrationUtils.showMigrationWizard` akışını açar.
- `scripts/gecko-prepare-migration.py`, yalnızca `gecko/UPSTREAM.lock` içindeki commit ile eşleşen kaynak ağacına modülleri `browser/base/content` altına kopyalar, `browser/base/jar.mn` içine paketleme kayıtlarını ekler ve `browser.xhtml` dosyasına tekil modül yükleme satırı ekler. Beklenmeyen kaynak SHA'sında, belirsiz XHTML yapısında veya farklı bir yerel dosya mevcutsa işlemi durdurur.
- `scripts/gecko-build.sh` derlemeden önce bu hazırlığı otomatik uygular.
- Sabitlenen Firefox ESR 153.9.0 commit'inde `MigrationUtils.sys.mjs` Linux için `BraveProfileMigrator` kaydını içeriyor; `ChromeProfileMigrator.sys.mjs` içinde Brave profil yolu ve anahtarlık adları tanımlı. `scripts/gecko-verify-migrators.py` her derleme öncesinde bunu kontrol ediyor. Araçlar menüsüne yerleşik migrasyon sihirbazı, Firefox oturum dosyası içe aktarma, Brave/Chromium oturum içe aktarma ve Linux OS anahtarlığına bağlı Chromium çerez/parola içe aktarma komutları eklendi.

Kuytu, ilk kurulumda veya Ayarlar > İçe/Dışa Aktar bölümünden başka tarayıcılardaki verileri kullanıcı onayıyla içe aktarabilmelidir. Kaynak tarayıcılar en azından Brave, Firefox ve Chromium tabanlı tarayıcılar olmalıdır. Linux'ta Kuytu kaynak profilleri otomatik bulur ve birden fazla profil varsa seçim sunar. Profil aktarımında bulunan veri türleri birleşik onay penceresinde seçilir; çerez ve parola aktarımı için ek hassas veri onayı istenir. Yerleşik Gecko sihirbazı da kendi veri türü seçim ekranını sağlar. Linux profil aktarımında tek ekranda bulunan veri türlerini gösteren birleşik seçim penceresi vardır. Yer imi, geçmiş, oturum, çerez ve Chromium parola kaynaklarının bulunma durumu gösterilir; çerez ve parolalar varsayılan olarak seçili gelmez. Yer imi, geçmiş, çerez ve parola veritabanları için kayıt sayıları salt-okunur sorgularla gösterilir; Firefox oturum yedeğinde sekme/grup sayısı, Chromium'da oturum dosyasının varlığı gösterilir. Parola/çerez içerikleri veya URL listeleri önizlemeye alınmaz.

### Veri türleri

- Yer imleri ve klasör yapısı.
- Gezinme geçmişi.
- Kayıtlı kullanıcı adları ve parolalar.
- Çerezler; mümkün olan kaynaklarda oturum çerezleri, sona erme zamanı, güvenli/HTTP-only/SameSite nitelikleri ve destekleniyorsa partition bilgisi.
- Açık pencereler ve sekmeler.
- Firefox oturum dosyalarından açık sekmeler ve yerel sekme grupları: ad, renk, daraltılmış durumu ve sekme eşleşmesi.
- Brave/Chromium SNSS `Session_*` dosyalarından açık sekmeler ve sekme grupları: grup başlığı, renk, daraltılmış durumu ve sekme eşleşmesi. Kaynak pencereler ayrı Kuytu pencereleri olarak yeniden oluşturulur.
- Destekleniyorsa form otomatik doldurma verileri ve arama motorları.
- Chromium ailesinden kartlar (güvenlik kodu hariç), site yakınlaştırmaları ve indirme listesi.

Hedef arayüz: her veri türü ayrı bir onay kutusuna sahip olmalı. Birleşik önizleme; kaynak tarayıcı/profil, aktarılacak öğe sayıları ve atlanacak/uyumsuz kayıtları göstermeli. Aynı aktarım tekrar çalıştırılırsa mevcut yer imi URL'leri ve aynı URL-zaman-geçiş türündeki geçmiş ziyaretleri atlanır; çerez/parola birleştirme davranışı açıkça gösterilir.

## Güvenlik ve gizlilik şartları

- Aktarım tamamen yerel cihazda yapılır. Tarayıcı profili, çerez, parola, geçmiş veya sekme URL'leri ağa gönderilmez.
- Kaynak tarayıcı dosyaları salt okunur açılır; kaynak profilde değişiklik yapılmaz.
- Kullanıcı onayı olmadan hiçbir aktarım başlamaz. "Seçerek aktar" ekranında parola ve çerez varsayılan olarak seçili gelmez. "Her şeyi aktar" tek onay sorar ve o soruda parolalarla çerezleri adıyla söyler.
- Chromium tabanlı tarayıcıların çerez/parola verileri işletim sistemi anahtarlığı ve tarayıcı sürümüne bağlı olarak şifrelenmiştir. Linux okuyucusu yalnızca seçilen tarayıcıya ait Secret Service/KWallet `Safe Storage` girdisini ister; anahtarlık kilitliyse veya erişim reddedildiyse işlem durur. Yalnızca anahtarlık tabanlı `v11` AES-CBC biçimi çözülür; `v12` (Secret Portal) ve `v20` (App-Bound) biçimleri atlanır: Linux'taki Chromium `v12`'yi varsayılan olarak yazmaz, `v20` yalnızca Windows'tadır. Varsayılan parola (`peanuts`), şifreleme atlatma veya anahtar çıkarma yoktur.
- Firefox NSS/SQLite profili ile Chromium/Brave profilleri farklı veri biçimlerine sahiptir; tek bir genel SQLite kopyalama işlemi yeterli değildir.
- Çerezler ve parolalar loglara, hata raporlarına, geçici dosyalara veya test fixture'larına düz metin olarak yazılmamalı.
- Gizli pencere/özel gezinme oturumları ve geçici profiller içe aktarılmamalı.
- Hedef Kuytu profili ayrı tutulmalı; mevcut verinin üzerine yazmadan önce çakışma/çoğaltma politikası uygulanmalı.
- Aktarım özeti; başarılı, atlanan ve başarısız kayıt sayılarını verir, hassas değerleri göstermez.

## Gecko entegrasyonu

Bu özellik sıradan WebExtension API'leriyle gerçekleştirilemez: uzantı başka tarayıcıların profil dizinlerini, OS anahtarlığını veya Gecko'nun geçmiş/çerez/parola veritabanlarını doğrudan yönetemez. Aktarımın ana yürütücüsü Gecko'nun ayrıcalıklı browser-chrome migration katmanı olmalıdır. Firefox'un yerleşik migrator altyapısı desteklenen kaynaklarda yeniden kullanılmalı; Kuytu'nun UI katmanı yalnızca kaynak/profil seçimi, veri türleri, onay ve sonuç raporlamasını sağlamalı.

ESR 153.9.0 kaynağında Chromium/Brave `ChromeProfileMigrator.getResources()` çerez veya oturum kaynağı sağlamıyor; Linux'ta yerleşik migrator parola aktarımını da etkinleştirmiyor. Kuytu bu nedenle Linux'ta ayrı `Cookies` ve `Login Data` SQLite okuyucuları ekliyor. Bunlar yalnızca ilgili tarayıcının Secret Service/KWallet `Safe Storage` girdisini kullanır, yalnızca `v11` AES-CBC kayıtlarını çözer ve kaynak veritabanını salt okunur açar. Varsayılan parola, şifreleme atlatma veya keyring dışı anahtar arama yoktur. `v12`/`v20` ve tanınmayan biçimler atlanır. Partitioned Chromium çerezleri schemeful site ve cross-site-ancestor bilgisiyle Gecko originAttributes partitionKey olarak aktarılır; çözümlenemeyen anahtarlar veya ancestor metadata içermeyen eski veritabanları güvenli biçimde atlanır. Kuytu'nun Chromium oturum okuyucusu SNSS v1/v3 dosyalarını ve Linux Safe Storage anahtarlığıyla şifrelenmiş SNSS v5/v11 kayıtlarını işler. `Sessions_Encrypted` klasöründeki dosya, `Sessions` içindekinden yeniyse ya da o yoksa kullanılır. `v12` ile şifrelenmiş v5 kayıtları desteklenmez. Firefox oturum okuyucusu `.jsonlz4` ve düz JSON/JS dosyalarını işler; yalnızca sekme URL'leri/grup metadata'sı kullanılır. Firefox JSON dosyası belleğe alınırken diğer alanlar kullanılmaz, dışarı yazılmaz veya loglanmaz.

### Chromium yer imleri ve geçmişi

Brave, Chrome, Chromium, Vivaldi, Opera ve Edge otomatik profil aktarımı `Bookmarks` JSON dosyasından klasör/yer imi ağacını; `History` SQLite veritabanından ziyaret zamanlarını ve desteklenen geçiş türlerini içe aktarır. Kaynak dosyalar salt okunur açılır. Tekrar içe aktarmada mevcut yer imi URL'leri atlanır; aynı URL, ziyaret zamanı ve geçiş türüne sahip geçmiş ziyaretleri yeniden eklenmez. Aynı içe aktarma klasörü ve kaynak tarayıcının tüm eşleşen klasör yolları özyinelemeli olarak yeniden kullanılır; mevcut URL'ler ve aynı kaynak içindeki yinelenen URL'ler atlanır.

### Çerez ve parola aktarımı

- **Firefox parolaları:** Profil aktarım penceresinde `Kayıtlı parolalar` seçeneğini işaretle. Kuytu profilin `key4.db` dosyasını tarayıcının kendi NSS kitaplığıyla salt okunur açar, `logins.json` kayıtlarını onunla çözer ve kendi parola kasasına ekler. Profilde ana parola varsa sorulur; vazgeçilirse parola aktarılmaz. Dosyalar kopyalanmaz, değerler günlüğe yazılmaz. Siteye ait olmayan kayıtlar (Firefox hesabının anahtarı gibi) atlanır, aynı kayıt ikinci kez eklenmez. Profil yerine CSV dosyası kullanmak için Araçlar > Parola CSV dosyasını aktar; CSV düz metindir, aktarım bitince sil.
- **Kartlar (Chromium ailesi, Linux):** `Web Data` içindeki ad, numara ve son kullanma tarihi parolalarla aynı anahtarla çözülür. Kuytu numarayı masaüstü cüzdanındaki kendi anahtarıyla şifreler. Güvenlik kodu (CVC) aktarılmaz, çünkü Gecko onu saklamaz. Aynı numara ikinci kez eklenmez.
- **Yakınlaştırma ve indirme listesi (Chromium ailesi):** Kuytu'da yakınlaştırması seçilmiş site değişmez. İndirme listesinde her adresin son indirmesi görünür; dosyalar yerinde kalır, web adresi olmayan (`blob:` gibi) kayıtlar atlanır.

- **Firefox çerezleri:** Araçlar > Firefox çerezlerini aktar; kaynak profildeki `cookies.sqlite` dosyasını seç. Private browsing ve userContext/container çerezleri atlanır.
- **Brave/Chrome/Chromium çerez ve parolaları (Linux):** İlgili menü eylemini seç. Çerez için `Network/Cookies` ya da `Cookies`; parola için `Login Data` veritabanı seçilir.
- Firefox ve Chromium kaynak tarayıcıları kapalı olmalı. Tüm kaynak veritabanları salt okunur açılır. Chromium verileri için Kuytu yalnızca ilgili tarayıcının OS anahtarlığı girdisini (`Brave Safe Storage`; Chrome ve Vivaldi için `Chrome Safe Storage`; Chromium, Opera ve Edge için `Chromium Safe Storage`) Secret Service veya KWallet üzerinden ister.
- Yalnızca Linux Chromium ailesinde anahtarlık tabanlı `v11` AES-CBC kayıtları desteklenir. `v12`/`v20` ve tanınmayan şifreleme biçimleri atlanır; Chromium partitioned çerezleri `top_frame_site_key` + `has_cross_site_ancestor` üzerinden Gecko `partitionKey`/Partitioned niteliğine eşlenir. Opaque/çözümlenemeyen partition anahtarları veya `has_cross_site_ancestor` alanı bulunmayan eski veritabanları atlanır; parola/çerez değerleri loglanmaz. Anahtarlık erişilemiyorsa güvenli hata verilir.
- Çerez son kullanma zamanları hedef Gecko API'sinin milisaniye birimine dönüştürülür: Chromium Windows-epoch mikrosaniyeleri; Firefox'un eski saniye ve yeni milisaniye `cookies.sqlite` şemaları ayrı ayrı tanınır. Chromium SameSite `Unspecified/None/Lax/Strict` değerleri Gecko enum'larına eşlenir; Gecko'nun reddettiği çerezler başarı sayılmaz.
- Çerezler ve parolalar ayrı menü eylemleri ve ayrı kullanıcı onayıyla aktarılır. Parolalar Kuytu'nun yerel parola kasasına kaydedilir.

### Açık sekmeleri içe aktarma

Linux'ta Firefox, Brave, Chrome, Chromium, Vivaldi, Opera ve Microsoft Edge için standart profil konumları otomatik taranır; birden fazla profil varsa seçim listesi gösterilir. Chromium tabanlı profillerde en yeni SNSS oturum dosyası, çerez veritabanı ve parola veritabanı bulunarak ilgili aktarıcıya verilir.

- **Firefox:** Araçlar > Firefox açık sekmelerini ve gruplarını aktar. Kaynak profilin `sessionstore-backups/recovery.jsonlz4` (tarayıcı açıkken) veya `sessionstore.jsonlz4` (tarayıcı kapandıktan sonra) dosyasını seç. Düz `sessionstore.js` / JSON yedekleri de kabul edilir. LZ4 çözme Gecko'nun `IOUtils` mekanizmasıyla yapılır.
- **Brave / Chromium:** Araçlar > Brave / Chromium açık sekmelerini ve gruplarını aktar. Kaynak profilindeki `Sessions/Session_*` dosyasını seç. Linux'ta Brave profili çoğunlukla `~/.config/BraveSoftware/Brave-Browser/Default/Sessions/` altındadır; farklı profillerde `Default` yerine ilgili profil klasörünü seç.
- Dosya seçmeden önce kaynak tarayıcıyı tamamen kapatmak tutarlı bir oturum kopyası sağlar. Kuytu dosyayı salt okunur açar, en fazla 64 MiB ve 500 sekme kabul eder. Yalnızca HTTP/HTTPS adresleri açılır.
- Chromium SNSS v1/v3 desteklenir. SNSS v5 kayıtları, Linux `v11` Safe Storage anahtarı erişilebiliyorsa çözülür; `v12` Secret Portal kayıtları desteklenmediği için güvenli biçimde reddedilir.
- Firefox kaynak pencereleri ayrı Kuytu pencereleri olarak yeniden oluşturulur. Sekme gruplarının adı, rengi ve daraltılmış durumu korunur; grup yeniden oluşturulamazsa sekmeler açık ve gruplandırılmamış kalır.

### Kaynak tarayıcı matrisi

| Kaynak | Standart profil verisi | Açık sekmeler | Sekme grupları |
|---|---|---|---|
| Firefox | `places.sqlite` yer imi/klasör/geçmiş + `cookies.sqlite` + `logins.json`/`key4.db` parolaları; istenirse parola CSV dosyası | Destekleniyor; güvenli HTTP/HTTPS URL'leri | Destekleniyor; ad/renk/daraltılmış durumu |
| Brave | Yerleşik migrator: yer imleri/geçmiş/form verisi; Linux'ta parola/çerez için özel `v11` OS-keyring okuyucusu | SNSS v1/v3 + v5/v11 OS-keyring | SNSS v1/v3 + v5/v11 metadata |
| Chromium / Chrome | Yerleşik migrator + Linux `v11` OS-keyring çerez/parola okuyucusu | SNSS v1/v3 + v5/v11 okuyucu | SNSS v1/v3 + v5/v11 metadata |
| Vivaldi / Opera / Microsoft Edge | Linux otomatik profil keşfi; Bookmarks/History içe aktarma; v11 Secret Service/KWallet OS-keyring çerez/parola okuyucusu | SNSS v1/v3 + v5/v11 | Opera ve Edge'de gruplar; Vivaldi'de sekme yığınlarının adı ve rengi |

## Uygulama sırası ve kabul kriterleri

1. Ayrıcalıklı Gecko migration UI'si: kaynak tarayıcı/profil keşfi, birleşik veri türü seçimi, hassas veri için ek onay ve sonuç özeti.
2. Firefox/Brave/Chromium kopya profilleriyle çerez/parola/oturum runtime doğrulaması; partitioned cookie ve yinelenen parola davranışını doğrulama.
3. Aktarım önizleme/rapor ekranını ve yinelenen kayıt davranışını tamamlamak.

Tamamlandı sayılması için her kaynak tarayıcıda yer imleri, geçmiş, parolalar, çerezler, açık sekmeler ve Brave grup içeriği ayrı ayrı doğrulanmalı; eksik/şifreli/uyumsuz kayıtlar raporlanmalı. Yalnızca UI veya profil algılama eklemek aktarım özelliğinin tamamlandığı anlamına gelmez.


## Automatic Firefox profile discovery

On Linux, Kuytu can discover Firefox profiles from the standard Mozilla and Flatpak profile roots and offer a profile selector. Brave, Google Chrome, Chromium, Vivaldi, Opera, and Microsoft Edge profile discovery is also available for standard native and Flatpak locations; the selected profile's Bookmarks/History files, newest detected SNSS session, cookie database, and Login Data database are offered to the corresponding safe importers. The automatic importer reads the selected profile's Places and cookie databases read-only, then imports the most recent available session backup (recovery, recovery backup, sessionstore, or previous session). Firefox must be fully closed before importing. A repeated import skips the bookmarks and visits that are already there.

Firefox starts new profiles in `~/.config/mozilla/firefox`; Kuytu searches there and in `~/.mozilla/firefox`, and offers the profile that was used last first.

Saved passwords are decrypted with the source profile's own key database. `KuytuFirefoxLogins.sys.mjs` opens it read-only as a second NSS database, because the Secret Decoder Ring service of the running profile cannot use another key.


### Additional Chromium-family profiles

Linux profile discovery also checks Vivaldi, Opera, and Microsoft Edge standard native/Flatpak locations. Vivaldi uses the Linux `chrome`/Chrome Safe Storage identity; Opera and Microsoft Edge use the `chromium`/Chromium Safe Storage identity, because their Linux builds keep the names of Chromium. If the expected keyring item is unavailable, decryption stops rather than substituting another browser's secret or a fixed legacy key.


Imported Chromium and Firefox session windows are recreated as separate Kuytu browser windows; tab groups remain scoped to their source window.
