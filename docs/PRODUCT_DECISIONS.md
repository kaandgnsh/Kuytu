# Kuytu — Ürün Kararları ve Gereksinimler

**Durum:** Kullanıcı tarafından seçilmiş ürün kararları; uygulama tamamlandı anlamına gelmez.  
**Son güncelleme:** 2026-12-23  
**Kapsam:** Bu belge, 2026-12-23 tarihli ürün kararları görüşmesindeki seçimleri ve bunların teknik analizini tek yerde toplar. Yeni kararlar kullanıcı onayı olmadan buraya eklenmemelidir.

## 1. Kararların statüsü ve çalışma kuralı

- **Seçildi:** Kullanıcının açıkça kabul ettiği gereksinim.
- **Varsayılan:** İlk kurulumda uygulanacak tercih.
- **Opsiyonel:** Kullanıcı ayarlardan açıp kapatabilir veya değiştirebilir.
- **Teknik doğrulama gerekli:** Uygulama/Gecko API'si, güvenlik, lisans veya dağıtım bakımından prototip ve test gerektirir.
- Bu belge bir ürün gereksinimleri kaydıdır; işaretli bir özellik kodlanmış, test edilmiş veya sürüme alınmış sayılmaz.
- Kullanıcı onayı olmadan yeni özellik, mimari tercih, davranış veya kapsam eklenmez. Teknik engel çıkarsa önce seçenekler ve artı/eksi yönleri açıklanır, karar kullanıcıdan alınır.

## 2. Ürün ve motor mimarisi

### 2.1 Onaylanmış yön

- Kuytu bağımsız bir masaüstü tarayıcısı olacak; Firefox eklentisi olmayacak.
- **Motor: Gecko.**
- **Temel: Mozilla Firefox kaynak kodunun fork'u.**
- **Sürüm tabanı: Firefox ESR.**
- Kuytu kendi markasına, arayüzüne, ayarlarına, profillerine, paketlerine ve sürüm takvimine sahip olacak.
- Zen ve LibreWolf gibi Firefox kaynak kodunu temel alan bağımsız tarayıcı yaklaşımı izlenecek. Bunların kodu veya tasarımı otomatik olarak kopyalanmış sayılmaz; yalnızca kullanıcı tarafından ayrıca onaylanan somut uyarlamalar yapılır.
- QtWebEngine/Chromium tabanlı mevcut kabuk, onaylanmış hedef mimari değildir. Mevcut kodun Gecko fork'una taşınması/yeniden kurulması için teknik envanter ve geçiş planı hazırlanmalıdır.

### 2.2 ESR ve bağımsız sürüm takvimi

- Firefox ESR, güvenlik ve uyumluluk tabanı olacak.
- Kuytu sürüm numarası ve yayın takvimi bağımsız olacak.
- ESR güncellemeleri otomatik olarak kontrolsüz biçimde alınmayacak; Kuytu ekibi uyarlama, test ve yayın kararı verecek.
- ESR güvenlik yamalarının geciktirilmesi güvenlik riski yaratır. Bağımsız takvim, kritik güvenlik yamalarını süresiz erteleme anlamına gelmez.

## 3. Güncelleme sistemi

### 3.1 Kullanıcı seçenekleri

- **Varsayılan:** Otomatik indir ve yükle.
- Kullanıcı güncelleme davranışını şu modlar arasında değiştirebilir:
  1. Yalnızca bildirim.
  2. Otomatik indir, kurulumdan önce onay iste.
  3. Otomatik indir ve yükle.
  4. Güncellemeleri tamamen kapat.
- Otomatik güncelleme kapalıyken de yeni sürüm bildirimi ayrıca açılabilir veya kapatılabilir.
- Bildirimler güncelleme indirme/kurulum tercihinden bağımsız olarak kapatılabilir.
- Kritik güvenlik açığı veya kritik güvenlik güncellemesi için ayrıca uyarı gösterilir. Kurulumun kullanıcı tercihine aykırı biçimde sessizce zorlanması bu kararla onaylanmış değildir.

### 3.2 Teknik analiz ve kabul koşulları

