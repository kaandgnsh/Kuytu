<p align="center">
  <img src="icon/png/128.png" width="112" alt="Kuytu logosu">
</p>

<h1 align="center">Kuytu</h1>

<p align="center">
  <strong>Firefox ESR kaynağından derlenen, gizliliği öne alan Linux masaüstü tarayıcısı.</strong><br>
  <sub>Gecko motoru · her konteynere ayrı bağlantı · yerel yapay zekâ · KDE Plasma'ya uyumlu</sub>
</p>

<p align="center"><a href="README.md">English</a> · <strong>Türkçe</strong></p>

<p align="center"><a href="#windows"><strong>⬇ Windows</strong></a> · <a href="#arch-cachyos-manjaro"><strong>⬇ Arch</strong></a> · <a href="#debian-ubuntu-mint-kali"><strong>⬇ Debian / Ubuntu</strong></a> · <a href="#her-linux-appimage"><strong>⬇ AppImage</strong></a> · <a href="https://github.com/kaandgnsh/Kuytu/releases/tag/v0.9.0">bütün dosyalar</a></p>

![Wikimedia Commons'tan bir tabloyla Kuytu'nun yeni sekme sayfası](docs/images/kuytu-yeni-sekme.png)

Kuytu kendi başına bir tarayıcıdır; eklenti ya da tema değildir. Mozilla Firefox ESR kaynağından derlenir. Profilleri, başlangıç sayfası, ayarları, menüleri ve yan panelleri kendisinindir. Arayüzü Türkçe ve İngilizcedir.

