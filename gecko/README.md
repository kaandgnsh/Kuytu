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

## Build ve smoke test

Depo kökünden:

```bash
bash scripts/gecko-build.sh
```

Yalnızca derlemek için:

```bash
bash scripts/gecko-build.sh --build-only
```

İlk derleme uzun sürebilir. Başarı ölçütü `Your build was successful!` çıktısıdır; normal modda ardından `./mach run --temp-profile` ile uygulama açılmalıdır. Bu ilk smoke test upstream Firefox'tur; Kuytu markası, uygulama kimliği, profil yolu veya Kuytu özellikleri henüz eklenmiş değildir.

## Lisans

Mozilla kaynak kodunun MPL-2.0 lisansını ve tüm üçüncü taraf lisans bildirimlerini kaynak çalışma ağacında koru. Kuytu'ya ait yamalar ayrı commitlerde tutulmalı; upstream dosyalarındaki lisans bildirimleri silinmemelidir.