- Güncelleme kanalı, imza doğrulaması, atomik kurulum, başarısız güncellemede geri alma ve sürüm uyumluluğu tasarlanmalıdır.
- İndirilen güncelleme imzası doğrulanmadan çalıştırılmamalıdır.
- Tamamen kapalı modda arka planda indirme yapılmamalıdır; bildirim açık ise yalnızca sürüm kontrolü için gereken metadata sorgusu yapılacağı açıkça belirtilmelidir.
- Kritik güvenlik uyarısının seviyesi ve tekrarlanma sıklığı ayarlanabilir olmalıdır; kullanıcı onayı olmadan yeni bir zorunlu güncelleme politikası eklenmemelidir.

## 4. İşletim sistemi ve dağıtım

### 4.1 Platform aşamaları

| Aşama | Hedef |
|---|---|
| İlk hedef | Linux |
| İlk Linux dağıtım kapsamı | Arch tabanlı dağıtımlar |
| Sonraki Linux aşaması | Mümkün olduğunca tüm yaygın Linux dağıtımları |
| Daha sonraki platformlar | Windows ve macOS |

Windows ve macOS ilk sürüm kapsamına dahil değildir; ileri aşama planına eklenmiştir.

### 4.2 Paket biçimleri

İlk Arch/Linux aşamasında aşağıdakilerin tümü hedeflenir:
- Arch paketi: `.pkg.tar.zst`
- AUR
- AppImage
- Flatpak

**Teknik analiz:** Flatpak'ın sandbox izinleri, yerel indirme yöneticisi/harici yardımcı süreçler, portal entegrasyonu ve Gecko runtime paketlemesi ayrıca doğrulanmalıdır. AUR paketinin kaynak derlemesi mi ikili paket mi olacağı ve AppImage'ın güncelleme davranışı ayrıca belirlenmelidir; bu belge bunlar için karar uydurmaz.

## 5. Arayüz, tema ve yeni sekme

### 5.1 Arayüz düzeni

- **Varsayılan:** Kuytu'ya özgü özgün arayüz.
- **Opsiyonel:** Zen benzeri dikey sekme arayüzü.
- Kullanıcı iki arayüz düzeni arasında ayarlardan geçiş yapabilir.
- Zen'in marka varlıkları veya kodu bu kararla otomatik olarak alınmış değildir.

### 5.2 Tema

- **Varsayılan:** İşletim sistemi temasını takip et.
- Kullanıcı isterse açık veya koyu temayı elle seçebilir.

### 5.3 Yeni sekme sayfası

- Yeni sekme sayfası tamamen özelleştirilebilir olacak.
- **Varsayılan düzen:** Arama çubuğu + hızlı erişim.
- Kullanıcı yeni sekme bileşenlerini, içeriklerini ve düzenini değiştirebilir.

## 6. Arama

- **Varsayılan arama motoru: Google.**
- Google, DuckDuckGo, Brave Search ve Startpage seçenekleri bulunacak.
- Kullanıcı başka arama motorlarını da ekleyebilecek.
- DuckDuckGo için AI özellikleri kapalı klasik/AI'sız arama seçeneği bulunacak.
- İsteğe bağlı ayar açılırsa arama yapmadan önce arama çubuğunun altında arama motoru seçici gösterilecek.
- Bu ayar kapalıysa arama, kullanıcının varsayılan/önceden ayarladığı motorla yapılacak.

**Teknik analiz:** Arama motorları şablon/URL tanımlarıyla eklenebilmeli; sorgu URL'lerinde güvenli kodlama uygulanmalı. DuckDuckGo AI'sız seçeneğinin güncel resmi arama uç noktası ve parametreleri uygulama öncesi doğrulanmalıdır; tahmini parametre kullanılmamalıdır.

## 7. Yer imleri

- Klasik klasörlü yer imleri ve görsel kutucuk/kart görünümü birlikte bulunacak.
- Kullanıcı görünüm biçimini seçebilecek.
- Yer imi araç çubuğu, görsel kutucuklar ve ilgili bileşenler ayrı ayrı açılıp kapatılabilecek.
- Kullanıcı istemediği öğeleri tamamen gizleyebilecek.

## 8. Sekmeler, gruplar ve çalışma alanları

