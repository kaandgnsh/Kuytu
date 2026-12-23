# Kuytu

**Kuytu bağımsız bir masaüstü web tarayıcısıdır. Firefox/LibreWolf uzantısı değildir ve bu programların kurulu olmasını gerektirmez.**

Kuytu, Mozilla Firefox kaynak kodunu çatallayarak geliştirilecek, Gecko motorlu bağımsız bir masaüstü tarayıcısıdır. Temel sürüm Firefox ESR olacak; Kuytu kendi markasına, arayüzüne ve sürüm takvimine sahip olacaktır. Onaylanmış ürün kararları ve teknik analiz için [Ürün Kararları](docs/PRODUCT_DECISIONS.md) belgesine bakın.

## Profiller

- **Normal:** Günlük gezinme için ayrı, kalıcı profil.
- **Sıkı:** Ayrı, kalıcı profil; parmak izi direnci, daha katı çerez bölümlendirmesi ve WebRTC/IP yüzeyi azaltma tercihleri etkin. LibreWolf'tan daha sıkı olduğu henüz ölçülüp doğrulanmadı.
- **Pentest:** Normal profilden ayrı kalıcı profil. Otomatik proxy, trafik yakalama veya scope denetimi henüz yoktur.
- **Gizli pencere:** Geçici profil; tarayıcı kapandığında profil klasörü silinir.

Normal, Sıkı, Pentest ve Gizli için ayrı uygulama başlatıcıları kurulur. Gecko sürümünde yerel Firefox sekme grupları ve konteyner sekmeleri de etkinleştirilir; konteyner başına proxy/DNS/indirme klasörü ve tek kullanımlık konteyner temizliği henüz eklenmemiştir.

## Gecko sürümündeki varsayılan entegrasyonlar

- uBlock Origin: AMO üzerinden normal kurulum; kullanıcı kapatabilir/kaldırabilir.
- SponsorBlock: AMO üzerinden normal kurulum; YouTube sponsor bölümlerini atlamak için.
- Gesturefy: AMO üzerinden normal kurulum; fare ve rocker hareketleri için.
- Web Archives: AMO üzerinden normal kurulum; sayfa ve bağlantıların arşiv kopyalarına erişmek için.
- Rein: Remove YouTube Suggestions: AMO üzerinden normal kurulum; YouTube önerileri/Shorts ve arayüzünü özelleştirmek için.

Bu eklentiler Firefox’un resmi AMO dağıtımından indirilir, normal kurulum modundadır ve kullanıcı tarafından devre dışı bırakılabilir/kaldırılabilir. İlk açılışta internet gerekir; geniş site izinleri ve eklentilerin kendi gizlilik politikaları ayrıca gözden geçirilmelidir.
- Google varsayılan arama; AI'sız DuckDuckGo, Brave Search ve Startpage seçenekleri.
- Arama önerileri kapalı.

İlk çalıştırmada eklentilerin AMO'dan kurulması için internet bağlantısı gerekir. Üçüncü taraf eklentilerin lisansları: uBlock Origin GPL-3.0-only, SponsorBlock LGPL-3.0-only, Gesturefy GPL-3.0-only, Web Archives GPL-3.0-only ve Rein MPL-2.0. Kuytu bu eklentilerin geliştiricisi değildir.

## Mevcut prototipin özellikleri (Gecko sürümünde henüz doğrulanmadı)

> Aşağıdaki işaretler depodaki eski QtWebEngine/Chromium prototipinin mevcut durumunu anlatır. Bunlar Firefox ESR/Gecko hedefinde tamamlanmış özellikler değildir; Gecko geçişi sırasında yeniden uygulanıp test edilmelidir.

- [x] Sekmeler, sekme sıralama, geri/ileri/yenile/durdur ve sekme sağ-tık menüsü.
- [x] Adres/arama çubuğu; DuckDuckGo, Brave Search ve Google seçimi.
- [x] Normal ve Pentest için birbirinden ayrı kalıcı profiller.
- [x] Sıkı ve gizli mod için diske yazmayan geçici profiller.
- [x] Oturum sekmelerini moda göre geri yükleme.
- [x] SQLite gezinme geçmişi, yer imleri yöneticisi (düzenle/sil), menüsü/çubuğu ve JSON içe/dışa aktarma.
- [x] İndirme onayı, dosya adı/symlink/çakışma koruması, kalıcı indirme geçmişi, ilerleme listesi, duraklat/devam/iptal ve dosyayı açma.
- [x] Site izin istemleri ve Araçlar menüsünden kayıtlı izinleri görüntüleme/sıfırlama; HTTPS ve localhost dışındaki izin istekleri reddedilir. Sıkı mod tüm site izinlerini reddeder.
- [x] DNT/GPC başlıkları, mixed-content engeli, WebRTC public-interface kısıtı, DNS prefetch ve hyperlink auditing kapalı.
- [x] Dahili PDF görüntüleme ve sayfayı PDF olarak kaydetme.
- [x] Yerel dosya açma, kullanıcı etkileşimli tam ekran video, klavye kısayolları, sayfada bulma ve yakınlaştırma.
- [x] Arka plan sekmelerini 5 dakika sonra otomatik dondurma; motorun `recommendedState` önerisine uyulur.
- [x] Otomatik bellek boşaltma (Discarded) isteğe bağlı ve varsayılan olarak kapalı.
- [x] CachyOS/Arch yerel kurulum, dört masaüstü başlatıcısı ve kaldırma.

