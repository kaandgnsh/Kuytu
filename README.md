# Kuytu

<p align="center">
  <strong>Gecko tabanlı, bağımsız Linux masaüstü tarayıcısı</strong><br>
  <sub>Firefox ESR kaynak kodu üzerine kurulu • Ayrı profiller • Kuytu markalaması</sub>
</p>

[English](README.en.md) · [Türkçe](README.tr.md)

Kuytu, Firefox/LibreWolf eklentisi veya başka bir tarayıcının teması değildir. Mozilla Firefox kaynak kodundan derlenen, kendi adı ve kullanıcı profilleri bulunan bağımsız bir tarayıcı projesidir. Hedef motor **Gecko**'dur.

> **Geliştirme durumu:** Gecko kaynak kodu sabit bir ESR sürümüne kilitlenmiştir; kurulum, derleme, doğrulama ve paketleme betikleri depodadır. Hazır, imzalanmış bir tarayıcı ikilisi veya yayımlanmış resmî Kuytu paketi henüz sunulmuyor. Gerçek web gezinme, gizlilik sızıntısı ve eklenti uyumluluğu testleri tamamlanmadan Kuytu kararlı veya güvenlik denetiminden geçmiş kabul edilmemelidir.
> **Kilitli upstream:** Firefox ESR `153.9.0` · `FIREFOX_153_9_0esr_RELEASE` · commit `ddb95fa1bb32e33d7ed8c6b615d83b0fb18eadd1` (`gecko/UPSTREAM.lock`).

## İçindekiler

