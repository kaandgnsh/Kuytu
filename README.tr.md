# Kuytu

**Kuytu, Mozilla Firefox ESR kaynak kodu üzerine kurulan, Gecko motorlu bağımsız Linux masaüstü tarayıcısıdır.** Firefox/LibreWolf eklentisi veya QtWebEngine sarmalayıcısı değildir.

[English README](README.en.md) · [Ayrıntılı ana README](README.md) · [Gecko derleme notları](gecko/README.md)

## Sabitlenmiş Gecko sürümü

- Firefox ESR: `153.9.0`
- Release tag: `FIREFOX_153_9_0esr_RELEASE`
- Commit: `ddb95fa1bb32e33d7ed8c6b615d83b0fb18eadd1`
- Yetkili kaynak: `gecko/UPSTREAM.lock`

Kaynak kodu bu depoya gömülmez; ayrı olarak `~/src/kuytu-firefox-esr153` konumuna alınır. Hareketli ESR dalı otomatik takip edilmez. Yeni ESR güvenlik/sürüm güncellemeleri ayrıca incelenip kilitlenmelidir.

## İlk kurulum ve otomatik derleme

CachyOS/Arch Linux x86_64 sisteminde:

```bash
git clone https://github.com/kaandgnsh/Kuytu.git
cd Kuytu
bash scripts/gecko-setup.sh
```

Bu tek komut; ön kontrolü yapar, sabitlenmiş Firefox kaynak kodunu indirir, eksikse `librsvg` kurulumunu sorar, Mozilla bootstrap sihirbazını açar, Kuytu markalama ve özellik overlay'lerini uygular, Firefox'u derler, ilk açılış denemesini yapar, kullanıcı kurulumunu tamamlar ve kurulumu doğrular.

Mozilla bootstrap ekranında **Firefox for Desktop** seç. İstenen sistem paketlerini ve lisans koşullarını okuyup kendin onayla. Bootstrap ilk kurulumda etkileşimlidir. `bash install.sh` aynı Gecko kurulum sihirbazına yönlendiren kısa uyumluluk girişidir; eski Qt prototipini kurmaz.

## Sonraki derlemeler

Mozilla bootstrap tamamlandıktan ve kilitli kaynak checkout mevcut olduktan sonra:

```bash
bash scripts/gecko-build.sh
```

Bu komut derler, geçici profille ilk açılış denemesini yapar, tarayıcıyı kullanıcı dizinine kurar ve doğrular. Pencereyi kapatınca kurulum tamamlanır.

Yalnızca derleyip smoke test/kurulum adımlarını atlamak için:

```bash
bash scripts/gecko-build.sh --build-only
```

Kaynak ve ortam tanılaması:

```bash
bash scripts/gecko-doctor.sh
bash scripts/gecko-preflight.sh
```

Kurulum doğrulaması ve taşınabilir arşiv oluşturma:

```bash
bash scripts/gecko-verify-install.sh
bash scripts/gecko-package.sh
```

Paketleme mevcut kurulu uygulamayı arşivler; Firefox'u yeniden derlemez. Arşiv ile birlikte SHA-256 kontrol dosyası üretilir.

## GitHub Actions ile tam derleme

İsteğe bağlı tam derleme workflow'u: `.github/workflows/gecko-build.yml`.

1. Depoda **Settings → Actions → Runners → New self-hosted runner** yoluyla Arch/CachyOS x86_64 makinen için runner kaydet.
2. Runner'ı Mozilla bootstrap işlemini yaptığın aynı Linux hesabıyla çalıştır ve ek etiket olarak `kuytu-gecko-builder` ver. `linux` ve `x64` varsayılan etiketleri de kalmalı.
3. Runner hesabında bir kez aşağıdaki hazırlığı yap:

```bash
bash scripts/gecko-checkout.sh --yes
cd "$HOME/src/kuytu-firefox-esr153"
./mach bootstrap
```

Bootstrap seçiminde **Firefox for Desktop** seç; gösterilen paket/lisans işlemlerini inceleyip onayla. `librsvg` kurulu ve build için en az 20 GiB boş alan olmalı.

4. GitHub deposunda **Actions → Gecko Build → Run workflow** seç.

Workflow sabitlenmiş commit'i doğrular, gerçek Gecko derlemesini çalıştırır, kurulumu doğrular ve `.tar.gz`, `.sha256` ve `gecko-build-manifest.txt` dosyalarını Actions artifact olarak sunar. Bu iş standart GitHub-hosted runner kullanmaz; kayıtlı self-hosted makinenin açık ve çevrimiçi olması gerekir. Normal CI yardımcı betik ve sözdizimi kontrolleridir, tam Firefox derlemesi değildir.

