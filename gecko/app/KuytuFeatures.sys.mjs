/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* The one list of the features of Kuytu. A mode (normal, strict, pentest) is nothing but a preset
 * of these switches: it sets them once, and from then on the user decides. The product defaults
 * are in gecko/branding/pref/kuytu.js; they are the values of the normal mode. The sync is not in
 * the list, because it needs a folder and a password, and turning it off forgets both. */

import { ExtensionPermissions } from "resource://gre/modules/ExtensionPermissions.sys.mjs";
import { ExtensionParent } from "resource://gre/modules/ExtensionParent.sys.mjs";
import { FileUtils } from "resource://gre/modules/FileUtils.sys.mjs";
import { KuytuCookieBanners } from "chrome://browser/content/kuytu-cookie-banners.sys.mjs";
import { KuytuFilterLists } from "chrome://browser/content/kuytu-filter-lists.sys.mjs";
import { RoutingSettings } from "chrome://browser/content/kuytu-settings.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  AppConstants: "resource://gre/modules/AppConstants.sys.mjs",
  KuytuApps: "chrome://browser/content/kuytu-apps.sys.mjs",
  KuytuMemory: "chrome://browser/content/kuytu-memory.sys.mjs",
  KuytuWorkspaceGuard: "chrome://browser/content/kuytu-workspace-guard.sys.mjs",
});

/** The security tools are an optional part of the installation; gecko-run.sh tells whether they are there. */
export const SECURITY_INSTALLED = Services.env.get("KUYTU_SECURITY") !== "0";

export const MODES = ["normal", "strict", ...(SECURITY_INSTALLED ? ["pentest"] : [])];

/** The headings of the settings page: id, Turkish, English. */
export const GROUPS = [
  ["cookies", "Çerezler", "Cookies"],
  ["tracking", "İzlenme", "Tracking"],
  ["guards", "Saldırılara karşı", "Against attacks"],
  ["sites", "Siteler ve bağlantı", "Sites and connection"],
  ["lists", "Engelleme listeleri (uBlock Origin)", "Block lists (uBlock Origin)"],
  ["containers", "Konteynerler ve çalışma alanları", "Containers and workspaces"],
  ["reading", "Okuma ve yapay zekâ", "Reading and AI"],
  ["tabs", "Sekmeler ve pencere", "Tabs and window"],
  ["tools", "Güvenlik araçları", "Security tools"],
];

const onOff = (...prefs) => ({
  off: Object.fromEntries(prefs.map(pref => [pref, false])),
  on: Object.fromEntries(prefs.map(pref => [pref, true])),
});
const inAll = state => [state, state, state];

/* One entry for each feature. A new switch needs one line here and nothing else; its preference gets
 * the value of the normal mode as its default:
 *   { id: "x", group: "sites", modes: inAll("on"), tr: ["Ad", "Cümle."], en: ["Name", "Sentence."], states: onOff("kuytu.x.enabled") },
 *
 *   id, group  its name in the code and its heading. An id is never used again for something else
 *   modes      its state in the normal, the strict and the pentest mode
 *   tr, en     [name, one sentence: what it does and what it can break]
 *   states     { state: { preference: value } }. "off" and "on" make a switch. A preference that only
 *              another state names goes back to its value from before.
 *   names      { state: [tr, en] } for other states than "off" and "on"; makes a list to choose from
 *   lists      instead of `states`: filter lists of uBlock Origin that are on or off together
 *   needs      id of a switch without which this one does nothing
 *   restart    true when a change works only after a restart
 *   prepare    runs before the switch turns on; when it throws, the switch stays off
 *   held       returns [tr, en], why nobody can change the switch now, or null
 *   sites      { pref, tr, en }: a preference with sites that the user types in as exceptions;
 *              `subdomains` keeps photos.example.com apart from example.com */
