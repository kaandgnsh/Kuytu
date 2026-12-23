# Kuytu

Kuytu, gizlilik odaklı yönlendirme ve güvenlik iş akışları için geliştirilen erken aşama bir LibreWolf/Gecko tarayıcı katmanıdır. Tarayıcı çatallaması değildir; mevcut LibreWolf kurulumunun üzerine eklenir. Varsayılan uygulama dili Türkçedir; popup, ayarlar, güvenlik paneli, çoklu çalışma alanı ve bildirimlerdeki dil seçimi İngilizceye geçirilebilir.

**Sürüm:** 0.2.0 yayın adayı (imzasız, kararlı sürüm değil). Gerçek LibreWolf entegrasyonu, Mozilla imzası ve Linux masaüstü doğrulaması bitmeden kararlı sürüm olarak kullanılmamalıdır. Değişiklikler: [CHANGELOG.md](CHANGELOG.md).

## Uygulanan temel

- Normal, Katı ve Pentest yönlendirme modlarına sahip WebExtension çekirdeği.
- Sekme ve konteyner bazlı yönlendirme, gizli pencerelerde varsayılan Tor, .onion yönlendirmesi, gerçek SOCKS5 el sıkışma denetimi başarılı olana kadar fail-closed başlangıç ve cookieStoreId eksikliğinde fail-closed koruması.
- Native Messaging üzerinden stdio ile haberleşen yerel yardımcı daemon; ağ üzerinde kontrol portu açmaz.
- Yalnızca loopback adresine bağlanan isteğe bağlı mitmproxy/mitmdump yakalama hattı.
- İzin/engelleme listeli Pentest kapsam koruması; boş izin listesinde kapalı kalma, IPv4/IPv6 CIDR, alan adı/alt alan adı ve IDN normalizasyonu.
- Yakalama proxy’sini başlatmak için kapsam denetimi ve en az bir izin kuralı zorunludur; proxy çalışırken koruma kapatılamaz veya liste boşaltılamaz. Host override işleminde hem istenen alan adı hem gerçek upstream hedefi kapsamda olmalıdır.
- Yerel popup, kapsam ayarları ve trafik/bulgu paneli (varsayılan Türkçe, İngilizce dil seçeneği); panel maskelenmiş istek ayrıntılarını açar, pasif bulgu durumlarını günceller ve HAR ile boyut sınırına bağlı WARC çıktısı indirir.
- Metin gövdelerinde hassas veri maskeleme ve binary gövdelerde base64/byte koruması ile HAR/WARC dışa aktarma.
- Kullanıcı dizinine kurulum ve güvenli kaldırma betiği.
- Gesturefy-benzeri yerleşik fare/rocker/tekerlek hareketleri: sol/orta/sağ tuş seçimi, geri/ileri, yakınlaştırma, sekme sabitleme/sessize alma, arşiv ve dört bölmeli çalışma alanı komutları. Metin alanları ve medya oynatıcılarında hareketler devre dışı kalır; Ayarlar'dan `L back`, `DR close-tab` biçiminde en çok dört yönlü kombinasyonlar kişiselleştirilebilir.
- YouTube SponsorBlock: isteğe bağlı etkinleştirme, kategori seçimi ve toplulukça işaretlenmiş `skip` segmentlerini otomatik atlama. Tam video kimliği gönderilmez; SponsorBlock'un önerdiği dört karakterlik SHA-256 öneki kullanılır. Rein (Remove YouTube Suggestions) ile aynı YouTube sayfasında birlikte çalışacak şekilde `www.youtube.com` ve `m.youtube.com` alanlarını kapsar; Rein'in ayarlarına veya verilerine müdahale etmez.
- Linux Energy Saver her dakika `/sys/class/power_supply` üzerinden pil/AC durumunu okur. Otomatik modda pildeyken hareket/animasyon yükü azaltılır; 30 dakikayı aşan boşta sekmeler uyutulur. Aktif, sabitlenmiş, ses çalan veya kullanıcı form alanına yazmış sekmeler korunur.
- 2, 3 veya 4 panelli çalışma alanı. Paneller HTTP(S) sayfalarını sandbox'lı iframe'lerde açar; bazı sitelerin CSP/X-Frame-Options kuralları gömmeyi engeller. Böyle sayfalar tek tıkla yeni sekmede açılır.
- Web Archives: sağ tık menüsünden Wayback geçmişini açma ve Save Page Now; 404/410, DNS ve seçili bağlantı hatalarında arşiv bildirimi. Arşiv sekmesi kaynak sekmenin konteynerini ve sekme-özel Tor/direct kuralını devralır. SponsorBlock API isteğinin Tor/proxy eşleşmesi gerçek LibreWolf testinde ayrıca doğrulanmalıdır.