- [Özellikler ve mevcut durum](#özellikler-ve-mevcut-durum)
- [Sistem gereksinimleri](#sistem-gereksinimleri)
- [Hızlı kurulum](#hızlı-kurulum)
- [Elle derleme: adım adım](#elle-derleme-adım-adım)
- [Tarayıcıyı kullanma](#tarayıcıyı-kullanma)
- [Kurulumu doğrulama ve paketleme](#kurulumu-doğrulama-ve-paketleme)
- [Sorun giderme](#sorun-giderme)
- [Eski Qt prototipi](#eski-qt-prototipi)
- [Geliştirme yol haritası](docs/ROADMAP.md)
- [Geliştirme ve mimari](#geliştirme-ve-mimari)
- [Lisans](#lisans)

## Özellikler ve mevcut durum

Tüm özelliklerin işaretli ilerleme listesi için [Geliştirme Yol Haritası](docs/ROADMAP.md) dosyasına bak.

### Gecko sürümünde yapılandırılmış olanlar

- Firefox ESR/Gecko kaynak kodu ve sürümü sabitlenmiş upstream commit.
- Kuytu markalama dosyaları, koyu arayüz CSS'i ve uygulama ikonu.
- Birbirinden ayrı **Normal**, **Sıkı** ve **Pentest** profilleri.
- Kapanışta geçici profil dizini silinen **Gizli** oturum başlatıcısı.
- Normal, Sıkı, Pentest ve Gizli için masaüstü menüsü girdileri.
- DNT/GPC ve diğer temel profil tercihleri; Sıkı profil için ek gizlilik tercihleri.
- Yerel Firefox sekme grupları ve konteyner sekmeleri.
- İlk kurulumda AMO üzerinden kurulacak eklentiler:
  - **uBlock Origin** — içerik/reklam engelleme.
  - **SponsorBlock** — YouTube sponsor bölümlerini atlama.
  - **Gesturefy** — fare hareketleri.
  - **Web Archives** — arşivlenmiş sayfa kopyalarına erişim.
  - **Rein: Remove YouTube Suggestions** — YouTube öneri arayüzünü özelleştirme.
  - **Prism Download Manager** — resmi AMO eklentisi imzalı olarak normal kurulumla sunulur; native host ve Kuytu'ya ait Prism uygulama fork'u henüz tamamlanmadı.

Eklentiler Firefox'un resmi Add-ons sitesi üzerinden normal kurulum yöntemiyle yüklenir; kullanıcı bunları kapatabilir veya kaldırabilir. Prism eklentisi de aynı şekilde AMO'dan imzalı kurulur; Firefox imza denetimi devre dışı bırakılmaz. İlk açılışta internet bağlantısı gerekir. Eklentilerin istediği site izinlerini ve gizlilik politikalarını ayrıca incele. Kuytu bu eklentilerin geliştiricisi değildir.

### Yerel Siber Güvenlik Araçları

Security Tools paneli Kali/BlackArch ve Debian/Arch ailesini algılar; Nmap, Wireshark, Burp Suite, ZAP, FFUF, Gobuster, SQLmap, Hydra, John, Hashcat, Metasploit, Nuclei ve diğer araçların PATH durumunu listeler. Yerel paket veritabanından sürüm bilgisi gösterebilir; eksik araçlar için APT/Pacman komutunu yalnızca önizler. Araç Yardımcısı seçili araç için kısa rehber ve güvenli başlangıç komutu üretir; aktif ağ örnekleri loopback ile sınırlıdır ve hiçbir komut çalıştırılmaz. Hydra için ayrıca loopback laboratuvar yardımcısı bulunur. Kali/BlackArch SSH envanter denetimi, kullanıcının SSH config takma adı ve strict host-key doğrulamasıyla kullanılabilir; bu bir VM yöneticisi veya uzak araç çalıştırma sistemi değildir. Kali/BlackArch gerçek sistem testi, VM yaşam döngüsü ve araçları güvenli çalıştırma henüz tamamlanmamıştır. Ayrıntılar: [Security Tools mimarisi](docs/SECURITY_TOOLS.md).

### Henüz tamamlanmamış veya doğrulanmamış olanlar

- Prism uygulamasının Kuytu fork'u, native host kurulumu ve gerçek indirme devri. AMO eklentisinin imzalı kurulum politikası eklendi; tek başına çalışan entegrasyon değildir.
- Konteyner başına proxy/DNS/indirme konumu ve tek kullanımlık konteyner temizliği.
- Dört bölmeli çalışma alanı.
- İşletim sistemi güç tasarrufu durumunu algılayıp otomatik enerji tasarrufu açma.
- Kuytu'ya özel imzalı güncelleme ve güvenlik güncellemesi akışı.
- Gecko üzerinde özel Kuytu uzantı/özelliklerinin tamamının entegrasyonu.
- Gerçek kullanım, GPU/video hızlandırma, DRM/codec, sandbox, TLS/CA ve gizlilik sızıntısı testleri.

Aşağıdaki eski Qt prototipinin özellik listesi Gecko sürümünün özelliği olarak değerlendirilmemelidir.

## Sistem gereksinimleri

İlk hedef **CachyOS/Arch Linux, x86_64** sistemlerdir.

| Kaynak | Gereksinim / öneri |
|---|---|
| İşletim sistemi | Arch Linux veya CachyOS |
| Mimari | x86_64 (ilk paketleme betiği yalnızca x86_64 arşivi üretir) |
| RAM | En az 8 GiB; daha fazlası önerilir |
| Disk | Kaynak checkout için en az 45 GiB boş alan; checkout sonrasında derleme için ayrıca en az 20 GiB boş alan |
| İnternet | Firefox kaynağı, Mozilla bootstrap bağımlılıkları ve AMO eklentileri için gerekli |
| Araçlar | Git, Python 3, Rust/Cargo ve Mozilla bootstrap tarafından kurulan derleme araçları |

Disk alanı kontrolleri ayrı aşamalarda yapılır. Rahat bir ilk kurulum için işlem başlamadan önce yaklaşık **65 GiB veya daha fazla boş alan** ayır. Derleme uzun sürebilir; bilgisayarın kapanmasını veya uykuya geçmesini engelle.

## Hızlı kurulum

Depoyu indir ve tek komutla ilk kurulum/derlemeyi başlat:

```bash
git clone https://github.com/kaandgnsh/Kuytu.git
cd Kuytu
bash scripts/gecko-setup.sh
```

`bash install.sh` aynı Gecko kurulum sihirbazına yönlendiren kısa uyumluluk girişidir. İlk çalıştırmada Mozilla bootstrap etkileşimlidir; **Firefox for Desktop** seçimini yapmalı ve gösterilen sistem paketi/lisans işlemlerini inceleyerek onaylamalısın. Tamamlandıktan sonra kaynak checkout, markalama overlay'i, derleme, ilk açılış denemesi, kullanıcı kurulumu ve kurulum doğrulaması otomatik yürütülür.

Sihirbaz sırasıyla:

1. Linux sürümünü, araçları ve boş disk alanını kontrol eder.
2. Firefox ESR kaynak kodunu `~/src/kuytu-firefox-esr153` dizinine indirir ve kilitli commit'i doğrular.
3. Kuytu ikonlarını üretmek için `librsvg` yoksa kurulum izni ister.
4. Mozilla'nın `./mach bootstrap` sihirbazını açar. Seçim ekranında **Firefox for Desktop** seç.
5. Kuytu markalama ve profil yapılandırmasını uygular.
6. Firefox'u derler ve geçici profil ile ilk açılış denemesi yapar.
7. İlk açılış penceresini kapattıktan sonra uygulamayı kullanıcı dizinine kurar ve kurulumu doğrular.

Bootstrap veya paket yöneticisi bir onay istediğinde ekrandaki paketleri ve lisansları okuyup kendin onayla. Kurulum betiği sistem paketlerini sessizce yüklemez.

Kurulum tamamlandığında Kuytu'yu uygulama menüsünden veya şu komutla başlat:

```bash
~/.local/bin/kuytu
```

## Elle derleme: adım adım

Hızlı kurulum yerine her aşamayı kendin yönetmek istiyorsan aşağıdaki sırayı izle. Komutlar CachyOS/Arch içindir.

### 1. Gerekli temel araçları ve depoyu hazırla

```bash
sudo pacman -S --needed git python rust cargo librsvg
git clone https://github.com/kaandgnsh/Kuytu.git
cd Kuytu
```

Mozilla'nın Firefox derleme bağımlılıklarının tamamı bu kısa paket listesiyle sınırlı değildir. Eksik derleme araçları için bir sonraki aşamadaki Mozilla bootstrap sihirbazını kullan.

Depo konumunu bir değişkende sakla; sonraki adımlarda kaynak dizini ile Kuytu deposunu karıştırmamak için bu değişkeni kullanacağız:

```bash
export KUYTU_REPO="$PWD"
```

### 2. Makineyi ve disk alanını kontrol et

```bash
bash scripts/gecko-preflight.sh
```

Bu kontrol sistem türünü, mimariyi, temel araçları, RAM bilgisini ve kaynak indirme alanını inceler. Sistem üzerinde paket kurmaz veya kaynak indirmez.

### 3. Sabitlenmiş Firefox ESR kaynağını indir

```bash
bash scripts/gecko-checkout.sh
```

Kaynak kodu varsayılan olarak şu dizine indirilir:

```text
~/src/kuytu-firefox-esr153
```

Betik, `gecko/UPSTREAM.lock` dosyasındaki ESR sürümünü ve tam Git commit SHA değerini doğrular. Kaynak depo Kuytu deposunun içine klonlanmaz. Farklı bir hedef dizin kullanmak istersen:

```bash
bash scripts/gecko-checkout.sh "$HOME/src/kuytu-firefox-esr153"
```

Hedef dizin zaten varsa betik üzerine yazmayı reddeder.

### 4. Mozilla derleme ortamını kur

```bash
cd "$HOME/src/kuytu-firefox-esr153"
./mach bootstrap
```

- Seçim ekranında **Firefox for Desktop** seç.
- Mozilla'nın gösterdiği bağımlılıkları ve lisans koşullarını incele.
- İstenen paket kurulumlarını onayla.
- İşlem hata verirse terminaldeki ilk hata mesajını ve ilgili çıktıyı sakla.

Bootstrap işlemi tamamlanınca Kuytu deposuna dön:

```bash
cd "$KUYTU_REPO"
```

### 5. Kuytu'yu derle

```bash
bash scripts/gecko-build.sh
```

Bu betik:

1. Firefox kaynak deposunun kilitli commit'te olduğunu doğrular.
2. Derleme için en az 20 GiB boş alan kontrolü yapar.
3. Kuytu markalama dosyalarını Firefox kaynak ağacına uygular.
4. Depodaki `gecko/mozconfig` ayarlarıyla `./mach build` çalıştırır.
5. Derleme bilgilerini `build-reports/gecko-build-manifest.txt` dosyasına yazar.
6. Derlenmiş tarayıcıyı geçici gizli profille açarak ilk açılış denemesi yapar.
7. Tarayıcı penceresini kapattığında uygulamayı kurar ve kurulum doğrulamasını çalıştırır.

**Önemli:** İlk derleme uzun sürebilir ve yüksek CPU, RAM ve disk kullanır. Terminali kapatma. Derleme sırasında hata olursa yalnızca son satırları değil, hatanın başladığı ilk bölümü de kaydet.

Sadece derlemek, smoke test penceresini açmamak ve kurulum yapmamak için:

```bash
bash scripts/gecko-build.sh --build-only
```

Bu seçenek yalnızca derleme ve manifest aşamasını yürütür. Tarayıcıyı kurmaz. Daha sonra normal komutla çalıştırırsan derleme yeniden yapılabilir; başarılı bir derlemeden sonra kurulum için:

```bash
bash scripts/gecko-install.sh
bash scripts/gecko-verify-install.sh
```

### 6. Derleme çıktısı nerede?

Firefox derleme ağacı varsayılan olarak:

```text
~/src/kuytu-firefox-esr153/
```

Kurulmuş tarayıcı ve çalışma dosyaları:

```text
~/.local/share/kuytu/app/
~/.local/share/kuytu/runtime/
```

Kullanıcı profilleri:

```text
~/.config/kuytu/profiles/default/
~/.config/kuytu/profiles/strict/
~/.config/kuytu/profiles/pentest/
```

Derleme manifesti:

```text
Kuytu deposu/build-reports/gecko-build-manifest.txt
```

Kaynak ve derleme dizinini, kurulumun başarılı olduğunu doğrulamadan silme. Kurulumdan sonra tarayıcı uygulaması kaynak ağacından bağımsız olarak `~/.local/share/kuytu/app` içinden çalıştırılır.

## Tarayıcıyı kullanma

### Başlatma seçenekleri

```bash
# Günlük kullanım
~/.local/bin/kuytu

# Sıkı gizlilik profili
~/.local/bin/kuytu --mode strict

# Yetkili güvenlik testleri için ayrı profil
~/.local/bin/kuytu --mode pentest

# Geçici gizli oturum
~/.local/bin/kuytu --private

# Bir adres aç
~/.local/bin/kuytu https://example.com

# Belirli profille adres aç
~/.local/bin/kuytu --mode strict https://example.com
```

| Mod | Profil davranışı |
|---|---|
| Normal | Günlük gezinme için kalıcı, ayrı profil |
| Sıkı | Ek gizlilik tercihleri bulunan ayrı, kalıcı profil |
| Pentest | Normal profilden ayrı, kalıcı profil |
| Gizli | Geçici profil dizini; tarayıcı süreci kapandığında silinir |

Gizli mod, ağ trafiğini anonimleştirmez; internet servis sağlayıcısından, ziyaret edilen sitelerden veya ağ yöneticisinden etkinliği gizlemez. Pentest profili otomatik proxy başlatmaz, trafik yakalamaz veya hedef kapsamını denetlemez. Yalnızca izinli testlerde ayrı tarayıcı profili olarak kullanılmalıdır.

### Profillerin konumu ve yedeklenmesi

Profil verileri `~/.config/kuytu/profiles/` altında tutulur. Yer imleri, oturumlar ve diğer tarayıcı verileri önemliyse bu klasörü düzenli olarak yedekle. Profilleri sıfırlamak veya silmek tarama verilerinin kaybolmasına neden olur.

Kuytu kaldırıldığında profiller ve indirmeler varsayılan olarak korunur.

## Kurulumu doğrulama ve paketleme

Kurulumdan sonra doğrulamayı istediğin zaman tekrar çalıştırabilirsin:

```bash
bash scripts/gecko-verify-install.sh
```

Bu kontrol uygulama dosyasını, kilitli upstream commit bilgisini, profil yapılandırmalarını ve masaüstü başlatıcılarını denetler. Tarayıcıda gerçek web sitesi açıldığını, eklentilerin çalıştığını veya gizlilik sızıntısı olmadığını kanıtlamaz.

### Taşınabilir kullanıcı kurulum arşivi üretme

Gecko derlemesi ve kurulumu başarıyla tamamlandıktan sonra:

```bash
bash scripts/gecko-package.sh
```

Varsayılan olarak `release/` dizinine bir `.tar.gz` arşivi ve SHA-256 kontrol dosyası üretir. Başka çıktı dizini vermek mümkündür:

```bash
bash scripts/gecko-package.sh "$HOME/kuytu-release"
```

Arşivi alan kullanıcı:

```bash
tar -xzf Kuytu-Linux-x86_64-Firefox-ESR-*.tar.gz
cd Kuytu-Linux-x86_64-Firefox-ESR-*
bash install.sh
```

SHA-256 doğrulaması için arşivin bulunduğu dizinde:

```bash
sha256sum -c Kuytu-Linux-x86_64-Firefox-ESR-*.tar.gz.sha256
```

Paketleme betiği Firefox'u yeniden derlemez; makinede önceden derlenmiş ve kurulmuş uygulamayı arşivler. Üretilen arşiv şu an otomatik CI yayını veya imzalanmış resmi sürüm değildir.

### Kuytu'yu kaldırma

Depo dizininden:

```bash
bash uninstall.sh
```

Bu işlem Kuytu uygulama/runtime dosyalarını ve masaüstü başlatıcılarını kaldırır. **Kullanıcı profillerini, indirmeleri ve Firefox kaynak/derleme dizinini silmez.** Profilleri ayrıca silmek istersen önce yedek al, sonra `~/.config/kuytu/profiles/` dizinini kendin kaldır.

## Sorun giderme

- **Yetersiz disk alanı:** Kaynak checkout için 45 GiB, derleme aşamasında ayrıca 20 GiB boş alan gerekir. Büyük geçici dosyaları temizle veya kaynak dizini için daha geniş bir disk seç.
- **Kaynak SHA uyuşmazlığı:** Kaynak ağacının `gecko/UPSTREAM.lock` içindeki commit'te olması gerekir. Rastgele ESR branch'ine geçme. Mevcut kaynak dizinini silmeden önce içindeki kendi değişikliklerini yedekle.
- **`mach bootstrap` başarısız:** Mozilla bootstrap çıktısındaki eksik paket/araç bilgisini incele; desteklenen Arch tabanlı sistemde gerekli bağımlılıkları kurup bootstrap'ı tekrar çalıştır.
- **`rsvg-convert` bulunamadı:** `sudo pacman -S --needed librsvg` komutunu çalıştır.
- **Derleme sırasında Rust/Cargo hatası:** `rustc --version` ve `cargo --version` çıktısını kontrol et; bootstrap işleminin aynı Firefox kaynak dizininde tamamlandığından emin ol.
- **Tarayıcı başlatılamıyor:** Önce `bash scripts/gecko-verify-install.sh` çalıştır. Terminalden `~/.local/bin/kuytu` komutunu başlatıp tam hata çıktısını incele.
- **Eklentiler yüklenmiyor:** İlk açılışta internet erişimini kontrol et. AMO erişimi veya eklentinin Firefox ESR uyumluluğu sorun çıkarabilir.
- **Masaüstü menüsünde görünmüyor:** Oturumu yenile veya `update-desktop-database ~/.local/share/applications` komutunu çalıştır.

Hata bildirirken işletim sistemi/sürümünü, RAM ve boş disk miktarını, çalıştırdığın komutu ve hatanın ilk görüldüğü yerden itibaren terminal çıktısını ekle. Gizli anahtar, çerez, oturum belirteci veya kişisel veri paylaşma.

## Eski Qt prototipi

> **Bu bölüm hedef Gecko tarayıcısının kurulumu değildir.** Yalnızca depoda tutulan eski QtWebEngine prototipini çalıştırmak içindir.

Python 3.10+ ve venv desteğiyle:

```bash
bash scripts/install-legacy-qt.sh
```

Komut satırı:

```bash
~/.local/bin/kuytu-browser
~/.local/bin/kuytu-browser --mode normal
~/.local/bin/kuytu-browser --mode strict
~/.local/bin/kuytu-browser --mode pentest
~/.local/bin/kuytu-browser --private https://example.com
```

Bu prototip Gecko motorunu içermez ve Gecko sürümünün özelliklerini doğrulamak için kullanılamaz.

## Otomatik Gecko derlemesi (GitHub Actions)

Yerel makinede ilk kurulum ve derleme için `bash scripts/gecko-setup.sh` kullan. Mevcut bootstrap ortamında yalnızca derlemek için `bash scripts/gecko-build.sh --build-only` komutunu çalıştır.

Tam Firefox/Gecko derlemesini GitHub Actions üzerinden isteğe bağlı çalıştırmak için:

1. Kuytu deposunda **Settings → Actions → Runners → New self-hosted runner** yoluyla kendi Arch/CachyOS x86_64 makinen için bir self-hosted runner ekle.
2. Runner'ı **aynı Linux kullanıcı hesabıyla** çalıştır; ek runner etiketi olarak `kuytu-gecko-builder` ver. Varsayılan `linux` ve `x64` etiketleri de kalmalı.
3. Bu hesapta bir kez `bash scripts/gecko-checkout.sh --yes` çalıştır; ardından `~/src/kuytu-firefox-esr153` içinde `./mach bootstrap` komutunu başlatıp **Firefox for Desktop** seç. `librsvg` ve en az 20 GiB derleme boş alanı hazır olmalı.
4. GitHub deposunda **Actions → Gecko Build → Run workflow** seç.

Workflow sabitlenmiş upstream commit'i ve araçları kontrol eder, Gecko'yu derler, kurar/doğrular, taşınabilir `.tar.gz` arşivi ve SHA-256 dosyası üretir. Bunları `gecko-build-manifest.txt` ile birlikte Actions artifact olarak yükler. Workflow gerçek derleme yaptığı için runner makinesi açık ve çevrimiçi olmalıdır; Mozilla bootstrap ilk seferde etkileşimli olarak hazırlanır.

Normal `CI` workflow'u betik/sözdizimi/yardımcı testlerini çalıştırır; GitHub'ın standart barındırılan runner'ında tam Firefox derlemesi yapmaz. **Gecko Build** workflow'u ise yalnızca yukarıdaki etiketlerle kayıtlı self-hosted runner üzerinde çalışır. Runner kurulu değilse iş beklemede kalır; bu otomatik olarak başarılı bir derleme yapıldığı anlamına gelmez.

Dokümantasyonun kilitli sürüm ve gerçek betiklerle eşleştiğini denetlemek için:

```bash
python3 scripts/check-gecko-docs.py
```

## Geliştirme ve mimari

- **Hedef:** Mozilla Firefox ESR kaynak kodu + Gecko.
- **Bağımsız uygulama:** Firefox/LibreWolf eklentisi veya QtWebEngine sarmalayıcısı değildir.
- **Sürüm sabitleme:** Kullanılan upstream sürüm ve tam commit `gecko/UPSTREAM.lock` dosyasında tutulur. Güncel ESR sürümüne geçiş ayrıca incelenip test edilmelidir.
- **Markalama ve yapılandırma:** `gecko/` ve `icon/` altında.
- **Kurulum/derleme betikleri:** `scripts/gecko-*.sh`.
- **Otomatik testler:** `tests/` ve `.github/workflows/ci.yml`.

Normal CI, yardımcı betiklerin sözdizimi ve sahte tarayıcı ikilisiyle yapılan bazı kurulum/başlatıcı/paketleme testlerini çalıştırır. Bu testler gerçek Firefox derlemesi, web gezinme, eklenti uyumluluğu, gizlilik sızıntısı veya güvenlik denetimi değildir. Tam kaynak derlemesi ayrı `.github/workflows/gecko-build.yml` workflow'unda, hazırlanmış self-hosted runner üzerinde elle başlatılır. Güncel CI durumunu GitHub Actions sekmesinden kontrol et.

Eski `extension/`, XPI, `web-ext`, Native Messaging ve QtWebEngine kodları hedef Gecko uygulamasına entegre edilmiş tamamlanmış özellikler olarak değerlendirilmemelidir. Ürün kapsamı ve onaylanmış teknik kararlar için [Ürün Kararları](docs/PRODUCT_DECISIONS.md) belgesine bak.

## Lisans

Kuytu'nun lisansı [Mozilla Public License 2.0](LICENSE)'dır. Firefox kaynak kodu ve üçüncü taraf bileşenler kendi lisanslarına tabidir. AMO eklentilerinin lisansları sırasıyla uBlock Origin GPL-3.0-only, SponsorBlock LGPL-3.0-only, Gesturefy GPL-3.0-only, Web Archives GPL-3.0-only ve Rein MPL-2.0'dır. Üçüncü taraf projelerin telif ve lisans bildirimleri korunmalıdır.
