# Kuytu — Gecko Geçiş Planı

**Tarih:** 2026-12-23  
**Durum:** Teknik geçiş planı; uygulama planı ve doğrulama kapıları.  
**Yetkili ürün gereksinimi:** [PRODUCT_DECISIONS.md](PRODUCT_DECISIONS.md)

> Bu belge yeni ürün özelliği kararı vermez. Kullanıcının onayladığı Firefox ESR + Gecko mimarisine geçişi tarif eder. Kaynak kodu henüz depoya eklenmemiştir ve Gecko derlemesi henüz yapılmış değildir.

## 1. Başlangıç envanteri

Depo ağacında 88 öğe incelendi. Mevcut çalışma zamanı ve eski prototip:

| Alan | Mevcut durum | Gecko geçiş kararı |
|---|---|---|
| browser/main.py | PySide6 + QtWebEngine (Chromium) masaüstü kabuğu | Çalışma zamanı olarak taşınmayacak; iş kuralları tek tek incelenip Gecko arayüzüne uyarlanacak |
| browser/storage.py | SQLite geçmiş/yer imi/indirme/izin depolaması | Şema ve bağımsız iş mantığı denetlenip gerekirse taşınacak; Gecko Places/permission altyapısıyla çakışma önlenecek |
| extension/ | Önceki Firefox WebExtension prototipi | İçerik scriptleri ve UI parçaları tek tek gözden geçirilecek; eski API'ler doğrudan güvenilir kabul edilmeyecek |
| daemon/ | Native Messaging/yardımcı daemon ve proxy parçaları | Ayrı süreç ve tehdit modeliyle incelenecek; yalnızca gereken IPC yüzeyi korunacak |
| scripts/kuytu_profiles.py | Eski Gecko/LibreWolf profil yardımcıları | Mozilla profil/identity davranışına göre yeniden denetlenecek; LibreWolf'a bağımlılık kalmayacak |
| install.sh, install-release.sh | Python/Qt prototip kurulumları | Gecko paketleri ve uygulama güncelleme zinciri için yeniden tasarlanacak |
| tests/ | Python, JS ve Qt prototip testleri | Ürün gereksinimi testleri korunabilir; Qt runtime testleri Gecko test harness'ine taşınacak veya prototip etiketi alacak |
| .github/workflows/ci.yml | QtWebEngine kuran CI | Gecko lint/build/test pipeline olarak yeniden kurulacak; pahalı tam derleme ayrı ve kontrollü çalıştırılacak |

## 2. ESR taban adayı

- 23 Aralık 2026 itibarıyla Mozilla'nın güncel ESR ana hattı Firefox ESR 153; son görülen nokta sürümü 153.9.0 (8 Aralık 2026).
- ESR 153.9.0, ilk tekrarlanabilir upstream build tabanı olarak `gecko/UPSTREAM.lock` içinde sabitlendi. Bu, gelecekteki güvenlik güncellemelerini durdurmaz; her yeni resmi ESR nokta sürümü ayrıca incelenip kilit yükseltilmelidir.
- Mozilla'nın resmi GitHub aynasında `FIREFOX_153_9_0esr_RELEASE` etiketi `ddb95fa1bb32e33d7ed8c6b615d83b0fb18eadd1` commit'ine çözümlendi ve GitHub compare API ile doğrulandı. Sabit başlangıç kaydı: [gecko/UPSTREAM.lock](../gecko/UPSTREAM.lock).
- Hareketli `esr153` dalı adayı `7449844e030b0ccc15f06f4e708043eb1eceb073`, release tag'inden 320 commit ileride. Bu nedenle bu 320 commit ilk reproducible build'e alınmadı; sonraki resmi ESR nokta sürümüne ait olabilecek değişiklikler ayrı incelenecek. Hareketli dal kaydı [gecko/UPSTREAM.candidate](../gecko/UPSTREAM.candidate) içinde tutulur.
- Bu kilit yalnızca ilk upstream release tabanıdır; güvenlik güncellemeleri yeni resmi ESR release/tag'leri izlenerek kontrollü şekilde yükseltilmelidir.
- ESR ana hattı ve güncel patch seviyesi ayrı kavramlardır: Kuytu, güvenlik düzeltmelerini takip etmek için ESR 153 nokta sürümlerini izlemelidir.