## Hızlı başlangıç

CachyOS/Arch Linux üzerinde depoyu indirip uygulamayı geçici geliştirme oturumunda başlatmak için:

```bash
git clone https://github.com/kaandgnsh/Kuytu.git
cd Kuytu
sudo pacman -S --needed nodejs npm
./install.sh --dry-run
./install.sh
./kuytu run --npx
```

`./kuytu run --npx` Kuytu uzantısını geçici bir LibreWolf geliştirme profiline yükler. Tarayıcıyı kapattığında bu geçici uzantı kurulumu sona erer. Kalıcı kullanım için Mozilla tarafından imzalanmış XPI gerekir; aşağıdaki imzalama bölümüne bak. Trafik yakalama ve Pentest CA kurulumu isteğe bağlıdır; bunlar için ayrıca `mitmproxy` ve `nss` paketleri gerekir.

## Gereksinimler

- LibreWolf 140 veya üzeri kurulu Linux masaüstü (uzantı Manifest V2 kullanır).
- Python 3.10 veya üzeri.
- Kurulum/regresyon testleri için Node.js 18 veya üzeri.
- Geliştirme oturumu ve Mozilla imzalama için güncel `web-ext` (npm ile kurulabilir); `web-ext` 10.x, Node.js 22 veya üzerini gerektirir. Kurulumdaki JS testleri Node.js 18+ ile çalışır; `./kuytu run`, `./kuytu sign` ve `./kuytu release` Node.js 22+ denetler.
- Yalnızca trafik yakalama için mitmproxy paketinden mitmdump gerekir. Kurulum betiği bunu otomatik yüklemez.
- Yalnızca yakalama CA sertifikasını ayrı Pentest profiline eklemek için NSS certutil gerekir.

Kurulum betiği sistem paketlerini, tarayıcı imza politikasını, mevcut profilleri veya tarayıcı tercihlerini değiştirmez.

Arch/CachyOS için gerekli geliştirme ve yakalama araçları:

    sudo pacman -S --needed nodejs npm mitmproxy nss
    npm install --global web-ext@10

`nodejs`/`npm` geliştirme oturumu ve testler, `mitmproxy` HTTP yakalama, `nss` ise `certutil` ile yalnızca Pentest profiline CA yüklemek içindir. Kuytu kurucusu bu sistem paketlerini kendisi yüklemez.
Kuytu şu an yerel Linux LibreWolf paketiyle çalışmayı hedefler. Flatpak LibreWolf sandbox'ında Native Messaging daemon köprüsü henüz desteklenmediğinden Flatpak sürümünde çalıştırma desteklenmez.

Yakalama proxy’si başlatılırken Firefox isteğe bağlı `websiteActivity` ve `websiteContent` izinleri ister. İzin verilmezse proxy başlamaz; izin sonradan kaldırılırsa proxy durdurulur. İstek ve yanıt verileri bu cihazdaki Kuytu daemon’una aktarılır ve yerel olarak saklanır.

## Kurulum

Depo dizininde çalıştır:

    ./install.sh --dry-run
    ./install.sh

Betik daemon dosyalarını kullanıcı veri dizinine kopyalar, LibreWolf ve Firefox için Native Messaging kaydı oluşturur ve XPI paketini üretir. sudo kullanmaz.

### Tek komutla Linux geliştirme oturumu

Kurulumdan sonra, depo kök dizininde:

    ./kuytu doctor
    npm install --global web-ext@10
    ./kuytu run

`./kuytu run`, uzantıyı LibreWolf'un geçici geliştirme profiline yükleyip tarayıcıyı başlatır. `web-ext` kurmak istemiyorsan `./kuytu run --npx` komutu npm üzerinden `web-ext@10` indirerek çalıştırır. `--browser /mutlak/yol/librewolf` ile tarayıcı yolunu açıkça belirtebilirsin.

Pentest testi için ayrı profili oluşturup bir kez başlatarak `prefs.js` dosyasını üret:

    ./kuytu profile create pentest
    ./kuytu profile launch pentest

LibreWolf'u kapattıktan sonra profili geliştirme oturumuna kopyalayarak aç:

    ./kuytu run --firefox-profile "$HOME/.librewolf/Kuytu Profiles/Kuytu Pentest"

