# Kuytu — Aktif Geliştirme Planı

> **Güncel mimari:** Firefox ESR kaynak kodu fork'u + Gecko. Bu dosya, [Ürün Kararları](docs/PRODUCT_DECISIONS.md), [Gecko Geçiş Planı](docs/GECKO_MIGRATION_PLAN.md) ve [işaretli geliştirme yol haritası](docs/ROADMAP.md) ile birlikte okunmalıdır. QtWebEngine/Chromium prototip görevleri bu aktif planın parçası değildir.

## Aşama 0 — Upstream ve build tabanı

- [x] Güncel Firefox ESR ana hattını ve resmi kaynak branch'ini doğrula: esr153.
- [x] Başlangıç adayı ESR 153.9.0 (23.12.2026); hareketli esr153 dalı commit'i aday olarak kaydedildi: gecko/UPSTREAM.candidate.
- [ ] 153.9.0 resmi release tag'i ile esr153 dalının commit/patch ilişkisini kaynak checkout'unda karşılaştır; kullanıcı onayı olmadan kalıcı pin yapma.
- [ ] Resmi kaynak commit SHA'sını ve indirilen kaynakların checksum'larını kaydet.
- [x] Kaynağı Kuytu deposunun içine gömmek yerine ayrı çalışma ağacına alacak güvenli checkout betiği eklendi (scripts/gecko-checkout.sh); henüz yerel olarak çalıştırılmadı.
- [x] Derleme öncesi araç, kaynak kilidi ve disk durumunu salt okunur denetleyen scripts/gecko-doctor.sh eklendi; Bash sözdizimi kontrolü geçti.
- [ ] CachyOS/Arch build bağımlılıklarını Mozilla'nın güncel build dokümanına göre doğrula.
- [ ] Firefox bootstrap işlemini çalıştır ve ortam manifestini kaydet.
- [ ] Temiz upstream ESR build'ini ve ./mach run smoke testini gerçekleştir.
- [ ] Build başarısızlıklarını gerçek loglarla gider; başarı iddiası yalnızca log ve artifact ile yapılır.

## Aşama 1 — Kuytu kimliği ve temel Gecko uygulaması

- [x] Firefox ESR kaynak ağacında Kuytu marka overlay'i hazırlandı; upstream unofficial marka dizini değiştirilmeden kopyalanıyor.
- [x] Kuytu için Firefox/LibreWolf'tan ayrı profil ve cache yolu; ilk çalıştırma user.js ve işletim sistemi temasını izleyen userChrome teması hazırlandı.
- [ ] Telemetry, sync ve update uç noktalarını envanterle; kullanıcı onayı olmadan yeni veri toplama ekleme.
- [x] Kuytu adı/ikon/masaüstü dosyası, normal/sıkı/pentest/gizli profiller ve bağımsız Gecko başlatıcısı eklendi.
- [ ] Temel Gecko penceresi, sekme, adres/arama, geri/ileri/yenile (upstream Gecko UI üzerinden; smoke test bekliyor).
- [ ] Temel indirme, site izinleri, sertifika uyarıları.
- [ ] Geçmiş, yer imleri ve oturum geri yükleme.

## Aşama 2 — Güvenlik ve gizlilik

- [x] Normal, Sıkı ve Pentest için ayrı Gecko profilleri; gizli oturum için geçici profil ve çıkışta silme eklendi (çalışma zamanı testi bekliyor).
- [x] Firefox'un yerel konteyner sekmeleri etkinleştirildi; konteyner izolasyonu ve sızıntı testleri henüz yapılmadı.
- [ ] Kullanıcı konteynerleri ve site verisi ayrımı.
- [ ] Konteyner başına proxy/DNS mimarisinin uygulanabilirliğini kanıtla; sızıntı testi olmadan tamamlandı sayma.
- [ ] Standart/Sıkı/Özel parmak izi koruma modları.
- [x] uBlock Origin ve SponsorBlock Firefox politikasıyla isteğe bağlı kurulur; kullanıcı devre dışı bırakabilir.
- [ ] Kuytu'ya özgü filtre motoru, mod bazlı liste yapılandırması, site istisnaları ve kapsamlı reklam testleri.
- [ ] HTTPS-Only, TLS/sertifika denetimleri ve izin yönetimi.
- [ ] Çerez izin pencereleri için otomatik ret ve site bazlı istisna testleri.