export const FEATURES = [
  {
    id: "cookie-banners", group: "cookies", modes: inAll("on"),
    tr: ["Çerez pencerelerini otomatik reddet", "Kuytu tanıdığı pencerelerde “reddet”i senin yerine seçer. Bir site bozulursa adres çubuğundaki kalkandan yalnızca orada kapat."],
    en: ["Reject cookie banners automatically", "On the banners that it knows, Kuytu chooses “reject” for you. If a site breaks, turn it off for that site with the shield in the address bar."],
    states: {
      off: { "cookiebanners.service.mode": 0, "cookiebanners.service.mode.privateBrowsing": 0 },
      on: { "cookiebanners.service.mode": 1, "cookiebanners.service.mode.privateBrowsing": 1 },
    },
  },
  {
    id: "cookie-notices", group: "cookies", modes: ["on", "on", "off"],
    tr: ["Çerez pencerelerini gizle", "uBlock Origin'in çerez listeleri, reddedilemeyen pencereleri de gizler; site senden onay almış olmaz. Bir sitede kaydırma ya da video takılırsa kapat."],
    en: ["Hide cookie banners", "The cookie lists of uBlock Origin also hide the banners that cannot be rejected; the site gets no consent from you. Turn it off if scrolling or a video stops working on a site."],
    lists: ["fanboy-cookiemonster", "ublock-cookies-easylist"],
  },
  {
    id: "third-party-cookies", group: "cookies", modes: inAll("site"),
    tr: ["Üçüncü taraf çerezleri", "Sayfaya başka sitelerden gömülen içeriğin çerezleri. Ayrılınca seni siteler arasında izleyemez. Engellenince bazı girişler ve gömülü videolar çalışmaz."],
    en: ["Third-party cookies", "Cookies of content that other sites embed in a page. Kept separate, they cannot follow you between sites. Blocked, some sign-ins and embedded videos stop working."],
    names: { off: ["Serbest", "Allowed"], site: ["Siteye göre ayır", "Separate per site"], block: ["Engelle", "Block"] },
    states: { off: { "network.cookie.cookieBehavior": 0 }, site: { "network.cookie.cookieBehavior": 5 }, block: { "network.cookie.cookieBehavior": 1 } },
  },
  {
    id: "cookies-on-close", group: "cookies", modes: inAll("off"),
    tr: ["Site kapanınca çerezlerini sil", "Sitenin son sekmesi kapanınca çerezleri silinir; oradaki oturumun da kapanır. Sitenin kaydettiği diğer veriler kalır."],
    en: ["Delete the cookies of a site when it closes", "When the last tab of a site closes, its cookies are deleted, and you are signed out there. Other data that the site stored stays."],
    states: onOff("kuytu.cookies.deleteOnClose"),
    sites: {
      pref: "kuytu.cookies.keepSites",
      tr: ["Çerezleri kalacak siteler", "Virgülle ayır. Alt alan adları da sayılır."],
      en: ["Sites that keep their cookies", "Separate them with commas. Subdomains count too."],
    },
  },

  {
    id: "tracking-protection", group: "tracking", modes: inAll("on"),
    tr: ["İzleyicileri engelle", "Bilinen izleyicileri bütün pencerelerde durdurur. Nadiren bir sayfanın bir parçası eksik kalır."],
    en: ["Block trackers", "Stops known trackers in all windows. Now and then a part of a page is missing."],
    states: onOff("privacy.trackingprotection.enabled", "privacy.trackingprotection.pbmode.enabled"),
  },
  {
    id: "fingerprinting", group: "tracking", modes: inAll("on"),
    tr: ["Parmak izi koruması", "Tarayıcını tanımaya yarayan bilgilerin bir kısmını gizler. Siteler bundan pek etkilenmez."],
    en: ["Fingerprinting protection", "Hides some of the details by which a site recognises your browser. Sites hardly notice it."],
    states: onOff("privacy.fingerprintingProtection"),
  },
  {
    id: "resist-fingerprinting", group: "tracking", modes: ["off", "on", "off"],
    tr: ["Güçlü parmak izi koruması", "Saat dilimini, ekranı ve yazı tiplerini gizler. Siteler yanlış saat gösterebilir ve daha sık robot denetimi sorar."],
    en: ["Strong fingerprinting protection", "Hides the time zone, the screen and the fonts. Sites can show a wrong time and ask for robot checks more often."],
    states: onOff("privacy.resistFingerprinting"),
  },
  {
    id: "english", group: "tracking", modes: ["off", "on", "off"],
    tr: ["Sitelere İngilizce görün", "Siteler senin dilini öğrenemez; sayfalar İngilizce açılır."],
    en: ["Ask sites for English", "Sites do not learn your language, and pages open in English."],
    // 1 instead of the 0 of the engine: 0 asks about it in a dialog as soon as the strong protection is on.
    states: { off: { "privacy.spoof_english": 1 }, on: { "privacy.spoof_english": 2, "intl.accept_languages": "en-US, en" } },
  },
  {
    id: "do-not-track", group: "tracking", modes: inAll("on"),
    tr: ["“Beni izleme” isteği gönder", "Sitelerden verini satmamalarını ve seni izlememelerini ister (GPC ve DNT). Uyup uymamak siteye kalır."],
    en: ["Send “do not track”", "Asks sites not to sell your data and not to track you (GPC and DNT). Whether they obey is up to them."],
    states: onOff("privacy.globalprivacycontrol.enabled", "privacy.donottrackheader.enabled"),
  },
  {
    id: "url-cleaner", group: "tracking", modes: inAll("on"),
    tr: ["URL temizleyici ve yönlendirme atlayıcı", "Adreslerdeki izleme parametrelerini (utm, fbclid, gclid) siler ve ara yönlendirmeleri atlar."],
    en: ["URL cleaner and redirect unwrapper", "Strips tracking parameters (utm, fbclid, gclid) from addresses and skips redirect wrappers."],
    states: onOff("kuytu.urlCleaner.enabled"),
  },
  {
    id: "window-title", group: "tracking", modes: ["off", "on", "off"],
    tr: ["Pencere başlığında sayfa adını gizle", "Başka programlar pencere başlıklarını okuyabilir. Açıkken başlıkta yalnızca “Kuytu” yazar. Gizli pencerelerde hep böyledir."],
    en: ["Hide page names in window titles", "Other programs can read window titles. The title then shows only “Kuytu”. Private windows always do this."],
    states: { off: { "privacy.exposeContentTitleInWindow": true }, on: { "privacy.exposeContentTitleInWindow": false } },
  },

  {
    id: "list-phishing", group: "guards", modes: ["on", "on", "off"],
    tr: ["Oltalama sitelerini engelle", "Parola çalan sahte sitelerin bilinen listesini uBlock Origin’e ekler. Her sahte siteyi bilmez."],
    en: ["Block phishing sites", "Adds a known list of fake sites that steal passwords to uBlock Origin. It does not know every one."],
    lists: ["curben-phishing"],
  },
  {
    id: "lookalike", group: "guards", modes: inAll("on"),
    tr: ["Benzer adlı siteler için uyar", "Adı tanınmış bir siteyi taklit eden sayfadan önce sorar. Adlar bu bilgisayarda karşılaştırılır; bazen dürüst bir site için de sorar."],
    en: ["Warn about look-alike names", "Asks before a page whose name imitates a well-known site. The names are compared on this computer; now and then it asks about an honest site."],
    states: onOff("kuytu.lookalike.enabled"),
  },
  {
    id: "clean-files", group: "guards", modes: ["on", "on", "off"],
    tr: ["Yüklenen dosyadan gizli bilgileri sil", "Bir siteye verdiğin JPEG, PNG, WebP ve PDF'in kopyasından konum, cihaz, yazar ve tarih silinir. Görüntü ve bilgisayarındaki dosya aynı kalır. Yapıştırılan dosyalar, HEIC, imzalı ve şifreli PDF temizlenmez."],
    en: ["Remove hidden data from uploads", "Location, device, author and date leave the copy of a JPEG, PNG, WebP or PDF that you give to a site. The picture and the file on your computer stay the same. Pasted files, HEIC and signed or encrypted PDFs are not cleaned."],
    states: onOff("kuytu.files.clean"),
    sites: {
      pref: "kuytu.files.keepSites", subdomains: true,
      tr: ["Dosyaya dokunulmayacak siteler", "Fotoğrafı yere ve tarihe göre dizen arşivler için. Virgülle ayır. Ev ağındaki siteler zaten sayılır."],
      en: ["Sites that get the file as it is", "For archives that sort photos by place and date. Separate them with commas. Sites in your home network count anyway."],
    },
  },
  {
    id: "paste-guard", group: "guards", modes: inAll("on"),
    tr: ["Kopyalanan komutları denetle", "Panoya zararlı bir komut koyan sayfayı durdurur ve sana sorar. Metin bu bilgisayarda denetlenir."],
    en: ["Check copied commands", "Stops a page that puts a harmful command on the clipboard and asks you. The text is checked on this computer."],
    states: onOff("kuytu.pasteGuard.enabled"),
  },
  {
    id: "addon-guard", group: "guards", modes: inAll("on"),
    tr: ["Eklenti güncellemelerini izle", "Sahibi değişen ya da güçlü bir yetki isteyen eklentinin güncellemesini bekletir."],
    en: ["Watch add-on updates", "Holds the update of an add-on whose owner changed or that asks for a powerful permission."],
    states: onOff("kuytu.addonGuard.enabled"),
  },
  {
    id: "leak-check", group: "guards", modes: inAll("off"),
    tr: ["Kayıtlı parolalar sızdı mı diye bak", "Haftada bir her parolanın özetinin ilk beş karakteri Have I Been Pwned hizmetine gider. Parolanın kendisi bu bilgisayardan çıkmaz."],
    en: ["Check whether saved passwords leaked", "Once a week the first five characters of the hash of each password go to Have I Been Pwned. The password itself never leaves this computer."],
    states: onOff("kuytu.leakCheck.auto"),
  },
  {
    id: "panic-key", group: "guards", modes: inAll("off"),
    tr: ["Acil kapatma tuşu", "Ctrl+Alt+Shift+Q bütün pencereleri kapatır; geçmişi, çerezleri ve oturumları siler. Sormaz ve silinenler geri gelmez."],
    en: ["Panic key", "Ctrl+Alt+Shift+Q closes all windows and deletes history, cookies and sign-ins. It does not ask, and nothing comes back."],
    states: onOff("kuytu.panic.enabled"),
  },
  {
    id: "lockdown-mode", group: "guards", modes: inAll("off"),
    tr: ["Motor içi Lockdown modu", "JIT, WebAssembly, WebGL ve uzak yazı tiplerini tek anahtarla kapatarak saldırı yüzeyini daraltır. Bazı ağır web uygulamaları yavaşlayabilir veya çalışmayabilir."],
    en: ["Engine Lockdown mode", "Disables JIT, WebAssembly, WebGL and remote fonts in one switch to shrink the attack surface. Heavy web apps can run slower or break."],
    states: onOff("kuytu.lockdown.enabled"),
  },

  {
    id: "https-only", group: "sites", modes: ["off", "all", "off"],
    tr: ["Yalnızca HTTPS", "Şifresiz açılacak sayfadan önce sana sorar. Eski siteler ve modem sayfaları için bir kez onay gerekir."],
    en: ["HTTPS only", "Asks before a page opens without encryption. Old sites and router pages need your consent once."],
    names: { off: ["Kapalı", "Off"], private: ["Gizli pencerelerde", "In private windows"], all: ["Bütün pencerelerde", "In all windows"] },
    states: {
      off: { "dom.security.https_only_mode": false, "dom.security.https_only_mode_pbm": false },
      private: { "dom.security.https_only_mode": false, "dom.security.https_only_mode_pbm": true },
      all: { "dom.security.https_only_mode": true },
    },
  },
  {
    id: "location", group: "sites", modes: ["on", "off", "on"],
    tr: ["Siteler konumunu sorabilsin", "Kapalıyken hiçbir site soramaz; haritalar yerini bulamaz."],
    en: ["Sites may ask for your location", "When off, no site can ask, and maps do not find you."],
    states: onOff("geo.enabled"),
  },
  {
    id: "webrtc", group: "sites", modes: ["off", "on", "off"],
    tr: ["Görüntülü görüşmede yerel adresi gizle", "Siteler ev ağındaki adresini öğrenemez. Aynı ağdaki biriyle görüşme kurulamayabilir."],
    en: ["Hide the local address in video calls", "Sites do not learn your address in the home network. A call with somebody in the same network can fail."],
    states: onOff("media.peerconnection.ice.default_address_only", "media.peerconnection.ice.no_host"),
  },
  {
    id: "search-suggestions", group: "sites", modes: inAll("off"),
    tr: ["Yazarken arama önerileri", "Adres çubuğuna yazdığın her harf, sen Enter'a basmadan arama motoruna gider."],
    en: ["Search suggestions while typing", "Every letter that you type in the address bar goes to the search engine before you press Enter."],
    states: onOff("browser.search.suggest.enabled", "browser.urlbar.suggest.searches"),
  },

  {
    id: "tor-bridges", group: "sites", modes: inAll("on"),
    tr: ["Tor köprülerini kullan", "Bağlantı sayfasında seçtiğin köprüyle Tor'a girilir. Kapalıyken Tor'a doğrudan bağlanılır ve ağın bunu görebilir."],
    en: ["Use Tor bridges", "Tor is reached through the bridge that you chose on the connection page. When off, Tor is reached directly, and your network can see that."],
    states: onOff("kuytu.tor.bridges"),
  },
  {
    id: "site-apps", group: "sites", modes: inAll("on"),
    tr: ["Siteleri uygulama olarak kur", "Adres çubuğunda ve menülerde kurma seçeneğini gösterir. Kapatınca kurulu uygulamalar çalışmayı sürdürür."],
    en: ["Install sites as apps", "Shows the choice in the address bar and the menus. When off, installed apps keep working."],
    states: onOff("kuytu.apps.enabled"),
    held: () => (lazy.KuytuApps.obstacle ? ["Burada kullanılamıyor; nedeni Uygulamalar bölümünde.", "Not available here; the section Apps says why."] : null),
  },
  {
    id: "dark-pages", group: "sites", modes: ["system", "off", "system"],
    tr: ["Koyu sayfalar", "Koyu teması olmayan sayfaları karartır. Site, sayfasının karartıldığını ölçebilir; renkler nadiren tuhaf görünür."],
    en: ["Dark pages", "Darkens pages that have no dark theme. A site can measure that its page was darkened, and now and then a color looks odd."],
    names: { system: ["Sistem temasına göre", "Like the system theme"], always: ["Her zaman", "Always"], off: ["Kapalı", "Off"] },
    states: {
      system: { "kuytu.darkPages": "system" },
      always: { "kuytu.darkPages": "always", "layout.css.prefers-color-scheme.content-override": 0 },
      off: { "kuytu.darkPages": "off" },
    },
  },
  {
    id: "site-looks", group: "sites", modes: ["on", "off", "on"],
    tr: ["Siteye özel görünümü hatırla", "Bir site için seçtiğin yazı tipi, boyut, stil ve video hızı sonraki açılışta da geçerlidir. Kapalıyken yeni seçimler Kuytu kapanınca silinir, eskiler uygulanmaz."],
    en: ["Remember the look of single sites", "The font, size, style and video speed that you chose for a site hold after a restart. When off, new choices end when Kuytu closes, and old ones are not applied."],
    states: onOff("kuytu.look.remember"),
  },
  {
    id: "site-search", group: "sites", modes: inAll("on"),
    tr: ["Site içinde ara", "Adres çubuğuna YouTube gibi bir site adı yazıp Tab'a basınca arama o sitede yapılır."],
    en: ["Search inside a site", "Type the name of a site such as YouTube in the address bar and press Tab to search there."],
    states: onOff("kuytu.siteSearch.enabled"),
  },
  {
    id: "qr-share", group: "sites", modes: inAll("on"),
    tr: ["QR ile paylaş", "Adres çubuğunda ve menülerde bağlantıyı QR kodu olarak gösterme seçeneği çıkar. Kod bu bilgisayarda çizilir."],
    en: ["Share as QR code", "Shows the choice in the address bar and the menus to turn a link into a QR code. The code is drawn on this computer."],
    states: onOff("kuytu.share.enabled"),
  },
  {
    id: "plasma", group: "sites", modes: inAll("off"),
    tr: ["KRunner'da sekmeler, telefona sayfa", "KRunner açık sekmelerini bulur, KDE Connect sayfayı telefona yollar. Başlıklar ve adresler bu iki programa gider; gizli, Tor ve vekil sunucu sekmeleri gitmez."],
    en: ["Tabs in KRunner, pages to the phone", "KRunner finds your open tabs, and KDE Connect sends a page to your phone. Titles and addresses go to these two programs, but never those of private, Tor and proxy tabs."],
    states: onOff("kuytu.plasma.enabled"),
    held: () => (lazy.AppConstants?.platform === "win"
      ? ["Yalnızca Linux (KDE Plasma) üzerinde çalışır.", "Only available on Linux (KDE Plasma)."]
      : new FileUtils.File("/usr/bin/plasma-browser-integration-host").exists() ? null
      : ["Bunun için plasma-browser-integration paketini kur, sonra Kuytu'yu yeniden başlat.", "Install the package plasma-browser-integration, then restart Kuytu."]),
  },

  {
    id: "list-trackers", group: "lists", modes: ["off", "on", "off"],
    tr: ["Daha çok reklam ve izleyici engelle", "AdGuard'ın ek reklam listesi; adreslerdeki izleme kodlarını da siler. Nadiren bir bağlantı bozulur."],
    en: ["Block more ads and trackers", "The additional ad list of AdGuard; it also removes tracking codes from addresses. Now and then a link breaks."],
    lists: ["adguard-generic", "adguard-spyware-url"],
  },
  {
    id: "list-lan", group: "lists", modes: ["off", "on", "off"],
    tr: ["Siteler ev ağına ulaşamasın", "İnternetteki bir sayfa modemine ve ağındaki cihazlara bağlanamaz. Cihazını web sayfasından yöneten hizmetler çalışmayabilir."],
    en: ["Keep sites out of the home network", "A page on the internet cannot reach your router and the devices in your network. Services that manage a device from their web page can fail."],
    lists: ["block-lan"],
  },
  {
    id: "list-social", group: "lists", modes: ["off", "on", "off"],
    tr: ["Sosyal medya düğmelerini gizle", "Beğen ve paylaş düğmeleri kalkar. Facebook ile giriş çalışmayabilir."],
    en: ["Hide social media buttons", "Removes like and share buttons. Signing in with Facebook can fail."],
    lists: ["fanboy-social", "fanboy-thirdparty_social"],
  },
  {
    id: "list-annoyances", group: "lists", modes: ["off", "on", "off"],
    tr: ["Bülten, sohbet ve bildirim kutularını gizle", "Sayfanın üstüne açılan kutular kalkar. Müşteri desteği sohbeti de gizlenebilir."],
    en: ["Hide newsletter, chat and notification boxes", "Removes the boxes that open over a page. The chat of a customer service can disappear too."],
    lists: ["easylist-annoyances", "easylist-chat", "easylist-newsletters", "easylist-notifications", "ublock-annoyances"],
  },

  {
    id: "site-containers", group: "containers", modes: inAll("on"),
    tr: ["Siteleri kendi konteynerinde aç", "Konteyner seçtiğin siteler her yerde o konteynerde açılır. Kapalıyken kuralların durur ama uygulanmaz."],
    en: ["Open sites in their own container", "Sites for which you chose a container always open in it. When off, your rules stay but do nothing."],
    states: onOff("kuytu.containers.siteRules"),
  },
  {
    id: "quiet-temporary", group: "containers", modes: inAll("on"),
    tr: ["Geçici konteynerleri belli etme", "Geçici konteynerdeki sekme sıradan bir sekme gibi durur: renk, ad ve simge görünmez. Diğer konteynerler için sekmeye sağ tıkla. Son sekmesi kapanınca oradaki oturumların silinir."],
    en: ["Do not mark temporary containers", "A tab in a temporary container looks like any other tab, without color, name and icon. For other containers, right-click a tab. When its last tab closes, you are signed out there."],
    states: onOff("kuytu.containers.quietTemporary"),
  },
  {
    id: "container-permissions", group: "containers", modes: inAll("on"),
    tr: ["Site izinlerini konteynere göre ayır", "Kamera ya da konum izni yalnızca verdiğin konteynerde geçerlidir; site ötekinde yeniden sorar."],
    en: ["Separate site permissions per container", "A permission for the camera or the location counts only in the container where you gave it."],
    states: onOff("permissions.isolateBy.userContext"),
  },
  {
    id: "workspace-locks", group: "containers", modes: inAll("on"),
    tr: ["Çalışma alanı kilitleri", "Parola koyduğun alanların sekmelerini gizler. Kapalıyken herkes görebilir."],
    en: ["Workspace locks", "Hides the tabs of workspaces that have a password. When off, everybody can see them."],
    states: onOff("kuytu.workspaces.locks"),
    held: () => (lazy.KuytuWorkspaceGuard.isAnyLocked() ? ["Önce kilitli çalışma alanlarını parolasıyla aç.", "First open the locked workspaces with their password."] : null),
  },

  {
    id: "read-later", group: "reading", modes: inAll("on"),
    tr: ["Sonra oku", "Menüdeki seçenek ya da Ctrl+Shift+L sayfayı bağlantısız okunacak şekilde saklar. Kapatınca kayıtlı yazılar silinmez."],
    en: ["Read later", "The menu item or Ctrl+Shift+L keeps a page so that you can read it offline. Saved articles stay when this is off."],
    states: onOff("kuytu.readLater.enabled"),
  },
  {
    id: "feeds", group: "reading", modes: ["on", "off", "off"],
    tr: ["Akışlar", "Takip ettiğin sitelere düzenli olarak yenilik sorar. Hiçbir akışı takip etmiyorsan kimseye bağlanmaz."],
    en: ["Feeds", "Regularly asks the sites that you follow for news. It contacts nobody while you follow no feed."],
    states: onOff("kuytu.feeds.enabled"),
  },
  {
    id: "memory", group: "reading", modes: inAll("off"),
    tr: ["Okuduklarımı hatırla", "En az 30 saniye okuduğun sayfaların metnini şifreli olarak yalnız bu bilgisayarda saklar. Kapatınca saklananlar silinmez."],
    en: ["Remember what I read", "Keeps the text of pages that you read for at least 30 seconds, encrypted, only on this computer. What it kept stays when this is off."],
    states: onOff("kuytu.memory.enabled"),
    prepare: () => lazy.KuytuMemory.enable(true),
    held: () => (lazy.KuytuMemory.settings.usable ? null : ["Geçici profil hiçbir şey hatırlamaz.", "A temporary profile remembers nothing."]),
  },
  {
    id: "ask-selection", group: "reading", modes: inAll("on"),
    tr: ["Seçili metni yapay zekâya sor", "Metin seçince ve sağ tık menüsünde çıkar. Metin ancak sen tıklayınca, panelde seçtiğin hizmete gider."],
    en: ["Ask the AI about selected text", "Appears when you select text and in the page menu. The text goes to the service that you chose in the panel, and only when you click."],
    states: onOff("browser.ml.chat.shortcuts", "browser.ml.chat.menu"),
  },
  {
    id: "give-page", group: "reading", modes: inAll("on"),
    tr: ["Sayfayı yapay zekâya göster", "Paneldeki \"Bu sayfayı göster\" düğmesi sayfanın metnini sohbetin mesaj alanına yazar. Sen göndermeden hiçbir şey gitmez."],
    en: ["Show the AI a page", "\"Show it this page\" in the panel writes the text of the page into the message field of the chat. Nothing goes out before you send it."],
    states: onOff("kuytu.ai.givePage"),
  },

  {
    id: "restore-session", group: "tabs", modes: inAll("on"),
    tr: ["Son sekmeleri geri aç", "Kuytu açılınca sekmelerin ve çalışma alanların geri gelir. Kapatırsan her açılış boş başlar."],
    en: ["Open the last tabs again", "Your tabs and workspaces come back when Kuytu starts. When off, every start is empty."],
    states: { off: { "browser.startup.page": 1 }, on: { "browser.startup.page": 3 } },
  },
  {
    id: "background-tabs", group: "tabs", modes: inAll("on"),
    tr: ["Bağlantıları arkada aç", "Yeni sekmede açtığın bağlantı arkada yüklenir, bulunduğun sayfada kalırsın."],
    en: ["Open links in the background", "A link that you open in a new tab loads behind the page that you are on."],
    states: onOff("browser.tabs.loadInBackground"),
  },
  {
    id: "next-tab", group: "tabs", modes: inAll("on"),
    tr: ["Yeni sekmeyi yanına aç", "Yeni sekme en sona değil, bulunduğun sekmenin yanına gelir."],
    en: ["Open a new tab beside the current one", "A new tab appears beside the tab that you are on, not at the end."],
    states: onOff("browser.tabs.insertAfterCurrent"),
  },
  {
    id: "recent-tabs", group: "tabs", modes: inAll("on"),
    tr: ["Ctrl+Tab son kullanılana gitsin", "Kapalıyken Ctrl+Tab sekmeleri soldan sağa gezer."],
    en: ["Ctrl+Tab goes to the last used tab", "When off, Ctrl+Tab goes through the tabs from left to right."],
    states: onOff("browser.ctrlTab.sortByRecentlyUsed"),
  },
  {
    id: "close-warning", group: "tabs", modes: inAll("on"),
    tr: ["Çok sekme kapanmadan önce sor", "Birden çok sekme aynı anda kapanacaksa Kuytu önce sorar."],
    en: ["Ask before many tabs close", "Kuytu asks before it closes several tabs at once."],
    states: onOff("browser.tabs.warnOnClose", "browser.tabs.warnOnCloseOtherTabs"),
  },
  {
    id: "low-memory", group: "tabs", modes: inAll("on"),
    tr: ["Bellek azalınca sekme uyut", "Bilgisayarda boş bellek onda birin altına inince, on dakikadır bakmadığın en ağır sekme bellekten çıkar. Ses çalan ve yazı yazdığın sekmeye dokunulmaz; tıklayınca sayfa yeniden yüklenir."],
    en: ["Put tabs to sleep when memory runs low", "When less than a tenth of the memory is free, the heaviest tab that you have not used for ten minutes leaves the memory. Tabs with sound or with text that you typed stay; a click loads the page again."],
    states: onOff("browser.tabs.unloadOnLowMemory"),
  },
  {
    id: "tab-times", group: "tabs", modes: ["on", "off", "on"],
    tr: ["Sekme zaman makinesi", "Açık sekmelerin adını ve adresini saatte bir bu bilgisayara yazar ve iki hafta saklar. Ana menü > Eski sekmeler, dün 15.00'teki sekmelerini yeniden açar. Gizli, Tor, vekil sunucu, geçici konteyner ve parolalı çalışma alanı sekmeleri yazılmaz."],
    en: ["Time machine for tabs", "Writes the name and the address of the open tabs to this computer once an hour and keeps them for two weeks. Main menu > Earlier tabs opens the tabs of yesterday at 3 p.m. again. Tabs that are private, use Tor or a proxy, or belong to a temporary container or a workspace with a password are left out."],
    states: onOff("kuytu.tabTimes.enabled"),
  },
  {
    id: "tab-tree", group: "tabs", modes: inAll("on"),
    tr: ["Ağaç sekmeler", "Dikey sekmelerde, bir sayfadan açtığın sekme onun altında içeriden durur. Ok, alttakileri katlar; sağ tık hepsini birlikte kapatır."],
    en: ["Tree of tabs", "With vertical tabs, a tab that you open from a page stands below it, one step in. The arrow folds the ones below; a right-click closes them together."],
    states: onOff("kuytu.tabs.tree"),
  },
  {
    id: "media-bar", group: "tabs", modes: inAll("on"),
    tr: ["Çalan sekmeler düğmesi", "Bir sekme ses çalınca araç çubuğunda belirir. Çalan sekmeleri bir arada gösterir; her sekmenin sesini ve ses çıkışını ayrı ayarlar, duraklatır, susturur."],
    en: ["Button for playing tabs", "Appears in the toolbar when a tab plays sound. It shows all playing tabs together, sets volume and audio output for each one, pauses and mutes them."],
    states: onOff("kuytu.media.enabled"),
  },
  {
    id: "watch", group: "tabs", modes: inAll("on"),
    tr: ["Sayfa bölümü izleme", "Sağ tık > Bu bölümü izle: seçtiğin yazı değişince masaüstünde haber verir. Sayfa ara sıra görünmeden yüklenir. Gizli, Tor, vekil sunucu ve geçici konteyner sekmelerinde kapalıdır. Liste: ana menü > İzlenen sayfalar."],
    en: ["Watch a part of a page", "Right-click > Watch this part: a desktop message tells you when that text changes. The page is loaded out of sight now and then. Not in tabs that are private, use Tor or a proxy, or belong to a temporary container. List: main menu > Watched pages."],
    states: onOff("kuytu.watch.enabled"),
  },
  {
    id: "peek", group: "tabs", modes: inAll("on"),
    tr: ["Hızlı bakış", "Shift ile tıkladığın bağlantı, sayfanın üstünde küçük bir çerçevede açılır. Esc kapatır, Alt+Enter sekme yapar. Kapalıyken Shift+tık yeni pencere açar."],
    en: ["Quick look", "A link that you click with Shift opens in a small frame over the page. Esc closes it, Alt+Enter keeps it as a tab. When off, Shift+click opens a new window."],
    states: onOff("kuytu.peek.enabled"),
  },
  {
    id: "heavy-tabs", group: "tabs", modes: inAll("on"),
    tr: ["İşlemciyi yoran sekmeyi bildir", "Arka plandaki bir sayfa bir dakika boyunca işlemciyi yorarsa Kuytu adını söyler ve uyutmayı önerir. Her site için bir kez."],
    en: ["Report tabs that keep the processor busy", "When a page in the background keeps the processor busy for a minute, Kuytu names it and offers to put it to sleep. Once for each site."],
    states: onOff("kuytu.tabs.warnHeavy"),
  },
  {
    id: "dim-sleeping-tabs", group: "tabs", modes: inAll("on"),
    tr: ["Uyuyan sekmeleri görsel olarak belirt", "Uyuyan (RAM'den boşaltılmış) sekmelerin simgesini bulanıklaştırıp soluklaştırır, başlığını eğik gösterir."],
    en: ["Dim and blur sleeping tabs", "Blurs and dims the icon of unloaded sleeping tabs and italicizes their title so you can spot them at a glance."],
    states: onOff("kuytu.tabs.dimSleeping"),
  },
  {
    id: "tab-notes", group: "tabs", modes: inAll("on"),
    tr: ["Sekme notları", "Sekmeye sağ tıklayıp sayfasına not eklersin. Notlar bu profilde kalır."],
    en: ["Tab notes", "Right-click a tab to add a note to its page. Notes stay in this profile."],
    states: onOff("browser.tabs.notes.enabled"),
  },
  {
    id: "keys", group: "tabs", modes: inAll("off"),
    tr: ["Klavyeyle gezin", "f bağlantıların üstünde harf gösterir, j ve k kaydırır. Aynı tuşları kullanan sitelerde karışabilir; o siteleri Klavye bölümünde yaz."],
    en: ["Browse with the keyboard", "f shows letters on links, j and k scroll. It can collide with sites that use the same keys; list them in the section Keyboard."],
    states: onOff("kuytu.keys.enabled"),
  },
  {
    id: "own-menus", group: "tabs", modes: inAll("on"),
    tr: ["Kuytu sağ tık menüleri", "Kısa menüler; gerisi “Diğer” altında durur. Kapalıyken Firefox'un tam menüleri açılır."],
    en: ["Kuytu context menus", "Short menus; the rest is under “More”. When off, the full menus of Firefox open."],
    states: onOff("kuytu.menus.enabled"),
  },
  {
    id: "glass-bar", group: "tabs", modes: ["on", "off", "on"],
    tr: ["Cam üst çubuk", "Sekme ve araç çubuğunun arkasından masaüstü görünür. Sayfalar ve gizli pencereler saydam olmaz."],
    en: ["Glass top bar", "The desktop shows through the tab bar and the toolbar. Pages and private windows stay opaque."],
    states: onOff("kuytu.ui.translucent"),
    held: () => (lazy.AppConstants?.platform === "win"
      ? ["Cam üst çubuk yalnızca Linux (Wayland) üzerinde desteklenir.", "The glass top bar is supported only on Linux (Wayland)."] : null),
  },
  {
    id: "auto-hide-bars", group: "tabs", modes: inAll("off"),
    tr: ["Otomatik gizlenen cam çubuk", "Üst ve yan çubuk gizlenir, fare kenara gelince açılır (Ctrl+Alt+C)."],
    en: ["Auto-hiding compact bars", "Hides the top and side bars until the pointer reaches the edge (Ctrl+Alt+C)."],
    states: onOff("kuytu.ui.autoHideBars"),
  },
  {
    id: "command-palette", group: "tabs", modes: inAll("on"),
    tr: ["Komut paleti ve komut zincirleri", "F2 veya Ctrl+K ile bütün Kuytu eylemlerine ve komut zincirlerine tek kutudan ulaşılır."],
    en: ["Command palette and command chains", "Press F2 or Ctrl+K to run any Kuytu action or command chain from one box."],
    states: onOff("kuytu.palette.enabled"),
  },
  {
    id: "tab-archive", group: "tabs", modes: inAll("off"),
    tr: ["Otomatik sekme arşivleme", "Uzun süre bakılmayan sekmeleri kapatıp arşive taşır; komut paletinden tek tıkla geri açılır."],
    en: ["Automatic tab archiving", "Moves long-idle tabs into an archive; restore them anytime from the command palette."],
    states: onOff("kuytu.tabArchive.enabled"),
  },
  {
    id: "theme-studio", group: "tabs", modes: inAll("on"),
    tr: ["Görsel mod ve tema stüdyosu", "Sekme şekli, köşe yarıçapı ve yoğunluk ayarlarını userChrome.css yazmadan canlı uygular."],
    en: ["Visual mod and theme studio", "Applies tab shape, corner radius and toolbar density live without editing userChrome.css."],
    states: onOff("kuytu.themeStudio.enabled"),
  },
  {
    id: "app-update-check", group: "sites", modes: inAll("on"),
    tr: ["Kuytu güncelleme bildirimi", "Yeni bir Kuytu sürümü yayınlandığında GitHub üzerinden günde iki kez sessizce denetleyip üst çubukta bildirir."],
    en: ["Kuytu update notifications", "Checks GitHub twice a day without cookies and shows a notification bar when a new Kuytu release is published."],
    states: onOff("kuytu.updateCheck.enabled"),
  },
  {
    id: "break-mode", group: "tabs", modes: inAll("on"),
    tr: ["Mola modu (Break Mode)", "Ctrl+Shift+B ile sekmeleri silmeden tüm sesi susturur ve ekranı sakin bir perdeyle gizler."],
    en: ["Break mode", "Press Ctrl+Shift+B to mute audio and veil the screen without closing tabs or clearing data."],
    states: onOff("kuytu.breakMode.enabled"),
  },
  {
    id: "web-panels", group: "tabs", modes: inAll("on"),
    tr: ["Yan sabit web panelleri", "Seçtiğin web uygulamalarını ana sekmenden ayrılmadan sağ yan çekmecede tek tıkla açar."],
    en: ["Pinned side web panels", "Opens pinned web apps in a right-hand drawer without leaving the current tab."],
    states: onOff("kuytu.webPanels.enabled"),
  },
  {
    id: "smart-copy", group: "tabs", modes: inAll("on"),
    tr: ["Tek kısayolla akıllı link kopyalama", "Ctrl+Shift+C temiz URL'yi, Ctrl+Alt+Shift+C ise [Başlık](URL) Markdown bağlantısını kopyalar."],
    en: ["Smart link copy shortcut", "Press Ctrl+Shift+C to copy the cleaned URL, or Ctrl+Alt+Shift+C for a Markdown [Title](URL) link."],
    states: onOff("kuytu.smartCopy.enabled"),
  },

  {
    id: "security-panel", group: "tools", modes: inAll("on"),
    tr: ["Güvenlik paneli", "Araç çubuğundaki düğme, menü öğeleri, müşteri işleri ve denetimler. Kapatınca görünmezler; işler ve sonuçlar silinmez."],
    en: ["Security panel", "The toolbar button, the menu items, the client jobs and the checks. When off they disappear; jobs and results stay."],
    states: onOff("kuytu.security.enabled"),
  },
  {
    id: "security-tools", group: "tools", modes: ["off", "off", "on"], needs: "security-panel",
    tr: ["Trafik, Repeater ve tarama", "Güvenlik paneline test sekmelerini ekler. Hedef kuralın açıkken bu profilde yalnızca izinli hedefler açılır, diğer siteler engellenir."],
    en: ["Traffic, Repeater and scans", "Adds the test tabs to the security panel. While your target rule is on, only allowed targets open in this profile and all other sites are blocked."],
    states: onOff("kuytu.tools.enabled"),
  },
  {
    id: "capture", group: "tools", modes: inAll("on"), needs: "security-tools",
    tr: ["Trafiği yakala", "Panelde yakalamayı başlatınca trafik kayda geçer. HTTPS sayfaları yalnızca ayrı Pentest penceresinde uyarı vermeden yakalanır."],
    en: ["Capture traffic", "Traffic is recorded once you start the capture in the panel. HTTPS pages are captured without a warning only in the separate pentest window."],
    states: onOff("kuytu.tools.capture"),
  },
  {
    id: "capture-local", group: "tools", modes: ["off", "off", "on"], needs: "security-tools",
    tr: ["Bu bilgisayardaki sayfaları da yakala", "127.0.0.1 ve localhost adresleri de kayda geçer."],
    en: ["Capture pages on this computer too", "Includes the addresses 127.0.0.1 and localhost."],
    states: onOff("network.proxy.allow_hijacking_localhost"),
  },
];

