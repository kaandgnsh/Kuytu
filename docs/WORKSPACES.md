# Kuytu çalışma alanları

**Durum:** Çalışma alanları tarayıcıya bağlı ve kullanımda. Alan listesi `extension/workspaces.js`, sekmelerle bağı `extension/workspace_tabs.js`, konteyner ve kilit `extension/workspace_options.js`, tarayıcı arayüzündeki parça `gecko/app/KuytuWorkspaceGuard.sys.mjs` içindedir. Neyin gerçek tarayıcıda denendiği aşağıdaki “Denenenler” bölümünde yazar.

## Nasıl çalışır

- Alan değiştirmek sekmeleri kapatmaz, yeniden yüklemez ve taşımaz: öteki alanların sekmelerini gizler, seçilenlerinkini gösterir. Bu yüzden doldurulmuş bir form kaybolmaz. Tek istisna kilitlenen alandır; onun sekmeleri bellekten çıkar.
- Her sekme alanını Gecko'nun oturum kaydında taşır (`sessions.setTabValue`). Oturum geri yüklenince ya da kapatılan sekme yeniden açılınca alan da geri gelir. Her pencerenin kendi açık alanı vardır.
- Sabit sekmeler bütün alanlarda görünür. Gizli pencerelerde çalışma alanı yoktur.
- “Genel” alan silinemez, kilitlenemez ve konteyner taşımaz: başka yeri olmayan sekmeler oraya gelir. Silinen bir alanın sekmeleri de oraya geçer.
- Alanlar Kuytu düğmesinin panelinden seçilir ve eklenir. Ad, konteyner, bağlantı ve kilit “Konteyner, bağlantı ve kilit” sayfasındadır.

## Konteyner ve bağlantı

Bir alan bir konteyner taşıyabilir. O alandayken açılan yeni sekmeler (Ctrl+T, adres çubuğundan yeni sekmede açma, yer imi, başka bir programdan gelen bağlantı) o konteynerde açılır. Konteynerli bir sekmenin açtığı bağlantı kendi sekmesinin konteynerinde kalır. Kuytu kapalıyken başka bir programdan tıklanan bağlantı, tarayıcıyı “Genel” alanda, konteynersiz açar; site kuralı varsa sayfa yine kendi konteynerine gider.

Bağlantı (doğrudan, Tor ya da vekil sunucu) alana değil konteynere aittir: o konteynerin bütün sekmeleri, hangi alanda olurlarsa olsunlar, aynı yolu kullanır. Yol çalışmıyorsa sayfa açılmaz; doğrudan bağlantıya geçilmez. Bir alanın kullandığı konteyner silinemez. Konteyner başka bir yoldan silinirse alan konteynersiz kalır ve Kuytu bunu bildirir.

Bir “Bu siteyi hep şurada aç” kuralı alanın konteynerinden önce gelir.

## Kilit

Kilitli bir alanın sekmeleri gizlenir ve bellekten çıkar. Sekme çubuğunda, sekme listesinde, sekme gruplarında, Ctrl+Tab'de ve adres çubuğunun açık sekme önerilerinde görünmez; başka bir yoldan seçilirse tarayıcı başka bir sekmeye geçer. Alan, seçilen süre kullanılmayınca ve Kuytu her açıldığında yeniden kilitlenir.

- Parolanın kendisi saklanmaz. Saklanan: 16 baytlık rastgele tuz ve PBKDF2-SHA-512 özeti (600.000 yineleme). Unutulan parola geri alınamaz.
- **Kilit şifreleme değildir.** Sekmeleri bu ekranın başındaki kişilerden gizler; diskteki profili şifrelemez. Dosyalarını okuyabilen biri oturum kaydında adresleri bulabilir.
- Kilit geçmişi, yer imlerini, son kapatılan sekmeleri ve sabit sekmeleri gizlemez. Adres çubuğu geçmişteki bir sayfayı yine önerebilir.
- Boşta kalma süresi dakikada bir denetlenir; kilit en çok bir dakika geç gelir.

## Veri sözleşmesi (v1)

Şema: [workspaces-v1.schema.json](../gecko/app/workspaces-v1.schema.json). Örnek: [workspaces.example.json](../gecko/app/workspaces.example.json).

| Yer | İçerik |
|---|---|
| `storage.local` › `kuytu_workspaces_v1` | Alanların kimliği, adı, rengi ve sırası |
| `storage.local` › `kuytu_workspace_options_v1` | Alanın konteyneri; kilidin tuzu, özeti ve süresi |
| `storage.local` › `kuytu_workspaces_unlocked` | O anda açık olan kilitli alanlar; her açılışta boşaltılır |
| `kuytu.workspaces.options` tercihi | Konteyner numarası ve kilit var/yok bilgisi; ilk pencere açılırken okunur, parola verisi içermez |
| Gecko oturum kaydı | Hangi sekmenin hangi alanda olduğu ve pencerenin açık alanı |

- Bu kayıtlarda çerez, parola, oturum belirteci veya site verisi yoktur.
- Daha yeni ya da bozuk şema sürümü yüklenirken hata verilir ve verinin üzerine yazılmaz.
- Şemadaki sekme listesi (`tabs`) bugün kullanılmaz: sekmeleri Gecko'nun oturum kaydı tutar. `saveTabs` çekirdekte durur; HTTP(S) dışı adresleri, adrese gömülü kullanıcı adı ve parolayı ve token/auth/session/code/secret/password/API-key benzeri parametre taşıyan adresleri kaydetmez.
- Renk, sabitleme ve sıralama çekirdekte vardır, arayüzde yoktur.
- Tek kullanımlık konteynerin sekmeleri, konteyner silindiği için oturumdan sonra geri gelmez; bir alana ya da site kuralına bağlanamazlar.

## Denenenler

2026-12-25, ESR 153.9.0, ekransız bir KWin/Wayland oturumu, uydurma siteler. Ayrıntı: [Yol haritası](ROADMAP.md), “Şu anki gerçek durum”.

- Yeni sekmenin ve başka programdan gelen bağlantının alanın konteynerinde açılması; kapalı vekil sunucuda siteye istek gitmemesi.
- Yanlış ve doğru parola, elle kilitleme, süre dolunca kilitlenme, kilitli alan öndeyken kapatılan tarayıcının “Genel” alanla açılması.
- Kilitliyken sekme çubuğu, grup adı, Ctrl+Tab, gizli sekme listesi ve adres çubuğunun açık sekme kaydı; kilitli bir sekmeyi zorla seçme.
- Denenmeyen: birden çok pencere, ekran okuyucu. Klavyeyle sekme çubuğunda gezerken görünmeyen grup etiketi boş bir durak bırakır; adı görünmez.