## Aşama 2A — Security Tools / Kali / BlackArch

- [x] Dağıtım ailesini `/etc/os-release` üzerinden algılayan daemon modülü.
- [x] Güvenlik aracı PATH envanteri ve kurulu/eksik durumları.
- [x] APT/Pacman için kullanıcıya gösterilen kurulum planı; otomatik komut çalıştırma yok.
- [x] Hydra loopback lab komut önizlemesi; yalnızca localhost, placeholder kullanıcı/wordlist ve komut çalıştırmama.
- [x] Sidebar Security Tools paneli ve regresyon testleri.
- [x] Debian/Arch paket adı farklılıkları için eşlemeler ve BlackArch depo etkinlik uyarısı.
- [x] Yerel dpkg/pacman veritabanından paket sürümü okuma; dış komut çalıştırma yok.
- [x] Kullanıcının SSH config takma adıyla Kali/BlackArch uzaktan envanter denetimi; strict host-key doğrulaması, forwarding kapalı, sabit salt-okunur komut.
- [x] Content script'lerin native daemon komutlarına erişimi engellendi; yalnızca iki dar kapsamlı sekme sinyali açık bırakıldı.
- [x] Scan Center hedef/kanıt dizinleri 0700 izinle sınırlandı.
- [x] Nmap, Masscan, FFUF, Gobuster, SQLmap, Nuclei, Nikto, WhatWeb, TLS, John, Hashcat, DNS, ClamAV, tcpdump ve Hydra için rehber/komut önizleme yardımcısı.
- [ ] Kali ve BlackArch üzerinde gerçek test; paket isimlerini canlı depolarla doğrula.
- [x] Docker üzerinde internete kapalı Kuytu laboratuvar ağı oluşturma, denetleme ve güvenli kaldırma paneli.
- [x] Docker host için salt okunur güvenlik ön kontrolü ve panelde uyarı gösterimi; yapılandırma değiştirmez, sandbox garantisi vermez.
- [x] Kuytu laboratuvarı için uzak Docker context'lerini reddetme ve komutları doğrulanmış yerel context'e sabitleme.
- [x] Docker ön kontrolü için hosta dokunmayan mock regresyon testleri eklendi; testler henüz çalıştırılmadı.
- [x] OCI imaj kataloğu için salt-okunur durum API'si ve katı çevrimdışı doğrulayıcı; katalog doğrulanmış digest/provenance olmadığı için bilerek boş, pull/run kapalı.
- [ ] Gerçek Kali/BlackArch imajları için bağımsız digest ve yayıncı kökeni kanıtı doğrula; ardından onaylı kayıt ekle.
- [ ] Kali/BlackArch laboratuvar konteynerleri için yaşam döngüsü, kaynak sınırları ve süreç/log yönetimi.
- [x] Container laboratuvarı için uygulanması zorunlu güvenlik sözleşmesi yazıldı: değişmez imaj kimliği, açık indirme onayı, host erişimi sınırı, kaynak/log kotaları, lifecycle ve mevcut Scope/engagement kapıları (`docs/LAB_SECURITY_MODEL.md`).
- [ ] Uzak araçları çalıştırma için ayrı yetki/kapsam protokolü, süreç denetimi ve loglar.
- [ ] Aktif araçların her biri için Scan Center ile ortak açık kapsam/yetki kapısı.

## Aşama 2B — Tarayıcı verisi içe aktarma

