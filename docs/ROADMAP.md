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
- [ ] Mozilla bootstrap gerçek CachyOS makinesinde tamamlandı.
- [ ] Temiz ESR kaynağında `./mach build` başarılı.
- [ ] Derlenmiş Kuytu `./mach run` / geçici profil açılış testi başarılı.
- [ ] Gerçek binary ile kurulum, açılış ve kaldırma doğrulandı.
- [ ] Kaynak arşivi/etiket bütünlüğü ve lisans bildirim akışı release sürecine bağlandı.

### 1. Kuytu kimliği ve temel tarayıcı

- [x] Firefox'tan ayrı Kuytu marka varlıkları ve Gecko branding overlay'i.
- [x] Ayrı Kuytu profil/cache yolu ve normal, sıkı, pentest profilleri.
- [x] Gizli oturum için geçici profil başlatıcısı.
- [x] Dört masaüstü başlatıcısı ve bağımsız `kuytu` komutu.
- [x] İşletim sistemi temasını izleyen temel userChrome görünümü.
- [x] Araç çubuğu/sekme hover ve seçili durumları, klavye odak halkası ve azaltılmış hareket tercihi için tema iyileştirmeleri.
- [x] Yeni sekmeleri arka planda açma, Ctrl+Tab'de son kullanılan sekme sırası ve kapatma uyarıları varsayılanları.
- [x] Profil/tema/politika dosyaları için statik doğrulama betiği (`scripts/verify-gecko-profile.py`); arama motoru/eklenti politikaları ve başlatıcı/kurulum tema aktarımı da denetleniyor.
- [x] Profil modlarının izolasyonu ve doğrulayıcı sözleşmesi için regresyon testleri eklendi; CI çalıştırması bekliyor.
- [x] Statik profil doğrulaması Gecko CI işine eklendi; ilgili CI run #719 başarısız raporlandı (iki job da başarısız; loglar API üzerinden alınamadı). Depo içerikleri üzerinde aynı profil kontrolleri ayrıca geçti.
- [x] Google varsayılanı ve ek arama motoru yapılandırmaları.
- [ ] Kuytu'ya özgü pencere/araç çubuğu tasarımı.
- [ ] Adres çubuğu, gezinme ve sekme davranışları gerçek binary üzerinde doğrulandı.
- [ ] Güncellenen statik profil doğrulayıcısı gerçek depo çalışma ağacında çalıştırıldı.
- [ ] İndirme, izin ve sertifika olayları Kuytu akışına bağlandı.
- [ ] Geçmiş, yer imleri ve oturum geri yükleme kabul testleri tamamlandı.

### 2. Güvenlik ve gizlilik

- [x] Normal, sıkı ve pentest profilleri birbirinden ayrıldı.
- [x] Firefox konteyner sekmeleri için temel tercihler etkinleştirildi.
- [x] uBlock Origin ve SponsorBlock kurulum politikası eklendi.
- [x] DNT/GPC ve temel izleme koruması tercihleri eklendi.
- [ ] Kuytu konteyner oluşturma/yönetim arayüzü ve konteyner bazlı veri temizliği.
- [ ] Konteyner başına proxy/DNS ayrımı ve sızıntı testleri.
- [ ] Site bazlı kalıcı/geçici/tek kullanımlık izin merkezi.
- [ ] Standart/sıkı/özel parmak izi koruma ayarları.
- [ ] HTTPS-Only, sertifika ve TLS ayar ekranı/testleri.
- [ ] Otomatik çerez reddi ve site istisnaları.
- [ ] Reklam/izleyici filtre listesi yönetimi ve uyumluluk testleri.

### 2A. Yerel siber güvenlik araçları (Kali / BlackArch)

