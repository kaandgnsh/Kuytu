# Kuytu — Geliştirme Yol Haritası

> Bu dosya kodun depoda bulunması ile gerçek tarayıcıda doğrulanmasını birbirinden ayırır. **[x] = depoda uygulanmış yapılandırma/kod**, **[ ] = henüz uygulanmamış veya doğrulanmamış iş**. Bir kutunun işaretli olması tek başına Gecko derlemesinin ya da çalışma zamanı testinin geçtiği anlamına gelmez.

## Geliştirme sırası

### 0. Gecko altyapısı ve tekrarlanabilir derleme

- [x] Firefox ESR 153.9.0 sürüm etiketi ve commit'i sabitlendi.
- [x] Kaynağı Kuytu deposundan ayrı bir dizine indiren checkout betiği eklendi.
- [x] Kaynak commit'ini derleme öncesi doğrulayan kontrol eklendi.
- [x] Arch/CachyOS için kaynak ve derleme alanı ön kontrolü eklendi.
- [x] Mozilla bootstrap ve Kuytu derlemesini sırayla başlatan kurulum akışı eklendi.
- [x] Kuytu marka overlay'ini upstream marka dosyalarını değiştirmeden hazırlayan betik eklendi.
- [x] Derleme manifesti üretimi eklendi.
- [x] Kurulum, doğrulama, paketleme, SHA256 ve kaldırma betikleri eklendi.
- [x] Derleme öncesi eksikleri salt okunur biçimde raporlayan `scripts/gecko-doctor.sh` eklendi.
- [x] Mozilla bootstrap gerçek CachyOS makinesinde tamamlandı.
- [x] Temiz ESR kaynağında `./mach build` başarılı.
- [x] Derlenmiş Kuytu `./mach run` / geçici profil açılış testi başarılı.
- [x] Gerçek binary ile kurulum, açılış ve kaldırma doğrulandı.
- [x] Kaynak etiketi bütünlüğü ve lisans bildirimi (`NOTICE.md`) paketleme betiğine bağlandı.

### 1. Kuytu kimliği ve temel tarayıcı

- [x] Firefox'tan ayrı Kuytu marka varlıkları ve Gecko branding overlay'i.
- [x] Ayrı Kuytu profil/cache yolu ve normal, sıkı, pentest profilleri.
- [x] Gizli oturum için geçici profil başlatıcısı.
- [x] Uygulama menüsünde tek Kuytu (kipler sağ tık menüsünde) ve bağımsız `kuytu` komutu.
- [x] İşletim sistemi temasını izleyen temel userChrome görünümü.
- [x] Araç çubuğu/sekme hover ve seçili durumları, klavye odak halkası ve azaltılmış hareket tercihi için tema iyileştirmeleri.
- [x] Yeni sekmeleri arka planda açma, Ctrl+Tab'de son kullanılan sekme sırası ve kapatma uyarıları varsayılanları.
- [x] Profil/tema/politika dosyaları için statik doğrulama betiği (`scripts/verify-gecko-profile.py`); arama motoru/eklenti politikaları ve başlatıcı/kurulum tema aktarımı da denetleniyor.
- [x] Profil modlarının izolasyonu ve doğrulayıcı sözleşmesi için regresyon testleri eklendi ve yerelde geçiyor.
- [x] Statik profil doğrulaması Gecko CI işine eklendi; ilgili CI run #719 başarısız raporlandı (iki job da başarısız; loglar API üzerinden alınamadı). Depo içerikleri üzerinde aynı profil kontrolleri ayrıca geçti.
- [x] Google varsayılanı ve ek arama motoru yapılandırmaları.
- [x] Kuytu'ya özgü pencere/araç çubuğu tasarımı.
- [x] Adres çubuğu, gezinme ve sekme davranışları gerçek binary üzerinde doğrulandı.
- [x] Güncellenen statik profil doğrulayıcısı gerçek depo çalışma ağacında çalıştırıldı.
- [x] İndirme, izin sayfası ve sertifika uyarısı gerçek binary üzerinde denendi.
- [x] Geçmiş, yer imleri ve oturum geri yükleme gerçek binary üzerinde denendi.

### 2. Güvenlik ve gizlilik