`web-ext`, kaynak profili geçici bir profile kopyalar; geliştirme oturumu kaynak profile değişiklik yazmaz. `web-ext`, verilen profilin çerezlerini ve site verilerini geçici profile kopyalayabilir. Günlük kullandığın profili kesinlikle verme; yalnızca Kuytu'nun oluşturduğu ayrı Normal/Strict/Pentest profillerini kullan. TLS CA kurulumunu Kuytu ayarlarında kaynak `Kuytu Pentest` profil yoluna yap; CA oluşturulduktan sonra tarayıcıyı kapatıp aynı komutla yeniden aç. Böylece yeni geçici profil CA'yı kaynak profilden devralır.

Bu geliştirme oturumudur: tarayıcı kapanınca geçici uzantı kurulumu da biter. Kalıcı günlük kullanım için Mozilla tarafından imzalanmış XPI gerekir; imza, AMO hesabı ve API kimlik bilgileri gerektirir. İmza doğrulamasını kapatan veya tarayıcı güvenlik politikasını değiştiren bir kestirme kullanılmaz.

İmzalı XPI üretildikten ve `dist/` altında bulunduğunda Node.js gerektirmeyen üretim kurulumunu çalıştır:

    ./install-release.sh dist/kuytu-signed.xpi

Bu komut, imza metaverisini ve paket içeriğini doğrular; yerel daemon ve Native Messaging kaydını kullanıcı dizinine kurar. Ardından XPI'yi LibreWolf içinde **about:addons → dişli menüsü → Install Add-on From File** ile seç. Firefox/LibreWolf imzanın güven zincirini kurulum anında ayrıca doğrular. Kaldırma: `./install.sh --geri`.

Kalıcı, kendi dağıtımın için Mozilla imzası isteyebilirsin. AMO geliştirici hesabından aldığın API bilgilerini yalnızca oturum ortam değişkeni olarak tanımla; repoya veya dosyaya yazma:

    export WEB_EXT_API_KEY='AMO_JWT_ISSUER'
    export WEB_EXT_API_SECRET='AMO_JWT_SECRET'
    ./kuytu sign

Tam yayın ön kontrolü, Mozilla lint, testler, XPI oluşturma ve ardından imzalama için:

    ./kuytu release

Komut tüm yerel kontroller geçmeden imzaya geçmez. AMO kimlik bilgileri tanımlı değilse kontrolleri tamamladıktan sonra imzayı atlar ve eksik kimlik bilgileri için ayrı çıkış kodu verir.

Komut `dist/` altında imzalı, listelenmeyen XPI üretmeyi ister. Mozilla inceleme/imza sonucunu onaylamadan dosyanın imzalı veya kurulabilir olduğunu varsayma. İmzalama başarılı olduktan sonra LibreWolf'ta `about:addons` → dişli menüsü → “Install Add-on From File” yoluyla üretilen `.xpi` dosyasını seç.

`./kuytu build` yerel, imzasız XPI üretir; tek başına kalıcı kurulum anlamına gelmez.

Kurulumu geri almak için:

    ./install.sh --geri

Kaldırma işlemi yalnızca Kuytu program dosyalarını ve kurulu Kuytu daemon'ına işaret eden host kayıtlarını siler. Tarayıcı profilleri ile yerel durum/yakalama verileri korunur.

## M0 kurulum ön kontrolü

Kurulumdan sonra depo dizininde `python scripts/m0-selfcheck.py` komutunu çalıştır. Native Messaging kayıtlarını, daemon el sıkışmasını, XPI kaynaklarını ve isteğe bağlı yakalama bağımlılıklarını kontrol eder; tarayıcı profillerini veya sertifikaları değiştirmez. İlk çalıştırmada daemon özel durum dizinini ve SQLite şemasını oluşturabilir.

## Tarayıcı özelliklerinin sınırları