> **Durum: geliştiriliyor.** [0.9.0 sürümünde](https://github.com/kaandgnsh/Kuytu/releases/tag/v0.9.0) Linux paketleri ve gerçek bir bilgisayarda henüz denenmemiş bir Windows deneme sürümü var. Özellikler gerçek tarayıcıda denendi, neyin denenip denenmediği [yol haritasında](docs/ROADMAP.md) yazar. **Kuytu'yu bağımsız olarak kimse denetlemedi.** Güvenliğin anonim kalmana bağlıysa Tor Browser kullan.

## İçindekiler

- [Neler yapar](#neler-yapar)
- [Dosyayı indir](#dosyayı-indir)
- [Kurulum](#kurulum)
  - [Windows](#windows)
  - [Arch, CachyOS, Manjaro](#arch-cachyos-manjaro)
  - [Debian, Ubuntu, Mint, Kali](#debian-ubuntu-mint-kali)
  - [Her Linux: AppImage](#her-linux-appimage)
  - [Her Linux: Flatpak](#her-linux-flatpak)
  - [Her Linux: tek kullanıcılık arşiv](#her-linux-tek-kullanıcılık-arşiv)
  - [Kaynaktan derleme](#kaynaktan-derleme)
- [İsteğe bağlı güvenlik araçları](#isteğe-bağlı-güvenlik-araçları)
- [Kullanım](#kullanım)
- [Gizlilik: Kuytu nerelere bağlanır](#gizlilik-kuytu-nerelere-bağlanır)
- [Güncelleme ve kaldırma](#güncelleme-ve-kaldırma)
- [Derleme ve paketleme](#derleme-ve-paketleme)
- [Sorun giderme](#sorun-giderme)
- [Nasıl kurulu](#nasıl-kurulu)
- [Katkı](#katkı)
- [Lisans ve markalar](#lisans-ve-markalar)

## Neler yapar

Her özelliğin **Ayarlar > Özellikler** içinde kendi anahtarı vardır. Resimli tam liste: [docs/FEATURES.tr.md](docs/FEATURES.tr.md).

| | |
|---|---|
| **Gizlilik** | Telemetri, deney ve çökme bildirimi yok. İzleyiciler engellenir, çerez pencereleri reddedilir ya da gizlenir, üçüncü taraf çerezleri siteye göre ayrılır, istersen site kapanınca çerezleri silinir. Taklit site adlarında ve sayfanın panoya koyduğu zararlı komutlarda uyarır. |
| **Bağlantı** | Her konteyner, sekme ya da gizli pencere doğrudan, kendi vekil sunucundan veya Tor'dan (Snowflake ve obfs4 köprüleri dahil) çıkabilir. Vekil sunucu düşerse sayfa açılmaz; doğrudan bağlantıya geçilmez. |
| **Düzen** | Parolalanabilen çalışma alanları, sekme grupları, ağaç sekmeler, yan yana dört sekmeye kadar, kendi penceresinde açılan site uygulamaları, tek kullanımlık konteynerler, eski sekmelerin kaydı. |
| **Yapay zekâ, senin koşullarınla** | Claude, ChatGPT, Gemini ve diğerleri ya da kendi bilgisayarındaki model (Ollama, LM Studio, llama.cpp) için yan panel. "Bu sayfayı göster" açık sayfayı sohbete yazar, sen gönderirsin. İstersen şifreli bir hafıza okuduğun sayfaları bulur. |
| **Verilerin** | Tek dosyada şifreli yedek, hesap olmadan kendi klasörünle eşitleme, Firefox, Brave, Chrome ve diğer Chromium tarayıcılarından aktarma. |
| **Rahatlık** | Koyu sayfalar, siteye özel yazı tipi ve video hızı, sekmeye özel ses ve ses çıkışı, odak modu, sayfa izleme, sonra oku, RSS akışları, [Prism](docs/PRISM_INTEGRATION.md) indirmeleri için panel. |
| **Siber güvenlik** *(isteğe bağlı)* | İzinli testler için panel: sayfa denetimi, çözücü, trafik yakalama, tarama, bulgular ve müşteri raporu. [Sen istemeden kurulmaz.](#isteğe-bağlı-güvenlik-araçları) |

![Sekme gruplarıyla yan yana dört sekme](docs/images/kuytu-bolunmus-ekran.png)

<details>
<summary><strong>Diğer resimler</strong></summary>

![Ayarlar > Özellikler](docs/images/kuytu-ozellikler.png)

![Gizli pencerede Tor](docs/images/kuytu-gizli-baglanti.png)

![Yerel model açık sayfayı özetliyor](docs/images/kuytu-yapay-zeka.png)

![Kendi koyu teması olmayan bir sayfa](docs/images/kuytu-koyu-sayfa.png)

</details>

## Dosyayı indir

Hepsi x86_64 içindir. Özetler: [SHA256SUMS](https://github.com/kaandgnsh/Kuytu/releases/download/v0.9.0/SHA256SUMS).

| Sistem | Dosya | Boyut |
|---|---|---|
| Windows 10/11 *(deneme sürümü)* | [zip](https://github.com/kaandgnsh/Kuytu/releases/download/v0.9.0/Kuytu-Windows-x86_64-0.9.0-ESR-153.9.0.zip) | 115 MB |
| Arch, CachyOS, Manjaro | [pkg.tar.zst](https://github.com/kaandgnsh/Kuytu/releases/download/v0.9.0/kuytu-bin-0.9.0-1-x86_64.pkg.tar.zst) | 113 MB |
| Debian 13, Ubuntu 24.04 veya yenisi, Mint, Kali | [deb](https://github.com/kaandgnsh/Kuytu/releases/download/v0.9.0/kuytu_0.9.0_amd64.deb) | 94 MB |
| Her Linux, tek dosya | [AppImage](https://github.com/kaandgnsh/Kuytu/releases/download/v0.9.0/Kuytu-0.9.0-x86_64.AppImage) | 120 MB |
| Her Linux, Flatpak | [flatpak](https://github.com/kaandgnsh/Kuytu/releases/download/v0.9.0/Kuytu-0.9.0-x86_64.flatpak) | 77 MB |
| Her Linux, tek kullanıcı için | [tar.gz](https://github.com/kaandgnsh/Kuytu/releases/download/v0.9.0/Kuytu-Linux-x86_64-0.9.0-ESR-153.9.0.tar.gz) | 131 MB |

Debian 13, Arch ve CachyOS'ta denendi. Diğer sistemlerde de çalışması beklenir, ama kimse denemedi.

## Kurulum

### Windows

1. [Python 3.12 veya yenisini](https://www.python.org/downloads/windows/) kur, **Add python.exe to PATH** kutusunu işaretle.
2. [Zip arşivinin](https://github.com/kaandgnsh/Kuytu/releases/download/v0.9.0/Kuytu-Windows-x86_64-0.9.0-ESR-153.9.0.zip) tamamını bir klasöre çıkar.
3. `install.cmd` dosyasına çift tıkla. Yönetici izni gerekmez. [Güvenlik araçlarını](#isteğe-bağlı-güvenlik-araçları) isteyip istemediğini sorar; varsayılan yanıt hayırdır.
4. **Kuytu**'yu Başlat menüsünden aç, `firefox.exe` ile değil.

Dosyalar imzalı değil. SmartScreen uyarırsa **Ek bilgi > Yine de çalıştır** seç. Sürüm Wine'da çalıştı, gerçek bir Windows bilgisayarda hiç denenmedi: [ne çalışıyor, ne çalışmıyor (İngilizce)](docs/WINDOWS.md).

Kaldırma: aynı klasörde `uninstall.cmd` dosyasını çalıştır. Profiller kalır.

### Arch, CachyOS, Manjaro

```bash
curl -LO https://github.com/kaandgnsh/Kuytu/releases/download/v0.9.0/kuytu-bin-0.9.0-1-x86_64.pkg.tar.zst
sudo pacman -U kuytu-bin-0.9.0-1-x86_64.pkg.tar.zst
```

Kaldırma: `sudo pacman -R kuytu-bin`

### Debian, Ubuntu, Mint, Kali

```bash
curl -LO https://github.com/kaandgnsh/Kuytu/releases/download/v0.9.0/kuytu_0.9.0_amd64.deb
sudo apt install ./kuytu_0.9.0_amd64.deb
```

Kaldırma: `sudo apt remove kuytu`

### Her Linux: AppImage

```bash
curl -LO https://github.com/kaandgnsh/Kuytu/releases/download/v0.9.0/Kuytu-0.9.0-x86_64.AppImage
chmod +x Kuytu-0.9.0-x86_64.AppImage
./Kuytu-0.9.0-x86_64.AppImage
```

Kaldırma: dosyayı sil.

### Her Linux: Flatpak

```bash
curl -LO https://github.com/kaandgnsh/Kuytu/releases/download/v0.9.0/Kuytu-0.9.0-x86_64.flatpak
flatpak install --user Kuytu-0.9.0-x86_64.flatpak
flatpak run io.github.kaandgnsh.Kuytu
```

Flatpak'ta Prism yoktur; sistemdeki Tor'a ve Docker'a erişemez. Kaldırma: `flatpak uninstall --user io.github.kaandgnsh.Kuytu`

### Her Linux: tek kullanıcılık arşiv

Ev klasörüne kurulur, yönetici izni gerekmez. Yalnızca bu tür `kuytu --update` ile kendini günceller.

```bash
curl -LO https://github.com/kaandgnsh/Kuytu/releases/download/v0.9.0/Kuytu-Linux-x86_64-0.9.0-ESR-153.9.0.tar.gz
tar -xzf Kuytu-Linux-x86_64-0.9.0-ESR-153.9.0.tar.gz
bash Kuytu-Linux-x86_64-0.9.0-ESR-153.9.0/install.sh
```

Sonra uygulama menüsünden **Kuytu**'yu aç ya da `~/.local/bin/kuytu` komutunu çalıştır.

Kaldırma:

```bash
curl -LO https://raw.githubusercontent.com/kaandgnsh/Kuytu/main/scripts/gecko-uninstall.sh
bash gecko-uninstall.sh
```

### Kaynaktan derleme

| | |
|---|---|
| Sistem | Arch Linux ya da CachyOS'ta denendi. Windows için: [docs/WINDOWS.md](docs/WINDOWS.md) (İngilizce). |
| Bellek | En az 8 GiB, 16 GiB daha iyi |
| Disk | İlk kaynak indirme için 45 GiB, derleme için 20 GiB daha boş alan. Toplam 65 GiB ayır. |
| Süre | İlk derleme, işlemciye göre bir saatten kısa sürebilir ya da birkaç saat alabilir. |

```bash
git clone https://github.com/kaandgnsh/Kuytu.git
cd Kuytu
bash scripts/gecko-setup.sh
```

Bu tek komut bilgisayarı denetler, sabitlenmiş Firefox kaynağını `~/src/kuytu-firefox-esr153` klasörüne indirir, Mozilla'nın hazırlık sihirbazını açar, tarayıcıyı derler, denemek için bir kez açar ve kullanıcına kurar. Kurulumun tamamlanması için deneme penceresini kapat.

- Mozilla'nın sihirbazı sorunca **Firefox for Desktop** seç. Onaylamadan önce gösterdiği paketleri ve lisansları oku.
- Betik [güvenlik araçlarını](#isteğe-bağlı-güvenlik-araçları) isteyip istemediğini sorar. Varsayılan yanıt hayırdır.
- Senin onayladığın paketler dışında sisteme bir şey kurulmaz.

Sonra uygulama menüsünden **Kuytu**'yu aç ya da `~/.local/bin/kuytu` komutunu çalıştır.

<details>
<summary><strong>Aynısı, adım adım</strong></summary>

```bash
bash scripts/gecko-preflight.sh            # bilgisayarı denetle, hiçbir şeyi değiştirme
bash scripts/gecko-checkout.sh             # sabitlenmiş kaynağı indir ve commit'ini doğrula
(cd ~/src/kuytu-firefox-esr153 && ./mach bootstrap)
bash scripts/gecko-build.sh --build-only   # derle
bash scripts/gecko-install.sh              # bu kullanıcıya kur
bash scripts/gecko-verify-install.sh       # kurulumu denetle
```

</details>

## İsteğe bağlı güvenlik araçları

Kuytu bunlar olmadan kurulur. Araçlar, sistemleri **sahibinin izniyle** test edenler içindir.

| Kurulum türü | Araçları ekleme |
|---|---|
| Windows | `install.cmd` dosyasını yeniden çalıştır ve `y` yanıtını ver; terminalde `install.cmd --without-security` kaldırır |
| Arch | [bu paketi](https://github.com/kaandgnsh/Kuytu/releases/download/v0.9.0/kuytu-security-0.9.0-1-x86_64.pkg.tar.zst) indir, sonra `sudo pacman -U kuytu-security-0.9.0-1-x86_64.pkg.tar.zst` |
| Debian, Ubuntu | [bu paketi](https://github.com/kaandgnsh/Kuytu/releases/download/v0.9.0/kuytu-security_0.9.0_all.deb) indir, sonra `sudo apt install ./kuytu-security_0.9.0_all.deb` |
| Tek kullanıcılık arşiv | çıkardığın klasörde `bash install.sh --with-security`; `--without-security` kaldırır |
| Kaynaktan | `bash scripts/gecko-install.sh --with-security`; `--without-security` kaldırır |
| AppImage, Flatpak | olmuyor |

Eklemeden ya da kaldırmadan önce Kuytu'yu kapat.

| | Araçsız | Araçlı |
|---|---|---|
| Güvenlik paneli, araç çubuğu düğmesi, menü girişleri | yok | var |
| Ayrı Pentest profili (`kuytu --mode pentest`) | yok | var |
| Yerel hizmet | yalnızca Tor, pil ve bağlantı denemesi | ayrıca yakalama, tarama, işler ve raporlar |

Güncelleme seçimini korur. Araçları kaldırmak iş klasörlerini ve Pentest profilini silmez.

Nmap, Nuclei, mitmproxy ya da Docker gibi programlar dahil değildir. Panel kurulu olanları bulur, diğerlerinin kurulumunu terminalinde başlatabilir. Etkin testler yalnızca listeye yazdığın hedeflerde çalışır. Kılavuz (İngilizce): [Security Tools](docs/SECURITY_TOOLS.md), sınırlar: [Lab Security Model](docs/LAB_SECURITY_MODEL.md).

## Kullanım

```bash
kuytu                          # günlük profil
kuytu --mode strict            # ayrı profil, güçlü gizlilik ayarı
kuytu --private                # geçici profil, kapatınca silinir
kuytu --private-window         # açık tarayıcıda gizli pencere
kuytu https://example.com
```

Kabuk `kuytu` komutunu bulamazsa `~/.local/bin` klasörünü `PATH`'e ekle. Uygulama menüsündeki girdi aynı seçenekleri sağ tıkla sunar.

Kip, yeni bir profilin hazır ayarıdır. Sonrasında her anahtar senindir; seçimin yeniden başlatmada ve güncellemede kalır. Profiller `~/.config/kuytu/profiles/` içindedir; başka her tarayıcı profili gibi yedekle.

**Gizli, anonim demek değildir.** Tor ya da vekil sunucu yoksa siteler ve internet sağlayıcın adresini görür. Kuytu'daki Tor adresi gizler, ama Tor Browser gibi bütün tarayıcıları birbirine benzetmez.

## Gizlilik: Kuytu nerelere bağlanır

Açtığın sayfalar dışında:

| Bağlantı | Neden | Kapatma |
|---|---|---|
| addons.mozilla.org | ilk açılışta uBlock Origin, SponsorBlock, Gesturefy, Web Archives, Rein ve Prism eklentilerini kurar, sonra günceller | eklentileri kaldır ya da kapat |
| Wikimedia Commons | yeni sekme sayfasının resmi | Ayarlar > Ana ekran |
| uBlock Origin'in liste sunucuları | engelleme listeleri | uBlock Origin ayarları |
| Mozilla | motorun kendi gereksinimleri: sertifika, izlenme koruması ve çerez penceresi listeleri, arama motoru için ülken, ağın giriş sayfasını algılama, web bildirimleri | `about:config` |
| product-details.mozilla.org | günde bir kez: yeni Firefox ESR var mı? | durum sayfası (`about:kuytu-durum`) |
| Eklentilerinin, akışlarının ve yapay zekâ servislerinin sunucuları | yalnızca kullandıkların için | özelliğin kendisi |

Sen açana kadar kapalı olanlar: Kuytu'nun güncelleme denetimi, haftalık sızan parola denetimi, hafıza, eşitleme, KRunner ve telefon bağlantısı. Google Safe Browsing denetimi anahtar istediği için kapalıdır; yerine uBlock Origin'e oltalama listesi eklenir. Arama önerileri kapalıdır. Varsayılan arama motoru Google'dır; DuckDuckGo, Brave Search ve Startpage de gelir.

## Yerleşik AI Köprüsü (`kuytu ai`)

Kuytu, yerel yapay zekâ ajanlarını gerçek Kuytu oturumuna yalnızca kullanıcının erişebildiği bir Unix soketi (`~/.config/kuytu/ai-bridge.sock`, izin `0600`) üzerinden bağlayan hafif bir AI köprüsüyle (~20 KB; ayrı tarayıcı ikilisi veya ikinci Gecko süreci yok) birlikte gelir:

- **Açıkken sıfır ek RAM:** İstekler Kuytu'nun yerleşik eklentisi ve Native Messaging hizmeti üzerinden mevcut oturumunda çalışır (gerçek girişler, çerezler ve sekmeler; WebDriver, Marionette veya CDP izi yok).
- **Yalnız metin değil, sayfanın tamamı:** `tree`/`agac` tıklanabilen ve doldurulabilen her şeye numara verir; `click`/`tikla`, `type`/`yaz`, `key`/`tus`, `scroll`/`kaydir`, `wait`/`bekle` ve `navigate`/`git` bu numarayla, görünen yazıyla ya da ekran görüntüsündeki (`screenshot`/`goruntu`) bir noktayla çalışır. Yapay zekânın nereye tıkladığını bir imleç gösterir.
- **Kapalıyken hafif yedek:** Salt okunur komutlar (`read`/`oku`, `links`/`baglantilar`, `download`/`indir`), Kuytu profil çerezlerini salt-okunur okuyan küçük bir Python HTTP istemcisine (~15 MB geçici) düşer.
- **Ayarlarda güvenlik anahtarları:** Köprüyü açıp kapatabilir, **Tam etkileşim** / **Salt okunur** arasında geçebilir ve **Hassas siteleri koru** (bankalar, e-Devlet, şifre yöneticileri) anahtarını yönetebilirsin. Ekran görüntüsünün ve imlecin de anahtarı var. Parola, kart numarası, kod ve dosya seçimi sana kalır; CAPTCHA veya anti-bot doğrulaması çıkarsa atlanmaz, kullanıcıya bildirilir.

```bash
kuytu ai status                                # canlı soket mi yoksa hafif yedek mi
kuytu ai tabs                                  # açık sekmeler (hassas sekmeler gizlenir)
kuytu ai read https://example.com              # mevcut oturumla sayfa metnini oku
kuytu ai download https://example.com/file.pdf # Kuytu oturum çerezleriyle dosya indir
kuytu ai agac --tab 4 --query gönder           # sekmedeki öğeler, numaralarıyla
kuytu ai tikla --tab 4 --ref 12                # birine tıkla (ya da --text, ya da --x ve --y)
kuytu ai yaz --tab 4 --field Ara --text kuytu --enter
kuytu ai goruntu sayfa.jpg --tab 4             # görünen kısmın görüntüsü
kuytu ai mcp                                   # Claude, Codex, agy, KCode için stdio MCP sunucusu
```

Bir ajanı bağla: `agy mcp add kuytu kuytu ai mcp`, `claude mcp add -s user kuytu -- kuytu ai mcp`, `codex mcp add kuytu -- kuytu ai mcp`.

## Güncelleme ve kaldırma

Paketler: yeni dosyayı [sürüm sayfasından](https://github.com/kaandgnsh/Kuytu/releases) indir ve eskisinin üstüne kur. Tek kullanıcılık arşiv kendini günceller: `kuytu --update` önce imzayı denetler. Her türün nasıl kaldırılacağı [Kurulum](#kurulum) bölümünde yazar; profiller her zaman kalır.

Kaynaktan:

```bash
git pull
bash scripts/gecko-build.sh            # derle, denemek için aç, kur
```

Aynı ana sürümün yeni Firefox ESR'si için `python3 scripts/update-engine.py` kaynağı indirir, yamaları dener, derler, test eder ve kurar. Ayrıntı: [Güncelleme ve paketler](docs/UPDATES.md).

```bash
bash uninstall.sh                      # profiller, indirmeler ve kaynak klasörü kalır
```

## Derleme ve paketleme

Sabitlenmiş motor: Firefox ESR `153.9.0`, `FIREFOX_153_9_0esr_RELEASE`, commit `ddb95fa1bb32e33d7ed8c6b615d83b0fb18eadd1`. Belirleyici olan `gecko/UPSTREAM.lock` dosyasıdır; kaynak başka bir commit'teyse derleme durur.

```bash
bash scripts/gecko-package.sh          # kurulu tarayıcıdan SHA-256'lı taşınabilir arşiv
bash scripts/gecko-package-linux.sh <arşiv> <klasör>   # Arch, Debian, AppImage, Flatpak
```

Olağan CI betikleri, birim testlerini ve sahte bir tarayıcıyla paketlemeyi denetler; Firefox'u derlemez. Tam derleme `.github/workflows/gecko-build.yml` içindedir ve yalnızca `kuytu-gecko-builder` etiketli kendi makinende elle başlatılır. Fazlası: [gecko/README.md](gecko/README.md).

## Sorun giderme

| Sorun | Ne yapmalı |
|---|---|
| Disk alanı yetmiyor | Kaynak 45 GiB, derleme 20 GiB daha ister. |
| Kaynak yanlış commit'te | Hareketli ESR dalına geçme. `bash scripts/gecko-checkout.sh <yeni klasör>` çalıştır. |
| `mach bootstrap` başarısız | Adını yazdığı paketleri kur ve yeniden çalıştır. |
| `rsvg-convert` yok | `sudo pacman -S --needed librsvg` |
| Kuytu açılmıyor | `bash scripts/gecko-verify-install.sh`, sonra terminalde `~/.local/bin/kuytu`. |
| Eklentiler yok | İlk açılışta gelirler ve addons.mozilla.org bağlantısı isterler. |
| Tarayıcının içinde bir sorun | Ana menü > **Kuytu durumu** her parçayı dener ve onarımı önerir. |

`bash scripts/gecko-doctor.sh` hiçbir şeyi değiştirmeden derleme ortamının bilgilerini toplar.

## Nasıl kurulu

```text
gecko/         yamalar, markalama, tercihler, kendi sayfaları ve modülleri, yeni sekme sayfası
extension/     yerleşik eklenti: konteynerler, bağlantı yolları, güvenlik paneli
daemon/        eklentinin Native Messaging ile ulaştığı yerel hizmet
scripts/       kaynak indirme, derleme, kurma, paketleme, güncelleme
packaging/     Arch, Debian, AppImage ve Flatpak
tests/         Python, Node ve kabuk testleri
browser/       eski QtWebEngine prototipi; geçmiş için durur, geliştirilmez
```

Firefox'un kaynağı bu depoda değildir. Betikler, doğrulanmış kaynağın üzerine Kuytu'nun dosyalarını koyar ve birkaç küçük yama uygular. Devamı: [ürün kararları](docs/PRODUCT_DECISIONS.md), [tehdit modeli](docs/threat-model.md), [çalışma alanları](docs/WORKSPACES.md), [yeni sekme](docs/NEW_TAB.md). Bu belgelerin bir kısmı İngilizcedir.

## Katkı

Hata bildirimleri ve küçük değişiklik istekleri iyi olur; bkz. [CONTRIBUTING.md](CONTRIBUTING.md). Güvenlik açıklarını [SECURITY.md](SECURITY.md) dosyasındaki gibi özel olarak bildir.

Kuytu'yu [kaandgnsh](https://github.com/kaandgnsh) yapıyor; [Claude](https://claude.com/claude-code) katkıcıdır.

## Lisans ve markalar

Kuytu [Mozilla Public License 2.0](LICENSE) ile lisanslıdır. Firefox'un kaynağı ve bütün üçüncü taraf parçalar kendi lisanslarını korur:

- addons.mozilla.org'dan kurulan, Kuytu'nun yapmadığı eklentiler: uBlock Origin, Gesturefy ve Web Archives (GPL-3.0), SponsorBlock (LGPL-3.0), Rein (MPL-2.0), Prism.
- Bilinen açığı olan kütüphanelerin listesi: [RetireJS](https://github.com/RetireJS/retire.js) (Apache-2.0).
- Yeni sekme sayfasının resimleri: Wikimedia Commons; yazarı ve lisansı sayfada görünür.

Firefox ve Mozilla, Mozilla Foundation'ın markalarıdır. Kuytu bağımsız bir projedir; Mozilla, Tor Project ya da eklentilerin geliştiricileriyle bağı veya onların onayı yoktur.
