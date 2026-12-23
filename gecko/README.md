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

`gecko/distribution/policies.json` Firefox'un yerel arama motoru altyapısına Google'ı varsayılan olarak tanımlar; DuckDuckGo'nun AI'sız HTML aramasını, Brave Search ve Startpage'i ekler. Arama önerileri kapalıdır. Kullanıcı adres çubuğundaki yerleşik arama motoru seçiminden tek arama için farklı motor kullanabilir; arama motoru kurma engellenmez.

## Kuytu markalama ve profil

Derleme betiği, sabitlenmiş upstream commit'i doğruladıktan sonra Firefox'un `unofficial` marka klasörünü `browser/branding/kuytu` konumuna kopyalar. Orijinal upstream klasörü değiştirilmez. Kuytu adı, özel SVG logo/wordmark ve PNG uygulama ikonları ayrı overlay dosyalarından uygulanır.

PNG ikonlarını üretmek için CachyOS'ta `librsvg` gerekir:

```bash
sudo pacman -S librsvg
```

`gecko/profile/user.js` ve `chrome/userChrome.css` ilk çalıştırmada Firefox'tan ayrı `~/.config/kuytu/profiles/` altındaki profile kopyalanır. Normal, Sıkı ve Pentest profilleri birbirinden ayrıdır. Sıkı profil ilk oluşturulduğunda `strict.js` ek ayarları da `user.js` dosyasına eklenir. Gizli oturum geçici dizinde açılır ve tarayıcı kapandığında silinir. Var olan profil dosyalarının üzerine yazılmaz. Normal profilde DNT/GPC, arama önerilerini kapatma, yerel sekme grupları/konteyner sekmeleri ve Kuytu'nun grafit/yeşil arayüzü işletim sisteminin açık/koyu temasını takip eder. Sıkı profil RFP, daha katı çerez bölümlendirmesi ve WebRTC/IP yüzeyi azaltma ayarları kullanır; LibreWolf'tan daha sıkı olduğu henüz doğrulanmış değildir. Pentest profili yalnızca ayrı profil sağlar, otomatik proxy veya trafik yönlendirme yapmaz.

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

## Lisans

Mozilla kaynak kodunun MPL-2.0 lisansını ve tüm üçüncü taraf lisans bildirimlerini kaynak çalışma ağacında koru. Kuytu'ya ait yamalar ayrı commitlerde tutulmalı; upstream dosyalarındaki lisans bildirimleri silinmemelidir.