- SponsorBlock varsayılan olarak kapalıdır. Ayarlardan açılırken isteğe bağlı `websiteActivity` izni istenir; izin geri alınırsa SponsorBlock kapanır. Segment bulunamazsa oynatım etkilenmez. API yanıtındaki video süresi ile oynatılan videonun süresi uyuşmuyorsa segmentin yanlış sürüme ait olma riskini azaltmak için segment uygulanmaz.
- Wayback bağlantıları kullanıcı eylemi veya erişilememe bildirimi sonrası açılır; arşiv sekmesi kaynak sekmenin konteyner/Tor bağlamını devralır. SponsorBlock API isteğinin Tor/proxy eşleşmesi gerçek LibreWolf testinde ayrıca doğrulanmalıdır. Yerel tek-dosya HTML arşiv ve arşiv takvimi henüz uygulanmadı. Yakalama proxy'sinin WARC çıktısı ayrı bir özelliktir.
- Dört panelli görünüm gerçek tarayıcı sekmelerinin DOM'una erişmez; sayfalar iframe içinde çalışır. CSP veya X-Frame-Options gömmeyi engelleyebilir; bu kısıtlamayı aşmaya çalışmaz.
- Energy Saver otomatik pil tespiti Linux sysfs'e bağlıdır. Pil bilgisi alınamazsa otomatik mod tasarrufu açık varsaymaz. Sekme uyutma yalnızca 30 dakikadan uzun boşta kalan, sabitlenmemiş, ses çalmayan ve form alanına daha önce yazılmamış HTTP(S) sekmelerine uygulanır; yazılmış sekmelerin koruması arka plan yeniden başlatmalarında da saklanır.
- Fare hareketleri Ayarlar sayfasından tuş ve tekerlek seçimiyle kişiselleştirilebilir; yalnızca izin verilen komutlar ve en fazla dört yönlü kombinasyon kaydedilir.