- **Varsayılan:** Klasik yatay sekmeler.
- Dikey sekmeler opsiyonel.
- Sekme grupları ve çalışma alanları desteklenecek.
- Sekme grupları kullanıcı tarafından yönetilebilmeli.

### 8.1 Bağlantıyı sekme grubunda aç

Bir web bağlantısına sağ tıklandığında **“Sekme grubunda aç”** komutu sunulacak:
- Kullanıcı mevcut bir grubu seçip bağlantıyı o gruba ekleyebilir.
- Uygun bir grup yoksa yeni grup oluşturulabilir.
- Yeni açılan bağlantı sekmesi gruba eklenir.
- Kullanıcının tarif ettiği davranış gereği, bağlantının bulunduğu kaynak sayfa da yeni oluşturulan gruba dahil edilir.
- Kaynak sayfa zaten başka bir gruptaysa davranışın (taşıma mı, grup değiştirme mi) netleştirilmesi uygulama öncesinde kullanıcıya sorulmalıdır; sessiz varsayım yapılmamalıdır.

## 9. Konteynerler ve gizli gezinme

### 9.1 Kullanıcı konteynerleri

- Kullanıcı istediği sayıda konteyner oluşturabilmeli.
- Konteynerlerde sekmeler açılabilmeli ve aynı konteynerin sekmeleri kendi bağlamını paylaşabilmeli.
- Her konteynerin aşağıdaki verileri diğer konteynerlerden ayrı olmalı:
  - Çerezler ve oturumlar
  - Önbellek
  - Site verileri / depolama
- Konteyner başına ayrıca yapılandırılabilmeli:
  - İndirme klasörü
  - Proxy
  - DNS ayarları
- Kullanıcı tek kullanımlık/geçici konteyner oluşturabilmeli; kapatıldığında veya tanımlanan tek seferlik oturum sona erdiğinde verileri temizlenmeli.

### 9.2 Gizli gezinme

- Klasik gizli pencere davranışı bulunacak.
- Her gizli pencere birbirinden ayrı izole oturuma sahip olacak.
- Gizli gezinme, tek kullanımlık konteynerlerle birlikte çalışacak.
- Gizli oturum verileri pencere/oturum kapatıldığında temizlenecek.

### 9.3 Teknik analiz ve riskler

- Gecko'nun contextual identity/container altyapısı araştırılmalı; normal profiller arasında cookie jar ve site storage izolasyonu test edilmelidir.
- Proxy ve DNS'i konteyner bazında ayırmak yalnızca görsel bir ayar değildir: istek yönlendirmesi, DNS çözümleme, WebSocket/WebRTC, service worker, indirme ve yönlendirme yolları dahil sızıntı testleri gerektirir.
- Gecko API'lerinin DNS'i her konteyner için ayrı yönlendirmeyi desteklediği varsayılmamalıdır. Desteklenmiyorsa teknik seçenekler ve kısıtlar kullanıcıya sunulmalıdır.
- Tek kullanımlık konteynerin temizlenmesi; açık sekme, arka plan worker, indirme ve crash sonrası kalıntılar dahil test edilmelidir.

## 10. Reklam, izleyici ve parmak izi koruması

### 10.1 Reklam ve takip engelleme

- Reklamları tamamen engellemek ürün hedefidir.
- İzleyici/takip engelleme ve gelişmiş filtre listeleri bulunacak.
- SponsorBlock entegrasyonu olacak.
- Kullanıcı filtre listelerini ve istisnaları yönetebilecek.
- Site bazında izin/istisna tanımlanabilecek.

Üç mod:
1. **Ultra Sıkı:** LibreWolf'un sıkı gizlilik yaklaşımından da agresif olacak şekilde istenmiştir.
2. **Normal:** Güçlü engelleme, daha dengeli site uyumluluğu.
3. **Özel:** Kullanıcı filtreleri, listeleri, istisnaları ve kuralları kendisi belirler.

Modlar ve ilgili alt özellikler kullanıcı tarafından ayrı ayrı yönetilebilir.