- [x] Normal, sıkı ve pentest profilleri birbirinden ayrıldı.
- [x] Firefox konteyner sekmeleri için temel tercihler etkinleştirildi.
- [x] uBlock Origin ve SponsorBlock kurulum politikası eklendi.
- [x] DNT/GPC ve temel izleme koruması tercihleri eklendi.
- [x] Kuytu konteyner oluşturma/yönetim arayüzü ve konteyner bazlı veri temizliği.
- [x] Konteyner başına proxy/DNS ayrımı ve sızıntı testleri.
- [x] Site bazlı kalıcı/geçici/tek kullanımlık izin merkezi.
- [x] Standart/sıkı/özel parmak izi koruma ayarları. Normal profilde FPP, Sıkı profilde RFP.
- [x] Her özellik için her kipte bir anahtar; kipler yalnızca hazır ayardır (Ayarlar > Özellikler). Çerez pencerelerini reddetme, kalanını gizleme, üçüncü taraf çerezleri ve site kapanınca silme de buradadır.
- [x] Yapıştırma koruması: sayfanın panoya koyduğu komut motor içinde, yazılmadan önce denetlenir.
- [x] Eklenti bekçisi: sahibi değişen veya sessizce güçlü yetki isteyen güncelleme bekletilir.
- [x] Anahtarsız oltalama listesi, benzer ad uyarısı, sızan parola denetimi ve acil kapatma.
- [x] Sayfa adını göstermeyen pencere başlığı; gizli pencerelerde ve Sıkı profilde varsayılan.
- [x] HTTPS-Only, sertifika ve TLS ayar ekranı.
- [x] Tor, vekil sunucu ve konteyner sekmelerindeki indirmelerin Prism'e gerçek bağlantıyla devredilmesini önleme.
- [x] WebRTC'nin Tor ve vekil sunucu sekmelerinde gerçek adresi göstermesini önleme (boş çerçeveler dahil).
- [x] Durum sayfası ve kullanıcının başlattığı sızıntı testi (adres, DNS, WebRTC).
- [x] Tek dosyada şifreli yedek ve kullanıcının klasörü üzerinden sunucusuz eşitleme.
- [x] Tor'u engelleyen ağlar için köprüler: Snowflake, obfs4 ve kullanıcının kendi satırları. Kuytu bunun için kendi Tor'unu başlatır. obfs4 ve Snowflake gerçek bir köprüyle henüz denenmedi: `lyrebird` ve `snowflake-client` geliştirme bilgisayarında kurulu değil.
- [x] Otomatik çerez reddi ve site istisnaları.
- [x] Reklam/izleyici filtre listesi yönetimi (ayarlardan uBlock Origin listeleri).

### 2A. Yerel siber güvenlik araçları (Kali / BlackArch)

- [x] Yerel daemon üzerinden Kali/Debian ve BlackArch/Arch ailesi algılama.
- [x] Nmap, Masscan, Wireshark, Burp Suite, OWASP ZAP, FFUF, Gobuster, SQLmap, Hydra, John, Hashcat, Metasploit, Nuclei, Nikto, WhatWeb, TLS/DNS/OSINT, Greenbone, ClamAV ve Docker ikili keşfi.
- [x] Eksik araçlar için APT/Pacman kurulum komutu önizlemesi; otomatik sudo/paket kurulumu yok.
- [x] Hydra için yalnızca loopback hedefli, placeholder kullanan, çalıştırılmayan laboratuvar komut yardımcısı.
- [x] Dağıtım/araç kataloğu, Hydra yardımcısı ve genel Araç Yardımcısı için güvenlik paneli.
- [x] Araçlara özel rehber ve güvenli başlangıç komutu önizlemeleri; aktif ağ örnekleri loopback ile sınırlı, hiçbir komut çalıştırılmaz.
- [x] Debian/Arch paket adı eşlemeleri ve BlackArch deposu etkin değilse uyarı.
- [x] Yerel dpkg/pacman veritabanından kurulu paket sürümünü gösterme.
- [x] SSH config takma adıyla Kali/BlackArch uzaktan envanter denetimi; host-key doğrulaması zorunlu, forwarding kapalı, sabit salt-okunur sorgu.
- [x] Loopback sınırı, protokol/port doğrulaması, bilinmeyen araç reddi, araç yardımcısı ve paket sürümü okuma için Python regresyon testleri eklendi ve yerelde geçiyor.
- [x] Content script mesaj sınırı sıkılaştırıldı: web içeriği daemon komutlarına ve güvenlik modu değişikliklerine erişemez; Node regresyon testi CI'a eklendi.
- [x] Scan Center hedef/kanıt dizinleri kullanıcıya özel 0700 izinle saklanıyor.
- [x] Yakalanan isteği gönderen konteynerin kaydı ve rollerle yetki testi.
- [x] Açık sayfanın denetimi (Bu site) ve Çözücü; her kipte, hazırlık gerektirmeden.
- [x] Tek adımda test hazırlığı; trafikte arama, isteği Repeater'a gönderme ve cURL olarak kopyalama.
- [x] Dağıtım algılama ve paket adları gerçek Kali konteynerinde ve gerçek BlackArch deposunda doğrulandı (BlackArch kurulu bir makinede değil).
- [x] Kuytu'nun başlattığı araçlarda çalışmayan kurulumu nedeniyle gösterme; Wireshark, Burp Suite ve ZAP'ı panelden açma. Sistem servislerini (ör. Greenbone) Kuytu yönetmez.
- [x] Docker üzerinde Kuytu etiketli, `--internal` internet çıkışı olmayan laboratuvar ağı oluşturma/durum/kaldırma; yalnızca boş ve doğrulanmış Kuytu ağı kaldırılır.
- [x] Docker host ortamı için salt okunur güvenlik ön kontrolü: daemon/kernel/storage/cgroup ve bildirilen rootless/seccomp/AppArmor göstergeleri; bu kontrol sandbox doğrulaması değildir.
- [x] Laboratuvar ağı işlemlerini doğrulanmış yerel Unix-socket Docker context'ine sabitleme; uzak TCP/SSH context'lerini reddetme.
- [x] Docker ön kontrolü için mock tabanlı regresyon testleri eklendi ve yerelde geçiyor.
- [x] İzole alıştırma hedefi (OWASP Juice Shop): incelenmiş imaj kataloğu, indirme, başlatma, durdurma, silme ve uygulanan sınırların geri okunarak denetlenmesi.
- Kali/BlackArch sanal makine profilleri yapılmayacak (karar: 2026-12-24): Kuytu zaten bu sistemlerin içinde çalışır.
- [x] Nmap, WhatWeb, Nikto, SSLScan ve Subfinder: sabit argümanlar, kapsam denetimi, iş kuyruğu, süre ve çıktı sınırı, durdurma ve işlem kaydı.
- [x] Native Messaging gerçek binary, Arch paketi, AppImage ve Flatpak üzerinde denendi.
- [x] Alıştırma hedeflerinin sınırları, ölçülen sonuçlar ve kapsanmayan riskler (`docs/LAB_SECURITY_MODEL.md`).

