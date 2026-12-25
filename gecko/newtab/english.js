"use strict";

// The page is written in Turkish. When Kuytu runs in another language, these texts replace it.
const ENGLISH = {
  "Yeni Sekme — Kuytu": "New Tab — Kuytu",
  "Tam ekran": "Full screen",
  "Düzenle": "Edit",
  "Yeni sekme": "New tab",
  "Web'de ara": "Search the web",
  "Web'de ara veya adres yaz…": "Search the web or enter an address…",
  "Arama motoru": "Search engine",
  "Varsayılan": "Default",
  "Ara": "Search",
  "Wikipedia (Türkçe)": "Wikipedia (English)",
  "Wikipedia arama önerileri": "Wikipedia suggestions",
  "Hızlı erişim": "Shortcuts",
  "Henüz kısayol yok. Düzenle ile ilk bağlantını ekle.": "No shortcuts yet. Choose Edit to add your first one.",
  "Yer imleri": "Bookmarks",
  "Yer imi klasörü": "Bookmark folder",
  "Bu klasör boş. Yıldız simgesiyle eklediğin sayfalar burada görünür.": "This folder is empty. Pages that you add with the star appear here.",
  "Yeni sekme görünümü": "Look of the new tab",
  "Arama çubuğu": "Search bar",
  "En üstte": "At the top",
  "Ortada": "In the middle",
  "En altta": "At the bottom",
  "Gizle": "Hidden",
  "Görünüm seçenekleri": "Display options",
  "Arka plan görselini karart": "Dim the background picture",
  "Her yeni sekmede Wikipedia tablosu göster": "Show a painting from Wikipedia in every new tab",
  "Wikimedia Commons üzerinden yüksek çözünürlüklü, lisansı belirtilmiş farklı bir tablo getirir.": "Gets a different high-resolution painting with a stated license from Wikimedia Commons.",
  "Görsel kategorisi": "Kind of picture",
  "Tablolar": "Paintings",
  "Manzaralar": "Landscapes",
  "Mimari": "Architecture",
  "Doğa": "Nature",
  "Görsel yenileme": "New picture",
  "Her yeni sekmede": "In every new tab",
  "Saatte bir": "Every hour",
  "Günde bir": "Every day",
  "Kendi görselini seç": "Choose your own picture",
  "Wikipedia görsellerine dön": "Back to the pictures from Wikipedia",
  "JPEG, PNG veya WebP · en fazla 15 MB. Orijinal dosya değiştirilmeden bu tarayıcı profiline kaydedilir; kalite kaybı olmaz.": "JPEG, PNG or WebP · up to 15 MB. The original file is saved unchanged in this browser profile, without loss of quality.",
  "Açık. Her yeni sekmede farklı bir tablo seçilir.": "On. Every new tab shows a different painting.",
  "Özel arama motorları": "Your own search engines",
  "HTTPS arama adresi kullan; arama terimi için {searchTerms} yer tutucusunu ekle.": "Use an HTTPS search address and put {searchTerms} where the search text goes.",
  "Motor adı": "Name",
  "Örn. DuckDuckGo Lite": "e.g. DuckDuckGo Lite",
  "Arama URL şablonu": "Search address",
  "Motor ekle": "Add search engine",
  "Vazgeç": "Cancel",
  "Kısayollarını düzenle": "Edit your shortcuts",
  "Bağlantılar yalnızca bu profilde saklanır.": "The links are stored only in this profile.",
  "Kapat": "Close",
  "Ad": "Name",
  "Örn. GitHub": "e.g. GitHub",
  "Adres": "Address",
  "Kısayol ekle": "Add shortcut",
  "Tablo görseli kontrolleri": "Picture controls",
  "Önceki tablo": "Previous painting",
  "Sonraki tablo": "Next painting",

  "Bu görsel yüklenemedi; diğer tabloya geçebilirsin.": "This picture could not be loaded; you can go to the next one.",
  "Görselin Wiki sayfası": "Wiki page of the picture",
  "Sanatçı bilgisi belirtilmemiş": "Artist not stated",
  "Açık. {number} / {count} · Kaynak ve lisans bilgisi bağlantıda.": "On. {number} / {count} · The link shows source and license.",
  "Yüksek çözünürlüklü tablo aranıyor…": "Looking for a high-resolution painting…",
  "Yeni tablo indirilemedi.": "The new painting could not be downloaded.",
  "Tablo yüklenemedi; sade arka plan korunuyor.": "The painting could not be loaded; the plain background stays.",
  "Görsel listesi boş geldi.": "The list of pictures was empty.",
  "Lisansı ve çözünürlüğü uygun tablo bulunamadı.": "No painting with a suitable license and resolution was found.",
  "Kapalı. Sade arka plan kullanılıyor.": "Off. The plain background is used.",
  "Yalnızca JPEG, PNG veya WebP görsel seçebilirsin.": "You can only choose a JPEG, PNG or WebP picture.",
  "Görsel boş veya 15 MB sınırını aşıyor.": "The picture is empty or larger than 15 MB.",
  "Görsel dosyası okunamadı.": "The picture file could not be read.",
  "Görsel tarayıcı profilinin güvenli depolama sınırını aşıyor.": "The picture is too large to be stored in the browser profile.",
  "Dosya geçerli bir görsel olarak açılamadı.": "The file could not be opened as a picture.",
  "Görsel boyutları 40 megapiksel sınırını aşıyor.": "The picture has more than 40 megapixels.",
  "Kayıtlı kişisel görsel geçersiz; Wikipedia görsellerine dönebilirsin.": "Your saved picture is not valid; you can go back to the pictures from Wikipedia.",
  "Kişisel görsel açılamadı; Wikipedia görsellerine dönebilirsin.": "Your picture could not be opened; you can go back to the pictures from Wikipedia.",
  "Kişisel görsel · Orijinal dosya, kalite kaybı olmadan": "Your picture · Original file, without loss of quality",
  "Kişisel görsel kullanılıyor. Orijinal dosya değiştirilmeden saklanır.": "Your own picture is used. The original file is stored unchanged.",
  "Orijinal görsel kalite kaybı olmadan kaydediliyor…": "Saving the original picture without loss of quality…",
  "Görsel kaydedilemedi.": "The picture could not be saved.",
  "Yerel görsel kaldırıldı. Arka plan kapalı.": "Your picture was removed. The background is off.",
  "Motor adı 2–30 karakter olmalı.": "The name must have 2–30 characters.",
  "URL şablonunda {searchTerms} tam bir kez bulunmalı.": "The address must contain {searchTerms} exactly once.",
  "Geçerli bir arama URL'si gir.": "Enter a valid search address.",
  "Yalnızca kimlik bilgisi içermeyen HTTPS adresleri kabul edilir.": "Only HTTPS addresses without a user name or password are accepted.",
  "Arama motoru alan adı geçersiz.": "The domain of the search engine is not valid.",
  "{name} arama motorunu düzenle": "Edit the search engine {name}",
  "Kaldır": "Remove",
  "{name} arama motorunu kaldır": "Remove the search engine {name}",
  "Değişiklikleri kaydet": "Save changes",
  "Arama motoru düzenleniyor.": "You are editing the search engine.",
  "Düzenleme iptal edildi.": "The change was cancelled.",
  "Düzenlenecek arama motoru artık mevcut değil.": "This search engine no longer exists.",
  "Bu isimde başka bir arama motoru zaten var.": "Another search engine already has this name.",
  "En fazla 12 özel arama motoru ekleyebilirsin.": "You can add up to 12 search engines.",
  "Bu isimde bir arama motoru zaten var.": "A search engine with this name already exists.",
  "Wikipedia önerileri alınamadı.": "The suggestions from Wikipedia could not be loaded.",
  "{name} kısayolunu kaldır": "Remove the shortcut {name}",
  "Adsız klasör": "Folder without a name",
  "Klasör": "Folder",
  "Özel arama motoru güncellendi.": "The search engine was changed.",
  "Özel arama motoru eklendi.": "The search engine was added.",
  "Yeni sekme açılamadı. Sayfayı yenile.": "The new tab could not be opened. Reload the page."
};
const isTurkish = browser.i18n.getUILanguage().startsWith("tr");

/** Return a text in the language of the browser; {name} stands for values.name. */
function t(turkish, values = {}) {
  const line = isTurkish ? turkish : ENGLISH[turkish] ?? turkish;
  return line.replace(/\{(\w+)\}/g, (placeholder, key) => values[key] ?? placeholder);
}

function translatePage() {
  if (isTurkish) return;
  document.documentElement.lang = "en";
  const texts = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const { data } = texts.currentNode;
    if (data.trim()) texts.currentNode.data = data.replace(data.trim(), () => t(data.trim()));
  }
  for (const name of ["aria-label", "placeholder", "title"]) {
    for (const node of document.querySelectorAll(`[${name}]`)) node.setAttribute(name, t(node.getAttribute(name)));
  }
}