## Geliştirme kontrolleri

    python scripts/verify-extension.py
    python scripts/verify-xpi.py dist/kuytu-unsigned.xpi
    node --test tests/*.test.js
    python -m unittest discover -s tests -p 'test_*.py' -v
    python -m compileall -q daemon scripts tests
    bash -n install.sh

GitHub Actions, push ve pull request işlemlerinde sözdizimi ve regresyon kontrollerini çalıştırır. Yerel kurulum betiği de Python testleriyle birlikte Node.js sözdizimi ve yönlendirme testlerini çalıştırır.

## Pasif HTTP güvenlik analizi

Bulgu paneli filtrelenmiş en yeni 200 bulguyu SARIF 2.1.0 (kural kataloğu, severity eşlemesi, parmak izleri ve redakte konumlar), JSON, Markdown veya tek dosyalık HTML raporu olarak dışa aktarabilir. HTML çıktısı güvenilmeyen alanları kaçışlar ve yalnızca HTTP(S) adreslerini bağlantıya dönüştürür. Yakalama eklentisi HTML yanıtlarının güvenlik başlıklarını değerlendirir; CORS/Referrer kontrollerini API yanıtlarına da uygular: CSP direktifleri (unsafe-inline/eval ve object kaynak wildcard'ları), HSTS max-age/alt alan adı kapsamı, çerçeve gömme kısıtları, X-Content-Type-Options, CORS wildcard/credentials birleşimi, credentials ile yansıtılan Origin, Vary: Origin, Referrer-Policy ve Set-Cookie Secure/HttpOnly/SameSite ile __Host-/__Secure- prefix kuralları. Bulgular sezgiseldir ve manuel doğrulama gerektirir; CSP nonce/hash farkındalığı yaygın yanlış pozitifleri azaltır. Bulgu URL ve ayrıntıları hem kaydedilirken hem görüntülenirken redakte edilir.

## Güvenlik sınırları ve açık doğrulamalar

- Birim testleri, LibreWolf'un her istekte cookieStoreId verdiğini kanıtlamaz. Bu, izole bir masaüstünde doğrulanmalıdır.
- Yan panel dışa aktarma işlemleri Native Messaging yanıt sınırına tabidir; çok büyük HAR/WARC çıktıları için daha dar yakalama filtresi veya ileride ayrı dosya aktarım hattı gerekir.
- İmzasız XPI yükleme yolu, Native Messaging kaydı, gerçek TLS müdahalesi, yanıt gövdesi yakalama ve CA izolasyonu gerçek LibreWolf kurulumunda doğrulanmayı bekliyor.
- Günlük kullanım tarayıcısında Tor kullanmak anonimlik garantisi değildir. Yüksek riskli anonimlik için bağımsız Tor Browser kullanılmalıdır.
- Aktif tarama yalnızca açıkça yetkilendirilmiş hedeflerle sınırlandırılmalı; Tor üzerinden aktif tarama yapılmamalıdır.

Teknik ayrıntılar: SPEC.md, docs/threat-model.md, docs/m0-automated-checks.md, docs/m0-verify.md ve NEXT_ACTIONS.md.

## Lisans

MPL-2.0. Ayrıntılar için LICENSE dosyasına bak.

## Ayrı LibreWolf profilleri

Mevcut profillerine dokunmadan Normal, Strict ve Pentest profillerini oluştur:

    python scripts/kuytu-profile create normal
    python scripts/kuytu-profile create strict
    python scripts/kuytu-profile create pentest
    python scripts/kuytu-profile list

Profilleri ayrı LibreWolf süreçlerinde başlat:

    python scripts/kuytu-profile launch normal
    python scripts/kuytu-profile launch strict
    python scripts/kuytu-profile launch pentest

Ayarlar her profilin kendi `user.js` dosyasına yazılır ve her başlangıçta yeniden uygulanır. Komut dolu profilleri ezmez; üretilen yapılandırması değiştirilmiş profili başlatmayı reddeder. Strict modu RFP ve letterboxing'i açar, WebRTC'yi kapatır; bazı siteleri ve görüntülü görüşmeleri etkileyebilir. Pentest modu sabit proxy tanımlamaz; yönlendirmeyi Kuytu uzantısı yapar ve yakalama öncesi kapsam koruması gerektirir. CA yüklemeden önce Pentest profilini bir kez açarak `prefs.js` dosyasını oluşturt.

Ortak varsayılan katmanı, LibreWolf yapılandırma dosyasına açıkça verdiğin yola kurabilirsin. İşaretli blok yalnızca `defaultPref` kullanır; profil bazlı `user.js` tercihleri mod ayarlarını geçersiz kılabilir. Var olan kullanıcı içeriği korunur:

    python scripts/kuytu-profile overrides install --path ~/.librewolf/librewolf.overrides.cfg
    python scripts/kuytu-profile overrides status --path ~/.librewolf/librewolf.overrides.cfg
    python scripts/kuytu-profile overrides remove --path ~/.librewolf/librewolf.overrides.cfg

LibreWolf'un yeni XDG yerleşiminde `$XDG_CONFIG_HOME/librewolf/librewolf/librewolf.overrides.cfg` yolunu kullan. Komut açık dosya yolu ister; sembolik bağlantılara veya bozuk işaret bloklarına dokunmaz. Kurulum betiğinin `--geri` seçeneği iki standart LibreWolf yolundaki Kuytu bloklarını kaldırır; özel bir yol kullandıysan kaldırmadan önce `overrides remove` komutunu o yola karşı çalıştır.

Üç profili de oluşturduktan sonra masaüstü başlatıcılarını kullanıcı uygulamaları dizinine kurup kaldırabilirsin:

    python scripts/kuytu-profile desktop install
    python scripts/kuytu-profile desktop remove

Üretilmiş `user.js` dosyasını bilerek düzenlersen, tekrar başlatmadan önce değişikliği kabul ettir:

    python scripts/kuytu-profile adopt strict

Kurulumdan sonra profil ve ön kontrol araçları `$XDG_DATA_HOME/kuytu/bin` altında da bulunur (XDG_DATA_HOME tanımlı değilse `~/.local/share/kuytu/bin`):

    ~/.local/share/kuytu/bin/kuytu-profile create normal
    ~/.local/share/kuytu/bin/kuytu-profile desktop install
    ~/.local/share/kuytu/bin/m0-selfcheck.py

### Kapsam korumalı HTTP Repeater

Yan panelde manuel HTTP isteği oluşturabileceğin bir Repeater bulunur. Yalnızca Pentest modunda, etkin izin listesi, yetkilendiren kişi, başlangıç/bitiş tarihleri ve açık operatör beyanı içeren geçerli bir yetkilendirme kaydı bulunduğunda etkinleşir. Daemon bağlantı kurmadan önce tarih aralığını, izin listesini ve yetkilendirme kapsamını birlikte doğrular. Başlıklar doğrulanır; Host/Content-Length ve hop-by-hop başlıklarına izin verilmez. İstek gövdesi 256 KiB ile sınırlıdır, arayüz TLS doğrulamasını açık tutar. Yanıt varsayılan olarak redakte edilir; binary yanıt gövdeleri redakte görünümde gösterilmez. Operatör beyanı dijital imza veya bağımsız hukuki izin doğrulaması değildir. DNS yanıtları denetlenir ve soket denetlenen IP'ye sabitlenir; özel/rezerve hedefler hem aktif kapsamda hem tarihli yetki kaydında açık IP/CIDR izni gerektirir.