Kaynaklar:
- [Firefox ESR 153.9.0 sürüm notları](https://www.firefox.com/en-US/firefox/153.9.0/releasenotes/)
- [Mozilla Firefox Linux derleme kılavuzu](https://source.firefox.dev/docs/setup/linux_build.html)
- [Mozilla Firefox katkıcı hızlı başvuru kılavuzu](https://source.firefox.dev/docs/contributing/contribution_quickref.html)

## 3. Derleme gerçekleri ve donanım

Mozilla'nın güncel Linux derleme kılavuzu:
- 64-bit Linux ve desteklenen build host önerir.
- En az 30 GB boş disk alanı belirtir.
- 4 GB RAM minimum, 8 GB+ önerir.
- Kaynak bootstrap işlemi birkaç GB kaynak ve derleme sonrasında daha fazla disk alanı kullanabilir.

Kuytu geliştirme ortamı için:
- 16 GB RAM'li makinede derleme denemesi yapılabilir; paralellik/iş yükü sınırlaması gerekebilir.
- Tam Firefox derlemesi için 30 GB yalnızca resmi minimumdur; kaynak, objdir, sccache ve debug çıktıları nedeniyle belirgin ek boş alan bırakılmalıdır.
- CI ve geliştirici makinesinde aynı ESR commit'i, mozconfig ve toolchain kaydı kullanılmalıdır.
- İlk aşamada ./mach bootstrap ve ./mach build ayrı doğrulama kapılarıdır. Derleme geçmeden uygulama özelliği portlamasına başlanmamalıdır.

## 4. Taşıma matrisi

### 4.1 Korunabilir olabilecekler (kod incelemesi ve test şartıyla)
- URL/search input çözümleme kuralları.
- Kuytu ayarlarının şema ve migrasyon mantığı.
- Filtre listesi yönetimi ve test verileri.
- Scope/izin iş kuralları; ancak güvenlik sınırları yeniden doğrulanmalı.
- İndirme kategorileri ve kullanıcı tercihleri.
- Yerelleştirme metinleri ve ürün gereksinimleri.
- Dağıtım metaverisi ve dokümantasyon.

### 4.2 Yeniden yazılması gerekenler
- Qt widget tabanlı tarayıcı penceresi, sekme, adres çubuğu ve menüler.
- QtWebEngine sayfa/istek/izin/indirme olaylarına bağlı bütün runtime kodu.
- Profil ve konteyner yönetimi; Gecko profile/contextual identity mekanizmalarına bağlanmalı.
- Sekme yaşam döngüsü ve dondurma; Gecko'nun kendi discard/suspend mekanizmalarıyla çakışmamalı.
- Ekran görüntüsü, PDF ve arşiv yakalama; Gecko API ve güvenlik modeliyle yeniden tasarlanmalı.
- Güncelleme ve kurulum; Firefox uygulama paketinden bağımsız Kuytu kimliği, imzalama ve rollback gerektirir.

### 4.3 Doğrudan kopyalanmaması gerekenler
- QtWebEngine/Chromium'a özgü sınıflar, lifecycle API'leri ve ayarlar.
- LibreWolf'a özel yapılandırma yolları ve yamalar.
- Firefox WebExtension prototipindeki doğrulanmamış izin, proxy veya konteyner varsayımları.
- Prism'in Firefox eklentisi/native host entegrasyonunun otomatik olarak çalışacağı varsayımı.

## 5. Aşamalı uygulama

### G0 — Upstream sabitleme
- [x] Mozilla ESR 153 upstream dalı esr153 ve dal başı commit'i GitHub API üzerinden doğrulandı (aday kaydı: gecko/UPSTREAM.candidate).
- [x] 153.9.0 release tag'inin commit SHA'sını GitHub compare API ile doğrula; hareketli dalın 320 commit ileride olduğunu kaydet.
- [x] Resmî release tag'i ve tam commit SHA'sını `gecko/UPSTREAM.lock` dosyasına kaydet.
- [ ] Resmî source archive checksum/signature doğrulamasını build manifest'e ekle.
- [ ] Mozilla MPL-2.0 ve üçüncü taraf lisans bildirimlerini koruma akışını kur.
- [ ] gecko/UPSTREAM.lock üret.
- [x] Kullanıcının ESR tercihi doğrultusunda 153.9.0 release tabanı sabitlendi; hareketli branch değil release tag kullanılıyor.

### G1 — Reproducible Linux build
- [ ] Arch/CachyOS host bağımlılıklarını belirle.
- [ ] Bootstrap'i ayrı çalışma alanında çalıştır.
- [ ] Kuytu mozconfig taslağı hazırla.
- [ ] Temiz kaynakta ./mach build başarılı olsun.
- [ ] ./mach run ile Kuytu kimliği/markası olmadan upstream build smoke testini kaydet.
- [ ] Build manifest: commit, compiler, Rust, Python, mozconfig, environment, build result.

### G2 — Kuytu uygulama kimliği ve ürün kabuğu
- [ ] Uygulama adı, vendor, application ID, profil dizini ve masaüstü kimliğini Kuytu'ya ayır.
- [ ] Firefox Sync/telemetry/update endpoint davranışları için ürün kararı ve açık opt-in gereksinimlerini ayır; kullanıcı kararı olmadan yeni telemetri ekleme.
- [ ] Kuytu markalama varlıklarını ekle; Mozilla/Firefox marka varlıklarını Kuytu markası gibi kullanma.
- [ ] Paket açılışı ve profil izolasyon testleri.

### G3 — Temel tarayıcı
- [ ] Pencere, sekmeler, gezinme, adres/arama çubuğu.
- [ ] İndirme/izin/sertifika olayları.
- [ ] Geçmiş, yer imleri, session restore.
- [ ] Klavye erişilebilirliği ve temel UI testleri.

### G4 — Gizlilik ve konteyner güvenliği
- [ ] Normal/gizli profil ayrımı.
- [ ] Konteyner kimlikleri ve site verisi izolasyonu.
- [ ] İzinler, HTTPS, sertifika uyarıları.
- [ ] Reklam/izleyici filtre motoru ve parmak izi koruma testleri.
- [ ] Proxy/DNS ayrımı için sızıntı testleri.

### G5 — Özel Kuytu özellikleri
- [ ] Sekme grupları ve çalışma alanları.
- [ ] Prism indirme yöneticisi entegrasyonu.
- [ ] Ekran görüntüsü/PDF/HTML-MHTML-WARC.
- [ ] Mozilla/harici/yerel çeviri.
- [ ] Dağıtım paketleri ve güncelleme.

## 6. İlk teknik engeller / riskler

1. Gecko ürün entegrasyonu Python kabuğu gibi küçük bir port değildir. Firefox kaynak ağacı ve Mozilla build sistemi içinde browser frontend, application branding, prefs, build config ve updater entegrasyonu gerekir.
2. Qt uygulama kodunun çoğu doğrudan taşınamaz. İş kuralları seçilerek yeniden uygulanmalıdır.
3. Konteyner başına proxy/DNS, yalnızca Firefox container identity kullanmakla otomatik çözülmez. Network stack yönlendirme ve DNS sızıntısı ispatlanmalıdır.
4. Prism, kendi lisansına ek olarak Rust/Tauri/native host/extension entegrasyonunun Gecko ESR ile uyumunu kanıtlamalıdır.
5. Tam derleme ve paketleme, kaynak kodu çekme ve CI kaynakları gerektirir; GitHub API üzerinden yalnızca doküman güncelleyerek tamamlanmış sayılamaz.

## 7. İlk uygulama adımı

İlk gerçek build altyapısı eklendi: `scripts/gecko-checkout.sh` sabit ESR release tag'ini ayrı çalışma ağacına klonlar ve SHA'yı doğrular; `scripts/gecko-build.sh` kilitli SHA'yı kontrol ederek Mozilla build ve geçici profille runtime smoke testini yürütür. `gecko/mozconfig` ilk upstream browser build ayarlarını içerir. Bu betikler depoya eklendi; kullanıcının makinesinde henüz çalıştırılmadı. Bootstrap/build sonucu gelmeden gerçek Gecko build tamamlandı sayılamaz. Bu işlem mevcut browser/ prototipini silmez veya değiştirmez. Gecko build başarıyla doğrulanana kadar eski prototip açıkça tarihsel/legacy olarak etiketlenir.

## 8. Tamamlanma ölçütü

Bu geçiş tamamlandı sayılabilmesi için:
- [ ] Temiz Arch tabanlı ortamda sabit ESR commit'i derlenebilmeli.
- [ ] Kuytu adı/uygulama kimliği ve profil dizini Firefox'tan ayrı olmalı.
- [ ] Firefox/LibreWolf kurulu olmadan Kuytu açılmalı.
- [ ] Temel gezinme, sekme, indirme ve izin akışları çalışmalı.
- [ ] Güvenlik ve profil izolasyonu testleri geçmeli.
- [ ] Paketleme, güncelleme imzası ve geri alma test edilmeli.
- [ ] CI build manifest ve test sonuçlarını saklamalı.

---