### 3. Sekmeler, arayüz ve çalışma alanları

- [x] Çalışma alanı kalıcı veri şeması v1, örnek kayıt ve saf JS durum çekirdeği eklendi; CRUD/sıralama/sekme kaydı, URL sır filtreleme ve gelecek şemayı ezmeme davranışlarının Node testleri yerelde geçiyor. Tarayıcıya `extension/workspace_tabs.js` bağlar.
- [x] Çalışma alanı verisinin oturum/çerez depolamasından ayrılması ve kurtarma davranışı belgelendi.
- [x] Çalışma alanı veri sözleşmesi için Python ve JavaScript regresyon testleri eklendi ve yerelde geçiyor.
- [x] Firefox yerel sekme grupları etkinleştirildi.
- [x] Firefox yerel konteyner sekmeleri etkinleştirildi.
- [x] Klasik yatay sekme düzeni için Kuytu tasarımı.
- [x] İsteğe bağlı dikey sekme düzeni ve daraltılabilir panel.
- [x] Siteyi uygulama olarak kurma: kendi penceresi, simgesi ve menü girdisi; ad ve konteyner seçimi; ayarlarda liste. Flatpak'ta yok, çünkü menü girdisi yazamaz.
- [x] Sekme grupları için özel renk/isim/yönetim akışı. Firefox grup menüsüyle.
- [x] Sağ tık menüsünde bağlantı ve yer imi için “Grupta aç”.
- [x] Kuytu'nun kendi sağ tık menüleri; ayarlardan Firefox'un tam menülerine dönülebilir.
- [x] Açık sekmelerden grup ve ayrık görünüm oluşturan panel.
- [x] Çalışma alanları: kaydetme, değiştirme, yeniden adlandırma ve silme.
- [x] Çalışma alanının konteyneri ve bağlantısı; yol çalışmıyorsa sayfa doğrudan açılmaz.
- [x] Parolayla kilitlenen çalışma alanı. Sekmeleri ekrandan gizler, diski şifrelemez (`docs/WORKSPACES.md`).
- [x] “Bu siteyi hep şurada aç”: site kendi konteynerinde açılır, istek yanlış konteynerden çıkmaz.
- [x] Konteyner başına indirme klasörü ve site izinleri.
- [x] Çalışma alanı başına oturum geri yükleme.
- [x] Uyuyan sekmeler ve bellek yönetimi. Bir saat bakılmayan sekme bellekten çıkar; bellek azalınca en ağır sekme on dakikada çıkar.
- [x] Arka planda işlemciyi yoran sekmeyi bildirme ve uyutma.
- [x] Sekme arama ve komut paleti. Firefox sekme listesi araması ve adres çubuğunda `%` / `>` ile.
- [x] Kuytu yeni sekme WebExtension kaynağı: yerel arama API'si, profil içi kısayol saklama, kısayol ekleme/silme, tarih/saat selamlaması, klavye kısayolu ve açık/koyu tasarım.
- [x] Yeni sekme XPI paketleyicisi ve manifest/izin/varlık statik doğrulamaları CI'ya eklendi.
- [x] Kuytu eklentileri tarayıcıyla birlikte derlenir; ayrı XPI imzası gerekmez. Diğer eklentilerde imza zorunluluğu açık kalır.
- [x] Yeni sekme ESR binary üzerinde yerleşik eklenti olarak denendi.
- [x] Klasik/görsel yer imi görünümleri.
- [x] Sekme notları (Firefox'un hazır özelliği, Kuytu'da açık).
- [x] Klavyeyle gezinme (bağlantı harfleri ve kaydırma tuşları) ve adres çubuğundan site içinde arama.
- [x] Koyu teması olmayan sayfaları karartma: renkler CSS kurallarından hesaplanır, sayfaya süzgeç konmaz; site site ve tümden kapatılır, Sıkı kipin hazır ayarında kapalıdır.
- [x] Siteye özel yazı tipi, yazı boyutu, CSS kuralları ve video hızı.
- [x] Cam üst çubuk; açık gelir, tek anahtarla kapanır. Gizli pencerede ve masaüstü daha az saydamlık isterse opaktır, Sıkı kipin hazır ayarında kapalıdır.
- [x] KRunner'da sekme arama ve KDE Connect ile sayfa gönderme (`plasma-browser-integration` programıyla, varsayılan kapalı).
- [x] Ayarlar sayfasında iki dilde arama.
- [x] Fare hareketleri ve SponsorBlock'un ikinci kopyası kaldırıldı; eski ayarlar eklentilere taşınır.

