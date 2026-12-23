# Kuytu — Geçiş ve Uygulama Takip Listesi

> **Mimari yön değişikliği (2026-12-23):** Bu dosyadaki QtWebEngine/Chromium işleri eski prototipin tarihsel kayıtlarıdır. Güncel hedef Firefox ESR kaynak kodu fork'u + Gecko'dur. Güncel kararlar ve kapsam için [docs/PRODUCT_DECISIONS.md](docs/PRODUCT_DECISIONS.md) esas alınmalıdır. Gecko geçiş planı çıkarılmadan eski Qt görevleri yeni mimarinin işi olarak sürdürülmemelidir.

## Tarayıcı çekirdeği

- [x] Uzantı değil, bağımsız masaüstü tarayıcısı mimarisi.
- [x] Qt 6 WebEngine motoru; LibreWolf/Firefox kurulumuna veya profiline bağımlılık yok.
- [x] Sekmeler, sekme sıralama, geri/ileri/yenile/durdur, yeni pencere bağlantılarını sekmede açma.
- [x] Adres/arama çubuğu; tek kelimelik sorgular, alan adları, localhost ve port ayrıştırması.
- [x] DuckDuckGo / Brave Search / Google arama motoru seçimi.
- [x] Normal ve Pentest için birbirinden ayrı kalıcı profiller.
- [x] Sıkı ve gizli mod için off-the-record geçici profiller.
- [x] Son kullanılan modu hatırlama; normal/sıkı/pentest masaüstü başlatıcıları.
- [x] Moda göre oturum sekmelerini geri yükleme.
- [x] SQLite geçmiş, yer imi yönetimi (düzenle/sil), menü/çubuk ve JSON içe/dışa aktarma.
- [x] İndirme onayı, dosya adı temizleme, symlink/çakışma koruması, kalıcı indirme geçmişi, ilerleme listesi, duraklat/devam/iptal ve dosyayı açma.
- [x] HTTPS/localhost site izin istemleri, kayıtlı izinleri yönetme/sıfırlama; sıkı modda tüm izinleri reddetme.
- [x] DNT/GPC, mixed-content engeli, WebRTC public-interface kısıtı ve DNS prefetch kapalı.
- [x] PDF görüntüleme ve PDF yazdırma.
- [x] Yerel dosya açma, kullanıcı etkileşimli tam ekran, klavye kısayolları, sayfada bulma, zoom ve sekme sağ-tık menüsü.
- [x] Arka plan sekmelerini 5 dakika sonra dondurma; motor recommendedState önerisini aşmama.
- [x] Otomatik discard varsayılan kapalı; kullanıcı açarsa yalnızca motorun önerdiği sayfaları boşaltma.
- [x] CachyOS/Arch kurulum, dört desktop entry ve kaldırma betiği.

## Doğrulama

- [x] SQLite geçmiş/yer imi/izin/indirme veri katmanı testleri.
- [x] QtWebEngine runtime testleri ve loopback HTML render smoke testi eklendi.
- [x] Normal/Sıkı/Pentest profil ayrımı ve lifecycle API testleri eklendi.
- [x] CI PySide6/QtWebEngine kurup Xvfb altında test ve paket build çalıştıracak şekilde düzenlendi.
- [ ] CI job logları erişilebilir değil; runner/step durumunu doğrula ve yeşil çalışmayı elde et.
- [ ] CachyOS üzerinde gerçek açılış, sekme, oturum, PDF, indirme, gizli/sıkı profil ve dondurma uçtan uca testleri.
- [ ] GPU/VA-API, DRM/Widevine, codec, sandbox ve ağ sızıntı testleri.

## Özellikler — henüz tamamlanmadı

- [ ] Tor yönlendirme, kill-switch, stream isolation ve bridges.
- [ ] Pentest proxy/daemon entegrasyonu; capture, TLS, WARC/HAR.
- [ ] Scope guard arayüzü ve fail-closed testleri.
- [ ] Yerleşik reklam/izleyici engelleme ve URL tracking-param temizleme.
- [ ] Web arşivleri.
- [ ] SponsorBlock ve YouTube öneri engelleme.
- [ ] Fare/rocker/wheel hareketleri.
- [ ] Yerel split view, tab groups ve gelişmiş çalışma alanları.
- [ ] Site izinleri için origin bazlı detaylar ve tüm izinleri topluca sıfırlama.
- [ ] Yer imi düzenleme/içe/dışa aktarma ve gelişmiş geçmiş.
- [ ] Parola yöneticisi ve güvenli içe aktarma.
- [ ] Otomatik güncelleme ve QtWebEngine güvenlik sürüm politikası.
- [ ] Akhal-Teke atı özgün Kuytu logosu; mevcut SVG yalnızca geçici ikon.
- [ ] Gerçek CachyOS üzerinde bellek/başlangıç/uyumluluk ölçümü.

## Eski kod

- [x] QtWebEngine runtime dışındaki Firefox WebExtension, XPI, Native Messaging ve LibreWolf profil yardımcıları legacy olarak belgelendi.
- [ ] Eski Firefox uzantı kurucularını tamamen kaldır veya `legacy/` altında açıkça arşivle.
- [ ] daemon entegrasyonunu Qt uygulaması için belgelenmiş yerel süreç/IPC protokolüne geçir.

**Durum:** Temel tarayıcı kabuğu, üç mod profili ve sekme lifecycle yönetimi kodlandı. CI/gerçek CachyOS doğrulaması tamamlanmadan günlük kullanım için hazır veya tam güvenli olduğu iddia edilmeyecek.