const PANEL = "kuytu@kuytu.local";
// The add-on reads its copy of these preferences from the first key and asks for a change with the second.
const PANEL_KEY = "kuytu_features";
const REQUEST_KEY = "kuytu_features_wanted";
const SECURITY_PREF = "kuytu.security.enabled";
const PANEL_PREFS = {
  tools: "kuytu.tools.enabled", capture: "kuytu.tools.capture", siteRules: "kuytu.containers.siteRules",
  locks: "kuytu.workspaces.locks", bridges: "kuytu.tor.bridges",
};
// The features that this profile has met. A new one starts with its state in the mode of the profile.
const KNOWN_PREF = "kuytu.features.known";
const BEFORE_PREF = "kuytu.features.before";
// Up to Kuytu 0.6 the profile held these values already (scripts/kuytu_profile_move.py).
const OF_060 = ["cookie-banners", "third-party-cookies", "tracking-protection", "fingerprinting", "resist-fingerprinting", "english",
  "do-not-track", "window-title", "https-only", "location", "webrtc", "search-suggestions", "container-permissions", "list-trackers",
  "list-lan", "list-social", "list-annoyances", "restore-session", "background-tabs", "next-tab", "recent-tabs", "close-warning",
  "tab-notes", "paste-guard", "addon-guard", "security-tools", "capture", "capture-local"];
