# Kuytu — Bağımsız Tarayıcı Geliştirme Durumu

## Mimari geçiş

- [x] Önceki WebExtension prototipinin bağımsız tarayıcı olmadığı açıkça belgelendi.
- [x] QtWebEngine tabanlı bağımsız masaüstü tarayıcı kabuğu eklendi.
- [x] Kuytu'ya özel kalıcı profil ve cache yolu tanımlandı.
- [x] Türkçe ana README, İngilizce README ve mimari geçiş belgesi güncellendi.
- [x] CI'ya yeni tarayıcı kodu için Python derleme ve launcher sözdizimi kontrolleri eklendi.
- [x] Bağımsız tarayıcı kabuğu için statik sözleşme testleri eklendi.
- [x] Eski uzantı kurulum betikleri yanlışlıkla tarayıcı kurmasın diye güvenli uyarıyla durduruldu.
- [x] Ana CI akışından Mozilla web-ext lint ve XPI yayın artefaktı kaldırıldı; CI artık bağımsız tarayıcı paketini ve Python kabuğunu doğruluyor.
- [ ] PySide6/QtWebEngine bağımlılıklarını temiz ortamda kurup uygulamayı gerçekten açma.
- [ ] Gerçek sayfa yükleme, sekme, geri/ileri, kalıcı çerez ve yeniden başlatma testleri.
- [ ] Güvenli indirme onayı ve dosya adı/path traversal koruması.
- [ ] İzin yöneticisi, gizli pencere ve ayrı geçici profil.
- [ ] Yer imleri, geçmiş ve arama motoru seçimi.
- [ ] WebEngine sürüm sabitleme, güvenlik güncelleme ve sandbox doğrulaması.
- [ ] CachyOS/Arch paketleme, desktop entry, ikon, kurulum ve kaldırma.

## Eski prototipten taşınacaklar

- [ ] extension/ içindeki WebExtension kodunu legacy/extension-prototype/ olarak ayır.
- [ ] Firefox'a özel XPI, web-ext, Native Messaging ve install-release akışını legacy olarak izole et.
- [ ] daemon/scope.py kapsam doğrulamasını tarayıcıdan bağımsız modül ve testlere ayır.
- [ ] mitmproxy daemon entegrasyonunu yeni tarayıcıya yerel IPC üzerinden bağla; izin ve tehdit modelini yeniden denetle.
- [ ] Fare hareketleri, SponsorBlock, enerji tasarrufu, web arşivleri ve split view özelliklerini native browser modülleri olarak yeniden yaz.

## Eski CI durumu

- [ ] Son bilinen GitHub Actions çalışmaları başarısız. GitHub job özetinde step/log verisi dönmediği için başarısızlığın kök nedeni henüz belirlenemedi; yeniden üretip logları incele.
- [ ] Legacy WebExtension testlerini ayrı workflow/manuel bakım grubuna ayır; kalan JS/Python testlerinin bağımsız tarayıcı yayın kapısına etkisini netleştir.

## Yayın engelleri

- [ ] Web uyumluluğu, GPU/VA-API, DRM/Widevine ve codec testi.
- [ ] Tor, DNS/WebRTC/IPv6 sızıntı ve kill-switch testleri.
- [ ] Güvenlik incelemesi, bellek/başlangıç ölçümü ve çökme testleri.
- [ ] Gerçek CachyOS masaüstü üzerinde uçtan uca doğrulama.

**Durum:** Bağımsız tarayıcı kabuğu başlangıcı repoya eklendi; çalışır masaüstü doğrulaması henüz yapılmadı. Günlük kullanım veya yayın sürümü değildir.