**Teknik analiz:** “Tüm reklamları tamamen engelleme” bir ürün hedefidir; bir tarayıcı filtresi her birinci taraf reklamı, sponsorlu içeriği veya site içine gömülü reklamı her koşulda saptayamaz. Arayüzde mutlak engelleme garantisi verilmemeli; test listeleri, filtre güncelleme güvenliği, yanlış pozitifler ve site uyumluluğu raporlanmalıdır.

### 10.2 Parmak izi koruması

- Üçüncü taraf parmak izi yüzeylerine karşı koruma bulunacak.
- **Varsayılan mod: Standart.**
- Sıkı koruma modu bulunacak.
- Özel modda kullanıcı koruma ayarlarını tek tek yapılandırabilecek.
- Canvas, WebGL, WebRTC ve diğer parmak izi yüzeyleri için kontroller araştırılıp uygulanacak.
- Modların varsayılan değerleri, modun amacına göre önceden ayarlanacak; kullanıcı değiştirebilecek.

### 10.3 Çerez izinleri / otomatik ret

- Çerez onay pencerelerini otomatik yönetme/otomatik reddetme özelliği olacak.
- Gerekli ve isteğe bağlı çerezleri ayırt etmeye çalışacak.
- Site bazlı istisnalar sunulacak.

**Teknik analiz:** Consent Management Platform (CMP) tespiti, bölgesel hukuki gereklilikler, “reddet” seçeneğinin bulunmaması ve yanlış tıklama riskleri test edilmelidir. Otomatik ret, sitenin tüm çerezlerini gelişigüzel silmekle aynı şey değildir.

## 11. HTTPS, sertifika ve TLS güvenliği

- HTTPS-Only Mode bulunacak.
- Sertifika ve TLS güvenlik kontrolleri bulunacak.
- Güvensiz bağlantı uyarıları ve gelişmiş kontroller sunulacak.
- Kullanıcı bu özellikleri ayarlardan ayrı ayrı açıp kapatabilecek.
- Koruma modlarına göre varsayılanlar:
  - **Standart:** Güçlü temel HTTPS ve sertifika koruması.
  - **Sıkı:** Daha katı HTTPS politikaları ve gelişmiş kontroller.
  - **Özel:** Kullanıcının belirlediği ayarlar.

**Teknik analiz:** Sertifika doğrulamasını atlamak, HTTPS-Only davranışından farklı ve yüksek riskli bir tercihtir. Sertifika doğrulamasını kapatma seçeneği gündeme gelirse açık risk uyarısı, tek site/tek oturum kapsamı ve güvenli varsayılan ayrıca tasarlanmalıdır; sessizce devre dışı bırakılamaz.

## 12. Site izin yönetimi

Kamera, mikrofon, konum, bildirim, pano ve diğer site izinleri için:
- Site bazında kalıcı izinler.
- Geçici izinler.
- Tek seferlik izinler.
- Konteyner bazlı izin politikaları.
- İzinleri merkezi ekrandan görüntüleme, değiştirme ve iptal etme.

## 13. İndirme yöneticisi — Prism tabanlı

- Prism Download Manager: https://github.com/FortoGraphy/prism-download-manager
- Kullanıcı tercihi, Prism'i temel alıp Kuytu'ya entegre etmek; arayüz ve işlevler mümkün olduğunca orijinaline birebir yakın kalacak, yalnızca Kuytu entegrasyonu için gereken küçük değişiklikler yapılacak.
- Orijinal proje ve tüm bağımlılıkların lisans/telif bildirimleri korunacak.
- **Varsayılan:** İndirme bağlantıları doğrudan Prism tabanlı Kuytu İndirme Yöneticisi'ne aktarılacak.
- Kullanıcı bu davranışı ayarlardan değiştirebilecek; örneğin indirme öncesi dosya adı, konum ve kategori seçimi.
- Kategoriye göre klasörleme, güvenlik taraması, otomatik dosya kuralları ve konteyner bazlı indirme yönetimi hedefleniyor.
- Video üzerine fareyle gelindiğinde videonun sağ üst tarafında küçük bir indirme kontrolü gösterilecek.
- Video üstü indirme kontrolü opsiyonel ve tamamen kapatılabilir olacak.
- Tıklanınca desteklenen video kaynağı Prism tabanlı indirme yöneticisine aktarılacak.
- Desteklenmeyen, DRM ile korunan veya erişim izni olmayan kaynaklarda sahte/çalışmayacak indirme düğmesi gösterilmemeli.