## Kaynak ve derleme alanı

- İşletim sistemi: ilk hedef CachyOS/Arch Linux.
- Mimari: x86_64.
- RAM: en az 8 GiB; daha fazlası önerilir.
- İlk checkout: en az 45 GiB boş alan.
- Derleme aşaması: ayrıca en az 20 GiB boş alan.
- Rahat ilk kurulum için toplam yaklaşık 65 GiB veya daha fazla boş alan ayır.
- İnternet: Mozilla kaynak kodu ve bootstrap bağımlılıkları için gereklidir.

## Özellik ve güvenlik durumu

Kuytu; ayrı Normal, Sıkı ve Pentest profilleri, geçici Gizli oturum, Kuytu markalaması ve Gecko tabanlı tarayıcı kabuğu üzerine kuruludur. Özellikler gerçek tarayıcıda denendi; neyin denendiğini ve denenmediğini [yol haritası](docs/ROADMAP.md) listeler. Bağımsız güvenlik denetimi yoktur.

0.8.0 ile bellek azalınca kullanılmayan ağır sekmeyi uyutma, arka planda işlemciyi yoran sekmeyi bildirme eklendi ve güvenlik araçlarından izin soruları kaldırıldı. 0.9.0 ile hızlı bakış, sekme zaman makinesi, ağaç sekmeler, çalan sekmeler düğmesi, sekmeleri toplama, sayfa bölümü izleme, odak modu, site karnesi, yüklenen dosyadan gizli bilgi silme ve KeePassXC bağlantısı eklendi.

0.7.0 ile her özelliğe her kipte bir anahtar, çerez pencerelerini reddetme ve gizleme, koyu teması olmayan sayfaları karartma, siteye özel yazı tipi, yazı boyutu, CSS ve video hızı, cam üst çubuk, Kuytu'nun kendi sağ tık menüleri, açık sekmelerden grup ve ayrık görünüm, siteyi uygulama olarak kurma, bağlantıyı QR ile paylaşma, şifreli yedek ve klasörle eşitleme, durum sayfası ve sızıntı testi, okuma hafızası, sonra oku ve akışlar, çalışma alanı kilitleri, siteye bağlı konteynerler, Tor köprüleri, KRunner ve KDE Connect bağlantısı, klavyeyle gezinme, ayarlarda arama ve güvenlik panelinde müşteri işleri eklendi.

0.6.0 ile hazırlık istemeden açık sayfayı denetleyen güvenlik paneli, metin çözücü, tek adımda test hazırlığı, birden çok yapay zekânın ve yerel modelin açık kaldığı yan panel, Prism indirmelerinin tarayıcıda görünmesi, sağa alınabilen yan panel, gizli pencerede yazılı Tor düğmesi, panelden Nmap, WhatWeb, Nikto, SSLScan ve Subfinder çalıştırma (istenirse SSH'taki bir makinede), Firefox parolalarını doğrudan, Brave'den kart, yakınlaştırma ve indirme listesini aktarma, internete kapalı alıştırma hedefi, işlem kaydı, HTTPS/TLS/sertifika ayarları ve indirme seçimi eklendi. 0.5.1 ile güvenlik paneline araç çubuğu düğmesi, ayar bölümü ve hazırlık listesi, sekme gruplarına kolay ad ve renk verme eklendi. 0.5.0 ile Kuytu ayarlar sayfası, gizli pencerede bağlantı düğmesi, dört sekmeli ayrık görünüm, Brave'den toplu aktarım ve tek uygulama simgesi eklendi. 0.4.0 ile yapıştırma koruması, eklenti bekçisi, sekme notları, sayfa adını göstermeyen pencere başlığı ve konteyner rolleriyle yetki testi eklendi.

Ayrıntılı özellik durumu için ana [README](README.md) ve [Geliştirme Yol Haritası](docs/ROADMAP.md) dosyalarına bak.

## Dokümantasyon kontrolü

README'lerin kilitli upstream sürümü ve mevcut derleme betikleriyle eşleştiğini kontrol et:

```bash
python3 scripts/check-gecko-docs.py
```

## Lisans

Kuytu MPL-2.0 lisanslıdır. Firefox kaynak kodu ve tüm üçüncü taraf bileşenler kendi lisanslarına tabidir; lisans bildirimlerini koru.