## Gecko geliştirme sürümünü hazırlama

Kuytu'nun hedef motoru Firefox ESR/Gecko'dur. Depoda artık ayrı Kuytu marka overlay'i, ilk çalıştırma profili, koyu arayüz CSS'i ve bağımsız masaüstü başlatıcısı bulunuyor. **Henüz hazır bir ikili indirme dosyası yok:** ilk Gecko derlemesi bu adımlarla yerel makinede oluşturulmalıdır.

CachyOS/Arch üzerinde depoyu klonladıktan sonra **ana kurulum komutu** ile ilk kurulumu başlat:

```bash
bash install.sh
```

Bu ana kurulum Firefox ESR/Gecko derlemesini hazırlar. Eski Qt prototipi artık ana kurulum değildir. Derleme ve kurulumdan sonra tarayıcıyı `./kuytu` veya `~/.local/bin/kuytu` ile açabilirsin.

Betik ESR kaynağını kontrol eder/indirir, `librsvg` gerekiyorsa kurulum izni ister, Mozilla bootstrap ekranını açar ve derleme + ilk açılış testini yürütür. Bootstrap sırasında Firefox for Desktop seçmelisin.

Elle adımları takip etmek istersen:

```bash
git clone https://github.com/kaandgnsh/Kuytu.git
cd Kuytu
bash scripts/gecko-checkout.sh
```

İlk aşamada sistem ve disk alanını kurulum başlamadan kontrol etmek için:

```bash
bash scripts/gecko-preflight.sh
```

Ardından Firefox kaynağını bootstrap et:

```bash
cd ~/src/kuytu-firefox-esr153
./mach bootstrap
```

Bootstrap seçiminde Firefox for Desktop seç. Kuytu deposuna dön ve ikon üretimi için librsvg kur:

```bash
sudo pacman -S librsvg
cd /path/to/Kuytu
bash scripts/gecko-build.sh
```

Derleme başarılı olduktan sonra `build-reports/gecko-build-manifest.txt` içinde upstream commit, mozconfig özeti ve araç zinciri bilgileri kaydedilir. Kuytu smoke test penceresi açılır. Pencereyi kapattığında derlenmiş uygulama `~/.local/share/kuytu/app` içine kopyalanır; bağımsız çalıştırıcı ve masaüstü başlatıcıları kurulur. Kurulum sonunda otomatik yerel doğrulama betiği çalışır. İstersen sonradan `bash scripts/gecko-verify-install.sh` komutuyla tekrar kontrol edebilirsin. Bundan sonra kaynak depo ve Firefox derleme çalışma ağacını silebilirsin. Uygulama menüsünden **Kuytu** ile aç. Başlatıcıları kaldırmak için `bash scripts/gecko-uninstall.sh` (profil verileri korunur).

İlk sürüm Firefox ESR motoru, Kuytu markası, ayrı kullanıcı profilleri, DNT/GPC, işletim sistemi temasını izleyen açık/koyu arayüz, yerel sekme grupları ve yerel konteyner sekmelerini etkinleştirir. Prism Download Manager, konteyner bazlı proxy/DNS, tek kullanımlık konteynerler ve özel imzalı güncelleme sistemi henüz tamamlanmamıştır. Mevcut Firefox/LibreWolf profillerine dokunulmaz.

## Eski Qt prototipini çalıştırma (hedef Gecko sürümü değil)

> Bu kurulum yönergeleri yalnızca mevcut QtWebEngine prototipine aittir. Firefox ESR/Gecko tabanlı Kuytu için geçerli kurulum yöntemi değildir.

Python 3.10+ ve venv desteği gerekir. Depo dizininde:

```bash
bash scripts/install-legacy-qt.sh
```

Bu eski Qt prototip kurulumunu `~/.local/share/kuytu/venv` içine yapar; Gecko tarayıcısını kurmaz. Uygulama menüsünde şu başlatıcıları oluşturur:

- Kuytu (Qt prototipi)
- Kuytu Qt — Normal
- Kuytu Qt — Sıkı
- Kuytu Qt — Pentest

