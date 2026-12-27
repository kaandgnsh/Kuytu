# Kuytu'nun özellikleri

[English](FEATURES.md) · **Türkçe**

Neyin denendiği [yol haritasında](ROADMAP.md) yazar.

![Dört sekmeli ayrık görünüm ve sekme grupları](images/kuytu-bolunmus-ekran.png)

![Bağlantının kısa sağ tık menüsü ve “Grupta aç”](images/kuytu-sag-tik.png)

![Açık sekmelerden grup oluşturan panel](images/kuytu-acik-sekmelerden-grup.png)

![Ayarlar sayfası](images/kuytu-ayarlar.png)

![Özellikler: kipler hazır ayardır, her özelliğin bir anahtarı vardır](images/kuytu-ozellikler.png)

![Kalkan paneli bu sayfanın çerez penceresinin reddedildiğini söylüyor](images/kuytu-cerez-kalkan.png)

![Durum sayfası](images/kuytu-durum.png)

![Yedek ve eşitleme](images/kuytu-yedek.png)

![Koyu teması olmayan bir sayfa ve bu sitenin görünümü paneli](images/kuytu-koyu-sayfa.png)

![Gizli pencerede Tor bağlantısı](images/kuytu-gizli-baglanti.png)

![Yan panelde açık sayfayı özetleyen yerel model](images/kuytu-yapay-zeka.png)

![Okuduğun sayfaları bulan hafıza](images/kuytu-hafiza.png)

