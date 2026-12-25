/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* The one list of the features of Kuytu. A mode (normal, strict, pentest) is nothing but a preset
 * of these switches: it sets them once, and from then on the user decides. The product defaults
 * are in gecko/branding/pref/kuytu.js; they are the values of the normal mode. */

import { ExtensionParent } from "resource://gre/modules/ExtensionParent.sys.mjs";
import { KuytuFilterLists } from "chrome://browser/content/kuytu-filter-lists.sys.mjs";
import { addonStorage } from "chrome://browser/content/kuytu-settings.sys.mjs";

export const MODES = ["normal", "strict", "pentest"];

/** The headings of the settings page: id, Turkish, English. */
export const GROUPS = [
  ["cookies", "Çerezler", "Cookies"],
  ["tracking", "İzlenme", "Tracking"],
  ["sites", "Siteler ve bağlantı", "Sites and connection"],
  ["lists", "Engelleme listeleri (uBlock Origin)", "Block lists (uBlock Origin)"],
  ["tabs", "Sekmeler ve pencere", "Tabs and window"],
  ["guards", "Kuytu korumaları", "Guards of Kuytu"],
  ["tools", "Güvenlik araçları", "Security tools"],
];

const onOff = (...prefs) => ({
  off: Object.fromEntries(prefs.map(pref => [pref, false])),
  on: Object.fromEntries(prefs.map(pref => [pref, true])),
});
const inAll = state => [state, state, state];

