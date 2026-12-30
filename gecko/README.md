# Gecko çalışma ağacı ve ilk derleme

Bu klasör Mozilla kaynak kodunu içermez. Kaynak, Kuytu deposunun dışında ayrı çalışma ağacına alınır.

## Sabitlenen upstream

- Firefox ESR 153.9.0
- Tag: `FIREFOX_153_9_0esr_RELEASE`
- Commit: `ddb95fa1bb32e33d7ed8c6b615d83b0fb18eadd1`
- Yetkili kayıt: [UPSTREAM.lock](UPSTREAM.lock)

23 Aralık 2026'da kaydedilen hareketli `esr153` dalı, 153.9.0 release tag'inden 320 commit ilerideydi. Bu commitler sonraki ESR nokta sürümüne ait olabileceğinden başlangıç derlemesine sessizce dahil edilmedi. Güvenlik güncellemeleri yeni resmi ESR sürümleri yayımlandıkça kontrollü alınacak. [Mozilla ESR 153.9.0 sürüm notları](https://www.firefox.com/en-US/firefox/153.9.0/releasenotes/).

## Gereksinimler

Mozilla Linux kılavuzu 64-bit Linux, en az 4 GB RAM (8 GB+ önerilir) ve en az 30 GB boş alan belirtir. Kuytu betikleri güvenli pay bırakmak için checkout'ta 45 GiB, build aşamasında 20 GiB ek boş alan ister. CachyOS/Arch, Mozilla'nın birinci sınıf bootstrap hedeflerinden biri değildir; bootstrap eksik paketleri bildirebilir. [Resmî Linux build guide](https://source.firefox.dev/docs/setup/linux_build.html).

## Tek komutla ilk kurulum

Depo kökünden `bash scripts/gecko-setup.sh` çalıştır. Betik kilitli kaynağı kontrol eder/indirir, eksikse `librsvg` kurulumunu sorar, Mozilla bootstrap'i başlatır ve ardından derleme, smoke test ve masaüstü başlatıcısını tamamlar. Bootstrap sırasında Firefox for Desktop seçmelisin. İndirme, paket kurma ve derleme işlemleri yerel bilgisayarında yapılır.

## Checkout

Depo kökünden:

```bash
bash scripts/gecko-checkout.sh
```

Varsayılan hedef `~/src/kuytu-firefox-esr153`. Hedef mevcutsa üzerine yazılmaz. Tag ve commit eşleşmesi doğrulanır.

## Bootstrap

```bash
cd ~/src/kuytu-firefox-esr153
./mach bootstrap
```

Etkileşimli seçimde Firefox for Desktop seç. Mozilla'nın lisanslarını ve paket yöneticisi işlemlerini okuyup onaylamadan devam etme. Bootstrap başarısız olursa tam hata çıktısını sakla; dağıtım paketlerini rastgele kurma.

## İçerik engelleme ve SponsorBlock

Firefox'un yerleşik ExtensionSettings politikası ilk açılışta uBlock Origin ve SponsorBlock'u AMO üzerinden normal kurulumla yükler. Kullanıcı bu eklentileri devre dışı bırakabilir veya kaldırabilir. uBlock Origin reklam/izleyici filtrelemesini, SponsorBlock ise YouTube videolarındaki topluluk bildirimli sponsor bölümlerini atlamayı sağlar. İlk kurulumda internet bağlantısı gerekir. SponsorBlock'un diğer video siteleri veya Kuytu'ya özel GestureFly/Web Archive/Rein entegrasyonları bu aşamada doğrulanmış değildir.

Lisanslar: uBlock Origin GPL-3.0-only; SponsorBlock LGPL-3.0-only. Eklentiler kendi upstream yayınlarından indirilir; Kuytu kaynak koduna gömülmez.

## Arama motorları

`gecko/distribution/policies.json` Firefox'un yerel arama motoru altyapısına Google'ı varsayılan olarak tanımlar; DuckDuckGo'nun AI'sız HTML aramasını, Brave Search ve Startpage'i ekler. Arama önerileri varsayılan olarak kapalıdır (`gecko/branding/pref/kuytu.js`); kullanıcı açabilir. Kullanıcı adres çubuğundaki yerleşik arama motoru seçiminden tek arama için farklı motor kullanabilir; arama motoru kurma engellenmez.

## Kuytu markalama ve profil

Derleme betiği, sabitlenmiş upstream commit'i doğruladıktan sonra Firefox'un `unofficial` marka klasörünü `browser/branding/kuytu` konumuna kopyalar. Orijinal upstream klasörü değiştirilmez. Kuytu adı, özel SVG logo/wordmark ve PNG uygulama ikonları ayrı overlay dosyalarından uygulanır.

PNG ikonlarını üretmek için CachyOS'ta `librsvg` gerekir:

```bash
sudo pacman -S librsvg
```

Varsayılan ayarlar `gecko/branding/pref/kuytu.js` içindedir ve tarayıcıyla derlenir. `gecko/profile/chrome` altındaki CSS dosyaları ilk çalıştırmada Firefox'tan ayrı `~/.config/kuytu/profiles/` altındaki profile kopyalanır. Normal, Sıkı ve Pentest profilleri birbirinden ayrıdır. Özelliklerin ve kiplerin tek listesi `gecko/app/KuytuFeatures.sys.mjs` dosyasıdır: kip, yeni profile hazır ayarını bir kez verir, sonra seçim kullanıcınındır. 0.6 ve öncesinin `user.js` dosyasını `scripts/kuytu_profile_move.py` bir kez, hiçbir değeri kaybetmeden taşır; eski dosya `.kuytu-shipped/user-before-0.7.js` adıyla kalır. Gizli oturum geçici dizinde açılır ve tarayıcı kapandığında silinir. Kullanıcının değiştirdiği CSS dosyalarının üzerine yazılmaz. Normal profilde DNT/GPC, arama önerilerini kapatma, yerel sekme grupları/konteyner sekmeleri ve Kuytu'nun grafit/yeşil arayüzü işletim sisteminin açık/koyu temasını takip eder. Sıkı kip RFP, HTTPS-Only ve WebRTC/IP yüzeyi azaltma ayarlarıyla başlar; LibreWolf'tan daha sıkı olduğu henüz doğrulanmış değildir. Pentest kipi güvenlik araçlarını açar, otomatik proxy veya trafik yönlendirme yapmaz.

## Motor yamaları

Eklenti ve betikle yapılamayan değişiklikler `gecko/patches/` altındadır. `scripts/gecko-prepare-patches.sh` bunları derlemeden önce uygular; uygulanmış olanı atlar, uymayanda durur ve hangi dosyaların geri alınacağını yazar.

- `ai-panel.patch`: yan panelde birden çok yapay zekâ servisi açık kalabilir ve izin soruları panel yeniden açılınca da çalışır.
- `clipboard-write-check.patch`: sayfanın pano yazısını, yazılmadan önce yapıştırma korumasına bildirir.
- `glass-background-blur.patch`: Wayland'de saydam pencerenin arkasını pencere yöneticisine bulanıklaştırtır.
- `newtab-preload.patch`: yeni sekme sayfasını önceden hazırlar, böylece görsel hemen gelir.
- `prism-downloads.patch`: Prism'deki indirmeleri tarayıcının indirme listesinde gösterir ve eklentilerden gizler.
- `process-name.patch`: bütün süreçlerin adını görev yöneticilerinde "Kuytu" yapar.
- `proxy-container-identity.patch`: konteyner adını yalnızca bu bilgisayardaki vekile iletir.
- `proxy-fail-closed.patch`: yolu belirlenemeyen isteği doğrudan göndermek yerine durdurur.
- `proxy-worker-site.patch`: sekmesi olmayan isteklerin (sayfanın arka plan betiği, eklentinin içerik betiği) hangi site için çıktığını söyler; Tor'lu sekmenin istekleri böyle tanınır.
- `session-web-apps.patch`: normal pencere kapanıp yalnızca site uygulamaları açık kaldığında o pencerenin sekmelerini diskte de tutar; bir çökme onları silemez.
- `split-view-four-panes.patch`: ayrık görünümü iki yerine en çok dört sekmeye çıkarır.
- `webrtc-proxied-frames.patch`: Tor veya vekil kullanan sayfanın boş çerçeve üzerinden gerçek adresi öğrenmesini engeller.

ESR sürümü değiştiğinde yamalar yeni kaynakta yeniden denenmelidir.

## Build ve smoke test

Depo kökünden:

```bash
bash scripts/gecko-build.sh
```

Yalnızca derlemek için:

```bash
bash scripts/gecko-build.sh --build-only
```

İlk derleme uzun sürebilir. Başarı ölçütü `Your build was successful!` çıktısıdır. Betik ardından Kuytu markalı Gecko uygulamasını geçici profille açar. Pencereyi kapattığında `scripts/gecko-install.sh` bağımsız çalıştırıcıyı `~/.local/bin/kuytu` konumuna, profil/tema/politika dosyalarını `~/.local/share/kuytu/runtime` altına ve masaüstü başlatıcılarını kurar. Kurulum, derlenmiş `dist/bin` uygulamasını `~/.local/share/kuytu/app` içine kopyalar. Kurulumdan sonra hem Kuytu kaynak depo klasörünü hem de `~/src/kuytu-firefox-esr153` derleme çalışma ağacını silebilirsin; çalışan uygulama kendi kopyasından açılır. Sonraki açılışlar uygulama menüsündeki Kuytu, Kuytu — Sıkı, Kuytu — Pentest veya Kuytu — Gizli simgesiyle yapılır. Komut satırı: `bash scripts/gecko-run.sh --mode strict`, `--mode pentest` veya `--private`. Başlatıcıları kaldırmak için `bash scripts/gecko-uninstall.sh`; bu işlem kullanıcı profillerini ve Firefox kaynak/derleme klasörlerini korur; yalnızca kurulu uygulama kopyasını ve başlatıcıları kaldırır. Bu ilk sürüm Firefox ESR/Gecko üzerinde Kuytu markası, ayrı profil/tema, yerel sekme grupları, yerel konteyner sekmeleri ve arama motorlarını sağlar. Özel Kuytu grup iş akışları, tek kullanımlık konteynerler, konteyner ağı, Prism indirme yöneticisi ve özel imzalı güncelleme servisi henüz yoktur.

## GitHub Actions ile tam derleme

İsteğe bağlı tam derleme workflow'u `.github/workflows/gecko-build.yml` dosyasındadır. Bu workflow gerçek Firefox/Gecko derlemesi yapar; standart GitHub-hosted runner üzerinde çalışmaz.

1. Depoda **Settings → Actions → Runners → New self-hosted runner** yoluyla CachyOS/Arch x86_64 makinen için bir runner kaydet.
2. Runner'ı Mozilla bootstrap işlemini yaptığın aynı Linux kullanıcı hesabıyla çalıştır ve ek etiket olarak `kuytu-gecko-builder` ver. Varsayılan `linux` ve `x64` etiketleri kalmalı.
3. Runner hesabında kaynak checkout ve bootstrap'i bir kez hazırla:

```bash
bash scripts/gecko-checkout.sh --yes
cd "$HOME/src/kuytu-firefox-esr153"
./mach bootstrap
```

Bootstrap'ta **Firefox for Desktop** seç. `librsvg` kurulu ve derleme için en az 20 GiB boş alan bulunmalı. Runner servisini aynı hesapla başlat; aksi halde bootstrap durumu ve kaynak dizini görünmez.

4. GitHub'da **Actions → Gecko Build → Run workflow** seç.

Workflow kilitli commit'i doğrular, `bash scripts/gecko-build.sh --build-only` komutunu çalıştırır, derlenen uygulamayı kurup doğrular ve `bash scripts/gecko-package.sh` ile arşiv üretir. Arşiv, SHA-256 dosyası ve `build-reports/gecko-build-manifest.txt` Actions artifact olarak yüklenir. Runner kayıtlı ve çevrimiçi değilse iş başlayamaz; ilk Mozilla bootstrap etkileşimli şekilde bir kez yapılmalıdır.

Normal `CI` workflow'u derleme yardımcılarını, shell/Python sözdizimini ve paketleme/kurulum simülasyonlarını doğrular; gerçek Firefox kaynağını derlemez.

Dokümanların upstream kilidi ve gerçek komutlarla eşleşmesini kontrol et:

```bash
python3 scripts/check-gecko-docs.py
```

## Lisans

Mozilla kaynak kodunun MPL-2.0 lisansını ve tüm üçüncü taraf lisans bildirimlerini kaynak çalışma ağacında koru. Kuytu'ya ait yamalar ayrı commitlerde tutulmalı; upstream dosyalarındaki lisans bildirimleri silinmemelidir.