- [x] Yerel daemon üzerinden Kali/Debian ve BlackArch/Arch ailesi algılama.
- [x] Nmap, Masscan, Wireshark, Burp Suite, OWASP ZAP, FFUF, Gobuster, SQLmap, Hydra, John, Hashcat, Metasploit, Nuclei, Nikto, WhatWeb, TLS/DNS/OSINT, Greenbone, ClamAV ve Docker ikili keşfi.
- [x] Eksik araçlar için APT/Pacman kurulum komutu önizlemesi; otomatik sudo/paket kurulumu yok.
- [x] Hydra için yalnızca loopback hedefli, placeholder kullanan, çalıştırılmayan laboratuvar komut yardımcısı.
- [x] Dağıtım/araç kataloğu, Hydra Lab Helper ve genel Araç Yardımcısı için Security Tools paneli.
- [x] Araçlara özel rehber ve güvenli başlangıç komutu önizlemeleri; aktif ağ örnekleri loopback ile sınırlı, hiçbir komut çalıştırılmaz.
- [x] Debian/Arch paket adı eşlemeleri ve BlackArch deposu etkin değilse uyarı.
- [x] Yerel dpkg/pacman veritabanından kurulu paket sürümünü gösterme.
- [x] SSH config takma adıyla Kali/BlackArch uzaktan envanter denetimi; host-key doğrulaması zorunlu, forwarding kapalı, sabit salt-okunur sorgu.
- [x] Loopback sınırı, protokol/port doğrulaması, bilinmeyen araç reddi, araç yardımcısı ve paket sürümü okuma için Python regresyon testleri eklendi; CI sonucu doğrulanmadı.
- [x] Content script mesaj sınırı sıkılaştırıldı: web içeriği daemon komutlarına ve güvenlik modu değişikliklerine erişemez; Node regresyon testi CI'a eklendi.
- [x] Scan Center hedef/kanıt dizinleri kullanıcıya özel 0700 izinle saklanıyor.
- [ ] Kali ve BlackArch gerçek sistemlerinde dağıtım algılama ve paket adlarını doğrula.
- [ ] Gerçek binary sürümü/uyumluluğu, GUI araçlarını güvenli başlatma ve servis yaşam döngüsü.
- [x] Docker üzerinde Kuytu etiketli, `--internal` internet çıkışı olmayan laboratuvar ağı oluşturma/durum/kaldırma; yalnızca boş ve doğrulanmış Kuytu ağı kaldırılır.
- [x] Docker host ortamı için salt okunur güvenlik ön kontrolü: daemon/kernel/storage/cgroup ve bildirilen rootless/seccomp/AppArmor göstergeleri; bu kontrol sandbox doğrulaması değildir.
- [x] Laboratuvar ağı işlemlerini doğrulanmış yerel Unix-socket Docker context'ine sabitleme; uzak TCP/SSH context'lerini reddetme.
- [x] Docker ön kontrolü için mock tabanlı regresyon testleri eklendi; çalıştırma sonucu henüz doğrulanmadı.
- [ ] İzole VM/container laboratuvar profilleri, güvenli imaj kataloğu ve konteyner yaşam döngüsü; mevcut özellik yalnızca ağ temelidir.
- [ ] Her aktif aracın ayrı yetki/kapsam politikası, iş kuyruğu, durdurma ve denetim günlüğü.
- [ ] Native Messaging üzerinden gerçek çalışma zamanı kabul testleri.
- [x] Gelecekteki container laboratuvarı için imaj güveni, ağ sınırları, kaynak kotaları, yaşam döngüsü, denetim kayıtları ve Scope entegrasyonunu tanımlayan güvenlik sözleşmesi (`docs/LAB_SECURITY_MODEL.md`). Bu bir tasarım sözleşmesidir; container çalıştırma özelliğinin tamamlandığı anlamına gelmez.

### 3. Sekmeler, arayüz ve çalışma alanları

- [x] Çalışma alanı kalıcı veri şeması v1, örnek kayıt ve saf JS durum çekirdeği eklendi; CRUD/sıralama/sekme kaydı, URL sır filtreleme ve gelecek şemayı ezmeme davranışları için Node testleri CI'a bağlandı. Gecko runtime entegrasyonu henüz yok.
- [x] Çalışma alanı verisinin oturum/çerez depolamasından ayrılması ve kurtarma davranışı belgelendi.
- [x] Çalışma alanı veri sözleşmesi için Python ve JavaScript regresyon testleri eklendi; GitHub Actions çalıştırması bekliyor.
- [x] Firefox yerel sekme grupları etkinleştirildi.
- [x] Firefox yerel konteyner sekmeleri etkinleştirildi.
- [ ] Klasik yatay sekme düzeni için Kuytu tasarımı.
- [ ] İsteğe bağlı dikey sekme düzeni ve daraltılabilir panel.
- [ ] Sekme grupları için özel renk/isim/yönetim akışı.
- [ ] Sağ tık menüsünde “Sekme grubunda aç”.
- [ ] Çalışma alanları: kaydetme, değiştirme, yeniden adlandırma ve silme.
- [ ] Çalışma alanı başına oturum geri yükleme.
- [ ] Uyuyan sekmeler ve bellek yönetimi.
- [ ] Sekme arama ve komut paleti.
- [x] Kuytu yeni sekme WebExtension kaynağı: yerel arama API'si, profil içi kısayol saklama, kısayol ekleme/silme, tarih/saat selamlaması, klavye kısayolu ve açık/koyu tasarım.
- [x] Yeni sekme XPI paketleyicisi ve manifest/izin/varlık statik doğrulamaları CI'ya eklendi.
- [ ] XPI Mozilla imzası alıp dağıtım paketine güvenli biçimde entegre edildi; imza zorunluluğu atlatılmayacak.
- [ ] Yeni sekme ESR binary üzerinde imzalı eklentiyle çalıştırılıp görsel/işlevsel kabul testlerinden geçti.
- [ ] Klasik/görsel yer imi görünümleri.

### 4. Entegre araçlar

