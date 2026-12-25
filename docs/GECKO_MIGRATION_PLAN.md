# Kuytu — Gecko Geçiş Planı

**Durum:** Tamamlandı (2026-12-23). Bu belge geçişin kaydıdır; açık işler [NEXT_ACTIONS.md](../NEXT_ACTIONS.md), denenenler [ROADMAP.md](ROADMAP.md) içindedir.

Kuytu, PySide6 + QtWebEngine (Chromium) ile yazılmış bir prototipti. Kullanıcının kararıyla Firefox ESR kaynağına dayanan bağımsız bir tarayıcıya geçti.

## Taban

- Sürüm: Firefox ESR 153.9.0, etiket `FIREFOX_153_9_0esr_RELEASE`, commit `ddb95fa1bb32e33d7ed8c6b615d83b0fb18eadd1`. Kilit: [gecko/UPSTREAM.lock](../gecko/UPSTREAM.lock).
- Hareketli `esr153` dalı izlenmez. O dalın incelendiği andaki commit'i [gecko/UPSTREAM.candidate](../gecko/UPSTREAM.candidate) içinde kayıtlıdır; etiketten 320 commit ilerideydi ve derlemeye alınmadı.
- Derleme ve paketleme, kaynak etiketi kilitle uyuşmazsa durur.
- Mozilla'nın kaynağı bu depoda yoktur. `scripts/gecko-checkout.sh` onu ayrı bir dizine indirir.

## Ne taşındı

| Eski parça | Sonuç |
|---|---|
| `browser/` (Qt kabuğu) | Taşınmadı. Pencere, sekme, geçmiş, yer imi, indirme ve izinler Gecko'nun kendisidir. Klasör tarihsel prototip olarak duruyor. |
| `extension/` | Yeniden denetlenip tarayıcıyla birlikte derlenen yerleşik eklenti oldu. |
| `daemon/` | Yakalama, tarama, araç ve laboratuvar işleri için kaldı. Web içeriği ona erişemez. |
| Profil betikleri | Yerini `scripts/gecko-run.sh` aldı; LibreWolf bağımlılığı yok. |
| Kurulum ve güncelleme | `gecko-install.sh`, `gecko-package.sh`, `gecko-package-linux.sh` ve imzalı güncelleme. |

## Gecko'ya eklenenler

- `gecko/app`: ayarlar sayfası, veri aktarımı, yapay zekâ paneli, Prism indirmeleri ve öteki tarayıcı modülleri.
- `gecko/patches`: Gecko kaynağına uygulanan küçük yamalar. Temiz kaynağa uygulanamayan bir yama derlemeyi durdurur.
- `gecko/branding/pref/kuytu.js`: ürünün varsayılan ayarları. `gecko/app/KuytuFeatures.sys.mjs`: özelliklerin ve kiplerin hazır ayarlarının tek listesi.
- `gecko/profile`, `gecko/distribution`: arayüzün CSS dosyaları ve bütün kiplerde aynı olan politikalar.

## Tamamlanma ölçütleri

- [x] Sabit ESR commit'i Arch tabanlı sistemde derleniyor.
- [x] Ad, uygulama kimliği ve profil dizini Firefox'tan ayrı.
- [x] Firefox veya LibreWolf kurulu olmadan açılıyor.
- [x] Gezinme, sekme, indirme ve izin akışları çalışıyor.
- [x] Profil yalıtımı ve sızıntı testleri geçti.
- [x] Paketleme, güncelleme imzası ve geri alma denendi.
- [ ] CI sonucu yok: GitHub Actions hesap sınırı yüzünden iş başlatmıyor. Aynı denetimler yerelde çalıştırılıyor.