### 4. Entegre araçlar

- [x] Prism upstream MIT lisansı, THIRD_PARTY bildirimleri ve Firefox entegrasyon yolu incelendi; ayrıntılar `docs/PRISM_INTEGRATION.md`.
- [x] Prism Firefox eklentisi AMO imzalı XPI üzerinden `normal_installed` politikasıyla eklendi; imza doğrulaması kapatılmıyor. Statik sözleşme testi eklendi; CI sonucu bekleniyor.
- [x] Prism'in resmi sürümü SHA-256 ile sabitlendi ve değiştirilmeden dağıtılıyor; ayrı fork tutulmuyor.
- [x] `prism` ve `prism-native-host` Kuytu paketine dahil.
- [x] Native host'u Kuytu kurulumuna dahil et; tarayıcı manifestini kullanıcı düzeyinde kaydet ve kaldırma davranışını ekle.
- [x] Gecko ESR üzerinde indirme devri, fail-open, Alt bypass, çerez aktarımı ve çift indirme denemeleri.
- [x] İndirmeler varsayılan olarak Prism'e gider; ayarlardan tarayıcı indirmesine dönülebilir.
- [x] Video üzerinde isteğe bağlı indirme kontrolü; yalnızca desteklenen kaynaklarda.

### 4A. Okuma ve hafıza

- [x] Okunan sayfaların isteğe bağlı, şifreli hafızası; Türkçe ekleri tanıyan arama, saklanmayacaklar listesi, süre ve boyut sınırı.
- [x] Ollama'daki gömme modeliyle anlamına göre arama ve yerel modelin kaynaklı yanıtı; yalnız tamamen ekran kartında.
- [x] Seçili metni açıklama, çevirme ve özetleme; yerel modelle ya da adı menüde yazan servisle.
- [x] Çevrimdışı açılan “Sonra oku” listesi.
- [x] RSS ve Atom akışları: yalnız metin, sessiz yenileme.
- Firefox'un anlamsal geçmiş araması kullanılmadı (karar: 2026-12-25): modeli Türkçe bilmez, işlemcide çalışır, yalnız başlıkları arar ve dizini şifresizdir.

### 5. Performans ve güç yönetimi

- [x] Pil/priz durumuna göre otomatik güç profili.
- [x] İşletim sisteminden pil ve priz durumunu algılama.
- [x] Kullanılmayan sekmeleri uyutma ve bellek boşaltma.
- [x] GPU/video hızlandırma tanılama ekranı. `about:support` ile.
- [x] Sekme/site bazında ağ ve kaynak tüketimi görünümü. `about:processes` (Görev Yöneticisi) ile.
- [x] Başlangıç ve oturum geri yükleme performans ölçümleri (`scripts/measure-performance.py`).

### 6. Güncelleme, paketleme ve yayın