- [x] Prism upstream MIT lisansı, THIRD_PARTY bildirimleri ve Firefox entegrasyon yolu incelendi; ayrıntılar `docs/PRISM_INTEGRATION.md`.
- [x] Prism Firefox eklentisi AMO imzalı XPI üzerinden `normal_installed` politikasıyla eklendi; imza doğrulaması kapatılmıyor. Statik sözleşme testi eklendi; CI sonucu bekleniyor.
- [ ] Prism uygulamasını Kuytu'ya ait gerçek fork olarak ayır ve upstream commit'ini sabitle.
- [ ] Prism Tauri/Rust uygulaması ve `prism-native-host` bileşenini Arch/CachyOS için derle/paketle.
- [ ] Native host'u Kuytu kurulumuna dahil et; tarayıcı manifestini kullanıcı düzeyinde kaydet ve kaldırma davranışını ekle.
- [ ] Gecko ESR üzerinde indirme devri, fail-open, Alt bypass, çerez aktarımı ve çift indirme regresyon testleri.
- [ ] Prism indirmelerini varsayılan yöneticiye aktar; ayarlardan tarayıcı indirmesine geri dönme seçeneği.
- [ ] Video üzerinde isteğe bağlı indirme kontrolü; yalnızca desteklenen kaynaklarda.

### 5. Performans ve güç yönetimi

- [ ] Pil/priz durumuna göre otomatik güç profili.
- [ ] İşletim sistemi enerji tasarrufu durumunu algılama.
- [ ] Kullanılmayan sekmeleri uyutma ve bellek boşaltma.
- [ ] GPU/video hızlandırma tanılama ekranı.
- [ ] Sekme/site bazında ağ ve kaynak tüketimi görünümü.
- [ ] Başlangıç ve oturum geri yükleme performans ölçümleri.

### 6. Güncelleme, paketleme ve yayın

- [x] Yerel kullanıcı kurulumu ve masaüstü başlatıcıları.
- [x] Kurulu binary'nin kilitli ESR commit'iyle eşleşmesini doğrulama.
- [x] Linux x86_64 tar.gz paketleme ve SHA256 üretimi.
- [ ] Kuytu sürüm numarası ve yayın kanalları.
- [ ] İmzalı güncelleme metadata/paket zinciri.
- [ ] Otomatik indir-kur, onay iste, yalnızca bildir ve tamamen kapat seçenekleri.
- [ ] Başarısız güncellemede güvenli rollback.
- [ ] Arch paketi ve AUR.
- [ ] AppImage.
- [ ] Flatpak.
- [ ] Yaygın Linux dağıtımları.
- [ ] Daha sonraki aşama: Windows ve macOS.

## Şu anki gerçek durum

**Siber güvenlik araçları:** Security Tools paneli, Kali/BlackArch aile algılama, PATH tabanlı araç keşfi, APT/Pacman komut önizlemesi ve loopback-only Hydra laboratuvar yardımcısı depoda. Bunlar gerçek Kali/BlackArch makinelerinde doğrulanmış değil; araçları çalıştırma/kurma özelliği değildir.

**Kod tarafında:** İlk Gecko kaynak kilidi, derleme/kurulum betikleri, Kuytu markalama overlay'i, profil ayrımı, arama motorları, yerel sekme grupları/konteyner tercihleri ve temel eklenti politikaları depoda mevcut.

**Derleme tarafında:** Gerçek Firefox kaynak ağacı bootstrap edilip derlenmiş değil. Yeni tema iyileştirmeleri, sekme tercihleri ve Kuytu yeni sekme eklentisi kaynakları depoda mevcut; ESR 153 üzerinde görsel/işlevsel uyumlulukları henüz test edilmedi. Yeni sekme XPI'si paketlenebilir; Firefox'un imza denetimini kapatmadan dağıtmak için Mozilla imzalama aşaması gerekiyor. Bu yüzden tarayıcı arayüzü ve Gecko çalışma zamanı özelliklerinin çalıştığı iddia edilemez. İlk gerçek derleme kapısı geçilmeden Gecko içindeki tarayıcı arayüzünü kapsamlı biçimde değiştirmek doğru değil.

**Derlemeden yapılabilecekler:** Ürün tasarımı, yapılandırma, marka/tema dosyaları, build/CI betikleri, statik doğrulama, test senaryoları ve entegrasyon hazırlıkları.

**Derleme gerektiren doğrulamalar:** Gecko XUL arayüzünün görünümü, sekme/menü davranışları, eklenti uyumluluğu, gerçek indirme/izin olayları, performans ve video/GPU davranışı.

## Sıradaki adım

1. Depoda: `bash scripts/gecko-doctor.sh` ile yerel derleme ortamı eksiklerini raporla.
2. Ardından: `bash scripts/gecko-setup.sh` ile sabit ESR kaynağını indir, Mozilla bootstrap'i çalıştır ve Kuytu'yu derle.
3. Derleme/açılış testi çıktısına göre ilk gerçek Gecko UI geliştirme turuna geç.

Tanılama betiği salt okunurdur; kurulum veya derleme başlatmaz.