/* One entry for each feature:
 *   id, group  its name in the code and its heading
 *   tr, en     [name, one sentence: what it does and what it can break]
 *   modes      its state in the normal, the strict and the pentest mode
 *   states     { state: { preference: value } }. "off" and "on" make a switch. A preference that only
 *              another state names goes back to its value from before.
 *   names      { state: [tr, en] } for other states than "off" and "on"; makes a list to choose from
 *   lists      instead of `states`: filter lists of uBlock Origin that are on or off together
 *   needs      id of a switch without which this one does nothing
 *   restart    true when a change works only after a restart
 *   sites      { pref, tr, en }: a preference with sites that the user types in as exceptions */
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
    tr: ["Kalan çerez pencerelerini gizle", "Reddedilemeyen pencereleri uBlock Origin'in çerez listeleri gizler; onay verilmiş olmaz. Bir sitede kaydırma ya da video takılırsa kapat."],
    en: ["Hide the other cookie banners", "The cookie lists of uBlock Origin hide what cannot be rejected; nothing is accepted. Turn it off if scrolling or a video stops working on a site."],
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
    id: "window-title", group: "tracking", modes: ["off", "on", "off"],
    tr: ["Pencere başlığında sayfa adını gizle", "Başka programlar pencere başlıklarını okuyabilir. Açıkken başlıkta yalnızca “Kuytu” yazar. Gizli pencerelerde hep böyledir."],
    en: ["Hide page names in window titles", "Other programs can read window titles. The title then shows only “Kuytu”. Private windows always do this."],
    states: { off: { "privacy.exposeContentTitleInWindow": true }, on: { "privacy.exposeContentTitleInWindow": false } },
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
    id: "container-permissions", group: "sites", modes: inAll("on"),
    tr: ["Site izinlerini konteynere göre ayır", "Kamera ya da konum izni yalnızca verdiğin konteynerde geçerlidir; site ötekinde yeniden sorar."],
    en: ["Separate site permissions per container", "A permission for the camera or the location counts only in the container where you gave it."],
    states: onOff("permissions.isolateBy.userContext"),
  },

  {
    id: "list-trackers", group: "lists", modes: ["off", "on", "off"],
    tr: ["Daha çok reklam ve izleyici engelle", "AdGuard'ın ek reklam listesi; adreslerdeki izleme kodlarını da siler. Nadiren bir bağlantı bozulur."],
    en: ["Block more ads and trackers", "The additional ad list of AdGuard; it also removes tracking codes from addresses. Now and then a link breaks."],
    lists: ["adguard-generic", "adguard-spyware-url"],
  },
  {
    id: "list-phishing", group: "lists", modes: ["off", "on", "off"],
    tr: ["Oltalama sitelerini engelle", "Parola çalan sahte sitelerin listesi. Her sahte siteyi bilmez."],
    en: ["Block phishing sites", "A list of fake sites that steal passwords. It does not know every one."],
    lists: ["curben-phishing"],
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
    id: "tab-notes", group: "tabs", modes: inAll("on"),
    tr: ["Sekme notları", "Sekmeye sağ tıklayıp sayfasına not eklersin. Notlar bu profilde kalır."],
    en: ["Tab notes", "Right-click a tab to add a note to its page. Notes stay in this profile."],
    states: onOff("browser.tabs.notes.enabled"),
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
    id: "security-tools", group: "tools", modes: ["off", "off", "on"],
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
const PANEL_KEY = "kuytu_features";
const TOOLS_PREF = "kuytu.tools.enabled";
const CAPTURE_PREF = "kuytu.tools.capture";
// Set when the profile has its preset, so that no later start or update applies one again.
const DONE_PREF = "kuytu.features.version";
const BEFORE_PREF = "kuytu.features.before";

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
  const all = Object.values(feature.states);
  const before = JSON.parse(prefs.getStringPref(BEFORE_PREF, "{}"));
  for (const name of namesOf(feature)) {
    if (name in feature.states[state]) {
      const known = all.every(values => name in values) || all.some(values => values[name] === readPref(name));
      if (!known && prefs.prefHasUserValue(name)) before[name] = readPref(name);
      writePref(name, feature.states[state][name]);
    } else {
      writePref(name, before[name]);
      delete before[name];
    }
  }
  writePref(BEFORE_PREF, Object.keys(before).length ? JSON.stringify(before) : undefined);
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

/** The panel cannot read preferences, so it gets a copy. Its own switch changes that copy. */
async function linkPanel(oldProfile) {
  await whenRunning(PANEL);
  const storage = addonStorage(PANEL);
  if (oldProfile) {
    const { kuytu_routing_state_v1: { mode, pentestProxy } } = await storage.get({ kuytu_routing_state_v1: {} });
    if (mode === "pentest" || Services.env.get("KUYTU_MODE") === "pentest") prefs.setBoolPref(TOOLS_PREF, true);
    if (pentestProxy?.enabled === false) prefs.setBoolPref(CAPTURE_PREF, false);
    prefs.setIntPref(DONE_PREF, 1);
  }
  const own = () => ({ tools: prefs.getBoolPref(TOOLS_PREF), capture: prefs.getBoolPref(CAPTURE_PREF) });
  const push = () => storage.set({ [PANEL_KEY]: own() }).catch(console.error);
  await push();
  prefs.addObserver(TOOLS_PREF, push);
  prefs.addObserver(CAPTURE_PREF, push);
  storage.watch(async changes => {
    if (!(PANEL_KEY in changes)) return;
    const { tools } = (await storage.get({ [PANEL_KEY]: own() }))[PANEL_KEY];
    if (typeof tools === "boolean") prefs.setBoolPref(TOOLS_PREF, tools);
  });
}

export const KuytuFeatures = {
  /** Before the first page loads: a new profile gets the preset of its mode, once. */
  start() {
    if (this.started) return;
    this.started = true;
    const mode = Services.env.get("KUYTU_MODE");
    const waiting = !prefs.getIntPref(DONE_PREF, 0);
    // The first window of every profile sets this one.
    const oldProfile = waiting && prefs.prefHasUserValue("kuytu.ui.layoutVersion");
    if (oldProfile) {
      // The values of before stay (scripts/kuytu_profile_move.py). This one is new.
      if (mode !== "pentest") this.set({ "cookie-notices": "on" }).catch(console.error);
    } else if (waiting) {
      this.set(this.preset(MODES.includes(mode) ? mode : "normal")).catch(console.error);
      prefs.setIntPref(DONE_PREF, 1);
    }
    KuytuFilterLists.start();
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

  /** Whether the user can change the feature: a policy can lock it, and the lists need uBlock Origin. */
  canChange: feature => (feature.lists ? KuytuFilterLists.running : !namesOf(feature).some(name => prefs.prefIsLocked(name))),

  /** What the preset of `mode` would change: [{ feature, from, to }]. */
  changes(states, mode) {
    const preset = this.preset(mode);
    return FEATURES.filter(feature => this.canChange(feature) && states[feature.id] !== preset[feature.id])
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
      else writeState(feature, state);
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