![Prism'in indirmesi tarayıcının indirme panelinde](images/kuytu-prism-indirme.png)

![Kilitli bir çalışma alanı ve kendi konteyneri olan bir alan](images/kuytu-calisma-alanlari.png)

## Özellikler

- **Yeni sekme:** Wikimedia Commons'tan rastgele tablo, manzara, mimari veya doğa görseli, sekme açılmadan hazırlanır; beğendiğin tabloları yıldızla favorileme, Favoriler galerisinden tekrar gösterme veya ayrı sekmede açma, “Yalnızca favoriler” kategorisi (Düzenle veya Ayarlar > Ana ekran'dan kapatılabilir); tam ekran görsel; üstte, ortada, altta ya da gizli arama çubuğu; sitelerin kendi logolarıyla kısayollar; isteğe bağlı görsel yer imleri. Ayrıntı: [Yeni Sekme](NEW_TAB.md).
- **Komut paleti, gizlenen çubuk, URL temizleyici ve sekme arşivi:** `F2` veya `Ctrl+K` ile komut paleti ve komut zincirleri; `Ctrl+Alt+C` ile otomatik gizlenen üst/yan çubuk; yerleşik URL izleme parametresi temizleyici ve yönlendirme atlayıcı; isteğe bağlı otomatik sekme arşivleme (hepsi Ayarlar > Özellikler'den açılıp kapanır).
- **Gelişmiş araçlar merkezi:** Araç çubuğundaki Kuytu düğmesi > **Gelişmiş araçlar**: pasif sır ve endpoint avcısı, HTTP başlık ve yönlendirme kuralları, site bazlı 3. taraf istek matrisi, çerez ve depolama müfettişi, sayfa içi vurgulama + Obsidian Markdown kırpıcı, tek kullanımlık e-posta maskesi, otomatik SHA-256 zaman çizelgeli OSINT kanıt kasası, çift ve ölü (404) yer imi temizleyici, adlı oturum anlık görüntüleri, metin genişletici, salt okunur JWT çözücü, WebSocket çerçeve günlüğü, TLS sertifika değişim alarmı, yüzen mini pencere, içindekiler haritası + okuma ilerleme hafızası ve sekme başına ses yükseltici (%300) + 5 bant EQ (her biri ayrı aç/kapa anahtarlı).
- **Görünüm:** Vurgu rengi masaüstünden gelir; açık ve koyu tema; Türkçe ve İngilizce menüler; isteğe bağlı dikey sekmeler (ana menü); yan panel solda ya da sağda.
- **Koyu sayfalar:** Koyu teması olmayan sayfaları, sistem teması koyuysa karartır; resimlere, videolara ve haritalara dokunmaz. Koyu teması olan site kendininkini gösterir. Araç çubuğundaki Kuytu düğmesinden tek tıkla hem site bazlı hem tümden kapatılır; Ayarlar > Görünüm'den hep açılır ya da tümden kapatılır. Sıkı kipin hazır ayarında kapalıdır, çünkü site bunu ölçebilir.
- **Bu sitenin görünümü:** Sayfaya sağ tık > Kuytu > Bu sitenin görünümü; yazı tipi, yazı boyutu, kendi CSS kuralların ve 0,25-4 kat video hızı. Kuytu her siteyi ayrı hatırlar; gizli pencerede seçtiklerin diske yazılmaz.
- **Cam üst çubuk:** Sekme ve araç çubuğunun arkasından masaüstü görünür. Sayfalar ve gizli pencereler saydam olmaz; Sıkı kipin hazır ayarında kapalıdır. Ayarlar > Görünüm'den kapatılır.
- **Plasma:** Tek anahtarla KRunner açık sekmelerini bulur, sayfaya sağ tıklayınca KDE Connect ile eşli telefona gönderilir. Kapalı gelir; `plasma-browser-integration` paketi gerekir. Gizli, Tor ve vekil sunucu sekmeleri hiçbir şey bildirmez.
- **Çalışma alanları:** Sekmeleri ayrı alanlarda tutar, geçişte gizler ve oturumla geri yükler. Bir alan konteyner ve bağlantı taşıyabilir; yeni sekmeleri orada açılır. Parolayla kilitlenen alanın sekmeleri ekrandan ve sekme listelerinden kaybolur; kilit diskteki profili şifrelemez. Ayrıntı: [Çalışma Alanları](WORKSPACES.md).
- **Konteynerler:** Konteyner başına doğrudan bağlantı, proxy veya Tor; proxy düşerse doğrudan bağlantıya geçilmez. Son sekmesi kapanınca verileriyle silinen tek kullanımlık konteyner. Sayfaya sağ tık > “Bu siteyi hep şurada aç” ile site her zaman kendi konteynerinde açılır. Her konteynerin kendi indirme klasörü (Ayarlar > İndirmeler) ve kendi site izinleri vardır.
- **Belli etmeyen konteyner:** `+` düğmesine sağ tık > “Yeni geçici konteyner” ya da Alt+Shift+T, tek kullanımlık konteynerde yeni sekme açar; aynı menüden açık olanlara (Geçici 1, Geçici 2…) da sekme eklenir. Bu sekmelerde renk, ad ve simge görünmez. Diğer konteynerlerin işareti sekmeye sağ tıkla gizlenir. Konteyner seçtiren menüler adları yine gösterir. Ayarlar > Özellikler'den kapanır.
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
- **Güncellemeler:** İmzalı; davranışı seçilebilir ve geri alınabilir. Kuytu, motoru için yeni bir Firefox ESR çıkınca haber verir; `python3 scripts/update-engine.py` kaynağı indirir, yamaları dener, derler, denetler ve kurar. Ayrıntı: [Güncelleme ve Paketler](UPDATES.md).
- İlk kurulumda AMO üzerinden kurulacak eklentiler: **uBlock Origin**, **SponsorBlock**, **Gesturefy**, **Web Archives**, **Rein: Remove YouTube Suggestions**, **Prism Download Manager**.

Eklentiler Firefox'un resmi Add-ons sitesinden normal yöntemle yüklenir; kapatabilir veya kaldırabilirsin. İmza denetimi açık kalır. İlk açılışta internet bağlantısı gerekir. Kuytu bu eklentilerin geliştiricisi değildir.

![Sekme zaman makinesi](images/kuytu-eski-sekmeler.png)

![Bağlantıya hızlı bakış](images/kuytu-hizli-bakis.png)

![Ağaç sekmeler](images/kuytu-agac-sekmeler.png)

![Çalan sekmeler: ses ve çıkış sekme başına](images/kuytu-medya.png)

![İzlenen sayfalar: önceki ve şimdiki yazı](images/kuytu-izlenen.png)

![Yerel modelin konuya göre önerdiği sekme grupları](images/kuytu-topla.png)

![Odak modunda kapalı bir site](images/kuytu-odak.png)

![Site karnesi](images/kuytu-site-karnesi.png)

![Yüklenen dosyalardan gizli bilgilerin silindiğini söyleyen çubuk](images/kuytu-dosya-temizleyici.png)

![İşlemciyi yoran arka plan sekmesi için uyarı](images/kuytu-agir-sekme.png)

![Yapıştırma koruması bir komutu durduruyor](images/kuytu-yapistirma-korumasi.png)

![Bir siteyi uygulama olarak kurma: ad ve konteyner seçimi](images/kuytu-uygulama-kur.png)

![Bağlantıyı QR kodu ve kopyalanabilir adresle paylaşma](images/kuytu-qr-paylas.png)

## Yerel Siber Güvenlik Araçları (isteğe bağlı)

Bu bölüm kurulumda sen istersen gelir: [İsteğe bağlı güvenlik araçları](../README.tr.md#isteğe-bağlı-güvenlik-araçları). Yalnızca test etme yetkin olan sistemler içindir.

Araç çubuğundaki böcek düğmesi güvenlik panelini sayfanın yanında açar; Ayarlar > Siber güvenlik ve ana menü de aynı yere götürür. Kullanmıyorsan aynı ayardaki anahtar düğmeyi, menüleri ve paneli gizler; veriler silinmez.

**Müşteri işi:** İşi bir kez tanımla: müşteri, hedefler, tarihler. Araçlarını her zamanki gibi terminalde kullan ve sonucu işin `gelen` klasörüne yazdır ya da panele bırak; `kuytu is ekle dosya` da olur. Kuytu Nmap, Nuclei, Nikto, SSLScan, testssl.sh, WhatWeb, ffuf, Subfinder, Burp, ZAP ve HAR dosyalarını içeriğinden tanır, aynı sorunu tek satırda birleştirir, işin dışındakileri ayırır ve önem sırasına koyar. **Raporu hazırla** müşterinin anlayacağı özeti ve teknik bölümü Türkçe ya da İngilizce yazar (HTML, PDF, Markdown, CSV); ikinci turda yalnızca değişenleri anlatan kontrol raporu çıkar. Bir sayfadayken `Alt+Shift+K` ekran görüntüsünü adresi, UTC zamanı ve SHA-256 özetiyle işe ekler.

![Açık müşteri işi ve birleşik bulgu listesi](images/kuytu-is.png)

![Müşteri raporunun ilk sayfası](images/kuytu-rapor.png)

**Araç kur:** Kali/Debian ve Arch/BlackArch depolarında arar, seçtiklerini tek komutta toplar ve **Kur** ile kendi terminalinde başlatır; parolayı oraya yazarsın. Bilgisayardaki güvenlik araçlarını kategorisiyle gösterir ve sonuç yazdırma seçeneğini açık işin klasörüyle birlikte verir.

**Bağlantı odası:** Şüpheli bağlantıyı bubblewrap ile yalıtılmış, penceresiz, boş bir tarayıcıda açar; yönlendirmeleri, sertifikanın yaşını, parola isteyen formları ve indirme denemelerini kısa bir raporda toplar.

**Günlük izleme ve zafiyet haberleri:** Seçtiğin hedeflerin sertifikasına ve güvenlik başlıklarına günde bir kez bakar, yalnızca değişeni gösterir. İşte görülen yazılımları CISA'nın saldırılarda kullanılan zafiyetler listesiyle bu bilgisayarda karşılaştırır. İkisi de sen açınca çalışır.

**Bu site:** Açık sayfanın bağlantısını, sertifikasını, güvenlik başlıklarını, çerezlerini ve kullandığı yazılımları denetler; sorunları önem sırasıyla yazar. Sayfanın çağırdığı adresleri, bağlandığı sunucuları, formların gizli alanlarını ve kaynaktaki yorumları da listeler. Bilinen açığı olan 66 kütüphaneyi sürümünden tanır. Siteye ek istek göndermez, yalnızca tarayıcının zaten yüklediğini okur.

![Açık sayfanın güvenlik denetimi](images/kuytu-bu-site.png)

**Çözücü:** Yapıştırdığın metnin Base64, hex, URL, JWT, HTML, Unicode, ikili veya sıkıştırılmış olduğunu kendisi anlar ve çözer; tersine kodlar ve özetini alır. Sayfada seçtiğin metni sağ tıkla > Kuytu > **Güvenlik panelinde çöz** ile de gönderebilirsin.

**Tek adımda hazırlık:** Bunlar, Ayarlar > Özellikler'deki “Trafik, Repeater ve tarama” anahtarı açıkken çalışır; Pentest kipinde açık gelir. HTTPS sertifikası yalnızca ayrı Pentest penceresine kurulur. **Bu sayfayı Pentest kipinde aç**, sonra **Bu siteyi test et**: hiçbir şey sormaz; Kuytu siteyi hedef listesine yazar, HTTPS sertifikasını kurar ve yakalamayı başlatır. Trafikte arama yapabilir, bir isteği tek tıkla Repeater'a gönderebilir veya cURL olarak kopyalayabilirsin.

![Pentest kipinde yakalanan trafik](images/kuytu-guvenlik-paneli.png)

**Yetki testi:** Her rol için ayrı bir konteynerde oturum aç. Trafik listesi isteği hangi konteynerin gönderdiğini gösterir; bir isteği aç, rolleri seç ve dene. Kuytu isteği her rolle ve oturumsuz yineler, aynı yanıtı alan rolü bulgu olarak yazar. Yalnızca listedeki hedeflerde çalışır.

![Yetki testi sonucu](images/kuytu-yetki-testi.png)

**SSH'taki makinede tarama:** Tarama sekmesindeki beş araç, `~/.ssh/config` içindeki bir makinede de çalışır. Kapsam, sabit argümanlar ve süre sınırı aynıdır; iş durunca o makinedeki araç da kapanır.

![SSH makinesinde çalışan Nmap ve çıktısı](images/kuytu-ssh-tarama.png)

**Tarama:** Nuclei'nin yanında kurulu Nmap, WhatWeb, Nikto, SSLScan ve Subfinder izinli hedefte çalışır. Aracı ve hedefi seçersin; argümanlar sabittir, süre ve çıktı sınırlıdır. Aynı anda iki iş yürür, kalanı sırada bekler ve her iş durdurulabilir. Her etkin işlem, yalnızca senin okuyabildiğin işlem kaydına yazılır. Parola deneyen ya da açıktan yararlanan araçları (Hydra, SQLmap, Metasploit) Kuytu çalıştırmaz.

**Alıştırma hedefi:** Bilerek açık bırakılmış OWASP Juice Shop bu bilgisayarda, internete kapalı bir Docker ağında çalışır. Araçlar sekmesinden indir, başlat, aç veya hedef olarak ekle; tarayıcı kapanınca durur. [Sınırları ve kapsamadıkları](LAB_SECURITY_MODEL.md).

![Alıştırma hedefi panelde ve sayfada](images/kuytu-alistirma-hedefi.png)

Araçlar sekmesi Kali/BlackArch ve Debian/Arch ailesini algılar; Nmap, Wireshark, Burp Suite, ZAP, FFUF, Gobuster, SQLmap, Hydra, John, Hashcat, Metasploit, Nuclei ve diğer araçların PATH durumunu listeler. Yerel paket veritabanından sürüm bilgisi gösterebilir. Araç Yardımcısı seçili araç için kısa rehber ve güvenli başlangıç komutu üretir; bu komutları çalıştırmaz. Hydra için ayrıca loopback laboratuvar yardımcısı bulunur. Kali/BlackArch SSH envanter denetimi, kullanıcının SSH config takma adı ve strict host-key doğrulamasıyla kullanılabilir; bu bir VM yöneticisi veya uzak araç çalıştırma sistemi değildir. Kali/BlackArch için sanal makine profili yoktur. Ayrıntılar: [Security Tools mimarisi](SECURITY_TOOLS.md).

## Gelişmiş Araçlar, Lockdown, Yerel GPU Araştırma Alanı ve Tema Stüdyosu

Tüm ileri düzey araçlar **Gelişmiş araçlar** penceresinde ve **Ayarlar > Özellikler** altında kendi aç/kapa anahtarıyla sunulur:

- **Motor İçi Lockdown Modu** (`KuytuLockdown`, Ayarlar ve Komut Paleti): JIT, WebAssembly, WebGL ve uzak yazı tiplerini tek tıkla kapatır; kapatıldığında eski motor tercihlerini geri yükler.
- **Tarayıcı İçi EDR ve AiTM Oltalama Kalkanı**: parola girilmeden önce bilinen marka/banka giriş ekranlarını sahte alan adlarında tespit eder, uyarı şeridi açar ve çıkış hedeflerini özetler.
- **Aktif Parmak İzi Karıştırma (Farbling)**: siteleri bozmadan Canvas, WebGL ve AudioContext için site ve oturum bazlı mikro gürültü üretir.
- **Yerel Ajanik Tarayıcı ve WebMCP Köprüsü**: banka, parola yöneticisi ve gizli sekmeleri otomatik hariç tutarak ve prompt-injection yönergelerini süzerek etkileşimli Accessibility Tree ve WebMCP araçlarını çıkarır.
- **Çoklu Sekmeli Akıllı Araştırma Alanı (100% Yerel GPU)**: açık sekmeleri yerel Ollama GPU modeliyle kaynaklı sentezler ve doğrudan Obsidian / SECOND-BRAIN Markdown olarak dışa aktarır.
- **Görsel Mod ve Tema Stüdyosu (Zen Mods tarzı)**: `userChrome.css` yazmadan sekme şekli, yoğunluk, köşe yarıçapı, bulanıklık ve vurgu rengini canlı değiştirir.
- **Cihazlar Arası Şifreli Eşitleme Paketi (E2EE)**: açık sekmeleri ve vurguları AES-256-GCM (PBKDF2-SHA256) ile şifreleyip başka cihaza aktarır.

## Sınırlar

- Gecko'da konteynere özel DNS yoktur: proxy veya Tor seçilen konteyner adresleri proxy'de çözer, doğrudan bağlananlar ortak DNS'i kullanır.
- Site izinleri konteynere özeldir. Bu sürümden önce verilen izinler silinmez, ama yalnızca konteynersiz sekmelerde geçerlidir; site konteynerde yeniden sorar.
- Çalışma alanı kilidi geçmişi, yer imlerini, son kapatılan sekmeleri ve sabit sekmeleri gizlemez.
- Çerez pencerelerinin hepsi tanınmaz: Reddetme kuralları Mozilla'dan gelir ve Eylül 2024'ten beri yenilenmemiştir. Yalnızca gizlenen pencerede siteye yanıt gitmez; yanıtsızlığı onay sayan siteler izlemeyi sürdürebilir, izleyici engeli orada da çalışır.
- Yapıştırma koruması bilinen saldırı kalıplarını tanır, her zararlı komutu yakalayamaz. Eklenti bekçisi, sahibi ve yetkileri aynı kalan bir kod değişikliğini göremez. Benzer ad uyarısı az yanlış uyarı verecek biçimde ayarlıdır, her taklidi tanımaz.
- Hafıza, sayfa sana görünürken okuduğu metni saklar; sonradan açılan bir giriş penceresini önceden bilemez. Oturum açıkken anahtarlığa erişebilen başka bir program hafızayı da açabilir. “Sonra oku” yazıları ve akışlar yer imleri gibi şifresiz durur.
- Tor, IP adresini gizler; tarayıcının parmak izini Tor Browser kadar eşitlemez. Daha güçlü koruma için Sıkı kipi kullan.
- DRM kapalı gelir; korumalı bir video açınca Kuytu sorar. Sızıntı testi yalnızca adresi, DNS'i ve WebRTC'yi denetler. Bağımsız güvenlik denetimi yoktur.