// Set by builds between 0.6.0 and this list, which added the phishing list themselves.
const PHISHING_PREF = "kuytu.phishingList.added";

const { prefs } = Services;

function readPref(name) {
  switch (prefs.getPrefType(name)) {
    case prefs.PREF_BOOL: return prefs.getBoolPref(name);
    case prefs.PREF_INT: return prefs.getIntPref(name);
    case prefs.PREF_STRING: return prefs.getStringPref(name);
    default: return undefined;
  }
}

function writePref(name, value) {
  if (value === undefined) prefs.clearUserPref(name);
  else if (typeof value === "boolean") prefs.setBoolPref(name, value);
  else if (typeof value === "number") prefs.setIntPref(name, value);
  else prefs.setStringPref(name, value);
}

const fits = values => Object.entries(values).every(([name, value]) => readPref(name) === value);
const namesOf = feature => [...new Set(Object.values(feature.states ?? {}).flatMap(Object.keys))];

/** Put a feature into a state. A value that the user chose elsewhere, such as the list of languages,
 * is kept and comes back with a state that does not name its preference. */
function writeState(feature, state) {
  if (fits(feature.states[state])) return;
  const all = Object.values(feature.states);
  const before = JSON.parse(prefs.getStringPref(BEFORE_PREF, "{}"));
  // Read first: the engine changes the languages itself together with privacy.spoof_english.
  const now = Object.fromEntries(namesOf(feature).map(name => [name, readPref(name)]));
  for (const [name, value] of Object.entries(now)) {
    if (name in feature.states[state]) {
      const known = all.every(values => name in values) || all.some(values => values[name] === value);
      if (!known && prefs.prefHasUserValue(name)) before[name] = value;
      writePref(name, feature.states[state][name]);
    } else {
      writePref(name, before[name]);
      delete before[name];
    }
  }
  writePref(BEFORE_PREF, Object.keys(before).length ? JSON.stringify(before) : undefined);
}

