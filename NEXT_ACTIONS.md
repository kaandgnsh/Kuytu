# Kuytu — Aktif Geliştirme Planı

> **Güncel mimari:** Firefox ESR kaynak kodu fork'u + Gecko. Bu dosya, [Ürün Kararları](docs/PRODUCT_DECISIONS.md) ve [Gecko Geçiş Planı](docs/GECKO_MIGRATION_PLAN.md) ile birlikte okunmalıdır. QtWebEngine/Chromium prototip görevleri bu aktif planın parçası değildir.

## Aşama 0 — Upstream ve build tabanı

- [x] Güncel Firefox ESR ana hattını ve resmi kaynak branch'ini doğrula: esr153.
- [x] Başlangıç adayı ESR 153.9.0 (23.12.2026); hareketli esr153 dalı commit'i aday olarak kaydedildi: gecko/UPSTREAM.candidate.
- [ ] 153.9.0 resmi release tag'i ile esr153 dalının commit/patch ilişkisini kaynak checkout'unda karşılaştır; kullanıcı onayı olmadan kalıcı pin yapma.
- [ ] Resmi kaynak commit SHA'sını ve indirilen kaynakların checksum'larını kaydet.
- [x] Kaynağı Kuytu deposunun içine gömmek yerine ayrı çalışma ağacına alacak güvenli checkout betiği eklendi (scripts/gecko-checkout.sh); henüz yerel olarak çalıştırılmadı.
- [ ] CachyOS/Arch build bağımlılıklarını Mozilla'nın güncel build dokümanına göre doğrula.
- [ ] Firefox bootstrap işlemini çalıştır ve ortam manifestini kaydet.
- [ ] Temiz upstream ESR build'ini ve ./mach run smoke testini gerçekleştir.
- [ ] Build başarısızlıklarını gerçek loglarla gider; başarı iddiası yalnızca log ve artifact ile yapılır.

## Aşama 1 — Kuytu kimliği ve temel Gecko uygulaması

- [ ] Firefox ESR kaynak ağacında Kuytu application/vendor/branding kimliğini ayır.
- [ ] Profil ve cache dizinlerini Kuytu'ya özel yap; mevcut Firefox/LibreWolf profillerine dokunma.
- [ ] Telemetry, sync ve update uç noktalarını envanterle; kullanıcı onayı olmadan yeni veri toplama ekleme.
- [ ] Kuytu adı/ikon/masaüstü dosyası ve bağımsız çalıştırıcı.
- [ ] Temel pencere, sekme, adres/arama, geri/ileri/yenile.
- [ ] Temel indirme, site izinleri, sertifika uyarıları.
- [ ] Geçmiş, yer imleri ve oturum geri yükleme.

## Aşama 2 — Güvenlik ve gizlilik

- [ ] Normal, gizli ve tek kullanımlık oturumların veri izolasyonu.
- [ ] Kullanıcı konteynerleri ve site verisi ayrımı.
- [ ] Konteyner başına proxy/DNS mimarisinin uygulanabilirliğini kanıtla; sızıntı testi olmadan tamamlandı sayma.
- [ ] Standart/Sıkı/Özel parmak izi koruma modları.
- [ ] Reklam/izleyici filtre motoru ve SponsorBlock.
- [ ] HTTPS-Only, TLS/sertifika denetimleri ve izin yönetimi.
- [ ] Çerez izin pencereleri için otomatik ret ve site bazlı istisna testleri.

## Aşama 3 — Kullanıcı deneyimi

- [ ] Özgün Kuytu arayüzü; dikey sekme düzeni opsiyonel.
- [ ] Klasik yatay sekmeler varsayılan; sekme grupları ve çalışma alanları.
- [ ] Arama motoru seçimi ve arama öncesi isteğe bağlı motor seçici.
- [ ] Özelleştirilebilir yeni sekme; arama + hızlı erişim varsayılanı.
- [ ] Klasik ve görsel yer imi görünümleri; bileşenleri ayrı ayrı kapatma.
- [ ] Sekme grupları, bağlantı sağ tık menüsü ve konteyner seçimi.

## Aşama 4 — Entegre araçlar

- [ ] Prism Download Manager fork/entegrasyonunun lisans ve Gecko uyumluluk denetimi.
- [ ] Video üstü opsiyonel indirme kontrolü; yalnızca doğrulanmış destekli kaynaklarda göster.
- [ ] Ekran görüntüsü, tam sayfa/bölge yakalama ve PDF.
- [ ] HTML, MHTML ve WARC web arşivi.
- [ ] Mozilla çevirisi, harici servisler ve çevrimdışı yerel çeviri.

## Aşama 5 — Paketleme ve yayın

- [ ] Arch paketi ve AUR.
- [ ] AppImage.
- [ ] Flatpak.
- [ ] İmzalı güncelleme, otomatik kurulum varsayılanı, bildirim tercihleri ve rollback.
- [ ] Yaygın Linux dağıtımları.
- [ ] Daha sonraki aşama: Windows ve macOS.

## Mevcut prototip

- Eski QtWebEngine/Chromium uygulaması repository içinde tarihsel prototip olarak tutuluyor.
- Bu prototipteki iş kuralları ve test verileri incelenebilir; Qt runtime kodu Gecko'ya doğrudan taşınmaz.
- Eski Firefox WebExtension/Native Messaging kodu da otomatik olarak geçerli Gecko uygulaması sayılmaz; her parça ayrı denetlenir.
- Hiçbir özellik, Gecko sürümünde uygulanıp test edilmeden tamamlandı işaretlenmez.

## Şu anki bloklayıcılar

1. ESR 153.9.0 release tag'i ile kaydedilen esr153 dalı adayı henüz gerçek kaynak checkout'unda karşılaştırılmadı; kalıcı sürüm kilidi oluşturulmadı.
2. Firefox kaynak ağacı ayrı çalışma alanına henüz alınmadı; bootstrap, temiz derleme ve `./mach run` smoke testi yapılmadı.
3. Mevcut UI/runtime QtWebEngine prototipidir; Gecko tabanlı Kuytu ürün kabuğu henüz yok.
4. Prism entegrasyonu, konteyner başına proxy/DNS izolasyonu ve imzalı güncelleme zinciri için teknik kanıt henüz yok.

**Sıradaki mühendislik adımı:** `gecko/UPSTREAM.candidate` içindeki commit'i 153.9.0 release tag'iyle karşılaştır; ardından `bash scripts/gecko-checkout.sh` ile ayrı kaynak çalışma ağacını hazırla. Bootstrap/build ve gerçek açılış testlerini loglarla doğrula. Bu aşamalar tamamlanmadan eski Qt prototipine yeni özellik ekleme.
