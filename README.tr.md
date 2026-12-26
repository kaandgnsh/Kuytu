# Kuytu

<p align="center">
  <strong>Gecko tabanlı, bağımsız Linux masaüstü tarayıcısı</strong><br>
  <sub>Firefox ESR kaynak kodu üzerine kurulu • Ayrı profiller • Kuytu markalaması</sub>
</p>

[English](README.md) · **Türkçe**

Kuytu, Firefox/LibreWolf eklentisi veya başka bir tarayıcının teması değildir. Mozilla Firefox kaynak kodundan derlenen, kendi adı ve kullanıcı profilleri bulunan bağımsız bir tarayıcı projesidir. Hedef motor **Gecko**'dur.

> **Geliştirme durumu:** Gecko kaynak kodu sabit bir ESR sürümüne kilitlenmiştir; kurulum, derleme, doğrulama ve paketleme betikleri depodadır. Özellikler gerçek tarayıcıda denendi; neyin denendiği [Yol haritasında](docs/ROADMAP.md#şu-anki-gerçek-durum) yazılıdır. Hazır derlenmiş bir sürüm henüz yayımlanmadı; şimdilik kaynaktan derlenir ve Kuytu bağımsız güvenlik denetiminden geçmemiştir.
> **Kilitli upstream:** Firefox ESR `153.9.0` · `FIREFOX_153_9_0esr_RELEASE` · commit `ddb95fa1bb32e33d7ed8c6b615d83b0fb18eadd1` (`gecko/UPSTREAM.lock`).

## İçindekiler

- [Özellikler ve mevcut durum](#özellikler-ve-mevcut-durum)
- [Sistem gereksinimleri](#sistem-gereksinimleri)
- [Hızlı kurulum](#hızlı-kurulum)
- [İsteğe bağlı güvenlik araçları](#isteğe-bağlı-güvenlik-araçları)
- [Elle derleme: adım adım](#elle-derleme-adım-adım)
- [Tarayıcıyı kullanma](#tarayıcıyı-kullanma)
- [Kurulumu doğrulama ve paketleme](#kurulumu-doğrulama-ve-paketleme)
- [Sorun giderme](#sorun-giderme)
- [Eski Qt prototipi](#eski-qt-prototipi)
- [Geliştirme yol haritası](docs/ROADMAP.md)
- [Geliştirme ve mimari](#geliştirme-ve-mimari)
- [Lisans](#lisans)

## Özellikler ve mevcut durum

Tüm özelliklerin işaretli ilerleme listesi için [Geliştirme Yol Haritası](docs/ROADMAP.md) dosyasına bak.

![Kuytu yeni sekme](docs/images/kuytu-yeni-sekme.png)

![Dört sekmeli ayrık görünüm ve sekme grupları](docs/images/kuytu-bolunmus-ekran.png)

![Bağlantının kısa sağ tık menüsü ve “Grupta aç”](docs/images/kuytu-sag-tik.png)

![Açık sekmelerden grup oluşturan panel](docs/images/kuytu-acik-sekmelerden-grup.png)

![Ayarlar sayfası](docs/images/kuytu-ayarlar.png)

![Özellikler: kipler hazır ayardır, her özelliğin bir anahtarı vardır](docs/images/kuytu-ozellikler.png)

![Kalkan paneli bu sayfanın çerez penceresinin reddedildiğini söylüyor](docs/images/kuytu-cerez-kalkan.png)

![Durum sayfası](docs/images/kuytu-durum.png)

![Yedek ve eşitleme](docs/images/kuytu-yedek.png)

![Koyu teması olmayan bir sayfa ve bu sitenin görünümü paneli](docs/images/kuytu-koyu-sayfa.png)

![Gizli pencerede Tor bağlantısı](docs/images/kuytu-gizli-baglanti.png)

![Yan panelde açık sayfayı özetleyen yerel model](docs/images/kuytu-yapay-zeka.png)

![Okuduğun sayfaları bulan hafıza](docs/images/kuytu-hafiza.png)

![Prism'in indirmesi tarayıcının indirme panelinde](docs/images/kuytu-prism-indirme.png)

![Kilitli bir çalışma alanı ve kendi konteyneri olan bir alan](docs/images/kuytu-calisma-alanlari.png)

### Gecko sürümünde olanlar

- **Yeni sekme:** Wikimedia Commons'tan rastgele tablo, manzara, mimari veya doğa görseli, sekme açılmadan hazırlanır; tam ekran görsel; üstte, ortada, altta ya da gizli arama çubuğu; sitelerin kendi logolarıyla kısayollar; isteğe bağlı görsel yer imleri. Ayrıntı: [Yeni Sekme](docs/NEW_TAB.md).
- **Görünüm:** Vurgu rengi masaüstünden gelir; açık ve koyu tema; Türkçe ve İngilizce menüler; isteğe bağlı dikey sekmeler (ana menü); yan panel solda ya da sağda.
- **Koyu sayfalar:** Koyu teması olmayan sayfaları, sistem teması koyuysa karartır; resimlere, videolara ve haritalara dokunmaz. Koyu teması olan site kendininkini gösterir. Site site kapatılır; Ayarlar > Görünüm'den hep açılır ya da tümden kapatılır. Sıkı kipin hazır ayarında kapalıdır, çünkü site bunu ölçebilir.
- **Bu sitenin görünümü:** Sayfaya sağ tık > Kuytu > Bu sitenin görünümü; yazı tipi, yazı boyutu, kendi CSS kuralların ve 0,25-4 kat video hızı. Kuytu her siteyi ayrı hatırlar; gizli pencerede seçtiklerin diske yazılmaz.
- **Cam üst çubuk:** Sekme ve araç çubuğunun arkasından masaüstü görünür. Sayfalar ve gizli pencereler saydam olmaz; Sıkı kipin hazır ayarında kapalıdır. Ayarlar > Görünüm'den kapatılır.
- **Plasma:** Tek anahtarla KRunner açık sekmelerini bulur, sayfaya sağ tıklayınca KDE Connect ile eşli telefona gönderilir. Kapalı gelir; `plasma-browser-integration` paketi gerekir. Gizli, Tor ve vekil sunucu sekmeleri hiçbir şey bildirmez.
- **Çalışma alanları:** Sekmeleri ayrı alanlarda tutar, geçişte gizler ve oturumla geri yükler. Bir alan konteyner ve bağlantı taşıyabilir; yeni sekmeleri orada açılır. Parolayla kilitlenen alanın sekmeleri ekrandan ve sekme listelerinden kaybolur; kilit diskteki profili şifrelemez. Ayrıntı: [Çalışma Alanları](docs/WORKSPACES.md).
- **Konteynerler:** Konteyner başına doğrudan bağlantı, proxy veya Tor; proxy düşerse doğrudan bağlantıya geçilmez. Son sekmesi kapanınca verileriyle silinen tek kullanımlık konteyner. Sayfaya sağ tık > “Bu siteyi hep şurada aç” ile site her zaman kendi konteynerinde açılır. Her konteynerin kendi indirme klasörü (Ayarlar > İndirmeler) ve kendi site izinleri vardır.
- **Bağlantı:** Araç çubuğundaki düğme (gizli pencerede “Tor kapalı” / “Tor açık” yazar) Tor'a veya kendi proxy'ne bağlar, bağlantıyı keser, durumu ve isteğe bağlı olarak çıkış adresini gösterir. Gizli pencerelerin ve normal pencerelerin bağlantısı ayrıdır; bir sekme veya konteyner de Tor kullanabilir. Çalışan Tor yoksa Kuytu kendi Tor sürecini başlatır ve bağlantı kesilince durdurur. Bağlantı koparsa sayfa açılmaz, doğrudan bağlantıya geçilmez. İstersen gizli pencereler hep Tor ile açılır. Tor'u engelleyen ağlarda Snowflake, obfs4 veya kendi köprü satırların kullanılır (Ayarlar > Bağlantı > Tor köprüleri); `lyrebird` ya da `snowflake-client` paketi kurulu değilse Kuytu adını söyler.
- **Ayarlar:** Ana menü > Ayarlar veya Ctrl+, görünümü, ana ekranı, korumaları, site izinlerini, bağlantıyı, özellikleri ve veri aktarımını tek sayfada toplar. Üstteki arama kutusu ayarları Türkçe ve İngilizce adıyla bulur.
- **Özellikler ve kipler:** Her özellik, her kipte ayrı ayrı açılıp kapanır (Ayarlar > Özellikler); seçimin yeniden başlatmada ve güncellemede kalır. Normal, Sıkı ve Pentest bu anahtarların hazır ayarıdır: “Burada uygula” önce neyin değişeceğini gösterir, “Ayrı pencere” kendi geçmişi ve oturumları olan ayrı bir profil açar.
- **Çerezler:** Kuytu tanıdığı çerez penceresinde “reddet”i senin yerine seçer; uBlock Origin'in çerez listeleri pencereleri, reddedilemeyenleri de, gizler. Kalkan paneli reddetmeyi tek site için kapatır. Üçüncü taraf çerezleri siteye göre ayrılır; istersen tamamen engellenir. İstersen bir site kapanınca çerezleri silinir; adını yazdığın siteler hariç.
- **Durum sayfası:** Ana menü > Kuytu durumu; Tor, vekil sunucu, uBlock Origin, Prism, yerel modeller, korumalar, parolalar, DRM ve motorun o an çalışıp çalışmadığını dener, düzeltmenin yolunu yanında gösterir. Sızıntı testi bir normal, bir gizli ve bir Tor sekmesinin ağda hangi adresle, hangi DNS'le ve WebRTC'de neyle göründüğünü karşılaştırır; hangi hizmetlere soracağını önce söyler.
- **Şifreli yedek:** Ayarlar, çalışma alanları, konteynerler, yer imleri, ana ekran, açık sekmeler, okuma listesi, akışlar ve site uygulamaları parolanla şifrelenmiş tek dosyada (AES-256-GCM, PBKDF2). Kayıtlı parolalar yalnızca onaylarsan eklenir. Okuma hafızasının metni ve müşteri işleri dosyaya girmez; hafızayı yeni bilgisayarda yeniden açarsın. Kilitli bir çalışma alanının sekmeleri de girmez. Geri yüklemeden önce neyin ekleneceğini ve değişeceğini görürsün; hiçbir şey silinmez ve ikinci kez eklenmez.
- **Kendi klasörünle eşitleme:** Syncthing, USB bellek ya da ağ klasörü üzerinden, hesap ve sunucu olmadan. Yer imleri, çalışma alanları, konteynerler ve ayarlar şifreli dosyalarla eşitlenir; parola, çerez ve geçmiş asla. İki bilgisayarda birden değişen şey kaybolmaz.
- **Klavyeyle gezinme:** Kapalı gelir. `f` bağlantılarda harf gösterir, `F` yeni sekmede açar, `j k d u gg G` kaydırır. İstemediğin siteleri yazabilirsin.
- **Site içinde arama:** Adres çubuğuna YouTube, GitHub ya da Vikipedi gibi bir site adı yaz, Tab'a bas ve orada ara.
- **Yapay zekâ paneli:** Claude, ChatGPT, Copilot, Gemini, Le Chat ve adresini yazdığın her servis yan panelde aynı anda açık ve oturumlu kalır; simgeye basmak aralarında geçer. Bu bilgisayardaki model (Ollama, LM Studio, llama.cpp) de aynı panelde sohbet eder ve açık sayfayı okur; hepsinin modelleri tek listededir; hiçbir şey internete gitmez.
- **Seçili metni sor:** Metni seç, sağ tıkla: açıkla, çevir ya da özetle. Menü, metni hangi servisin alacağını adıyla yazar; yerel model seçiliyse metin bu bilgisayarda kalır. Tor ya da vekil sunucu kullanan bir sekmenin metni dış servise gönderilmez.
- **Hafıza:** Kapalı gelir. Açınca Kuytu, en az 30 saniye okuduğun sayfaların metnini bu bilgisayarda şifreli saklar ve “geçen hafta okuduğum Docker yazısı” gibi sorularla bulur (Ctrl+Shift+F ya da `about:kuytu-hafiza`). Arama Türkçe ekleri tanır ve model istemez; Ollama'da bir gömme modeli varsa anlamına göre de arar, yerel model bulunan sayfalardan kaynaklarıyla yanıt verir. Modeller yalnız tamamen ekran kartında çalışır; oyun ya da pil kipi açıkken yüklenmez. Gizli, Tor, vekil sunucu ve geçici sekmeler, geçici gizli oturum, parola ya da kart alanı olan sayfalar, yerel ağ ve listedeki siteler (banka, posta, sağlık, mesajlaşma) hiç saklanmaz. Geçmişi silmek o sayfaları hafızadan da siler.
- **Sonra oku:** Ctrl+Shift+L, sayfanın ya da sekmenin sağ tık menüsü yazıyı kaydeder; okuma süresiyle listelenir ve internet olmadan okuma görünümünde açılır.
- **Akışlar (RSS ve Atom):** Sayfanın akışı varsa adres çubuğunda simgesi çıkar. Yan panel yenilikleri yalnız metin olarak gösterir; resim ve betik yüklenmez. Saatte bir, profilin olağan bağlantısıyla sorulur; aralığı sen seçersin. Sıkı ve Pentest kiplerinde kapalı gelir.
- **Ayrık görünüm:** En çok dört sekme yan yana. Sekme, sağ tık menüsünden, Alt+tık ile veya sürüklenerek var olan görünüme eklenir; “Açık sekmeleri yan yana aç…” açık sekmeleri listeler ve seçtiğin sırayla dizer; aradaki çizgiler fareyle ve klavyeyle taşınır.
- **Siteyi uygulama olarak kurma:** Adres çubuğundaki düğme, sayfa menüsü veya ana menü açık siteyi uygulama menüsüne ekler. Uygulama kendi penceresinde, kendi simgesiyle açılır; adını ve konteynerini kurarken seçersin, oturumların tarayıcıyla ortaktır. Başka sitelere giden bağlantılar Kuytu penceresinde açılır; site dışına çıkan sayfada adres görünür. Ayarlar > Uygulamalar açar, yeniden adlandırır ve kaldırır. Uygulama, kurulduğu kipte açılır. Geçici gizli oturumda ve Flatpak sürümünde yoktur.
- **QR kodu ile bağlantı paylaşma:** Adres çubuğundaki düğme, sayfa/bağlantı/sekme sağ tık menüleri veya ana menü açık bağlantıyı bu bilgisayarda QR koduna çevirir; altında bağlantının tamamını tek tıkla kopyalama alanı ile resmi kopyalama ve kaydetme düğmeleri bulunur. Hiçbir veri ağa çıkmaz, kullanıcı adı/parola adreslerden temizlenir ve gizli pencerelerde de çalışır. Ayarlar > Görünüm'den kapatılabilir.
- **Sekme grupları:** Dolu renkli etiket, sekmelerin altında renkli çizgi, kapalı grupta sekme sayısı. Bir sekmeyi yarı yarıya ötekinin üstüne getirip bekletmek ya da sağ tık > “Açık sekmelerden grup oluştur…” grup kurar (aynı komut boş sekme çubuğunun menüsünde ve tüm sekmeler listesinde de var); bir bağlantı veya yer imi “Grupta aç” ile doğrudan gruba gider; etikete çift tıklamak adını ve rengini değiştirir.
- **Fare hareketleri ve sponsor atlama:** Paketle gelen Gesturefy ve SponsorBlock eklentileriyle çalışır; ayarlarına Ayarlar > Eklentiler'den ulaşırsın.
- **Yapıştırma koruması:** Bir sayfa panoya zararlı bir komut koymak isterse kopyalama durur ve Kuytu nedenini söyleyip sorar. Elle kopyalama, betikler ve çerçeveler denetlenir; metin bilgisayardan çıkmaz.
- **Eklenti bekçisi:** Eklentinin sahibi değişmişse ya da eklenti Firefox'un sormadan verdiği güçlü bir yetki istiyorsa güncelleme bekletilir, eski sürüm çalışır.
- **Sekme notları:** Sekmeye sağ tık > Diğer > Not ekle.
- **Genel pencere başlığı:** Gizli pencerelerde ve Sıkı kipte başlıkta sayfa adı yazmaz; Ayarlar > Özellikler'den değişir.
- **Tehlikeli siteler:** uBlock Origin'e bilinen oltalama sitelerinin listesi bir kez eklenir, kapatırsan kapalı kalır. Firefox'un Google denetimi anahtar istediği için burada çalışmaz; kapalıdır ve indirdiğin dosyaların adını Google'a göndermez.
- **Benzer ad uyarısı:** Adı tanınmış bir siteyi ya da sık açtığın bir siteyi taklit eden sayfa (`paypa1.com`, başka alfabeden harf, `turkiye.gov.tr.ornek.com`) yüklenmeden önce Kuytu sorar. Karşılaştırma bu bilgisayarda yapılır.
- **Sızan parola denetimi:** Tek bir parolayı ya da kayıtlı parolaların hepsini Have I Been Pwned ile karşılaştırır. SHA-1 özetinin yalnızca ilk beş karakteri, pencerenin kendi bağlantısından gider. Haftalık denetim istersen açılır.
- **Acil kapatma:** Ayarlardan açarsan Ctrl+Alt+Shift+Q bütün pencereleri kapatır; geçmişi, çerezleri, önbelleği, site verilerini, sekme kayıtlarını ve indirme listesini sormadan siler. Yer imleri ve parolalar kalır.
- **Korumalar:** Ayarlar > Korumalar, bu özellikleri açıp kapatır ve bekletilen eklenti güncellemelerini gösterir.
- **Güç tasarrufu:** Pilde veya düşük şarjda sayfa hareketlerini azaltır; bir saat bakılmayan sekmeleri uyutur. Boş bellek onda birin altına inince on dakikadır kullanılmayan en ağır sekme uyutulur; ses çalan ve yazı yazdığın sekmeye dokunulmaz.
- **Sekme zaman makinesi:** Açık sekmelerin adını ve adresini saatte bir yazar, iki hafta saklar. Ana menü > Eski sekmeler ile “dün 15.00'teki sekmelerim” yeni pencerede, gruplarıyla geri gelir. Kayıt bu bilgisayarda kalır; gizli, Tor, vekil sunucu, geçici konteyner ve parolalı çalışma alanı sekmeleri yazılmaz, geçmişten silinen sayfa buradan da çıkar. Sıkı kipte kapalı gelir.
- **Ağaç sekmeler:** Dikey sekmelerde, bir sayfadan açtığın sekme onun altında içeriden durur. Ok alttakileri katlar; sağ tık hepsini birlikte kapatır.
- **Çalan sekmeler:** Bir sekme ses çalınca araç çubuğunda düğmesi çıkar. Çalanlar tek listede durur; her sekmenin sesi ve ses çıkışı ayrı ayarlanır. Sayfa bunu görmez.
- **Sekmeleri topla:** Ana menü > Sekmeleri topla, grupsuz sekmeler için siteye ya da konuya göre grup önerir. Konu için Ollama'daki kendi modeline sorar; model yalnız başlıkları görür, ekran kartına sığmazsa çalışmaz. Uygula'ya basmadan hiçbir şey değişmez.
- **Sayfa bölümü izleme:** Fiyata ya da tabloya sağ tık > Bu bölümü izle. Kuytu sayfayı 15 dakika ile günde bir arasında görünmeden yükler, o yazı değişince masaüstünde haber verir. Site bu ziyaretleri görür.
- **Odak modu:** Seçtiğin süre boyunca listedeki siteler kapalı kalır, sayfalar bildirim göstermez. Süre bitince kapalı sayfalar geri gelir.
- **Site karnesi:** Sayfaya sağ tık ya da ana menü. Bağlantı, sertifika, izleyici, çerez, güvenlik başlığı ve izinlere A–E arası not verir; siteye yeni istek göndermez.
- **Dosyadan gizli bilgi silme:** Bir siteye verdiğin JPEG, PNG, WebP ve PDF'in kopyasından konum, cihaz, yazar ve tarih silinir; bilgisayarındaki dosya aynı kalır. Yapıştırılan dosyalar, HEIC, imzalı ve şifreli PDF temizlenmez. Pentest kipinde kapalı gelir.
- **KeePassXC:** Ayarlar > Eklentiler, KeePassXC'nin kendi eklentisini kurdurur ve eksik adımı söyler.
- **Hızlı bakış:** Shift ile tıkladığın bağlantı, sayfanın üstünde bir çerçevede açılır. Esc kapatır, Alt+Enter sayfayı yeniden yüklemeden sekme yapar. Aynı konteyneri ve bağlantıyı kullanır.
- **Ağır sekme uyarısı:** Arka planda bir dakika boyunca işlemciyi yoran siteyi adıyla söyler; tek düğmeyle uyutur ya da gösterirsin. Ayarlar > Özellikler'den kapanır.
- **Sağ tık menüleri:** Kısa ve sıralı; seyrek kullanılanlar “Diğer” altında durur, Mozilla hizmetleri yer almaz, eklentilerin girişleri kalır. Ayarlar > Görünüm > “Kuytu sağ tık menüleri” kapatılınca Firefox'un tam menüleri hemen geri gelir. Kuytu'nun ekledikleri: grupta aç, tek kullanımlık konteynerde aç, sayfayı tek dosya HTML veya MHTML olarak kaydet, arşiv sürümleri, çevrimiçi çeviri. Firefox'un çevirisi ise bu bilgisayarda çalışır.
- **Profiller:** Birbirinden ayrı **Normal**, **Sıkı** ve **Pentest** profilleri; kapanınca silinen **Gizli** oturum. Sıkı kipin hazır ayarı HTTPS-Only'yi, güçlü parmak izi korumasını ve uBlock Origin'de daha çok filtre listesini açar.
- **Gizlilik:** Mozilla telemetrisi, deneyleri, çökme bildirimi ve güncelleyicisi yoktur.
- **Veri aktarımı:** Ayarlar > Verilerin; Firefox ve Chromium tabanlı tarayıcılardan yer imi, geçmiş, çerez, parola ve açık sekmeler. “Brave'den her şeyi aktar” hepsini, sekme grupları ve form kayıtlarıyla birlikte tek adımda alır. Kartlar (güvenlik kodu hariç), site yakınlaştırmaları ve indirme listesi de gelir. Firefox parolaları doğrudan profilden okunur; ana parola varsa sorulur.
- **İndirmeler:** Prism indirme yöneticisi paketle gelir. Prism çalışmazsa indirme tarayıcıda kalır; Tor, vekil sunucu ve konteyner sekmelerindeki indirmeler ise gerçek IP adresin görünmesin diye her zaman tarayıcıda kalır. Prism'in süren indirmeleri tarayıcının indirme panelinde görünür; oradan duraklatılır, sürdürülür ve iptal edilir. Bunun için Prism'de Ayarlar > MCP & CLI iznini bir kez aç.
- **Güncellemeler:** İmzalı; davranışı seçilebilir ve geri alınabilir. Kuytu, motoru için yeni bir Firefox ESR çıkınca haber verir; `python3 scripts/update-engine.py` kaynağı indirir, yamaları dener, derler, denetler ve kurar. Ayrıntı: [Güncelleme ve Paketler](docs/UPDATES.md).
- İlk kurulumda AMO üzerinden kurulacak eklentiler: **uBlock Origin**, **SponsorBlock**, **Gesturefy**, **Web Archives**, **Rein: Remove YouTube Suggestions**, **Prism Download Manager**.

Eklentiler Firefox'un resmi Add-ons sitesinden normal yöntemle yüklenir; kapatabilir veya kaldırabilirsin. İmza denetimi açık kalır. İlk açılışta internet bağlantısı gerekir. Kuytu bu eklentilerin geliştiricisi değildir.

![Sekme zaman makinesi](docs/images/kuytu-eski-sekmeler.png)

![Bağlantıya hızlı bakış](docs/images/kuytu-hizli-bakis.png)

![Ağaç sekmeler](docs/images/kuytu-agac-sekmeler.png)

![Çalan sekmeler: ses ve çıkış sekme başına](docs/images/kuytu-medya.png)

![İzlenen sayfalar: önceki ve şimdiki yazı](docs/images/kuytu-izlenen.png)

![Yerel modelin konuya göre önerdiği sekme grupları](docs/images/kuytu-topla.png)

![Odak modunda kapalı bir site](docs/images/kuytu-odak.png)

![Site karnesi](docs/images/kuytu-site-karnesi.png)

![Yüklenen dosyalardan gizli bilgilerin silindiğini söyleyen çubuk](docs/images/kuytu-dosya-temizleyici.png)

![İşlemciyi yoran arka plan sekmesi için uyarı](docs/images/kuytu-agir-sekme.png)

![Yapıştırma koruması bir komutu durduruyor](docs/images/kuytu-yapistirma-korumasi.png)

![Bir siteyi uygulama olarak kurma: ad ve konteyner seçimi](docs/images/kuytu-uygulama-kur.png)

![Bağlantıyı QR kodu ve kopyalanabilir adresle paylaşma](docs/images/kuytu-qr-paylas.png)

### Yerel Siber Güvenlik Araçları (isteğe bağlı)

Bu bölüm kurulumda sen istersen gelir: [İsteğe bağlı güvenlik araçları](#isteğe-bağlı-güvenlik-araçları). Yalnızca test etme yetkin olan sistemler içindir.

Araç çubuğundaki böcek düğmesi güvenlik panelini sayfanın yanında açar; Ayarlar > Siber güvenlik ve ana menü de aynı yere götürür. Kullanmıyorsan aynı ayardaki anahtar düğmeyi, menüleri ve paneli gizler; veriler silinmez.

**Müşteri işi:** İşi bir kez tanımla: müşteri, hedefler, tarihler. Araçlarını her zamanki gibi terminalde kullan ve sonucu işin `gelen` klasörüne yazdır ya da panele bırak; `kuytu is ekle dosya` da olur. Kuytu Nmap, Nuclei, Nikto, SSLScan, testssl.sh, WhatWeb, ffuf, Subfinder, Burp, ZAP ve HAR dosyalarını içeriğinden tanır, aynı sorunu tek satırda birleştirir, işin dışındakileri ayırır ve önem sırasına koyar. **Raporu hazırla** müşterinin anlayacağı özeti ve teknik bölümü Türkçe ya da İngilizce yazar (HTML, PDF, Markdown, CSV); ikinci turda yalnızca değişenleri anlatan kontrol raporu çıkar. Bir sayfadayken `Alt+Shift+K` ekran görüntüsünü adresi, UTC zamanı ve SHA-256 özetiyle işe ekler.

![Açık müşteri işi ve birleşik bulgu listesi](docs/images/kuytu-is.png)

![Müşteri raporunun ilk sayfası](docs/images/kuytu-rapor.png)

**Araç kur:** Kali/Debian ve Arch/BlackArch depolarında arar, seçtiklerini tek komutta toplar ve **Kur** ile kendi terminalinde başlatır; parolayı oraya yazarsın. Bilgisayardaki güvenlik araçlarını kategorisiyle gösterir ve sonuç yazdırma seçeneğini açık işin klasörüyle birlikte verir.

**Bağlantı odası:** Şüpheli bağlantıyı bubblewrap ile yalıtılmış, penceresiz, boş bir tarayıcıda açar; yönlendirmeleri, sertifikanın yaşını, parola isteyen formları ve indirme denemelerini kısa bir raporda toplar.

**Günlük izleme ve zafiyet haberleri:** Seçtiğin hedeflerin sertifikasına ve güvenlik başlıklarına günde bir kez bakar, yalnızca değişeni gösterir. İşte görülen yazılımları CISA'nın saldırılarda kullanılan zafiyetler listesiyle bu bilgisayarda karşılaştırır. İkisi de sen açınca çalışır.

**Bu site:** Açık sayfanın bağlantısını, sertifikasını, güvenlik başlıklarını, çerezlerini ve kullandığı yazılımları denetler; sorunları önem sırasıyla yazar. Sayfanın çağırdığı adresleri, bağlandığı sunucuları, formların gizli alanlarını ve kaynaktaki yorumları da listeler. Bilinen açığı olan 66 kütüphaneyi sürümünden tanır. Siteye ek istek göndermez, yalnızca tarayıcının zaten yüklediğini okur.

![Açık sayfanın güvenlik denetimi](docs/images/kuytu-bu-site.png)

**Çözücü:** Yapıştırdığın metnin Base64, hex, URL, JWT, HTML, Unicode, ikili veya sıkıştırılmış olduğunu kendisi anlar ve çözer; tersine kodlar ve özetini alır. Sayfada seçtiğin metni sağ tıkla > Kuytu > **Güvenlik panelinde çöz** ile de gönderebilirsin.

**Tek adımda hazırlık:** Bunlar, Ayarlar > Özellikler'deki “Trafik, Repeater ve tarama” anahtarı açıkken çalışır; Pentest kipinde açık gelir. HTTPS sertifikası yalnızca ayrı Pentest penceresine kurulur. **Bu sayfayı Pentest kipinde aç**, sonra **Bu siteyi test et**: hiçbir şey sormaz; Kuytu siteyi hedef listesine yazar, HTTPS sertifikasını kurar ve yakalamayı başlatır. Trafikte arama yapabilir, bir isteği tek tıkla Repeater'a gönderebilir veya cURL olarak kopyalayabilirsin.

![Pentest kipinde yakalanan trafik](docs/images/kuytu-guvenlik-paneli.png)

**Yetki testi:** Her rol için ayrı bir konteynerde oturum aç. Trafik listesi isteği hangi konteynerin gönderdiğini gösterir; bir isteği aç, rolleri seç ve dene. Kuytu isteği her rolle ve oturumsuz yineler, aynı yanıtı alan rolü bulgu olarak yazar. Yalnızca listedeki hedeflerde çalışır.

![Yetki testi sonucu](docs/images/kuytu-yetki-testi.png)

**SSH'taki makinede tarama:** Tarama sekmesindeki beş araç, `~/.ssh/config` içindeki bir makinede de çalışır. Kapsam, sabit argümanlar ve süre sınırı aynıdır; iş durunca o makinedeki araç da kapanır.

![SSH makinesinde çalışan Nmap ve çıktısı](docs/images/kuytu-ssh-tarama.png)

**Tarama:** Nuclei'nin yanında kurulu Nmap, WhatWeb, Nikto, SSLScan ve Subfinder izinli hedefte çalışır. Aracı ve hedefi seçersin; argümanlar sabittir, süre ve çıktı sınırlıdır. Aynı anda iki iş yürür, kalanı sırada bekler ve her iş durdurulabilir. Her etkin işlem, yalnızca senin okuyabildiğin işlem kaydına yazılır. Parola deneyen ya da açıktan yararlanan araçları (Hydra, SQLmap, Metasploit) Kuytu çalıştırmaz.

**Alıştırma hedefi:** Bilerek açık bırakılmış OWASP Juice Shop bu bilgisayarda, internete kapalı bir Docker ağında çalışır. Araçlar sekmesinden indir, başlat, aç veya hedef olarak ekle; tarayıcı kapanınca durur. [Sınırları ve kapsamadıkları](docs/LAB_SECURITY_MODEL.md).

![Alıştırma hedefi panelde ve sayfada](docs/images/kuytu-alistirma-hedefi.png)

Araçlar sekmesi Kali/BlackArch ve Debian/Arch ailesini algılar; Nmap, Wireshark, Burp Suite, ZAP, FFUF, Gobuster, SQLmap, Hydra, John, Hashcat, Metasploit, Nuclei ve diğer araçların PATH durumunu listeler. Yerel paket veritabanından sürüm bilgisi gösterebilir. Araç Yardımcısı seçili araç için kısa rehber ve güvenli başlangıç komutu üretir; bu komutları çalıştırmaz. Hydra için ayrıca loopback laboratuvar yardımcısı bulunur. Kali/BlackArch SSH envanter denetimi, kullanıcının SSH config takma adı ve strict host-key doğrulamasıyla kullanılabilir; bu bir VM yöneticisi veya uzak araç çalıştırma sistemi değildir. Kali/BlackArch için sanal makine profili yoktur. Ayrıntılar: [Security Tools mimarisi](docs/SECURITY_TOOLS.md).

### Sınırlar

- Gecko'da konteynere özel DNS yoktur: proxy veya Tor seçilen konteyner adresleri proxy'de çözer, doğrudan bağlananlar ortak DNS'i kullanır.
- Site izinleri konteynere özeldir. Bu sürümden önce verilen izinler silinmez, ama yalnızca konteynersiz sekmelerde geçerlidir; site konteynerde yeniden sorar.
- Çalışma alanı kilidi geçmişi, yer imlerini, son kapatılan sekmeleri ve sabit sekmeleri gizlemez.
- Çerez pencerelerinin hepsi tanınmaz: Reddetme kuralları Mozilla'dan gelir ve Eylül 2024'ten beri yenilenmemiştir. Yalnızca gizlenen pencerede siteye yanıt gitmez; yanıtsızlığı onay sayan siteler izlemeyi sürdürebilir, izleyici engeli orada da çalışır.
- Yapıştırma koruması bilinen saldırı kalıplarını tanır, her zararlı komutu yakalayamaz. Eklenti bekçisi, sahibi ve yetkileri aynı kalan bir kod değişikliğini göremez. Benzer ad uyarısı az yanlış uyarı verecek biçimde ayarlıdır, her taklidi tanımaz.
- Hafıza, sayfa sana görünürken okuduğu metni saklar; sonradan açılan bir giriş penceresini önceden bilemez. Oturum açıkken anahtarlığa erişebilen başka bir program hafızayı da açabilir. “Sonra oku” yazıları ve akışlar yer imleri gibi şifresiz durur.
- Tor, IP adresini gizler; tarayıcının parmak izini Tor Browser kadar eşitlemez. Daha güçlü koruma için Sıkı kipi kullan.
- DRM kapalı gelir; korumalı bir video açınca Kuytu sorar. Sızıntı testi yalnızca adresi, DNS'i ve WebRTC'yi denetler. Bağımsız güvenlik denetimi yoktur.

Aşağıdaki eski Qt prototipinin özellik listesi Gecko sürümünün özelliği olarak değerlendirilmemelidir.

## Sistem gereksinimleri

İlk hedef **CachyOS/Arch Linux, x86_64** sistemlerdir.

| Kaynak | Gereksinim / öneri |
|---|---|
| İşletim sistemi | Arch Linux veya CachyOS |
| Windows | Deneysel. Kurucu ve yerel hizmet hazır; tarayıcı Windows için henüz derlenmedi ve denenmedi: [docs/WINDOWS.md](docs/WINDOWS.md) |
| Mimari | x86_64 (ilk paketleme betiği yalnızca x86_64 arşivi üretir) |
| RAM | En az 8 GiB; daha fazlası önerilir |
| Disk | Kaynak checkout için en az 45 GiB boş alan; checkout sonrasında derleme için ayrıca en az 20 GiB boş alan |
| İnternet | Firefox kaynağı, Mozilla bootstrap bağımlılıkları ve AMO eklentileri için gerekli |
| Araçlar | Git, Python 3, Rust/Cargo ve Mozilla bootstrap tarafından kurulan derleme araçları |

Disk alanı kontrolleri ayrı aşamalarda yapılır. Rahat bir ilk kurulum için işlem başlamadan önce yaklaşık **65 GiB veya daha fazla boş alan** ayır. Derleme uzun sürebilir; bilgisayarın kapanmasını veya uykuya geçmesini engelle.

## Hızlı kurulum

Depoyu indir ve tek komutla ilk kurulum/derlemeyi başlat:

```bash
git clone https://github.com/kaandgnsh/Kuytu.git
cd Kuytu
bash scripts/gecko-setup.sh
```

`bash install.sh` aynı Gecko kurulum sihirbazına yönlendiren kısa uyumluluk girişidir. İlk çalıştırmada Mozilla bootstrap etkileşimlidir; **Firefox for Desktop** seçimini yapmalı ve gösterilen sistem paketi/lisans işlemlerini inceleyerek onaylamalısın. Tamamlandıktan sonra kaynak checkout, markalama overlay'i, derleme, ilk açılış denemesi, kullanıcı kurulumu ve kurulum doğrulaması otomatik yürütülür.

Sihirbaz sırasıyla:

1. Linux sürümünü, araçları ve boş disk alanını kontrol eder.
2. Firefox ESR kaynak kodunu `~/src/kuytu-firefox-esr153` dizinine indirir ve kilitli commit'i doğrular.
3. Kuytu ikonlarını üretmek için `librsvg` yoksa kurulum izni ister.
4. Mozilla'nın `./mach bootstrap` sihirbazını açar. Seçim ekranında **Firefox for Desktop** seç.
5. Kuytu markalama ve profil yapılandırmasını uygular.
6. Firefox'u derler ve geçici profil ile ilk açılış denemesi yapar.
7. İlk açılış penceresini kapattıktan sonra uygulamayı kullanıcı dizinine kurar ve kurulumu doğrular.

Bootstrap veya paket yöneticisi bir onay istediğinde ekrandaki paketleri ve lisansları okuyup kendin onayla. Kurulum betiği sistem paketlerini sessizce yüklemez.

Kurulum tamamlandığında Kuytu'yu uygulama menüsünden veya şu komutla başlat:

```bash
~/.local/bin/kuytu
```

## İsteğe bağlı güvenlik araçları

Kuytu, güvenlik araçları olmadan kurulur. Sihirbaz ilk kurulumda sorar; yanıtı komutta da verebilirsin:

```bash
bash install.sh --with-security      # araçlarla kur
bash install.sh --without-security   # araçsız kur
```

Derlenmiş ve kurulmuş Kuytu'ya sonradan eklemek ya da kaldırmak yeniden derleme istemez; Kuytu kapalıyken:

```bash
bash scripts/gecko-install.sh --with-security
bash scripts/gecko-install.sh --without-security
```

- Araçlar yokken güvenlik paneli, böcek düğmesi, menü girişleri ve Pentest kipi görünmez; yerel hizmet yalnızca Tor, pil ve bağlantı komutlarına yanıt verir.
- Bayrak vermezsen kurulu olan neyse o kalır; güncelleme de bunu değiştirmez.
- Kaldırmak iş klasörlerini (`~/Kuytu-Isler`) ve Pentest profilini silmez.
- Taşınabilir arşivde `bash install.sh --with-security`, Arch ve Debian paketlerinde ayrı `kuytu-security` paketi aynı işi görür.
- Nmap, Nuclei, mitmproxy ve Docker gibi dış programlar pakete dahil değildir; paneldeki **Araç kur** bölümü bulur ve kurar.

## Elle derleme: adım adım

Hızlı kurulum yerine her aşamayı kendin yönetmek istiyorsan aşağıdaki sırayı izle. Komutlar CachyOS/Arch içindir.

### 1. Gerekli temel araçları ve depoyu hazırla

```bash
sudo pacman -S --needed git python rust cargo librsvg
git clone https://github.com/kaandgnsh/Kuytu.git
cd Kuytu
```

Mozilla'nın Firefox derleme bağımlılıklarının tamamı bu kısa paket listesiyle sınırlı değildir. Eksik derleme araçları için bir sonraki aşamadaki Mozilla bootstrap sihirbazını kullan.

Depo konumunu bir değişkende sakla; sonraki adımlarda kaynak dizini ile Kuytu deposunu karıştırmamak için bu değişkeni kullanacağız:

```bash
export KUYTU_REPO="$PWD"
```

### 2. Makineyi ve disk alanını kontrol et

```bash
bash scripts/gecko-preflight.sh
```

Bu kontrol sistem türünü, mimariyi, temel araçları, RAM bilgisini ve kaynak indirme alanını inceler. Sistem üzerinde paket kurmaz veya kaynak indirmez.

### 3. Sabitlenmiş Firefox ESR kaynağını indir

```bash
bash scripts/gecko-checkout.sh
```

Kaynak kodu varsayılan olarak şu dizine indirilir:

```text
~/src/kuytu-firefox-esr153
```

Betik, `gecko/UPSTREAM.lock` dosyasındaki ESR sürümünü ve tam Git commit SHA değerini doğrular. Kaynak depo Kuytu deposunun içine klonlanmaz. Farklı bir hedef dizin kullanmak istersen:

```bash
bash scripts/gecko-checkout.sh "$HOME/src/kuytu-firefox-esr153"
```

Hedef dizin zaten varsa betik üzerine yazmayı reddeder.

### 4. Mozilla derleme ortamını kur

```bash
cd "$HOME/src/kuytu-firefox-esr153"
./mach bootstrap
```

- Seçim ekranında **Firefox for Desktop** seç.
- Mozilla'nın gösterdiği bağımlılıkları ve lisans koşullarını incele.
- İstenen paket kurulumlarını onayla.
- İşlem hata verirse terminaldeki ilk hata mesajını ve ilgili çıktıyı sakla.

Bootstrap işlemi tamamlanınca Kuytu deposuna dön:

```bash
cd "$KUYTU_REPO"
```

### 5. Kuytu'yu derle

```bash
bash scripts/gecko-build.sh
```

Bu betik:

1. Firefox kaynak deposunun kilitli commit'te olduğunu doğrular.
2. Derleme için en az 20 GiB boş alan kontrolü yapar.
3. Kuytu markalama dosyalarını Firefox kaynak ağacına uygular.
4. Depodaki `gecko/mozconfig` ayarlarıyla `./mach build` çalıştırır.
5. Derleme bilgilerini `build-reports/gecko-build-manifest.txt` dosyasına yazar.
6. Derlenmiş tarayıcıyı geçici gizli profille açarak ilk açılış denemesi yapar.
7. Tarayıcı penceresini kapattığında uygulamayı kurar ve kurulum doğrulamasını çalıştırır.

**Önemli:** İlk derleme uzun sürebilir ve yüksek CPU, RAM ve disk kullanır. Terminali kapatma. Derleme sırasında hata olursa yalnızca son satırları değil, hatanın başladığı ilk bölümü de kaydet.

Sadece derlemek, smoke test penceresini açmamak ve kurulum yapmamak için:

```bash
bash scripts/gecko-build.sh --build-only
```

Bu seçenek yalnızca derleme ve manifest aşamasını yürütür. Tarayıcıyı kurmaz. Daha sonra normal komutla çalıştırırsan derleme yeniden yapılabilir; başarılı bir derlemeden sonra kurulum için:

```bash
bash scripts/gecko-install.sh
bash scripts/gecko-verify-install.sh
```

### 6. Derleme çıktısı nerede?

Firefox derleme ağacı varsayılan olarak:

```text
~/src/kuytu-firefox-esr153/
```

Kurulmuş tarayıcı ve çalışma dosyaları:

```text
~/.local/share/kuytu/app/
~/.local/share/kuytu/runtime/
```

Kullanıcı profilleri:

```text
~/.config/kuytu/profiles/default/
~/.config/kuytu/profiles/strict/
~/.config/kuytu/profiles/pentest/
```

Derleme manifesti:

```text
Kuytu deposu/build-reports/gecko-build-manifest.txt
```

Kaynak ve derleme dizinini, kurulumun başarılı olduğunu doğrulamadan silme. Kurulumdan sonra tarayıcı uygulaması kaynak ağacından bağımsız olarak `~/.local/share/kuytu/app` içinden çalıştırılır.

## Tarayıcıyı kullanma

### Başlatma seçenekleri

Uygulama menüsünde tek bir **Kuytu** vardır. Simgesine sağ tıklayınca yeni pencere, yeni gizli pencere, gizli oturum, sıkı kip ve pentest kipi açılır. Tarayıcı zaten açıksa yeni pencere ve adresler ona gider.

```bash
# Günlük kullanım
~/.local/bin/kuytu

# Sıkı gizlilik profili
~/.local/bin/kuytu --mode strict

# Yetkili güvenlik testleri için ayrı profil (güvenlik araçları kuruluysa)
~/.local/bin/kuytu --mode pentest

# Geçici gizli oturum
~/.local/bin/kuytu --private

# Açık olan tarayıcıda yeni pencere / yeni gizli pencere
~/.local/bin/kuytu --new-window
~/.local/bin/kuytu --private-window

# Bir adres aç
~/.local/bin/kuytu https://example.com

# Belirli profille adres aç
~/.local/bin/kuytu --mode strict https://example.com
```

| Mod | Profil davranışı |
|---|---|
| Normal | Günlük gezinme için kalıcı, ayrı profil |
| Sıkı | Güçlü gizlilik ayarıyla başlayan ayrı, kalıcı profil |
| Pentest | Güvenlik araçları açık başlayan ayrı, kalıcı profil |
| Gizli | Geçici profil dizini; tarayıcı süreci kapandığında silinir |

Kip, yeni bir profile yalnızca ilk açılışta hazır ayarını verir; sonra her anahtarı sen belirlersin.

Gizli mod, ağ trafiğini anonimleştirmez; internet servis sağlayıcısından, ziyaret edilen sitelerden veya ağ yöneticisinden etkinliği gizlemez. Pentest profili trafiği kendiliğinden yakalamaz: önce güvenlik panelinde siteyi hazırlarsın. Yakalama başlayana kadar siteler doğrudan açılır; yakalama açıkken proxy kapanırsa istekler engellenir. Repeater ve Scan Center kapsam dışındaki hedefleri reddeder. Yalnızca izinli testlerde kullan.

### Profillerin konumu ve yedeklenmesi

Profil verileri `~/.config/kuytu/profiles/` altında tutulur. Yer imleri, oturumlar ve diğer tarayıcı verileri önemliyse bu klasörü düzenli olarak yedekle. Profilleri sıfırlamak veya silmek tarama verilerinin kaybolmasına neden olur.

Kuytu kaldırıldığında profiller ve indirmeler varsayılan olarak korunur.

## Kurulumu doğrulama ve paketleme

Kurulumdan sonra doğrulamayı istediğin zaman tekrar çalıştırabilirsin:

```bash
bash scripts/gecko-verify-install.sh
```

Bu kontrol uygulama dosyasını, kilitli upstream commit bilgisini, profil yapılandırmalarını ve uygulama menüsündeki girdiyi denetler. Tarayıcıda gerçek web sitesi açıldığını, eklentilerin çalıştığını veya gizlilik sızıntısı olmadığını kanıtlamaz.

### Taşınabilir kullanıcı kurulum arşivi üretme

Gecko derlemesi ve kurulumu başarıyla tamamlandıktan sonra:

```bash
bash scripts/gecko-package.sh
```

Varsayılan olarak `release/` dizinine bir `.tar.gz` arşivi ve SHA-256 kontrol dosyası üretir. Başka çıktı dizini vermek mümkündür:

```bash
bash scripts/gecko-package.sh "$HOME/kuytu-release"
```

Arşivi alan kullanıcı:

```bash
tar -xzf Kuytu-Linux-x86_64-*-ESR-*.tar.gz
cd Kuytu-Linux-x86_64-*-ESR-*
bash install.sh
```

SHA-256 doğrulaması için arşivin bulunduğu dizinde:

```bash
sha256sum -c Kuytu-Linux-x86_64-*-ESR-*.tar.gz.sha256
```

Paketleme betiği Firefox'u yeniden derlemez; makinede önceden derlenmiş ve kurulmuş uygulamayı arşivler. Arch, AppImage ve Flatpak paketleri için [Güncelleme ve Paketler](docs/UPDATES.md) belgesine bak.

### Kuytu'yu kaldırma

Depo dizininden:

```bash
bash uninstall.sh
```

Bu işlem Kuytu uygulama/runtime dosyalarını ve uygulama menüsündeki girdileri (uygulama olarak kurulan siteler dahil) kaldırır. **Kullanıcı profillerini, indirmeleri ve Firefox kaynak/derleme dizinini silmez.** Profilleri ayrıca silmek istersen önce yedek al, sonra `~/.config/kuytu/profiles/` dizinini kendin kaldır.

## Sorun giderme

- **Yetersiz disk alanı:** Kaynak checkout için 45 GiB, derleme aşamasında ayrıca 20 GiB boş alan gerekir. Büyük geçici dosyaları temizle veya kaynak dizini için daha geniş bir disk seç.
- **Kaynak SHA uyuşmazlığı:** Kaynak ağacının `gecko/UPSTREAM.lock` içindeki commit'te olması gerekir. Rastgele ESR branch'ine geçme. Mevcut kaynak dizinini silmeden önce içindeki kendi değişikliklerini yedekle.
- **`mach bootstrap` başarısız:** Mozilla bootstrap çıktısındaki eksik paket/araç bilgisini incele; desteklenen Arch tabanlı sistemde gerekli bağımlılıkları kurup bootstrap'ı tekrar çalıştır.
- **`rsvg-convert` bulunamadı:** `sudo pacman -S --needed librsvg` komutunu çalıştır.
- **Derleme sırasında Rust/Cargo hatası:** `rustc --version` ve `cargo --version` çıktısını kontrol et; bootstrap işleminin aynı Firefox kaynak dizininde tamamlandığından emin ol.
- **Tarayıcı başlatılamıyor:** Önce `bash scripts/gecko-verify-install.sh` çalıştır. Terminalden `~/.local/bin/kuytu` komutunu başlatıp tam hata çıktısını incele.
- **Eklentiler yüklenmiyor:** İlk açılışta internet erişimini kontrol et. AMO erişimi veya eklentinin Firefox ESR uyumluluğu sorun çıkarabilir.
- **Masaüstü menüsünde görünmüyor:** Oturumu yenile veya `update-desktop-database ~/.local/share/applications` komutunu çalıştır.

Hata bildirirken işletim sistemi/sürümünü, RAM ve boş disk miktarını, çalıştırdığın komutu ve hatanın ilk görüldüğü yerden itibaren terminal çıktısını ekle. Gizli anahtar, çerez, oturum belirteci veya kişisel veri paylaşma.

## Eski Qt prototipi

> **Bu bölüm hedef Gecko tarayıcısının kurulumu değildir.** Yalnızca depoda tutulan eski QtWebEngine prototipini çalıştırmak içindir.

Python 3.10+ ve venv desteğiyle:

```bash
bash scripts/install-legacy-qt.sh
```

Komut satırı:

```bash
~/.local/bin/kuytu-browser
~/.local/bin/kuytu-browser --mode normal
~/.local/bin/kuytu-browser --mode strict
~/.local/bin/kuytu-browser --mode pentest
~/.local/bin/kuytu-browser --private https://example.com
```

Bu prototip Gecko motorunu içermez ve Gecko sürümünün özelliklerini doğrulamak için kullanılamaz.

## Otomatik Gecko derlemesi (GitHub Actions)

Yerel makinede ilk kurulum ve derleme için `bash scripts/gecko-setup.sh` kullan. Mevcut bootstrap ortamında yalnızca derlemek için `bash scripts/gecko-build.sh --build-only` komutunu çalıştır.

Tam Firefox/Gecko derlemesini GitHub Actions üzerinden isteğe bağlı çalıştırmak için:

1. Kuytu deposunda **Settings → Actions → Runners → New self-hosted runner** yoluyla kendi Arch/CachyOS x86_64 makinen için bir self-hosted runner ekle.
2. Runner'ı **aynı Linux kullanıcı hesabıyla** çalıştır; ek runner etiketi olarak `kuytu-gecko-builder` ver. Varsayılan `linux` ve `x64` etiketleri de kalmalı.
3. Bu hesapta bir kez `bash scripts/gecko-checkout.sh --yes` çalıştır; ardından `~/src/kuytu-firefox-esr153` içinde `./mach bootstrap` komutunu başlatıp **Firefox for Desktop** seç. `librsvg` ve en az 20 GiB derleme boş alanı hazır olmalı.
4. GitHub deposunda **Actions → Gecko Build → Run workflow** seç.

Workflow sabitlenmiş upstream commit'i ve araçları kontrol eder, Gecko'yu derler, kurar/doğrular, taşınabilir `.tar.gz` arşivi ve SHA-256 dosyası üretir. Bunları `gecko-build-manifest.txt` ile birlikte Actions artifact olarak yükler. Workflow gerçek derleme yaptığı için runner makinesi açık ve çevrimiçi olmalıdır; Mozilla bootstrap ilk seferde etkileşimli olarak hazırlanır.

Normal `CI` workflow'u betik/sözdizimi/yardımcı testlerini çalıştırır; GitHub'ın standart barındırılan runner'ında tam Firefox derlemesi yapmaz. **Gecko Build** workflow'u ise yalnızca yukarıdaki etiketlerle kayıtlı self-hosted runner üzerinde çalışır. Runner kurulu değilse iş beklemede kalır; bu otomatik olarak başarılı bir derleme yapıldığı anlamına gelmez.

Dokümantasyonun kilitli sürüm ve gerçek betiklerle eşleştiğini denetlemek için:

```bash
python3 scripts/check-gecko-docs.py
```

## Geliştirme ve mimari

- **Hedef:** Mozilla Firefox ESR kaynak kodu + Gecko.
- **Bağımsız uygulama:** Firefox/LibreWolf eklentisi veya QtWebEngine sarmalayıcısı değildir.
- **Sürüm sabitleme:** Kullanılan upstream sürüm ve tam commit `gecko/UPSTREAM.lock` dosyasında tutulur. Güncel ESR sürümüne geçiş ayrıca incelenip test edilmelidir.
- **Markalama ve yapılandırma:** `gecko/` ve `icon/` altında.
- **Kurulum/derleme betikleri:** `scripts/gecko-*.sh`.
- **Otomatik testler:** `tests/` ve `.github/workflows/ci.yml`.

Normal CI, yardımcı betiklerin sözdizimi ve sahte tarayıcı ikilisiyle yapılan bazı kurulum/başlatıcı/paketleme testlerini çalıştırır. Bu testler gerçek Firefox derlemesi, web gezinme, eklenti uyumluluğu, gizlilik sızıntısı veya güvenlik denetimi değildir. Tam kaynak derlemesi ayrı `.github/workflows/gecko-build.yml` workflow'unda, hazırlanmış self-hosted runner üzerinde elle başlatılır. Güncel CI durumunu GitHub Actions sekmesinden kontrol et.

`extension/` ve `gecko/newtab/` tarayıcıyla birlikte derlenen yerleşik eklentilerdir; `daemon/` onların Native Messaging hizmetidir. Eski QtWebEngine kodu hedef uygulamanın parçası değildir. Ürün kapsamı ve onaylanmış teknik kararlar için [Ürün Kararları](docs/PRODUCT_DECISIONS.md) belgesine bak.

## Lisans

Kuytu'nun lisansı [Mozilla Public License 2.0](LICENSE)'dır. Firefox kaynak kodu ve üçüncü taraf bileşenler kendi lisanslarına tabidir. AMO eklentilerinin lisansları sırasıyla uBlock Origin GPL-3.0-only, SponsorBlock LGPL-3.0-only, Gesturefy GPL-3.0-only, Web Archives GPL-3.0-only ve Rein MPL-2.0'dır. Kütüphane açıklarının listesi [RetireJS](https://github.com/RetireJS/retire.js)'ten gelir (Apache-2.0). Üçüncü taraf projelerin telif ve lisans bildirimleri korunmalıdır.