/** A preference that no other file sets gets the value of the normal mode as its default. */
function setDefaults() {
  const defaults = prefs.getDefaultBranch("");
  for (const { states, modes } of FEATURES) {
    for (const [name, value] of Object.entries(states?.[modes[0]] ?? {})) {
      if (defaults.getPrefType(name) !== prefs.PREF_INVALID) continue;
      if (typeof value === "boolean") defaults.setBoolPref(name, value);
      else if (typeof value === "number") defaults.setIntPref(name, value);
      else defaults.setStringPref(name, value);
    }
  }
}

const whenRunning = id => new Promise(resolve => {
  const manager = ExtensionParent.apiManager;
  const ready = (_event, extension) => {
    if (extension.id !== id) return;
    manager.off("ready", ready);
    resolve();
  };
  if (WebExtensionPolicy.getByID(id)?.extension) resolve();
  else manager.on("ready", ready);
});

/** The add-on cannot read preferences, so it gets a copy. */
async function linkPanel(oldProfile) {
  await whenRunning(PANEL);
  if (oldProfile) {
    const { kuytu_routing_state_v1: { mode, pentestProxy } } = await RoutingSettings.get({ kuytu_routing_state_v1: {} });
    if (mode === "pentest") prefs.setBoolPref(PANEL_PREFS.tools, true);
    if (pentestProxy?.enabled === false) prefs.setBoolPref(PANEL_PREFS.capture, false);
  }
  const push = () => {
    const copy = Object.fromEntries(Object.entries(PANEL_PREFS).map(([key, name]) => [key, prefs.getBoolPref(name)]));
    // Without the panel nobody could see or stop what the tools do.
    copy.tools &&= prefs.getBoolPref(SECURITY_PREF);
    // Switching the tools on is the consent to the capture; Firefox would ask once more at its first start.
    if (copy.tools && copy.capture) {
      const { extension } = WebExtensionPolicy.getByID(PANEL);
      ExtensionPermissions.add(PANEL, { permissions: [], origins: [], data_collection: ["websiteActivity", "websiteContent"] }, extension).catch(console.error);
    }
    return RoutingSettings.set({ [PANEL_KEY]: copy }).catch(console.error);
  };
  await push();
  // The menu items of the add-on follow this one.
  await RoutingSettings.set({ kuytu_security_enabled: prefs.getBoolPref(SECURITY_PREF) });
  for (const name of [...Object.values(PANEL_PREFS), SECURITY_PREF]) prefs.addObserver(name, push);
  RoutingSettings.watch(async changes => {
    if (!(REQUEST_KEY in changes)) return;
    const { [REQUEST_KEY]: wanted } = await RoutingSettings.get({ [REQUEST_KEY]: null });
    if (!wanted) return;
    if (wanted.tools === true) prefs.setBoolPref(SECURITY_PREF, true);
    for (const [key, name] of Object.entries(PANEL_PREFS)) if (typeof wanted[key] === "boolean") prefs.setBoolPref(name, wanted[key]);
    await RoutingSettings.set({ [REQUEST_KEY]: null });
  });
}

