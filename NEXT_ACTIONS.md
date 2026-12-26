# Kuytu — Açık işler

Bu dosya yalnızca bitmemiş işleri tutar. Yapılanlar ve nasıl denendikleri [yol haritasındadır](docs/ROADMAP.md); ürün kararları [Ürün Kararları](docs/PRODUCT_DECISIONS.md), Gecko'ya geçişin kaydı [Gecko Geçiş Planı](docs/GECKO_MIGRATION_PLAN.md) içindedir.

## Yapılacaklar

- [ ] `scripts/update-engine.py` komutunu ilk gerçek ESR nokta sürümünde çalıştır. Uydurma sürümler ve küçük depolarla denendi; gerçek derlemeyle henüz denenmedi. Şu anki taban 153.9.0.
- [ ] Windows sürümü. Kod, kurucu ve derleme betiği hazır (`docs/WINDOWS.md`); 2026-12-26'da Linux'ta derlendi, kurucu, tarayıcı ve yerel hizmet Wine'da denendi. Kalan: gerçek Windows'ta deneme ve WebGPU (`dxcompiler.dll`).
- [ ] macOS. Karar verilene kadar başlanmaz.
- [ ] KWin 6.8.5 yaygınlaşınca `KUYTU_KWIN_FRAME_BLUR` düzeltmesini `gecko-run.sh` ve `glass-background-blur.patch` içinden çıkar.

## Denenmeyenler

- [ ] Güvenlik araçlarının panelden gerçek kurulumu (parola gerekir).
- [ ] Gerçek Plasma oturumunda KRunner, telefona gönderme ve site uygulamalarının görev çubuğundaki yeri.
- [ ] Tor için obfs4 ve Snowflake köprüleri.
- [ ] Yapay zekâ panelinde gerçek hesapla oturum açma.
- [ ] Kurulu bir Kali veya BlackArch makinesi. Resmî konteynerlerde denendi.
- [ ] Bağımsız güvenlik denetimi.

## Kararlar

- Chromium'un v12 ve v20 şifrelemesi için okuyucu yazılmaz: Linux'taki Chromium v12'yi varsayılan olarak yazmaz, v20 yalnızca Windows'tadır. Böyle bir kayıt atlanır ve raporda sayılır.
- Depo 2026-12-26'dan beri herkese açıktır. Hazır derlenmiş sürüm yayımlanmaz ve AUR'a yüklenmez; güncelleyici böyle bir yayın istediği için yeni sürüm elle kurulur. Depoya API anahtarı konmaz.
- Güvenlik araçları kurulumun isteğe bağlı parçasıdır (2026-12-26).
- Kali/BlackArch konteyner ve sanal makine profilleri yapılmaz: Kuytu zaten bu sistemlerin içinde çalışır.
- Eski QtWebEngine uygulaması (`browser/`) tarihsel prototiptir; geliştirilmez.