- [x] Yerel kullanıcı kurulumu ve masaüstü başlatıcıları.
- [x] Kurulu binary'nin kilitli ESR commit'iyle eşleşmesini doğrulama.
- [x] Linux x86_64 tar.gz paketleme ve SHA256 üretimi.
- [x] Kuytu sürüm numarası ve yayın kanalları.
- [x] İmzalı güncelleme metadata/paket zinciri.
- [x] Otomatik indir-kur, onay iste, yalnızca bildir ve tamamen kapat seçenekleri.
- [x] Başarısız güncellemede güvenli rollback.
- [x] Yeni Firefox ESR bildirimi ve motoru güncelleyen komut. Gerçek derlemeyle henüz denenmedi.
- [x] Arch paketi ve AUR dosyaları. Kuytu herkese açık yayımlanmayacağı için AUR'a yüklenmeyecek.
- [x] AppImage.
- [x] Flatpak.
- [x] Yaygın Linux dağıtımları: Debian, Ubuntu ve Kali için deb. RPM yok; Fedora ve openSUSE için AppImage veya Flatpak.
- [ ] Daha sonraki aşama: Windows ve macOS.

## Şu anki gerçek durum

**Gerçek tarayıcıda denenenler (ESR 153.9.0, 2026-12-23):** yeni sekme, çalışma alanları, konteynerler, Tor sekmesi ve konteyneri, gizli pencere, site izinleri, sayfa kaydetme, çeviri, fare hareketleri, bölünmüş ekran, güç tasarrufu, uyuyan sekmeler, dikey sekmeler, SponsorBlock, arşiv bildirimi, indirme, Prism devri, oturum geri yükleme, Firefox ve Chromium'dan veri aktarımı, Sıkı ve Pentest profilleri, trafik yakalama, Repeater, Scan Center, bulgular ve dışa aktarma, laboratuvar ağı, güncelleme ve geri alma. Veri aktarımı uydurma profillerle denendi.

**0.4.0 ile denenenler (2026-12-23):** yapıştırma koruması (elle kopyalama, `copy` olayı, `writeText`, `write`, aynı kökenli ve kum havuzlu çerçeve, izin hatırlama, kapatma), eklenti bekçisi (yerel deneme eklentisiyle sahip değişimi, sessiz yetki, onaylama, kaldırma), yetki testi (yerel sunucuda iki rolle HTTP ve HTTPS, gzip, veri değiştiren istek), sekme notu ve pencere başlığı. Eklenti bekçisi, gerçekten el değiştirmiş bir Mozilla eklentisiyle denenmedi.

**0.5.0 ile denenenler (2026-12-24):** dört sekmeli ayrık görünüm (ekleme, çıkarma, sürükleme, çizgiler, yeniden açılış), sekme gruplarının iki temada kontrastı (en az 5,1:1), yeni sekme görselinin hazır gelmesi, site logoları, ayarlar sayfası, Ctrl+Shift+N, gizli pencerede HTTP, SOCKS5 ve gerçek Tor bağlantısı (kopunca doğrudan bağlantıya geçilmediği sayaçlı proxy ile ölçüldü), beş açılış biçiminde YouTube videosu ve gerçek bir Brave profilinden aktarım. Denemeler Xvfb üzerinde yapıldı; KDE Wayland oturumunda denenmedi.

**0.5.1 ile denenenler (2026-12-24):** ekransız gerçek bir KWin/Wayland oturumunda gerçek fare ve klavye olaylarıyla; sekmeyi sürükleyerek gruplama, önce renk sonra ad verme, etikete çift tıklama, sekme menüsünden yeniden adlandırma, grup adları ve renkleriyle Chromium oturumu aktarma ve adsız kalan grupları yeniden aktarımla onarma; güvenlik panelini düğmeden, ana menüden, ayarlardan ve Pentest kipinin ilk açılışında açma; hedef, yetki kaydı, sertifika, HTTP ve HTTPS yakalama, bulgular, Repeater ve yerel sunucuya karşı baştan sona bir hızlı tarama.

