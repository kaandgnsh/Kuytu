# Kuytu Yeni Sekme

Kuytu'nun yerel yeni sekme arayüzü `gecko/newtab/` altında bir Firefox WebExtension olarak tutulur.

## Özellikler

- Türkçe tarih ve günün saatine göre kısa karşılama.
- Firefox'un o an seçili arama motorunu kullanan arama alanı.
- GitHub, YouTube, ChatGPT, MDN, Wikipedia ve Reddit başlangıç kısayolları.
- En fazla 12 hızlı erişim bağlantısı ekleme ve kaldırma.
- Kısayolları `browser.storage.local` ile yalnızca geçerli Firefox profiline kaydetme.
- `/` tuşuyla arama alanına odaklanma.
- İşletim sistemi açık/koyu tema tercihi ve azaltılmış hareket desteği.
- Harici font, analitik, reklam, izleyici veya uzak JavaScript yüklemesi yok.

## Paketleme

Depo kökünden:

```bash
python3 scripts/verify-gecko-profile.py
python3 scripts/package-newtab.py
```

XPI çıktısı `dist/kuytu-newtab.xpi` olur. Paketleyici dosya listesini ve ZIP bütünlüğünü denetler.

## İmza ve etkinleştirme

Bu kaynak kodunun depoda bulunması, eklentinin derlenmiş tarayıcıya kurulduğu anlamına gelmez. Firefox dağıtım derlemeleri eklenti imza denetimi uygular. Kuytu bu güvenlik denetimini kapatmayacak ve imzasız XPI'yi sessizce zorla yüklemeye çalışmayacak. Dağıtıma entegrasyon için XPI'nin Mozilla'nın uygun imzalama sürecinden geçmesi, ardından imzalı paketin politika/kurulum akışına bağlanması gerekir.

İmza ve ESR çalışma zamanı testi tamamlanana kadar yol haritasında özellik kaynak/paketleme aşamasında işaretlidir; çalışan tarayıcı özelliği olarak sunulmaz.
