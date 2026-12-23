# Kuytu bağımsız tarayıcıya geçiş planı

## Karar

Kuytu, LibreWolf/Firefox eklentisi olarak dağıtılmayacak. Hedef; kendi masaüstü penceresi, sekme sistemi, adres çubuğu, ayarları, indirme yöneticisi ve kalıcı kullanıcı profili olan bağımsız bir Linux tarayıcı uygulamasıdır.

İlk masaüstü uygulaması için Qt 6 WebEngine (Chromium tabanlı) seçildi. Bu seçim Kuytu'yu ayrı bir uygulama ve ayrı süreç yapar; kullanıcının LibreWolf kurulumuna veya profiline bağlamaz. QtWebEngine'in Chromium motoru uygulamayla birlikte gelir. Bu, Chromium motorunu sıfırdan yazmak anlamına gelmez.

## Neden QtWebEngine?

- Linux/KDE üzerinde yerel masaüstü uygulaması ve paketleme yolu sunar.
- Sekme başına ayrı WebEngine görünümü ve isimlendirilmiş kalıcı profil oluşturulabilir.
- Geçmiş, çerezler, cache, indirmeler, izinler ve sayfa ayarları uygulama tarafından yönetilebilir.
- Python/PySide6, mevcut Python daemon ve test altyapısıyla bütünleşebilir.

## Bilinen bedeller ve açık riskler

- QtWebEngine, Firefox/Gecko değildir. Firefox eklentileri ve WebExtensions API'si çalışmaz.
- Mevcut extension/ kodu tarayıcıya doğrudan yüklenemez. Fare hareketleri, SponsorBlock, yönlendirme, workspace ve ayarlar tarayıcı içi yerel modüller olarak yeniden yazılmalıdır.
- QtWebEngine/Chromium sürümünü Qt sürümü belirler; güvenlik güncellemeleri Qt paket güncellemelerine bağlıdır. Sürüm sabitleme ve güncelleme politikası şarttır.
- Widevine/DRM, H.264/AAC codec desteği, donanım hızlandırma/VA-API, WebRTC, sandbox ve Linux dağıtım farkları ayrıca doğrulanmalıdır. Bunlar çalışıyor varsayılmayacaktır.
- QtWebEngine'in yerleşik eklenti desteği Firefox WebExtensions ile eşdeğer değildir. İlk sürümde eklenti mağazası vaadi verilmez.
- daemon/ altındaki Pentest proxy/kapsam kodu bağımsız tarayıcıya taşınırken güven sınırları yeniden gözden geçirilmelidir. Tarayıcıda Pentest modu varsayılan kapalı ve açık kullanıcı onaylı olmalıdır.

## Mevcut kodun sınıflandırılması

### Taşınabilir / yeniden kullanılabilir adaylar
- daemon/scope.py: kapsam doğrulama mantığı; tarayıcıdan bağımsız bir Python modülü olarak testleriyle korunabilir.
- daemon/proxy_addon.py ve daemon/kuytu_daemon.py: mitmproxy tabanlı yakalama ve analiz altyapısı; yeni tarayıcıya Native Messaging ile değil, yerel IPC/alt süreç sözleşmesiyle bağlanmalı. Güvenlik incelemesi ve entegrasyon testleri gerekir.
- scripts/kuytu_profiles.py: mevcut profil mantığı fikir verebilir; Firefox'a özgü prefs/paths ve desktop entegrasyonu ayrıştırılmalı.
- Güvenlik testleri ve kapsam testleri: API'leri tarayıcıdan bağımsız olanlar korunabilir.

### Yeniden yazılacak
- extension/manifest.json, background, content scripts, popup, sidebar, options ve XPI üretimi.
- web-ext tabanlı run/sign/release akışı.
- Firefox Native Messaging manifestleri ve Firefox/LibreWolf'a özel kurulum/kaldırma.
- iframe ile split view: gerçek yerel WebEngine görünüm bölmeleri olarak uygulanmalı.

## Aşamalar

1. Mimari ayrıştırma: eski eklenti prototipini legacy/extension-prototype/ altında arşivle; yeni tarayıcıyı browser/ altında bağımsız paket yap.
2. Çalışan tarayıcı kabuğu: kendi penceresi, sekmeler, adres/arama çubuğu, geri/ileri/yenile, yeni sekme, kalıcı profil, indirme akışı.
3. Kalite ve güvenlik tabanı: güvenli varsayılan WebEngine ayarları, izin isteme/hatırlama, indirme onayı, URL şeması doğrulaması, profil yalıtımı, CSP ve testler.
4. Kuytu özellikleri: yönlendirme/Tor, enerji tasarrufu, fare hareketleri, SponsorBlock, arşivler, split view ve Pentest modülü ayrı ayrı yerel tarayıcı özellikleri olarak taşınır.
5. Dağıtım: CachyOS/Arch için paket, masaüstü girdisi, uygulama ikonu, temiz kurulum/kaldırma, sürüm/güvenlik güncelleme politikası.
6. Doğrulama: gerçek masaüstünde web uyumluluğu, DRM/codec, GPU/VA-API, bellek, çökme, profil kalıcılığı, ağ sızıntısı ve güvenlik testleri.

## Tamamlanma ölçütü

Kuytu; LibreWolf/Firefox kurulu olmadan açılmalı, kendi penceresinde web sayfalarını göstermeli, kendi profilinde çerez/geçmiş/yer imlerini tutmalı ve kapatılıp açıldığında oturum verisini korumalıdır. Bu ölçütler doğrulanmadan bağımsız tarayıcı sürümü tamamlanmış sayılmaz.