- [x] Gecko araçlar menüsüne “Başka tarayıcıdan veri aktar…” girişi eklendi; native MigrationUtils sihirbazını açar. Derleme hazırlığı kilitli ESR commit'ini doğrular ve modülü browser chrome'a bağlar; gerçek ESR build/runtime testi bekliyor.
- [x] Ayrıcalıklı Gecko migration UI'si: veri türü bazında menü eylemleri, işlem öncesi açık onay, güvenli dosya sınırları ve aktarım raporları; Linux'ta Firefox, Brave, Chrome, Chromium, Vivaldi, Opera ve Edge profil keşfi. Gerçek ESR runtime kabul testi bekliyor.
- [x] Linux otomatik profil aktarımı için birleşik checkbox önizlemesi: kaynak profil ve mevcut veri türleri gösterilir; yer imi/geçmiş/çerez/parola kayıt sayıları salt-okunur sorgulanır, Firefox oturumunda sekme/grup sayısı, Chromium oturumunda dosya varlığı gösterilir; yer imi/geçmiş/oturum varsayılan seçili, çerez/parola varsayılan kapalı; Firefox doğrudan parola çözümü desteklenmediği için CSV yoluna yönlendirilir.
- [x] Linux'ta Firefox/Brave/Chrome/Chromium/Vivaldi/Opera/Edge standart profil keşfi; çoklu profilde seçim, Chromium oturum/çerez/parola dosyalarını otomatik bulma ve Firefox Places/çerez/oturum yedeklerini tek akışta bulma.
- [x] Firefox `cookies.sqlite` salt-okunur çerez aktarımı; private browsing ve farklı konteyner çerezleri atlanır.
- [x] Firefox yer imleri/klasörleri ve geçmişini `places.sqlite` salt-okunur kaynağından içe aktar; içe alınan yer imleri ayrı klasörde gruplanır.
- [x] Firefox ve diğer tarayıcıların resmi parola CSV dışa aktarımlarını `LoginCSVImport` ile içe aktar; düz metin CSV uyarısı ve sonuç raporu göster.
- [ ] Firefox `logins.json` + `key4.db` dosyalarını doğrudan NSS ile çözerek CSV gerektirmeden içe aktar.
- [ ] Chromium v12/Secret Portal ve v20/App-Bound şifreleme biçimleri için resmi OS anahtarlığı entegrasyonu.
- [ ] Windows/macOS için özel Chromium OS-keyring çözümleyicileri; bu platformlarda native Gecko migrator kullanılabilir.
- [ ] Secret Service/KWallet anahtar kimliklerini gerçek Brave/Chrome/Chromium/Vivaldi/Opera/Edge profilleriyle runtime doğrula.
- [x] Kilitli ESR 153.9.0 kaynağında Linux BraveProfileMigrator kaydı, Brave profil yolu ve anahtarlık tanımları doğrulandı; her derleme öncesi gecko-verify-migrators.py ile yeniden kontrol edilir. Bu migrator çerez/açık sekme aktarımı sağlamaz.
- [x] Linux Chromium ailesi çerez aktarımı: read-only SQLite + Secret Service/KWallet Safe Storage + yalnızca v11 çözme; v10 sabit anahtarı ve bilinmeyen şifreleme sürümleri reddedilir; partitioned çerezlerin schemeful-site/ancestor bilgisi Gecko partitionKey alanlarına korunarak aktarılır.
- [x] Chromium ailesi Bookmarks JSON ve History SQLite içe aktarma; klasör ağacı, URL güvenlik kontrolleri, ziyaret zamanları ve desteklenen geçiş türleri korunur.
- [x] Firefox JSONLZ4/JSON oturum dosyalarından açık sekmeleri ve grup ad/renk/daraltılmış durumunu aktar; kaynak pencereleri ayrı Kuytu pencereleri olarak yeniden oluştur; desteklenmeyen URL'leri atla.
- [x] Chromium ailesi SNSS v1/v3 ve Linux v5/v11 oturum dosyalarından sekmeleri/grup metadata'sını aktar; grup oluşturulamazsa sekmeleri açık bırak ve raporla.
- [x] Chromium ailesi SNSS v5/v11 OS-şifreli oturum dosyaları için güvenli Linux OS anahtarlığı entegrasyonu.
- [x] Linux Chromium ailesi v11 parola aktarımı: OS anahtarlığı, read-only Login Data SQLite, yerel Firefox Login Manager; çerez/parola eylemleri ayrı onaylı ve değerler loglanmıyor.
- [ ] Firefox, Brave, Chrome, Chromium, Vivaldi, Opera ve Edge'in kopya profilleriyle runtime aktarım/çoklu pencere/bozuk oturum/şifreli SNSS testleri.
- [x] Her veri türü için aktarım/atlama/hata raporu; Firefox/Chromium yer imlerinde mevcut URL'leri ve aynı URL-zaman-geçiş türündeki geçmiş ziyaretlerini tekrar aktarımda atlayan dedup, aktarım kökü ve eşleşen tüm iç içe klasör yollarını yeniden kullanma ve atlanan kayıt sayısı raporu.

