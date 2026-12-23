# Kuytu

**Kuytu bağımsız bir masaüstü web tarayıcısıdır. Bir Firefox/LibreWolf uzantısı değildir.**

## Mevcut durum

Proje, önceki WebExtension prototipinden bağımsız tarayıcı mimarisine geçiriliyor. Yeni uygulamanın ilk kabuğu PySide6 + QtWebEngine ile oluşturuldu. Kendi penceresi ve kalıcı profili vardır; LibreWolf/Firefox kurulumuna ihtiyaç duymaz.

Bu aşama henüz günlük kullanım için hazır bir tarayıcı sürümü değildir. Sekme ve temel gezinme kabuğu başlangıç seviyesindedir. Yer imleri, geçmiş arayüzü, izin yöneticisi, güvenli indirme onayı, gizli pencere, güncelleme sistemi ve Kuytu'ya özgü özellikler henüz tamamlanmamıştır.

## Çalıştırma (geliştirme)

Python 3.10+ gerekir. Depo kök dizininde:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -e .
./kuytu-browser
```

QtWebEngine/PySide6 bağımlılıkları ilk kurulumda indirilir. Uygulama verileri Qt'nin AppDataLocation dizininde, ayrı Kuytu profili altında saklanır.

## Motor ve mimari

- Masaüstü kabuğu: Python + PySide6 / Qt 6.
- Web motoru: QtWebEngine (Chromium tabanlı).
- Profil: Kuytu'ya ait kalıcı depolama ve cache; mevcut tarayıcı profillerine dokunmaz.
- Varsayılan arayüz dili: Türkçe.
- Mimari ve geçiş kararları: [Bağımsız tarayıcı mimarisi](docs/standalone-browser-architecture.md).

## Henüz tamamlanmayanlar

- [ ] Yer imleri, geçmiş, indirme yöneticisi ve indirme onay penceresi.
- [ ] İzin yöneticisi (kamera, mikrofon, konum, bildirim, pano vb.).
- [ ] Gizli pencere ve ayrı geçici profil.
- [ ] Güvenlik/mahremiyet ayarları, güvenli DNS ve yönlendirme politikaları.
- [ ] Tor entegrasyonu ve doğrulanmış kill-switch / sızıntı testleri.
- [ ] Yerel split view, çalışma alanları ve fare hareketleri.
- [ ] SponsorBlock ve YouTube öneri engelleme entegrasyonu.
- [ ] Otomatik sekme dondurma: arka plan sekmelerini gecikmeyle Frozen durumuna alma; isteğe bağlı ve ayrı gecikmeli Discarded/bellek boşaltma; ses, medya ve görüşme etkinliklerini koruma.
- [ ] Otomatik güç tasarrufu ve pil durumuna göre sekme yönetimi.
- [ ] Web arşivleri ve Pentest araçları.
- [ ] CachyOS/Arch paketleme, masaüstü girdisi, ikon ve güvenli kaldırma.
- [ ] GPU/VA-API, DRM/Widevine, codec ve web uyumluluk testleri.
- [ ] Güvenlik denetimi, otomatik testler ve gerçek masaüstü doğrulaması.

## Eski prototip hakkında

Depodaki extension/, XPI oluşturma, web-ext, Native Messaging ve LibreWolf kurulum dosyaları önceki uzantı prototipine aittir. Bunlar yeni tarayıcı kabuğunun parçası değildir ve bağımsız tarayıcıyı kurmaz. Taşınabilir Python güvenlik bileşenleri ayrıca incelenerek yeniden kullanılacaktır.

**Önemli:** Eski install.sh ve install-release.sh betikleri artık uyarı vererek kapanır; eski uzantıyı kuramaz. Bağımsız tarayıcıyı kurmak için kullanılmamalıdır. Şimdilik geliştirme başlatıcısı ./kuytu-browser'dır.

## Lisans

Mozilla Public License 2.0. Ayrıntılar için [LICENSE](LICENSE).