**Teknik analiz / doğrulama kapıları:**
- Prism'in güncel lisansı, bağımlılık lisansları, mimarisi ve fork şartları yeniden doğrulanmalı.
- Prism'in mevcut Firefox uzantısı/native host entegrasyonunun Kuytu fork'unda nasıl yeniden kullanılacağı incelenmeli; Firefox ESR ile native messaging ve indirme API entegrasyonu test edilmeli.
- Oturum çerezleri, referrer, kimlik doğrulama, yönlendirme ve konteyner kimliği güvenli biçimde aktarılmalı.
- Video algılama, HTML5 video, HLS/DASH, blob URL ve DRM senaryolarında gerçek destek matrisi hazırlanmalı.
- Bu kontroller yapılmadan “Prism entegre edildi” veya tüm videolar indirilebilir denmemeli.

## 14. Ekran görüntüsü ve sayfa yakalama

Aşağıdakilerin tümü bulunacak:
- Görünen alanın ekran görüntüsü.
- Tam sayfa ekran görüntüsü.
- Kullanıcının bölge seçerek ekran görüntüsü alması.
- Sayfayı PDF olarak kaydetme.
- Web arşivi oluşturma.

## 15. Web arşivi formatları

Kullanıcı kayıt sırasında format seçebilecek:
- HTML (tek dosya olarak istenen kullanım; kaynakların nasıl paketleneceği ayrıca tasarlanmalı).
- MHTML.
- WARC.

**Teknik analiz:** Bu formatlar aynı şeyi ifade etmez. MHTML tekil sayfa ve kaynak paketlemesine, WARC ise daha geniş web yakalama/koruma iş akışlarına yöneliktir. Dinamik içerik, giriş gerektiren sayfalar, cross-origin kaynaklar ve Service Worker yakalama sınırları belgelenmelidir.

## 16. Çeviri

Kullanıcı tüm aşağıdaki yöntemleri seçilebilir istiyor:
- Mozilla/Firefox çeviri altyapısı.
- Harici çeviri servisleri (Google Translate, DeepL vb.).
- Çevrimdışı yerel çeviri modeli.

**Teknik analiz:**
- Mozilla çeviri paketlerinin lisansı, indirme/dağıtım koşulları ve ESR sürümüyle uyumluluğu kontrol edilmeli.
- Harici servislerde API anahtarı, ücret, veri paylaşımı ve gizlilik etkisi açıkça gösterilmeli; kullanıcı açıkça seçmeden sayfa içeriği üçüncü tarafa gönderilmemeli.
- Yerel çeviri modelinin boyutu, dil kapsamı, donanım gereksinimi ve tamamen çevrimdışı çalışma durumu belirtilmeli.
- Kullanıcı varsayılan çeviri yöntemini seçebilmeli; yerel çeviri seçildiğinde ağ bağlantısı olmadan çalıştığı doğrulanmalı.

## 17. Öncelik ve uygulama sırası için teknik öneri

Bu bölüm uygulama sırası önerisidir; yeni ürün özelliği kararı değildir. Kullanıcı onayı olmadan özellik kapsamını genişletmez.

1. Firefox ESR fork altyapısı, tekrarlanabilir Linux derlemesi, marka/uygulama kimliği ve güncelleme zinciri.
2. Arch geliştirme/kurulum/paketleme ve temel tarayıcı kullanılabilirliği.
3. Profiller, konteyner izolasyonu, gizli gezinme, izinler ve güvenlik sınırları.
4. Sekmeler, gruplar, çalışma alanları ve yeni sekme/arama/yer imi deneyimi.
5. Reklam/izleyici/parmak izi/HTTPS korumaları.
6. Prism indirme yöneticisi entegrasyonu.
7. Ekran görüntüsü, PDF ve web arşivleri.
8. Çeviri sağlayıcıları ve çevrimdışı yerel çeviri.
9. Linux dağıtım kapsamını genişletme; daha sonra Windows ve macOS portları.