**0.6.0 ile denenenler (2026-12-24):** ekransız gerçek bir KWin/Wayland oturumunda alıştırma hedefinin indirilmesi, başlatılması ve hedef olarak eklenmesi, bu hedefte Nmap, Nikto ve Nuclei, kuyruk, durdurma ve işlem kaydı; panelden Wireshark. Gerçek Tor ile gizli pencere, normal pencere ve tek sekme (check.torproject.org onayladı), her gizli pencerenin Tor ile açılması. WebRTC: vekil sunucu sekmesindeki boş çerçeve düzeltmeden önce doğrudan paket gönderiyordu, şimdi göndermiyor; doğrudan bağlantıda WebRTC çalışıyor. H264 ve VP9'un GPU'da çözülmesi. Tor sekmelerindeki site adları bilgisayarda çözülmedi (DNS kaydı ile ölçüldü). DRM (Widevine) izin verilince kuruluyor; herkese açık bir korumalı deneme videosu lisansını alıp kare kaybetmeden oynadı. Ücretli bir film servisi denenmedi. Uydurma profillerden parola aktarımı (Firefox 162'nin AES kayıtları, ESR 153'ün 3DES kayıtları, doğru, yanlış ve vazgeçilen ana parola, yineleme), uydurma bir Brave profilinden kart, yakınlaştırma ve indirme listesi. Bir konteynerdeki SSH sunucusunda Nmap: çıktı, durdurma, tarayıcının kapanması, bilinmeyen anahtar, kurulu olmayan araç ve kapsam dışı hedef.

**Sızıntı testi (2026-12-24):** ayrı bir ağ alanında, kendi DNS, HTTP, HTTPS, QUIC ve STUN sunucularıyla. Doğrudan bir sekmede ateşlenen istek türleri (Normal profilde 47, Sıkı profilde 51; alt kaynaklar, işçiler, WebSocket, WebRTC, ön bağlantı, kaydetme, sayfa bilgisi, kaynak görüntüleme) vekil sunuculu konteynerde, gizli pencerede ve geri yüklenen sekmede denendi: vekil sunucuyu atlayan istek yok. Test üç hata buldu ve düzeltildi: OCSP sorguları, tarayıcı kapanırken giden son istek, her açılışta yeniden inen eklentiler. Test bilinen istek türlerini kapsar; bilinmeyen bir yolun olmadığını kanıtlamaz.

**Yapay zekâ paneli (2026-12-24):** altı gerçek servis aynı anda açık; uydurma iki serviste açılır pencereyle oturum açma, geçişte sayfanın yeniden yüklenmemesi, panel ve tarayıcı kapanıp açılınca oturumun kalması; Ollama'da gerçek bir modelle sohbet, sayfa özetleme, durdurma, seçili metni sorma ve gizli pencerede ayrı sohbet. Ollama, LM Studio (0.1.6) ve llama.cpp aynı anda açıkken üçünün modelleri tek listede; LM Studio ve llama.cpp'de GPU'daki küçük bir modelle sohbet, sayfaya soru, durdurma ve seçimin hatırlanması. Gerçek hesaplarla oturum açılmadı.

**Güvenlik paneli (2026-12-24):** yerel bir alıştırma sayfasında ve example.com'da; Normal kipte sayfa denetimi, Çözücü ve seçili metni sağ tıkla çözme, sayfayı Pentest kipinde açma; boş bir Pentest profilinde tek adımda hazırlık (HTTP ve HTTPS, yeniden başlatmadan), izinsiz sitenin engellenmesi ve panelin bunu söylemesi, trafikte arama, isteği Repeater'a gönderip yineleme, İngilizce metinler. RetireJS listesiyle sayfa nesnesinden ve betik adresinden sürüm bulma (jQuery, Lodash, Swiper, Axios); yakalanan 20 isteğin kaydetme penceresinden HAR ve WARC olarak yazılması ve pencereden vazgeçme; panelden Burp Suite.

**Tarama araçları (2026-12-24):** Nmap, WhatWeb, Nikto, SSLScan ve Subfinder panelden çalıştırıldı ve bitti: bu bilgisayarda BlackArch deposunun paketleriyle, resmî Kali konteynerinde SSH üzerinden. Hedefler yerel deneme sunucularıydı; Subfinder ayrılmış example.com adıyla denendi.

**Konteynerler, çalışma alanları ve köprüler (2026-12-25):** ekransız bir KWin/Wayland oturumunda, uydurma sitelerle ve sunucu kaydıyla. Site kuralı: yazılan adres, bağlantı, yeni sekmede açılan bağlantı, yönlendirme, betikle geçiş, yer imi ve sayfa menüsü; her birinde siteye tek istek, yalnız kendi konteynerinden. Form (POST) ve gizli pencere yerinde kaldı. İndirme klasörü: doğrudan kaydetme, her seferinde sorma, sayfayı ve bağlantıyı kaydetme, silinmiş klasör. İzin: bir konteynerde verilen izin ötekinde geçmedi, eski izin konteynersiz sekmede kaldı. Alan: yeni sekme ve başka programdan gelen bağlantı alanın konteynerinde açıldı; vekil sunucu kapalıyken siteye istek gitmedi. Kilit: yanlış parola, zorla seçme, süre dolunca ve yeniden açılışta kilitlenme, sekme listeleri. Köprü: gerçek bir Tor düğümü düz köprü olarak kullanıldı ve check.torproject.org Tor'u onayladı; ölü köprüyle siteye istek gitmedi. Dosya seçme penceresinin yerine bir deneme parçası kullanıldı; video düğmesinin klasörü yalnız birim testinden geçti.

