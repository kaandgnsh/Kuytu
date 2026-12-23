# Kuytu

**Kuytu bağımsız bir masaüstü web tarayıcısıdır. Firefox/LibreWolf uzantısı değildir.**

Kuytu, kendi Chromium tabanlı QtWebEngine motor görünümü, masaüstü penceresi ve kullanıcı profili bulunan Linux tarayıcısıdır. LibreWolf veya Firefox kurulumu gerektirmez; onların profilini kullanmaz.

## Özellikler

- [x] Sekmeler, sürükleyerek sekme sıralama, geri/ileri/yenile/durdur.
- [x] Adres ve arama çubuğu; DuckDuckGo, Brave Search ve Google seçimi.
- [x] Kalıcı ayrı profil, çerezler, cache ve oturum sekmelerini geri yükleme.
- [x] SQLite tabanlı gezinme geçmişi, yer imleri menüsü ve yer imleri çubuğu.
- [x] İndirme onayı, dosya adı temizleme, çakışma koruması, ilerleme listesi, duraklat/devam/iptal ve dosyayı açma.
- [x] Gizli pencere: geçici/off-the-record WebEngine profili; geçmiş ve yer imleri kaydedilmez.
- [x] Site izin istemleri; HTTPS (ve localhost geliştirme) dışında izinler reddedilir.
- [x] DNT/GPC başlıkları, mixed-content engeli, WebRTC public-interface kısıtı ve DNS prefetch kapalı.
- [x] PDF görüntüleme ve sayfayı PDF olarak kaydetme.
- [x] Klavye kısayolları, sekme sağ-tık menüsü, sayfada bulma, yakınlaştırma ve URL ile uygulama başlatma.
- [x] CachyOS/Arch için yerel kullanıcı kurulumu ve kaldırma betiği.

## CachyOS / Arch kurulumu

Python 3 ve venv desteği gerekir. Depo dizininde:

```bash
bash install.sh
```

Kurulum, Kuytu'yu `~/.local/share/kuytu/venv` içine kurar; `~/.local/bin/kuytu-browser` komutunu ve uygulama menüsü girdisini oluşturur. Masaüstü oturumunda uygulama menüsünden **Kuytu** olarak açabilir veya:

```bash
~/.local/bin/kuytu-browser
```

URL açmak için:

```bash
~/.local/bin/kuytu-browser https://example.com
```

Kaldırmak için:

```bash
bash uninstall.sh
```

Kaldırma uygulama dosyalarını siler; indirilen dosyaları silmez. Kullanıcı profili uygulama verisiyle birlikte kaldırılır.

## Geliştirme kurulumu

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -e .
./kuytu-browser
```

## Motor ve mimari

- Masaüstü kabuğu: Python + PySide6 / Qt 6.
- Web motoru: QtWebEngine (Chromium tabanlı).
- Profil ve geçmiş: Kuytu'ya özel disk profili + SQLite.
- Mimari notları: [Bağımsız tarayıcı mimarisi](docs/standalone-browser-architecture.md).

## Bilinen sınırlar / henüz yapılmayanlar

- [ ] Firefox WebExtensions uyumluluğu veya eklenti mağazası. QtWebEngine Firefox eklentilerini çalıştırmaz.
- [ ] Yerleşik reklam/izleyici engelleme listeleri ve gelişmiş içerik filtreleri.
- [ ] Tor ağı, doğrulanmış kill-switch ve DNS/WebRTC/IPv6 sızıntı testleri.
- [ ] Sekme grupları, çok bölmeli çalışma alanları ve fare hareketleri.
- [ ] SponsorBlock ve YouTube öneri engelleme.
- [ ] Web arşivleri ve otomatik enerji tasarrufu.
- [ ] Parola yöneticisi, senkronizasyon ve otomatik güncelleme.
- [ ] DRM/Widevine, codec, GPU/VA-API ve donanım hızlandırma matrisi.
- [ ] Güvenlik denetimi ve gerçek CachyOS masaüstünde uçtan uca test.

**Güvenlik notu:** DNT ve GPC istek başlıkları sitelerin bunlara uymasını garanti etmez. WebRTC ayarı yerel arayüzlerin ifşasını azaltır ancak VPN/Tor kill-switch veya tam sızıntı koruması değildir. Tor, DRM ve donanım hızlandırma doğrulanmadan destekleniyor kabul edilmez.

## Eski prototip

`extension/`, XPI, `web-ext`, Native Messaging ve Firefox/LibreWolf entegrasyonu önceki WebExtension prototipidir. Yeni tarayıcının çalışma zamanı değildir. Taşınabilecek özellikler yeni tarayıcı modülleri olarak yeniden yazılacaktır.

## Lisans

Mozilla Public License 2.0. Ayrıntılar için [LICENSE](LICENSE).