Her aşama test, güvenlik incelemesi ve kullanıcı onayıyla tamamlanmalıdır.

## 18. Mevcut depo durumu ve mimari uyumsuzluk

2026-12-23 tarihinde incelenen depo:
- `browser/main.py` ve mevcut README, çalışan kabuğu **PySide6 + QtWebEngine (Chromium)** olarak tanımlıyor.
- `docs/standalone-browser-architecture.md` de QtWebEngine/Chromium mimarisini tarif ediyor.
- Bu mevcut uygulama, bu belgede onaylanan **Firefox ESR + Gecko kaynak kodu fork'u** kararıyla çelişiyor.
- Bu gereksinim belgesinin eklenmesi mevcut kodu Gecko'ya dönüştürmez.
- İlk envanter ve geçiş planı [docs/GECKO_MIGRATION_PLAN.md](GECKO_MIGRATION_PLAN.md) içinde oluşturuldu. Mozilla'nın `esr153` dalı ve aday commit'i `gecko/UPSTREAM.candidate` dosyasında kaydedildi; bu henüz kalıcı sürüm kilidi değildir. Sonraki mühendislik adımı 153.9.0 release tag'iyle karşılaştırma, ayrı çalışma ağacında bootstrap ve temiz build smoke testidir.
- Bu geçiş kararı uygulanıp test edilene kadar mevcut QtWebEngine uygulaması hedef mimariye uygun veya tamamlanmış Kuytu sürümü olarak tanıtılmamalıdır.

## 19. Açık kalan sorular

Güncel upstream araştırması (23.12.2026): Mozilla'nın son ESR sürüm notlarında Firefox ESR 153.9.0 (08.12.2026) yer alıyor. Mozilla'nın resmi GitHub aynasında esr153 dalı ve 7449844e030b0ccc15f06f4e708043eb1eceb073 dal başı commit'i doğrulandı; [gecko/UPSTREAM.candidate](../gecko/UPSTREAM.candidate) içinde aday olarak kaydedildi. Bu, kalıcı base pin değildir; 153.9.0 release tag ilişkisi kaynak checkout'unda doğrulanmalı ve kesin kilit öncesi ayrıca onaylanmalıdır. Mozilla Linux build dokümanı 30 GB boş disk alanını asgari, 8 GB+ RAM'i önerilen seviye olarak belirtiyor. Tam derleme için daha fazla alan ve kontrollü paralellik gerekebilir. Kaynak: [ESR 153.9.0](https://www.firefox.com/en-US/firefox/153.9.0/releasenotes/), [Linux build guide](https://source.firefox.dev/docs/setup/linux_build.html).


Aşağıdakiler bu görüşmede karara bağlanmadı; varsayım yapılmamalı:
- Tam olarak hangi Firefox ESR ana sürümü ve ilk temel commit kullanılacak? 23.12.2026 itibarıyla ESR 153.9.0 güncel adaydır; bu henüz kullanıcı tarafından kalıcı taban olarak onaylanmadı.
- Kuytu'nun kendi sürüm numarası/kanal adları ve yayın sıklığı.
- Güncelleme imzalama anahtarı, dağıtım sunucusu ve geri alma tasarımı.
- Arama motoru listesinde kullanıcı tarafından eklenen motorların yönetim/ithalat biçimi.
- Sekme grubu oluşturulurken kaynak sekmenin başka bir grupta olması halinde taşıma davranışı.
- Konteyner başına DNS/proxy için Gecko'da kullanılacak doğrulanmış teknik mimari.
- Ultra Sıkı modun kesin filtre listeleri ve hangi uyumluluk istisnalarını varsayılan uygulayacağı.
- Prism'in fork/entegrasyon yöntemi ve gerçek video indirme kapsamı.
- Yerel çeviri modeli ve desteklenecek diller.
- AUR, AppImage ve Flatpak için yayın/otomatik güncelleme ayrıntıları.

---
Bu belge ürün kararlarının kaydıdır. Kod, test veya sürüm durumu yalnızca gerçekten uygulandığında ve doğrulandığında güncellenmelidir.
