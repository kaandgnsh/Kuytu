# Kuytu

**Kuytu bağımsız bir masaüstü web tarayıcısıdır. Firefox/LibreWolf uzantısı değildir ve bu programların kurulu olmasını gerektirmez.**

Kuytu, Mozilla Firefox kaynak kodunu çatallayarak geliştirilecek, Gecko motorlu bağımsız bir masaüstü tarayıcısıdır. Temel sürüm Firefox ESR olacak; Kuytu kendi markasına, arayüzüne ve sürüm takvimine sahip olacaktır. [Ürün Kararları](docs/PRODUCT_DECISIONS.md) ve [Gecko Geçiş Planı](docs/GECKO_MIGRATION_PLAN.md) belgelerine bakın.

## Profiller

- **Normal:** Kalıcı çerez, site verisi, geçmiş ve yer imleri. Günlük gezinme için.
- **Sıkı:** Bellekte çalışan geçici profil. Oturum kapanınca profil verisi diskte tutulmaz; site izinleri varsayılan olarak reddedilir.
- **Pentest:** Normal moddan ayrı kalıcı profil. Şu an yalnızca profil ayrımı vardır; trafik yakalama/proxy/scope bağlantısı henüz etkin değildir.
- **Gizli pencere:** Seçili moddan bağımsız geçici/off-the-record profil.

Son kullanılan mod normal başlatıcıda hatırlanır. Modlar uygulama menüsünden veya araç çubuğundaki Mod menüsünden değiştirilebilir.

## Eski prototip özellikleri (Gecko sürümünde henüz doğrulanmadı)

> Aşağıdaki işaretler eski QtWebEngine/Chromium prototipini anlatır. Onaylanmış Firefox ESR/Gecko hedefinde tamamlanmış özellikler değildir; taşınıp test edilmeden tamamlandı sayılmaz.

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

## Eski Qt prototipini çalıştırma (Gecko hedefi değildir)

> Aşağıdaki kurulum yönergeleri yalnızca eski QtWebEngine prototipine aittir. Gelecekteki Firefox ESR/Gecko sürümünün kurulum yöntemi değildir.

## CachyOS / Arch kurulumu

Python 3.10+ ve venv desteği gerekir. Depo dizininde:

```bash
bash install.sh
```

Kurulum Kuytu'yu `~/.local/share/kuytu/venv` içine kurar. Uygulama menüsünde şu başlatıcıları oluşturur:

- Kuytu — son kullanılan mod
- Kuytu — Normal
- Kuytu — Sıkı
- Kuytu — Pentest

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

Kaldırma Kuytu profillerini ve uygulama ayarlarını siler; indirilen dosyaları silmez.

## Geliştirme

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -e .
./kuytu-browser
```

## Motor ve güvenlik sınırları

- Onaylanmış hedef: Firefox ESR kaynak kodu fork'u + Gecko.
- Mevcut QtWebEngine/Chromium kabuğu eski prototiptir; hedef çalışma zamanı değildir.
- Güncel ürün gereksinimleri: [docs/PRODUCT_DECISIONS.md](docs/PRODUCT_DECISIONS.md).
- Geçiş adımları: [docs/GECKO_MIGRATION_PLAN.md](docs/GECKO_MIGRATION_PLAN.md).

**Öncelikli bloklayıcı işler:** Firefox ESR upstream kaynak revizyonunu doğrulayıp sabitlemek, Gecko'yu Arch/CachyOS üzerinde bootstrap edip derlemek ve ardından Kuytu uygulama kimliğini ve tarayıcı kabuğunu oluşturmak. Onaylanmış özelliklerin tamamı Ürün Kararları belgesinde izlenir.

**Eski prototip güvenlik notu:** Qt prototipindeki DNT/GPC ve WebRTC kısıtları tam sızıntı koruması veya Tor kill-switch değildir. Sıkı modu Gecko RFP eşdeğeri parmak izi koruması sağlamaz. Pentest modu test trafiğini yönlendirmez.

## Eski prototipler

`extension/`, XPI, `web-ext`, Firefox Native Messaging ve `scripts/kuytu_profiles.py` içindeki LibreWolf profil yardımcıları eski Gecko prototipine aittir. QtWebEngine tabanlı Kuytu çalışma zamanında kullanılmaz. Taşınabilecek algoritmalar native modüllere aktarılacaktır.

## Lisans

Mozilla Public License 2.0. Ayrıntılar için [LICENSE](LICENSE).
