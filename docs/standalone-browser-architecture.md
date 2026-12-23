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

## Özellik gereksinimi: kullanılmayan sekmeleri otomatik dondurma

Kuytu, arka planda uzun süre kullanılmayan sekmelerin CPU ve bellek tüketimini azaltmak için otomatik sekme yaşam döngüsü yönetimine sahip olmalıdır. Bu özellik hem manuel kontrol hem de otomatik güç tasarrufu politikasıyla çalışmalıdır.

### Hedef davranış

- Etkin sekme daima Active kalır.
- Kullanıcı tarafından seçilen gecikme sonunda uygun arka plan sekmeleri Frozen durumuna alınır. Dondurma, JavaScript zamanlayıcıları ve çoğu DOM görevini askıya alarak arka plan CPU tüketimini azaltır.
- Daha uzun süre kullanılmayan sekmeler için isteğe bağlı Discarded aşaması sunulur. Bu aşama renderer sürecini kapatıp daha fazla bellek boşaltır; sekmeye dönüldüğünde sayfa yeniden yüklenir. Form durumu ve kaydedilmemiş sayfa içeriği kaybolabileceği için varsayılan politika önce dondurma olmalı; discard varsayılan olarak kapalı veya açık kullanıcı tercihi olmalıdır.
- Sekmeye tekrar geçildiğinde motor sekmeyi Active durumuna döndürür. Discard edilmiş sayfa yeniden yüklenir; kullanıcıya sekmenin yeniden yükleneceği açıkça belirtilmelidir.
- Sekme başına bağlam menüsünde Şimdi dondur, Dondurmayı kaldır ve (discard etkinse) Belleği boşalt / yeniden yükle eylemleri bulunur.
- Sekme başlığında veya simgesinde dondurulmuş/atılmış durum görsel olarak ayırt edilir.

### Güvenlik ve kullanılabilirlik korumaları

- Motorun recommendedState değeri güvenli sınır olarak kabul edilir; uygulama bu öneriden daha agresif bir duruma geçmemelidir.
- Ses çalan/son zamanlarda ses üretmiş, medya oynatan, ekran paylaşan, görüntülü görüşme yapan, PiP kullanan, dosya indiren, yükleme/form gönderimi yapan veya geliştirici araçlarıyla incelenen sekmeler dondurulmamalıdır. Motorun recommendedState sinyali ve ek uygulama kontrolleri birlikte kullanılmalıdır.
- Etkin sekme, yüklenmekte olan sekme, sabitlenmiş sekme (kullanıcı tercihiyle), split-view içinde görünür sekme ve kullanıcı tarafından her zaman etkin tut olarak işaretlenen sekmeler otomatik dondurmadan muaf tutulabilmelidir.
- Gizli pencere sekmeleri için aynı politika uygulanabilir; ancak gizli profilin geçici depolama ve kapanışta silinme garantileri değişmemelidir.
- Sekme dondurma; oturum/çerez temizliği, sekme kapatma veya geçmiş silme işlemi değildir.
- Dondurma başarısız olursa tarayıcı sekmeyi zorla kapatmamalı; durumu ve nedeni loglamalıdır.

### Kullanıcı ayarları

- Özellik için genel aç/kapat anahtarı.
- Dondurma gecikmesi: başlangıç değeri 5 dakika; kullanıcı tarafından değiştirilebilir.
- İsteğe bağlı bellek boşaltma (Discarded) ve bunun ayrı gecikmesi; başlangıçta kapalı.
- Sabitlenmiş sekmeleri koru ve ses/medya etkin sekmeleri koru seçenekleri.
- Sekme bazında Bu sekmeyi otomatik dondurma istisnası.
- Güç tasarrufu modu otomatik algılandığında dondurma gecikmesi kısaltılabilir; şarj/pil durumuna göre otomatik politika kullanıcı tarafından kapatılabilmelidir.

### QtWebEngine uygulama notları

- QWebEnginePage.LifecycleState içindeki Active, Frozen ve Discarded durumları kullanılmalıdır.
- Otomatik geçişlerde QWebEnginePage.recommendedState() dikkate alınmalıdır; bu değer etkin medya/diğer aktiviteyi hesaba katan motor önerisidir.
- Yalnızca görünmeyen ve yüklemesi tamamlanmış sayfalar aday olmalıdır. Görünür sayfa Active kalmak zorundadır.
- Dondurma ve discard gecikmeleri tek bir global timer ile körlemesine uygulanmamalı; sekme etkinlik zamanı, görünürlük, yükleme ve muafiyetler sekme bazında izlenmelidir.
- PySide6/QtWebEngine minimum sürümü, enum/property erişimi ve recommendedState API kullanılabilirliği gerçek hedef sürümde doğrulanmalıdır.
- Uygulama, QtWebEngine sürümünün desteklemediği lifecycle özelliğini sessizce taklit etmemeli; özelliği devre dışı gösterip tanılama üretmelidir.

### Kabul testleri

- Arka plan sekmesi belirlenen gecikme sonunda Frozen olur; etkin sekme Active kalır.
- Ses/video ve görüşme sekmeleri otomatik dondurulmaz.
- Dondurulmuş sekmeye dönüldüğünde tekrar Active olur ve etkileşim sürer.
- Discarded kapalıyken hiçbir sekme otomatik discard edilmez.
- Discarded elle/ayar ile açıldığında sekmeye dönmek sayfayı yeniden yükler ve sekme kaydını korur.
- Sekme değişimi sırasında kısa süreli arka plan kalma yanlışlıkla dondurma tetiklemez.
- Güç tasarrufu/pil politikası değişince gecikmeler beklenen şekilde güncellenir.
- Özellik kapatıldığında dondurulmuş sekmeler etkinleştirilir; discard edilmiş sekmeler kullanıcı sekmeye döndüğünde yüklenir.

## Tamamlanma ölçütü

Kuytu; LibreWolf/Firefox kurulu olmadan açılmalı, kendi penceresinde web sayfalarını göstermeli, kendi profilinde çerez/geçmiş/yer imlerini tutmalı ve kapatılıp açıldığında oturum verisini korumalıdır. Sekme yaşam döngüsü yönetimi de yukarıdaki kabul testlerini geçmeden tamamlanmış sayılmaz. Bu ölçütler doğrulanmadan bağımsız tarayıcı sürümü tamamlanmış sayılmaz.
