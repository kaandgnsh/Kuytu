# Kuytu — Açık işler

Bu dosya yalnızca bitmemiş işleri tutar. Yapılanlar ve nasıl denendikleri [yol haritasındadır](docs/ROADMAP.md); ürün kararları [Ürün Kararları](docs/PRODUCT_DECISIONS.md), Gecko'ya geçişin kaydı [Gecko Geçiş Planı](docs/GECKO_MIGRATION_PLAN.md) içindedir.

## Yapılacaklar

- [ ] Yeni Firefox ESR nokta sürümlerini izleme: sürüm notlarını oku, `gecko/UPSTREAM.lock` kilidini yükselt, yamaları temiz kaynağa uygula, derle ve dene. Şu anki taban 153.9.0.
- [ ] Chromium v12 (Secret Portal) ve v20 (App-Bound) biçiminde şifrelenmiş çerez ve parolaların aktarımı. v11 çalışır; ötekiler atlanır ve raporda yazılır.
- [ ] Windows ve macOS. Kaan karar verene kadar başlanmaz.

## Denenmeyenler

- [ ] Chrome, Chromium, Vivaldi, Opera ve Edge'in gerçek profillerinden aktarım. Gerçek profille yalnızca Brave denendi; ötekiler uydurma profillerle denendi.
- [ ] Yapay zekâ panelinde gerçek hesapla oturum açma, LM Studio ve llama.cpp.
- [ ] Kurulu bir Kali veya BlackArch makinesi. Resmî konteynerlerde denendi.
- [ ] Bağımsız güvenlik denetimi.

## Kararlar

- Kuytu herkese açık yayımlanmaz; depo özel kalır, AUR'a yüklenmez. Güncelleyici herkese açık bir yayın istediği için yeni sürüm elle kurulur.
- Kali/BlackArch konteyner ve sanal makine profilleri yapılmaz: Kuytu zaten bu sistemlerin içinde çalışır.
- Eski QtWebEngine uygulaması (`browser/`) tarihsel prototiptir; geliştirilmez.