**0.9.0 ile denenenler (2026-12-26):** gerçek tarayıcı, ayrı bir KWin/Wayland oturumunda, uydurma profil ve yerel sayfalarla. Ağaç sekmeler: açma, katlama, alt sekmelerle kapatma, ortadaki sekmeyi kapatma, daldan sürükleyip çıkarma, kapatılan sekmeyi geri açma, yatay sekmelere geçip dönme, yeniden açılış, gizli pencere. Odak modu: açık ve yeni açılan site, beş dakikalık ara, bitince geri gelme, yeniden açılışta sürme. Dosya temizleyici: dosya alanında JPEG, PNG, WebP ve iki tür PDF, sürükleyip bırakılan iki dosya, şifreli PDF uyarısı, dokunulmayan siteler. Sayfa izleme: değişen fiyatın masaüstü iletisi ve iletiden sayfayı açma, üç kez bulunamayan bölüm. Site karnesi, sekmeleri siteye göre toplama, açık ve koyu tema, İngilizce metinler. KeePassXC 2.8.0 ve imzalı eklentisi: eşleştirme, izin ve bir giriş formunu doldurma. Çalan sekmeler: iki sanal ses çıkışında ölçülen ses düzeyiyle; sekme başına ses ve çıkış (video/ses öğesi ve Web Audio), varsayılana dönüş, sayfa yenilenince seçimin kalması, susturma, duraklatma, sonraki parça. Sekmeleri konuya göre toplama: Ollama'da tamamen ekran kartında çalışan 9B bir modelle.

**0.8.0 ile denenenler (2026-12-26):** derlenen gerçek tarayıcı, ayrı bir KWin/Wayland oturumunda, uydurma profil ve yerel sayfalarla. İşlemciyi bitiren bir arka plan sayfası bir dakikada bildirildi ve “Uyut” onu bellekten çıkardı. Bellek eşiği yapay olarak yükseltilince boştaki iki sekme uyutuldu, yazı yazılmış sekme kaldı. Yazı işareti sayfa değişince silindi. Boş bir Pentest profilinde “Hazırla ve başla” tek tıkla hedefi yazdı, sertifikayı kurdu, yakalamayı başlattı ve hiçbir pencere sormadı. Açılışı hızlandırmak için Kuytu modüllerini geç yüklemek ölçüldü: 1,5 saniyelik açılışta en çok 30 ms, bu yüzden yapılmadı.

**0.7.0 ile denenenler (2026-12-26):** derlenen gerçek tarayıcı, ayrı bir KWin/Wayland oturumunda ve ayrı bir ev klasöründe. 0.6.0 ile kullanılmış uydurma bir profil 0.7.0 ile açıldı: değiştirilmiş beş ayar, 30 yer imi, sekmeler, sekme grubu ve konteyner yerinde kaldı. Bütün süreçlerin adı Kuytu. Tor sekmesi, Tor konteyneri ve Tor gizli penceresi sahte bir Tor ve yerel bir siteyle, sunucu kaydına bakılarak denendi: sayfa, `fetch`, servis işçisi, paylaşılan işçi, eklenti betiği, yeni sekmede ve pencerede açılan bağlantı, yeniden açılış; doğrudan giden istek yok, Tor kesilince de yok. Cam çubuk koyu ve açık desenli bir masaüstü önünde, yatay ve dikey sekmelerle, yer imleri çubuğu ve yan panelle; KWin'in bulanıklığı pencerenin her kenarına kadar doğru. Özelliklerin anahtarları, hazır ayarın önizlemesi, uygulanması ve geri dönüşü; yeni profilde uBlock Origin yaklaşık bir dakikada indi ve listeleri aldı. Çerez penceresi ebay.de ve asus.com'da reddedildi ve kalkan paneli bunu yazdı. İpucu harfleriyle bağlantı açma, iki pencerede yapıştırma koruması, site kuralı, çalışma alanı kilidi (yanlış parola, yeniden açılış, zorla seçme), acil kapatma tuşu (0,8 saniyede kapandı; geçmiş ve sekmeler silindi, yer imi kaldı), dikey sekmede ve çerçevede sağ tık menüleri.

**0.7.0 ile henüz denenmeyenler:** gerçek KRunner penceresi ve gerçek telefon, site uygulamasının gerçek Plasma görev çubuğundaki yeri, gerçek KWallet ile hafıza, obfs4 ve Snowflake köprüleri, araçların parola isteyen gerçek kurulumu.

