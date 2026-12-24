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

ESR tabanımız Firefox 153.9.0 olduğundan upstream eklentinin Firefox 140+ gereksinimini sürüm numarası bakımından karşılar. Eklenti gerçek ESR binary üzerinde kuruldu ve indirme devri denendi.

## Çalışma biçimi

Prism'in Firefox eklentisi, indirme yanıt başlıklarını ve indirme olaylarını izler. Firefox'un dosya olarak kaydedeceği attachment yanıtlarında istek kararını başlık aşamasında verir; diğer bazı indirmeler için `downloads.onCreated` geri dönüş yolunu kullanır. Kabul edilen indirmede tarayıcı indirmesi iptal edilir; Prism uygulaması devrederse indirme tarayıcıda kalır (fail-open).

Giriş yapmış sitelerde indirme devamlılığı için eklenti URL, sayfa adresi, User-Agent, Referer ve ilgili site çerezlerini yerel Prism uygulamasına Native Messaging üzerinden iletebilir. Upstream dokümanı bu aktarımın ağ üzerinden Prism sunucularına değil, aynı bilgisayardaki uygulamaya yapıldığını belirtir. Bu nedenle:

- Kuytu/Prism native host yalnızca yerel, doğrulanmış uygulama köprüsü olarak kullanılmalı.
- URL, Referer ve çerezler loglanmamalı; hata raporlarına eklenmemeli.
- Prism indirmeyi kendi programıyla yapar; sekmenin Tor/vekil sunucu bağlantısını ve konteynerini bilmez. Bu yüzden `gecko/app/KuytuDownloadGuard.sys.mjs`, böyle bir sekmeden gelen her devri (otomatik indirme, video düğmesi, sağ tık menüsü) durdurur ve dosya tarayıcıda, sekmenin kendi bağlantısıyla iner.
- Prism gizli pencerelerde çalışmaz.
- Prism'in sürdürdüğü indirmeler tarayıcının indirme panelinde görünür (`gecko/app/KuytuPrism.sys.mjs`): ilerleme, hız, kalan süre, duraklatma, sürdürme, iptal. Bilgi, Prism'in kendi komutundan (`prism-native-host list`) saniyede bir okunur; yalnızca indirme sürerken. Prism bunu ancak **Ayarlar > MCP & CLI** açıkken yanıtlar; bu izin bilgisayardaki başka programların da Prism'i yönetmesine izin verir, bu yüzden Kuytu onu kendisi açmaz, bir kez hatırlatır.
- Tarayıcıda iptal, Prism'de duraklatıp listeden kaldırır; Prism'in çöpünden geri alınabilir. Tarayıcı kapanınca Prism indirmeyi sürdürür. Kapalı bir Prism bu iş için açılmaz.
- Bu satırlar eklentilerden gizlidir (`gecko/patches/prism-downloads.patch`): Prism'in eklentisi onları yeni indirme sanıp yeniden devralıyordu.
- `blob:` / `data:` indirmelerinin her zaman devralınacağı varsayılmamalı.
- DRM korumalı medya veya erişim izni olmayan kaynaklar için indirme garantisi verilmemeli.

## Kuytu ile dağıtım

Kuytu, Prism'i değiştirmeden dağıtır; ayrı bir fork yoktur. Böylece resmi AMO eklentisinin kimlik denetimi çalışır ve Prism güncellemeleri tek satırla alınır. `scripts/gecko-prepare-prism.sh` sabitlenmiş resmi Linux paketini SHA-256 ile doğrular, `prism`, `prism-native-host`, `LICENSE` ve `THIRD_PARTY.md` dosyalarını kopyalar. Sistemde Prism kuruluysa o kullanılır. Kaldırma betiği yalnızca kendi native host kaydını siler; Prism verisine ve indirilen dosyalara dokunmaz.

ESR 153.9.0 üzerinde denenenler: indirme devri (Prism penceresi açıldı, tarayıcı indirmesi iptal edildi) ve Prism yanıt vermediğinde indirmenin tarayıcıda tamamlanması. 2026-12-24'te sahte bir Prism programı ve sayaçlı bir vekil sunucuyla denenenler: devir ve çerez aktarımı, Alt ile atlama, konteyner ve vekil sunucu sekmelerinde indirmenin tarayıcıda kalması, hiçbir dosyanın iki kez inmemesi ve ayarlardan Prism'i kapatma. Yalıtılmış gerçek bir Prism 1.4.2 ile: panelde ilerleme, duraklatma, sürdürme, iptal, Prism'in kendi penceresinden duraklatma, tamamlanma, tarayıcı kapanınca sürme ve yeniden açılınca görünme. HLS/DASH ve yt-dlp akışları denenmedi.

## Kaynak inceleme notları

- Upstream proje: https://github.com/FortoGraphy/prism-download-manager
- Upstream tarayıcı entegrasyonu: https://github.com/FortoGraphy/prism-download-manager/blob/main/docs/guide/browser-extension.md
- Upstream kurulum: https://github.com/FortoGraphy/prism-download-manager/blob/main/docs/guide/installation.md
- Upstream lisans: https://github.com/FortoGraphy/prism-download-manager/blob/main/LICENSE
- Üçüncü taraf bildirimleri: https://github.com/FortoGraphy/prism-download-manager/blob/main/THIRD_PARTY.md

**Durum:** Prism Kuytu paketine dahil; indirme devri gerçek binary üzerinde çalıştı.
