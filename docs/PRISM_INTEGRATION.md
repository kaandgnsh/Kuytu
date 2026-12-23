# Prism tabanlı Kuytu İndirme Yöneticisi

## Karar ve kapsam

Kuytu, [FortoGraphy/prism-download-manager](https://github.com/FortoGraphy/prism-download-manager) projesini temel alacak. Amaç, Prism'in indirme motorunu, arayüzünü ve kullanıcı iş akışlarını mümkün olduğunca korumak; yalnızca Kuytu markası, Gecko dağıtımı, kurulum ve tarayıcı entegrasyonu için gerekli değişiklikleri yapmak. Orijinal telif ve lisans bildirimleri silinmeyecek.

Prism upstream'in kendi kodu MIT lisanslıdır. Bu, depodaki her bağımlılığın MIT olduğu anlamına gelmez: upstream `THIRD_PARTY.md` ve bileşenlerin kendi lisans metinleri de dağıtımda korunmalıdır. Özellikle UnRAR bildirimi ve FFmpeg/yt-dlp gibi ayrı dağıtılan araçların lisans koşulları ayrıca ele alınmalıdır.

## Bu committe uygulanan tarayıcı katmanı

Gecko dağıtım politikası, resmi Firefox Add-ons (AMO) üzerinden Prism Firefox eklentisini normal kurulumla sunar:

- Eklenti kimliği: `prism@prismdl.site`
- AMO kaynağı: `https://addons.mozilla.org/firefox/addon/prism-download-manager/`
- Dağıtım URL'si: `https://addons.mozilla.org/firefox/downloads/latest/prism-download-manager/latest.xpi`
- Politika: `normal_installed`; kullanıcı eklentiyi yönetebilir.
- Firefox eklenti imza denetimi kapatılmaz. `xpinstall.signatures.required=false` kullanılmaz.

ESR tabanımız Firefox 153.9.0 olduğundan upstream eklentinin Firefox 140+ gereksinimini sürüm numarası bakımından karşılar. Gerçek ESR binary üzerinde yükleme ve çalıştırma testi henüz yapılmadı.

## Çalışma biçimi

Prism'in Firefox eklentisi, indirme yanıt başlıklarını ve indirme olaylarını izler. Firefox'un dosya olarak kaydedeceği attachment yanıtlarında istek kararını başlık aşamasında verir; diğer bazı indirmeler için `downloads.onCreated` geri dönüş yolunu kullanır. Kabul edilen indirmede tarayıcı indirmesi iptal edilir; Prism uygulaması devrederse indirme tarayıcıda kalır (fail-open).

Giriş yapmış sitelerde indirme devamlılığı için eklenti URL, sayfa adresi, User-Agent, Referer ve ilgili site çerezlerini yerel Prism uygulamasına Native Messaging üzerinden iletebilir. Upstream dokümanı bu aktarımın ağ üzerinden Prism sunucularına değil, aynı bilgisayardaki uygulamaya yapıldığını belirtir. Bu nedenle:

- Kuytu/Prism native host yalnızca yerel, doğrulanmış uygulama köprüsü olarak kullanılmalı.
- URL, Referer ve çerezler loglanmamalı; hata raporlarına eklenmemeli.
- Özel pencerelerde ve konteyner kimliklerinde aktarım davranışı ayrıca test edilmeli.
- `blob:` / `data:` indirmelerinin her zaman devralınacağı varsayılmamalı.
- DRM korumalı medya veya erişim izni olmayan kaynaklar için indirme garantisi verilmemeli.

## Henüz yapılmamış işler

1. Prism kaynağını Kuytu'ya ait gerçek bir fork olarak ayırmak ve upstream commit'i sabitlemek.
2. Prism'in Tauri/Rust/React uygulamasını Arch/CachyOS üzerinde kaynak koddan derlemek.
3. Kuytu markalaması ve uygulama kimliği dışında upstream UI/işlevleri değiştirmemek.
4. Native host'u Kuytu kurulumuna dahil etmek; Firefox manifestini kullanıcı düzeyinde ve kaldırılabilir şekilde kaydetmek.
5. AMO'daki resmi Prism eklentisinin native host kimlik kontrolüyle uyumunu korumak. Fork'a özel eklenti kimliği ancak AMO imzalama ve host allowlist süreci hazır olduğunda değiştirilmeli.
6. Tarayıcı indirmesinin devralınması, Alt ile atlama, fail-open, tekrar indirme/çift indirme, çerez aktarımı, özel pencere ve hata durumlarını ESR üzerinde test etmek.
7. Video overlay, HLS/DASH ve yt-dlp iş akışları için gerçek destek matrisi çıkarmak.
8. Arch paketleme ve kaldırmada Prism uygulama verisini, indirme geçmişini ve kullanıcının dosyalarını varsayılan olarak silmemek.

## Kaynak inceleme notları

- Upstream proje: https://github.com/FortoGraphy/prism-download-manager
- Upstream tarayıcı entegrasyonu: https://github.com/FortoGraphy/prism-download-manager/blob/main/docs/guide/browser-extension.md
- Upstream kurulum: https://github.com/FortoGraphy/prism-download-manager/blob/main/docs/guide/installation.md
- Upstream lisans: https://github.com/FortoGraphy/prism-download-manager/blob/main/LICENSE
- Üçüncü taraf bildirimleri: https://github.com/FortoGraphy/prism-download-manager/blob/main/THIRD_PARTY.md

**Durum:** İmzalı AMO eklentisinin Gecko dağıtım politikasına eklenmesi kodlandı. Prism uygulamasının fork edilmesi, native host paketlenmesi ve gerçek indirme devri tamamlanmış değildir.
