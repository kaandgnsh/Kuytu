# Kuytu çalışma alanları — veri sözleşmesi v1

**Durum:** Uygulamaya hazırlık; Gecko arayüzüne bağlanmış veya çalışma zamanında test edilmiş değildir.

## Amaç

Çalışma alanı, sekmeleri ve gezinme bağlamı metaverisini düzenleyen bir katmandır. Her çalışma alanı adı, rengi, sekme listesi ve seçili sekme indeksini taşır. Şema: [workspaces-v1.schema.json](../gecko/app/workspaces-v1.schema.json). Örnek: [workspaces.example.json](../gecko/app/workspaces.example.json).

## Güvenlik sınırları

- Bu dosya çerez, parola, oturum belirteci, HTTP kimlik doğrulama verisi veya site depolaması içermez.
- Gerçek oturum verisi Gecko profilinde kalır. Çalışma alanı kaydı yalnızca URL, görünen başlık, container identity numarası ve sabitlenmiş durumu saklar.
- URL'ler hassas sorgu parametreleri veya erişim belirteçleri içerebilir. Kalıcı kayıt öncesi gizli parametreleri ayıklama/uyarı politikası tasarlanmalı; ilk şema URL'yi otomatik temizlediğini iddia etmez.
- Container ID'nin varlığı veya aynı kalacağı garanti edilmez. Yükleme sırasında Gecko'da yeniden doğrulanmalı; geçersiz kimlik varsayılan konteynere sessizce yönlendirilmemeli.
- Çalışma alanı değiştirmek sekmeleri taşımak/yeniden açmak anlamına gelebilir. Kaydedilmemiş form verisi kaybı için kullanıcıya uyarı/geri alma akışı gerekir.
- Bozuk veya daha yeni schemaVersion taşıyan dosya üzerine yazılmamalı; güvenli yedek alınmalı ve kullanıcıya kurtarma bildirimi gösterilmeli.

## Davranış sözleşmesi

1. En az bir çalışma alanı bulunur; aktif kimlik listede bulunmalıdır.
2. Çalışma alanı kimlikleri benzersiz ve kararlı olmalıdır.
3. selectedTabIndex, sekme listesi boş değilse geçerli aralıkta olmalıdır.
4. Silinen aktif çalışma alanında kullanıcıya başka bir alan seçtirilir; son çalışma alanı silinemez.
5. Yeni çalışma alanı oluşturma, yeniden adlandırma, renk değiştirme, sabitleme, silme ve sıralama desteklenmelidir.
6. Uygulama yeniden başladığında son aktif alan ve sekme sırası geri yüklenmelidir.
7. Gizli pencerelerin sekmeleri kalıcı çalışma alanı dosyasına yazılmamalıdır.
8. Tek kullanımlık konteyner sekmeleri oturum sonrasında geri yüklenmemelidir.

## Gecko entegrasyon kapısı

Bu sözleşme tek başına sekme yönetimi sağlamaz. Uygulama, Gecko'nun browser window/tab APIs ve contextual identities katmanına bağlanmalı; açma, kapama, taşıma, crash restore ve container identity geçerliliği gerçek ESR build üzerinde test edilmelidir.