**Ölçümler (2026-12-24, aynı bilgisayar ve oturum, 7 açılışın ortancası):**

| | İlk görüntü | 20 sekmeli oturum | Bellek |
|---|---|---|---|
| Kuytu 0.6.0 | 2,0 s | 1,9 s | 713 MB |
| Dağıtımın Firefox 162 paketi | 1,4 s | 1,4 s | 427 MB |

Firefox boş profille ölçüldü. Farkın nedeni motor değil, paketle gelen eklentiler: ikisi de boş profille ölçülünce eklentisiz Kuytu 1,3-1,5 saniyede açıldı ve yaklaşık 400 MB kullandı, Firefox 1,3-1,5 saniye ve 430 MB. Belleğin çoğu uBlock Origin'dir (yaklaşık 245 MB; yeni profilde filtre listelerini de hazırladığı için günlük kullanımda farklı olabilir). Bu yüzden saatler süren PGO derlemesi yapılmadı.

**Koyu sayfalar ve cam çubuk (2026-12-25):** ayrı bir KWin oturumunda. Kendi koyu teması olmayan 14 gerçek sayfa karartıldı (Wikipedia, W3C, Debian, kernel.org, SQLite, Hacker News, Sözcü, Hepsiburada, Trendyol ve diğerleri), koyu teması olan beş site kendi temasıyla kaldı; resim, harita ve canvas renkleri değişmedi, açılışta beyaz an görülmedi. Wikipedia'nın uzun bir sayfasında kaydırma sırasında kare süresinin ortancası koyu ve açık hâlde 17 ms. Cam çubuğun yazıları beyaz ve siyah masaüstü önünde en az 4,5:1 (hesapla). Sekme araması (KRunner'ın sorduğu D-Bus arayüzünden) ve sayfayı telefona gönderme gerçek Plasma programıyla denendi; telefonun yerinde uydurma bir KDE Connect servisi vardı. Gizli sekme ikisinde de görünmedi. Bilinen sınırlar: stil dosyasının ayrı bir resim dosyasından aldığı koyu simgeler koyu kalır, saydam canvas grafiklerinin koyu yazısı değişmez.

**Çift eklentiler (2026-12-25, 7 açılışın ortancası, boş profil):** ikisi birden 1,53 s ve 421 MB; yalnız Gesturefy ve SponsorBlock eklentileri 1,55 s ve 422 MB; yalnız Kuytu'nun kendi betikleri 1,44 s ve 367 MB. 20 sekmeyle fark ölçüm oynamasının içinde kaldı (409-429 MB). Eklentiler daha çok şey yaptığı için onlar kaldı.

**Paketler (0.6.0, 2026-12-24):** Arch, deb, AppImage ve Flatpak üretildi. deb, temiz Debian ve Kali konteynerlerinde kuruldu, sayfa açtı ve kalıntısız kaldırıldı; aynı deneme Ubuntu 24.04 ve 22.04'te de geçti. Arch paketi temiz bir Arch konteynerine `pacman -U` ile kuruldu, sayfa açtı ve kalıntısız kaldırıldı. AppImage temiz bir Fedora konteynerinde, Flatpak bu bilgisayarda ayrı bir klasörde internetten sayfa açtı. Bu denemeler ekransız kipte yapıldı; Flatpak ayrıca pencereyle ve aynı profille iki kez açıldı. Penceresiz `--screenshot` komutu aynı profille ikinci kez çalışmaz: uBlock Origin pencere olmadan başlamaz ve istekler onu bekler. Değiştirilmemiş Firefox 162 de uBlock Origin ile aynı davranır.

**Gerçek tarayıcılardan aktarım (2026-12-24):** Firefox 162, Chrome 159, Chromium 156, Edge 155, Opera ve Vivaldi 156 uydurma verilerle kullanıldı, profilleri Kuytu'ya aktarıldı ve değerler tek tek karşılaştırıldı: çerezler (bölünmüş olanlar dahil), parola, yer imleri, geçmiş, sekmelerin sırası, sabit sekmeler, gruplar ve Vivaldi yığınları; Chromium ailesinde kart, yakınlaştırma ve indirme listesi. Edge'de kart, resmî Chrome'da grup oluşturulamadığı için bunlar o tarayıcılarda denenmedi. Anahtarlık olarak sahte bir Secret Service kullanıldı; KWallet yalnızca gerçek Brave ile denendi.

**Denenmeyenler:** kurulu bir Kali veya BlackArch makinesi, yapay zekâ servislerinde gerçek hesap. Bağımsız güvenlik denetimi yoktur.