export const KuytuFeatures = {
  /** Runs once, before the first page loads. Features that this profile has not met get their state
   *  in its mode: all of them in a new profile, and later the ones that an update brings. */
  start() {
    if (this.started) return;
    this.started = true;
    setDefaults();
    if (!SECURITY_INSTALLED) {
      // A lock is not saved: what the user chose is back when the tools are installed.
      prefs.getDefaultBranch("").setBoolPref(SECURITY_PREF, false);
      prefs.lockPref(SECURITY_PREF);
    }
    const mode = Services.env.get("KUYTU_MODE");
    const isFirst = !prefs.prefHasUserValue(KNOWN_PREF);
    // The first window of every profile sets this one.
    const oldProfile = isFirst && prefs.prefHasUserValue("kuytu.ui.layoutVersion");
    const known = isFirst ? (oldProfile ? [...OF_060] : []) : JSON.parse(prefs.getStringPref(KNOWN_PREF));
    if (prefs.prefHasUserValue(PHISHING_PREF)) known.push("list-phishing");
    const preset = this.preset(MODES.includes(mode) ? mode : "normal");
    // What the user chose in about:config or in the settings of Firefox stays.
    const fresh = FEATURES.filter(feature => !known.includes(feature.id) && !namesOf(feature).some(name => prefs.prefHasUserValue(name)));
    if (oldProfile && mode === "pentest") prefs.setBoolPref(PANEL_PREFS.tools, true);
    this.set(Object.fromEntries(fresh.map(({ id }) => [id, preset[id]]))).catch(console.error);
    prefs.setStringPref(KNOWN_PREF, JSON.stringify(FEATURES.map(({ id }) => id)));
    KuytuFilterLists.start();
    KuytuCookieBanners.start(FEATURES.find(({ id }) => id === "cookie-notices").lists);
    linkPanel(oldProfile).catch(console.error);
  },

  /** The state of every feature in a mode: { id: state }. */
  preset: mode => Object.fromEntries(FEATURES.map(({ id, modes }) => [id, modes[MODES.indexOf(mode)]])),

  /** The state of every feature now. null: its parts were changed one by one, or uBlock Origin is missing. */
  async states() {
    const lists = await KuytuFilterLists.selected();
    return Object.fromEntries(FEATURES.map(feature => {
      if (!feature.lists) return [feature.id, Object.keys(feature.states).find(state => fits(feature.states[state])) ?? null];
      const on = feature.lists.filter(list => lists?.has(list)).length;
      return [feature.id, !lists ? null : on === feature.lists.length ? "on" : on ? null : "off"];
    }));
  },

  /** Why the user cannot change a feature now, as [tr, en], or null. */
  obstacle(feature) {
    if (feature.group === "tools" && !SECURITY_INSTALLED) return ["Güvenlik araçları kurulu değil.", "The security tools are not installed."];
    if (feature.lists && !KuytuFilterLists.running) return ["uBlock Origin kapalı ya da henüz inmedi.", "uBlock Origin is off or not downloaded yet."];
    if (namesOf(feature).some(name => prefs.prefIsLocked(name))) return ["Bir kural bunu kilitliyor.", "A policy locks this."];
    return feature.held?.() ?? null;
  },

  /** What the preset of `mode` would change: [{ feature, from, to }]. */
  changes(states, mode) {
    const preset = this.preset(mode);
    return FEATURES.filter(feature => !this.obstacle(feature) && states[feature.id] !== preset[feature.id])
      .map(feature => ({ feature, from: states[feature.id], to: preset[feature.id] }));
  },

  /** The mode whose preset fits now, or null. */
  current(states) {
    return MODES.find(mode => !this.changes(states, mode).length) ?? null;
  },

  /** Change features: { id: state }. Preferences hold at once; the lists when this resolves. */
  async set(states) {
    const lists = {};
    for (const feature of FEATURES) {
      const state = states[feature.id];
      if (!state) continue;
      if (feature.lists) for (const list of feature.lists) lists[list] = state === "on";
      else {
        // Without a pause: at the start this runs before the first page loads.
        if (state === "on" && feature.prepare) await feature.prepare();
        writeState(feature, state);
      }
    }
    if (Object.keys(lists).length) await KuytuFilterLists.select(lists);
  },

  /** Run `listener` after each change until the returned function is called. */
  watch(listener) {
    const names = FEATURES.flatMap(namesOf);
    names.forEach(name => prefs.addObserver(name, listener));
    const stop = KuytuFilterLists.watch(listener);
    return () => {
      names.forEach(name => prefs.removeObserver(name, listener));
      stop();
    };
  },
};
