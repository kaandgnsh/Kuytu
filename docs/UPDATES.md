# Güncelleme ve Paketler

## Kullanıcı kurulumunun güncellenmesi

```bash
kuytu --update                # şimdi güncelle
kuytu --update mode           # seçili davranışı göster
kuytu --update mode notify    # yalnızca haber ver
kuytu --update mode ask       # indir, kurmadan önce sor
kuytu --update mode auto      # indir, sonraki açılışta kur
kuytu --update mode off       # hiç denetleme (varsayılan)
kuytu --update rollback       # önceki sürüme dön
```

Davranış `off` değilse Kuytu açılırken günde en fazla bir kez GitHub yayınlarını denetler. İndirilen arşivin `ssh-keygen` imzası, kurulu sürümdeki `gecko/update/allowed_signers` anahtarıyla doğrulanır. İmza yanlışsa veya sürüm daha yeni değilse hiçbir dosya değişmez. Kurulum klasör adlarını değiştirerek yapılır; yarıda kalırsa eski sürüm geri konur. Kuytu açıkken dosyalar değişmez. `rollback`, aynı güncelleme yeniden kurulmasın diye davranışı `notify` yapar.

Sistem paketleri (Arch, AppImage, Flatpak) bu güncelleyiciyi içermez; kendi paket yöneticileriyle güncellenir.

## Motorun güncellenmesi

Kullanıcı kurulumu bir systemd kullanıcı zamanlayıcısı (`kuytu-upstream.timer`) ekler. Günde bir kez `product-details.mozilla.org/1.0/firefox_versions.json` indirilir ve `gecko/UPSTREAM.lock` ile karşılaştırılır; başka bilgi gönderilmez. Yeni bir Firefox ESR varsa masaüstü bildirimi ve tarayıcıda bir çubuk çıkar, durum sayfası (`about:kuytu-durum`) güvenlik duyurularına bağlantı verir. Günlük denetim aynı sayfadan kapanır; kaldırma betiği zamanlayıcıyı da siler.

```bash
python3 scripts/check-upstream.py             # şimdi bak (çıkış kodu 3: yeni sürüm var)
python3 scripts/update-engine.py --dry-run    # kaynağı indir, yamaları dene, hiçbir dosyayı değiştirme
python3 scripts/update-engine.py              # hepsini yap
```

`update-engine.py` yalnızca aynı ana sürümün nokta güncellemelerini kurar. Sırası: etiketli kaynağı indirir; `gecko/patches` yamalarını dosyalara dokunmadan yeni sürümde dener ve uymayan yamanın adını yazıp durur; kilidi ve belgelerdeki sürümü yükseltir; yaklaşık yüzdeyi göstererek derler; testleri çalıştırır; Kuytu kapalıysa kurar. Derleme ya da bir denetim başarısız olursa kaynak ağacı ve depo eski hâline döner. Derleme kaydı `build-reports/engine-update.log` dosyasındadır. Depodaki sürüm değişikliğini kendin gözden geçirip kaydedersin.

## Yeni sürüm hazırlama

1. `gecko/VERSION` numarasını artır ve `bash scripts/gecko-build.sh` ile derleyip kur.
2. `bash scripts/gecko-package.sh <klasör>` arşivi, SHA-256 dosyasını ve `.sig` imzasını üretir. İmza anahtarı `~/.config/kuytu-release/signing_key` dosyasıdır (`KUYTU_SIGNING_KEY` ile değişir). **Anahtarı yedekle ve kimseyle paylaşma:** kaybolursa kurulu Kuytu'lar yeni sürümü kabul etmez.
3. `bash scripts/gecko-package-linux.sh <arşiv> <klasör>` Arch paketi, AUR dosyaları, Debian paketi, AppImage ve Flatpak üretir. Arch ve Debian için güvenlik araçları ayrı `kuytu-security` paketidir; AppImage ve Flatpak onları yalnızca `KUYTU_SECURITY=1` ile içerir. AppImage için `appimagetool` gerekir (`APPIMAGETOOL` ile yolu verilebilir).
4. Arşivi, `.sha256` ve `.sig` dosyalarıyla `v<sürüm>` etiketli bir GitHub yayınına ekle.

**Durum (2026-12-26): Kaynak kod herkese açık, hazır derlenmiş sürüm yok.** Güncelleyici ve AUR paketi dosyaları GitHub yayınından indirdiği için, ilk yayına kadar ikisi de kullanılmaz ve güncelleme denetimi varsayılan olarak kapalıdır. Yeni sürüm bu bilgisayarda `bash scripts/gecko-build.sh` ile derlenip kurulur.

## Prism

`scripts/gecko-prepare-prism.sh`, Prism'in sabitlenmiş resmi Linux sürümünü SHA-256 ile doğrular ve lisans dosyalarıyla `runtime/prism` altına koyar. Sistemde Prism kuruluysa o kullanılır. Prism, WebKitGTK 4.1 ister; Flatpak çalışma ortamında bu olmadığından Flatpak paketinde Prism yoktur. Flatpak ayrıca sistemdeki Tor, mitmproxy ve Docker'a erişemez; Tor sekmesi ve pentest araçları için kullanıcı kurulumunu veya Arch paketini kullan.