## Aşama 3 — Kullanıcı deneyimi

- [ ] Özgün Kuytu arayüzü; dikey sekme düzeni opsiyonel.
- [x] Firefox'un yerel sekme grupları etkinleştirildi; özel Kuytu grup iş akışı ve çalışma alanları henüz uygulanmadı.
- [x] Arka plan sekmesi, Ctrl+Tab son kullanılan sırası, sekme kapatma uyarıları ve adres çubuğu URL sadeleştirme varsayılanları eklendi.
- [x] userChrome araç çubuğu/sekme durumları, erişilebilir klavye odağı ve reduced-motion kuralı iyileştirildi.
- [x] `scripts/verify-gecko-profile.py` statik profil/tema/politika doğrulayıcısı eklendi ve Gecko CI adımına bağlandı; CI run #719 başarısız raporlandı; loglar alınamadı. Profil dosyaları üzerindeki eşdeğer statik kontroller bağımsız olarak geçti.
- [x] Google varsayılanı, AI'sız DuckDuckGo, Brave Search ve Startpage Firefox'un yerel arama altyapısına eklendi; öneriler kapalı, adres çubuğundaki yerel motor seçimi kullanılabiliyor.
- [x] Kuytu yeni sekmesinde HTTPS doğrulamalı özel arama motoru ekleme, düzenleme, seçme ve kaldırma; seçimi profil içinde saklama ve silinen motoru varsayılana düşürme.
- [x] Kuytu yeni sekme WebExtension: aktif arama motoru API'si, profil içi saklanan hızlı erişim, ekleme/silme, klavye odağı ve açık/koyu tasarım.
- [x] Varsayılan açık Wikimedia Commons tablo arka planı; her sekmede yeni eser, yüksek çözünürlük/lisans filtresi ve eser sayfası atfı.
- [x] Yeni sekme arama alanına Wikipedia (Türkçe) arama seçeneği ve OpenSearch keşif tanımı.
- [x] Wikipedia seçiliyken klavyeyle kullanılabilen otomatik tamamlama önerileri; iptal edilebilir istekler.
- [x] Tablo görseli için önceki/sonraki düğmeleri ve bulanık yükleme geçişi.
- [x] Wikimedia Commons tablo/manzara/mimari/doğa kategorileri; her sekme/saatlik/günlük yenileme ve lisans/çözünürlük filtresi.
- [x] Kişisel JPEG/PNG/WebP arka planı; 15 MB kaynak dosyası, 40 MP çözünürlük sınırı, orijinal dosya baytlarını koruyarak profil içi saklama.
- [x] Tekil dosya seçici ve tekil depolama akışı; kişisel görsel yükle/kaldır/yeniden açınca geri yükle davranışı regresyon kontrolleriyle güvenceye alındı.
- [x] `scripts/package-newtab.py` ile deterministik XPI paketleme; manifest izin allowlist'i, CSP, yinelenen HTML ID, uzak script, eksik yerel varlık ve ZIP bütünlüğü kontrolleri; CI paket içeriği beklentisi senkron.
- [ ] Mozilla imzalama ve imzalı XPI'nin dağıtım paketine entegrasyonu (imza kontrolü kapatılmayacak).
- [ ] ESR binary üzerinde gerçek yeni sekme kabul testi.
- [ ] Klasik ve görsel yer imi görünümleri; bileşenleri ayrı ayrı kapatma.
- [ ] Sekme grupları, bağlantı sağ tık menüsü ve konteyner seçimi.

## Aşama 4 — Entegre araçlar