Komut satırından:

```bash
~/.local/bin/kuytu-browser
~/.local/bin/kuytu-browser --mode normal
~/.local/bin/kuytu-browser --mode strict
~/.local/bin/kuytu-browser --mode pentest
~/.local/bin/kuytu-browser --private https://example.com
```

Kaldırmak için:

```bash
bash uninstall.sh
```

Ana kaldırıcı Gecko uygulama/runtime dosyalarını ve başlatıcıları kaldırır; Gecko profillerini ve indirmeleri korur.

## Derlenmiş Linux teslim paketi oluşturma

Gecko derlemesi ve yerel kurulum başarıyla tamamlandıktan sonra, kurulu uygulamadan taşınabilir kullanıcı kurulum arşivi oluştur:

```bash
bash scripts/gecko-package.sh
```

Varsayılan çıktı `release/Kuytu-Linux-x86_64-Firefox-ESR-153.9.0.tar.gz` ve SHA-256 kontrol dosyasıdır. Başka bir çıktı dizini verebilirsin. Arşivi alan Linux kullanıcısı açıp içindeki `install.sh` dosyasını çalıştırır; root yetkisi gerekmez. Paketleme yalnızca yerel kurulu ikiliyi arşivler, Firefox'u derlemez ve gerçek tarayıcı/gizlilik testinin yerine geçmez. Bu arşiv henüz CI tarafından üretilmiş veya imzalanmış resmi yayın değildir.

## Otomatik doğrulama

GitHub Actions, eski Qt prototipinin Python testlerini ve Gecko yardımcı betiklerinin ShellCheck/sözdizimi kontrollerini çalıştırır. `tests/test_gecko_launcher.sh` kurulu bir Firefox ikilisi yerine izole sahte ikili kullanarak normal/sıkı/pentest profillerinin birbirinden ayrılmasını, sıkı mod tercihlerinin doğru eklenmesini, URL aktarımını, gizli pencerenin geçici profil kullanmasını ve geçici profilin işlem bitince temizlenmesini sınar; geçersiz mod seçiminin reddini de kontrol eder. `tests/test_gecko_package.sh` ise sahte yerel ikiliyle release arşivi, SHA-256 dosyası, arşivden kurulum, masaüstü girdileri ve üç profilin başlatıcıya aktarılmasını uçtan uca kontrol eder. Bu test gerçek Gecko derlemesi, web gezinme, gizlilik sızıntısı veya eklenti uyumluluğu testi değildir. CI sonucu GitHub Actions sayfasından doğrulanmalıdır.

## Geliştirme

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -e .
./kuytu-browser
```

## Onaylanmış motor mimarisi ve geçiş durumu

- Hedef: Mozilla Firefox ESR kaynak kodu fork'u + Gecko.
- Kuytu bağımsız bir tarayıcıdır; Firefox eklentisi değildir.
- Mevcut QtWebEngine/Chromium kabuğu geçiş öncesi prototiptir ve hedef mimariyi temsil etmez.
- Gecko fork, Linux paketleri, güncelleme zinciri ve güvenlik kontrolleri tamamlanmadan ürünün hazır olduğu iddia edilmeyecektir.
- Onaylanmış ürün mimarisi ve gereksinimleri: [docs/PRODUCT_DECISIONS.md](docs/PRODUCT_DECISIONS.md).
- Eski QtWebEngine/Chromium uygulaması hedef mimari değildir; Gecko fork geçişi henüz tamamlanmış değildir.

**Gecko hedefi için tamamlanması gereken ana iş:** Firefox ESR kaynak kodunu fork etme, tekrarlanabilir Arch derlemesi, Kuytu markalama/arayüz geçişi, güncelleme zinciri ve güvenlik testleri. Diğer onaylı özelliklerin kapsamı ve varsayılanları [Ürün Kararları](docs/PRODUCT_DECISIONS.md) belgesindedir.

**Prototip güvenlik notu:** Mevcut Qt prototipinin DNT/GPC ve WebRTC kısıtları tam sızıntı koruması veya Tor kill-switch değildir. Sıkı mod Gecko RFP eşdeğeri parmak izi koruması sağlamaz. Pentest modu otomatik proxy başlatmaz ve test trafiğini yönlendirmez; yetkili test aracı olarak hazır kabul edilmemelidir.

## Eski prototipler

`extension/`, XPI, `web-ext`, Firefox Native Messaging ve `scripts/kuytu_profiles.py` içindeki LibreWolf profil yardımcıları eski Gecko prototipine aittir. QtWebEngine tabanlı Kuytu çalışma zamanında kullanılmaz. Taşınabilecek algoritmalar native modüllere aktarılacaktır.

## Lisans

Mozilla Public License 2.0. Ayrıntılar için [LICENSE](LICENSE).
