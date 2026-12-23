# Kuytu — Bağımsız Tarayıcı Yol Haritası

## Tarayıcı çekirdeği

- [x] Uzantı yerine bağımsız QtWebEngine masaüstü uygulaması oluşturuldu.
- [x] Sekme yönetimi, geri/ileri/yenile/durdur ve adres/arama çubuğu.
- [x] Yeni pencere bağlantılarını sekmeye açma ve kapatılan sekmeyi geri alma.
- [x] DuckDuckGo / Brave Search / Google arama motoru seçimi.
- [x] Kuytu'ya özel kalıcı profil, çerez deposu ve HTTP önbelleği.
- [x] Oturum sekmelerini kapatıp açınca geri yükleme.
- [x] SQLite geçmiş, yer imleri menüsü ve yer imleri çubuğu.
- [x] İndirme onayı, dosya adı temizleme, symlink/çakışma koruması, ilerleme listesi, duraklat/devam/iptal ve dosyayı açma.
- [x] Gizli pencere için ayrı geçici WebEngine profili; pencere kapanınca profilin yok edilmesi.
- [x] HTTPS/localhost site izin istemleri; diğer origin'lerde izin reddi.
- [x] DNT/GPC sinyalleri, mixed content engeli, WebRTC public-interface kısıtı, DNS prefetch kapalı.
- [x] Dahili PDF görüntüleme ve PDF yazdırma.
- [x] Sayfada bulma, zoom, sekme sağ-tık menüsü, temel klavye kısayolları ve URL ile uygulama açma.
- [x] CachyOS/Arch kullanıcı kurulumu, masaüstü girdisi, ikon ve kaldırma betiği.
- [x] Profil verisi ve kaldırma dizinleri eşleştirildi.

## Doğrulama

- [x] SQLite geçmiş/yer imi/izin/indirme veri katmanı için testler eklendi.
- [x] Gerçek QtWebEngine penceresi, normal profil ve gizli profil için runtime testleri eklendi.
- [x] CI, PySide6/QtWebEngine kurup Xvfb altında test ve paket build çalıştıracak şekilde değiştirildi.
- [ ] CI çalışmasının yeşil olduğu doğrulansın; job logları erişilebilir değilse hatayı başka yoldan yeniden üret.
- [ ] CachyOS üzerinde gerçek açılış, sekme, oturum, PDF, indirme ve gizli pencere uçtan uca testleri.
- [ ] GPU/VA-API, DRM/Widevine, codec, WebRTC/DNS/IPv6 ve sandbox doğrulaması.

## Henüz geliştirilmesi gereken tarayıcı özellikleri

- [ ] Yer imi başlığı düzenleme ve yer imi içe/dışa aktarma.
- [ ] Gelişmiş geçmiş filtreleri ve tarih bazlı gezinme.
- [ ] İndirme geçmişinden tamamlanan dosyayı silme ve indirme klasörü ayarı.
- [ ] Site izinleri yönetim ekranı ve izinleri sıfırlama.
- [ ] Güvenli parola saklama / parola yöneticisi (sistem anahtarlığı entegrasyonu).
- [ ] Sekme grupları ve yerel split view.
- [ ] İçerik/izleyici engelleme listeleri ve kullanıcı filtreleri.
- [ ] SponsorBlock ve YouTube öneri engelleme.
- [ ] Fare hareketleri ve otomatik enerji tasarrufu.
- [ ] Web arşivi.
- [ ] Tor entegrasyonu, ağ yönlendirme UI ve doğrulanmış kill-switch.
- [ ] Güncelleme mekanizması ve sürüm dağıtımı.

## Güvenlik / ürün sınırları

- [x] Firefox WebExtensions uyumluluğu vaat edilmiyor; eski extension/ prototipinden özellikler yerel olarak taşınacak.
- [ ] Bağımsız güvenlik denetimi ve tehdit modelinin QtWebEngine sürümüne göre güncellenmesi.
- [ ] Otomatik güncelleme/QtWebEngine güvenlik yamaları için sürüm politikası.
- [ ] Gerçek kullanıcı profili üzerinde veri kurtarma, bozuk DB ve beklenmedik kapanma testleri.

**Durum:** Temel tarayıcı işlevleri kodlandı ve runtime testleri CI'a eklendi. CI ve gerçek CachyOS masaüstü doğrulaması yeşil olmadan "tam çalışan / günlük kullanım için hazır" denmeyecek.
