# Kuytu çalışma alanları — veri sözleşmesi v1

**Durum:** Şema ve saf JavaScript durum çekirdeği depoda; Node regresyon testleri CI'a bağlandı. Gecko sekme API'lerine ve arayüze henüz bağlanmadı; gerçek çalışma zamanı doğrulaması yapılmadı.

## Amaç

Çalışma alanı, sekmeleri ve gezinme bağlamı metaverisini düzenleyen bir katmandır. Her çalışma alanı adı, rengi, sekme listesi ve seçili sekme indeksini taşır. Şema: [workspaces-v1.schema.json](../gecko/app/workspaces-v1.schema.json). Örnek: [workspaces.example.json](../gecko/app/workspaces.example.json).

## Güvenlik sınırları

- Bu dosya çerez, parola, oturum belirteci, HTTP kimlik doğrulama verisi veya site depolaması içermez.
- Gerçek oturum verisi Gecko profilinde kalır. Çalışma alanı kaydı yalnızca URL, görünen başlık, container identity numarası ve sabitlenmiş durumu saklar.
- `extension/workspaces.js`, HTTP(S) dışı adresleri, URL içine gömülü kullanıcı/parolaları ve token/auth/session/code/secret/password/API-key benzeri sorgu veya fragment içeren URL'leri kaydetmez; güvenli olmayan URL sekme kaydından atlanır.
- Container ID'nin varlığı veya aynı kalacağı garanti edilmez. Yükleme sırasında Gecko'da yeniden doğrulanmalı; geçersiz kimlik varsayılan konteynere sessizce yönlendirilmemeli.
- Çalışma alanı değiştirmek sekmeleri taşımak/yeniden açmak anlamına gelebilir. Kaydedilmemiş form verisi kaybı için kullanıcıya uyarı/geri alma akışı gerekir.
- Daha yeni veya bozuk şema sürümü yüklenirken hata verilir; store bu verinin üzerine yazmayı reddeder. Kullanıcıya yedek/kurtarma arayüzü henüz eklenmedi.

## Davranış sözleşmesi

1. En az bir çalışma alanı bulunur; aktif kimlik listede bulunmalıdır.
2. Çalışma alanı kimlikleri benzersiz ve kararlı olmalıdır.
3. selectedTabIndex, sekme listesi boş değilse geçerli aralıkta olmalıdır.
4. Silinen aktif çalışma alanında kullanıcıya başka bir alan seçtirilir; son çalışma alanı silinemez.
5. Yeni çalışma alanı oluşturma, yeniden adlandırma, renk değiştirme, sabitleme, silme ve sıralama desteklenmelidir.
6. Uygulama yeniden başladığında son aktif alan ve sekme sırası geri yüklenmelidir.
7. Gizli pencerelerin sekmeleri kalıcı çalışma alanı dosyasına yazılmamalıdır.
8. Tek kullanımlık konteyner sekmeleri oturum sonrasında geri yüklenmemelidir.

## Durum çekirdeği

`extension/workspaces.js` şu işlemleri saf bir durum katmanı olarak sağlar: yükleme/normalleştirme, alan oluşturma, yeniden adlandırma, renk ve sabitleme değiştirme, aktif alanı seçme, son sabitlenmemiş alanı silme, sıralama ve sekme metaverisini kaydetme. Depolama adaptörü `browser.storage.local` ile uyumludur; çekirdek henüz tarayıcı arayüzünden çağrılmıyor.

`tests/test_workspaces.js` şu güvenlik ve veri davranışlarını kapsar: URL protokol/kimlik bilgisi/token filtreleme, yinelenen kimlikleri ayıklama, seçili sekme indeksini sınırlama, özel pencere sekmelerini kaydetmeme, sabitli/son çalışma alanını silmeme, yeniden sıralama ve gelecek şema sürümünü ezmeme.

## Gecko entegrasyon kapısı

Bu sözleşme tek başına sekme yönetimi sağlamaz. Uygulama, Gecko'nun browser window/tab APIs ve contextual identities katmanına bağlanmalı; açma, kapama, taşıma, crash restore ve container identity geçerliliği gerçek ESR build üzerinde test edilmelidir.
