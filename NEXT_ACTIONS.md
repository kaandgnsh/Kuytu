# Kuytu — Açık işler

Bu dosya yalnızca bitmemiş işleri tutar. Yapılanlar ve nasıl denendikleri [yol haritasındadır](docs/ROADMAP.md); ürün kararları [Ürün Kararları](docs/PRODUCT_DECISIONS.md), Gecko'ya geçişin kaydı [Gecko Geçiş Planı](docs/GECKO_MIGRATION_PLAN.md) içindedir.

## Yapılacaklar

- [ ] `scripts/update-engine.py` komutunu ilk gerçek ESR nokta sürümünde çalıştır. Uydurma sürümler ve küçük depolarla denendi; gerçek derlemeyle henüz denenmedi. Şu anki taban 153.9.0.
- [ ] Tek bir sekme için açılan Tor, eklentilerin içerik betiklerinden giden istekleri kapsamıyor: bu isteklerde sekme numarası olmadığı için doğrudan bağlantıdan çıkıyorlar. Sayfanın kendi istekleri Tor'dan gider. Tor konteyneri ve gizli pencere bağlantısı sekme numarasına değil konteynere bakar.
- [ ] Windows ve macOS. Kaan karar verene kadar başlanmaz.

## Denenmeyenler

- [ ] Yapay zekâ panelinde gerçek hesapla oturum açma.
- [ ] Kurulu bir Kali veya BlackArch makinesi. Resmî konteynerlerde denendi.
- [ ] Bağımsız güvenlik denetimi.

## Kararlar

- Chromium'un v12 ve v20 şifrelemesi için okuyucu yazılmaz: Linux'taki Chromium v12'yi varsayılan olarak yazmaz, v20 yalnızca Windows'tadır. Böyle bir kayıt atlanır ve raporda sayılır.
- Kuytu herkese açık yayımlanmaz; depo özel kalır, AUR'a yüklenmez. Güncelleyici herkese açık bir yayın istediği için yeni sürüm elle kurulur.
- Kali/BlackArch konteyner ve sanal makine profilleri yapılmaz: Kuytu zaten bu sistemlerin içinde çalışır.
- Eski QtWebEngine uygulaması (`browser/`) tarihsel prototiptir; geliştirilmez.