- [x] Prism upstream MIT/THIRD_PARTY lisans envanteri ve Firefox native messaging entegrasyon yolu incelendi (`docs/PRISM_INTEGRATION.md`).
- [x] AMO imzalı Prism Firefox eklentisi Gecko ExtensionSettings'e eklendi; kullanıcı yönetebilir, imza denetimi kapatılmaz.
- [ ] Prism'i Kuytu'ya ait fork olarak ayırıp kaynak commit'ini kilitle.
- [ ] Tauri/Rust uygulaması ve native host'u Arch/CachyOS için derle/paketle.
- [ ] Native host kaydı ve kaldırma akışını Kuytu kurulumuna bağla.
- [ ] İndirme devri, fail-open, Alt bypass, çerez aktarımı ve çift indirme testlerini Gecko ESR'de çalıştır.
- [ ] İndirmeleri varsayılan olarak Kuytu İndirme Yöneticisi'ne aktar; kullanıcıya davranışı değiştirme ayarı sun.
- [ ] Video üzerinde opsiyonel indirme kontrolü; yalnızca doğrulanmış destekli kaynaklarda.

## Aşama 5 — Paketleme ve yayın

- [ ] Arch paketi ve AUR.
- [ ] AppImage.
- [ ] Flatpak.
- [ ] İmzalı güncelleme, otomatik kurulum varsayılanı, bildirim tercihleri ve rollback.
- [ ] Yaygın Linux dağıtımları.
- [ ] Daha sonraki aşama: Windows ve macOS.

## Son eklenen çalışma alanı çekirdeği (2026-12-23)

- `gecko/app/workspaces.js`: saf durum çekirdeği; profil içi `browser.storage.local` adaptörü, güvenli URL filtreleme, özel pencere sekmelerini hariç tutma, aktif sekme indeksini koruma ve desteklenmeyen şemayı ezmeme.
- `tests/test_workspaces.js`: Node regresyon testleri eklendi ve CI'a bağlandı; yerel/CI başarılı sonucu henüz alınmadı.
- `docs/WORKSPACES.md`: güvenlik davranışı ve entegrasyon sınırları güncellendi.

## Mevcut prototip

- Derlenmiş Gecko uygulaması için kendi kendine yeterli kurulum kopyalama/başlatıcı/temiz kaldırma betikleri eklendi; sahte ikiliyle kurulum/başlatma/kaldırma simülasyonu geçti. Gerçek Firefox binary'siyle henüz doğrulanmadı.
- Eski QtWebEngine/Chromium uygulaması repository içinde tarihsel prototip olarak tutuluyor.
- Bu prototipteki iş kuralları ve test verileri incelenebilir; Qt runtime kodu Gecko'ya doğrudan taşınmaz.
- Eski Firefox WebExtension/Native Messaging kodu da otomatik olarak geçerli Gecko uygulaması sayılmaz; her parça ayrı denetlenir.
- Hiçbir özellik, Gecko sürümünde uygulanıp test edilmeden tamamlandı işaretlenmez.

## Şu anki bloklayıcılar

1. Kilitli Firefox ESR 153.9.0 kaynak ağacı henüz ayrı çalışma alanına indirilmedi.
2. Mozilla bootstrap, temiz `./mach build` ve `./mach run --temp-profile` smoke testi henüz çalıştırılmadı.
3. Gecko marka, profil, arama, yerel grup/konteyner, eklenti ve kurulum kabuğu kodlandı; gerçek ESR build ve görsel/runtime smoke test henüz yok.
4. Prism entegrasyonu, konteyner başına proxy/DNS izolasyonu ve imzalı güncelleme zinciri için teknik kanıt henüz yok.
5. Kuytu marka overlay'i ve ayrı profil/launcher kodlandı; ancak ESR derlemesi yerel ortamda yapılmadığı için ürünün çalıştığı henüz doğrulanmadı.

**Sıradaki mühendislik adımı:** `python3 scripts/verify-gecko-profile.py` ve `python3 scripts/package-newtab.py` ile profil/yeni sekme kaynaklarını doğrula ve XPI üret; ardından yeni sekme eklentisini Mozilla imzalama akışına al. `python3 scripts/verify-gecko-profile.py` ile profil yapılandırmasını denetle; ardından `bash scripts/gecko-doctor.sh` ile yerel ortam eksiklerini gör; ardından CachyOS üzerinde depo kökünden `bash scripts/gecko-setup.sh` çalıştır. Bu, kilitli kaynağı indirir, Mozilla bootstrap'i başlatır, Kuytu'yu derler, geçici profille açılış testi yapar ve bağımsız uygulama kopyasını kurar. Bu aşamalar tamamlanmadan eski Qt prototipine yeni özellik ekleme.
