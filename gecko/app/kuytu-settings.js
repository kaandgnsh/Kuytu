/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* about:kuytu. kuytu-protections.js, kuytu-permissions.js and kuytu-app-list.js fill their own sections. */

const { CustomizableUI } = ChromeUtils.importESModule(
  "moz-src:///browser/components/customizableui/CustomizableUI.sys.mjs"
);
const { NewTabSettings, PanelSettings, PrismSettings } = ChromeUtils.importESModule(
  "chrome://browser/content/kuytu-settings.sys.mjs"
);

const { KuytuLook } = ChromeUtils.importESModule("chrome://browser/content/kuytu-look.sys.mjs");
const { KuytuPrism } = ChromeUtils.importESModule("chrome://browser/content/kuytu-prism.sys.mjs");

const turkish = Services.locale.appLocaleAsBCP47.startsWith("tr");
const text = (tr, en) => (turkish ? tr : en);
const byId = id => document.getElementById(id);
const browserWindow = () => window.browsingContext.topChromeWindow;

if (!turkish) {
  document.documentElement.lang = "en";
  document.title = "Settings";
  document.querySelectorAll("[data-en]").forEach(node => { node.textContent = node.dataset.en; });
  document.querySelectorAll("[data-en-label]").forEach(node => { node.placeholder = node.ariaLabel = node.dataset.enLabel; });
}

/** Show the value of a switch now and after each change that `watch` reports. */
function bindBox(box, read, write, watch) {
  const show = () => { box.checked = read(); };
  box.addEventListener("change", () => write(box.checked));
  const stop = watch(show);
  window.addEventListener("unload", stop, { once: true });
  show();
}

const watchPref = pref => show => {
  Services.prefs.addObserver(pref, show);
  return () => Services.prefs.removeObserver(pref, show);
};

function bindAppearance() {
  bindBox(byId("vertical-tabs"),
    () => Services.prefs.getBoolPref("sidebar.verticalTabs", false),
    () => browserWindow().document.getElementById("kuytu-vertical-tabs").doCommand(),
    watchPref("sidebar.verticalTabs"));
  bindBox(byId("sidebar-right"),
    () => !Services.prefs.getBoolPref("sidebar.position_start", true),
    on => Services.prefs.setBoolPref("sidebar.position_start", !on),
    watchPref("sidebar.position_start"));
  bindBox(byId("compact"),
    () => Services.prefs.getIntPref("browser.uidensity", 0) === 1,
    on => Services.prefs.setIntPref("browser.uidensity", on ? 1 : 0),
    watchPref("browser.uidensity"));
  bindBox(byId("fullscreen-button"),
    () => CustomizableUI.getPlacementOfWidget("fullscreen-button")?.area === CustomizableUI.AREA_NAVBAR,
    on => (on
      ? CustomizableUI.addWidgetToArea("fullscreen-button", CustomizableUI.AREA_NAVBAR)
      : CustomizableUI.removeWidgetFromArea("fullscreen-button")),
    show => {
      const listener = { onWidgetAdded: show, onWidgetRemoved: show, onWidgetMoved: show };
      CustomizableUI.addListener(listener);
      return () => CustomizableUI.removeListener(listener);
    });
}

function bindLook() {
  const dark = byId("dark-pages");
  dark.addEventListener("change", () => { KuytuLook.mode = dark.value; });
  const showMode = () => { dark.value = KuytuLook.mode; };
  window.addEventListener("unload", watchPref("kuytu.darkPages")(showMode), { once: true });
  showMode();
  const showSites = () => {
    const { count } = KuytuLook;
    byId("clear-looks").disabled = !count;
    byId("site-looks").textContent = count
      ? text(`${count} sitede kendi seçimlerin var. Sayfaya sağ tıklayıp “Bu sitenin görünümü” ile değiştir.`,
        `You changed ${count} ${count === 1 ? "site" : "sites"}. Right-click a page and choose “Look of this site” to change it.`)
      : text("Koyu sayfa, yazı tipi, yazı boyutu, stil kuralları ve video hızı. Sayfaya sağ tıklayıp “Bu sitenin görünümü”nü seç.",
        "Dark page, font, text size, style rules and video speed. Right-click a page and choose “Look of this site”.");
  };
  byId("clear-looks").addEventListener("click", () => {
    KuytuLook.clear();
    showSites();
  });
  document.addEventListener("visibilitychange", showSites);
  showSites();
}

// The same defaults as gecko/newtab/artwork.js and newtab.js.
const HOME_DEFAULTS = {
  kuytu_artwork_enabled: true,
  kuytu_artwork_category: "paintings",
  kuytu_artwork_refresh: "tab",
  kuytu_artwork_custom_image: "",
  kuytu_newtab_parts: {},
};
const HOME_PARTS = { search: true, shortcuts: true, bookmarks: false, dim: false, position: "top" };
// A changed kind or interval must bring a new picture, as on the new tab page itself.
const HOME_ALSO = {
  kuytu_artwork_category: { kuytu_artwork_cache: [], kuytu_artwork_cache_at: 0 },
  kuytu_artwork_refresh: { kuytu_artwork_cache_at: 0 },
};

async function bindHome() {
  const controls = [...byId("home-settings").querySelectorAll("[data-key], [data-part]")];
  const property = control => (control.type === "checkbox" ? "checked" : "value");
  const show = async () => {
    const stored = await NewTabSettings.get(HOME_DEFAULTS);
    const parts = { ...HOME_PARTS, ...stored.kuytu_newtab_parts };
    if (!parts.search) parts.position = "off";
    const ownPicture = !!stored.kuytu_artwork_custom_image;
    byId("own-picture").hidden = !ownPicture;
    for (const control of controls) {
      const { key, part } = control.dataset;
      control[property(control)] = key ? stored[key] : parts[part];
      control.disabled =
        (part === "dim" && !stored.kuytu_artwork_enabled) ||
        (key in HOME_ALSO && (ownPicture || !stored.kuytu_artwork_enabled));
    }
  };
  const save = async control => {
    const { key, part } = control.dataset;
    const value = control[property(control)];
    if (key) {
      await NewTabSettings.set({ [key]: value, ...HOME_ALSO[key] });
    } else {
      const { kuytu_newtab_parts: parts } = await NewTabSettings.get({ kuytu_newtab_parts: {} });
      // A hidden search bar keeps its place, so the new tab page stores two values.
      const change = part !== "position" ? { [part]: value }
        : value === "off" ? { search: false } : { search: true, position: value };
      await NewTabSettings.set({ kuytu_newtab_parts: { ...HOME_PARTS, ...parts, ...change } });
    }
  };
  const failed = error => {
    console.error(error);
    controls.forEach(control => { control.disabled = true; });
    byId("home-status").textContent = text(
      "Ana ekran ayarlarına ulaşılamadı. Kuytu Yeni Sekme eklentisinin açık olduğunu denetle.",
      "The home page settings are not available. Check that the Kuytu new tab add-on is on.");
  };
  for (const control of controls) control.addEventListener("change", () => save(control).catch(failed));
  try {
    await show();
    const stop = NewTabSettings.watch(() => show().catch(failed));
    window.addEventListener("unload", stop, { once: true });
  } catch (error) {
    failed(error);
  }
}

const HTTPS_ONLY = "dom.security.https_only_mode";
const TLS_MIN = "security.tls.version.min";

function bindConnection() {
  const https = byId("https-only");
  const privateOnly = `${HTTPS_ONLY}_pbm`;
  const showHttps = () => {
    https.value = Services.prefs.getBoolPref(HTTPS_ONLY) ? "all" : Services.prefs.getBoolPref(privateOnly) ? "private" : "off";
  };
  // The profile of the strict mode turns it on again at every start.
  https.disabled = Services.env.get("KUYTU_MODE") === "strict";
  https.addEventListener("change", () => {
    Services.prefs.setBoolPref(HTTPS_ONLY, https.value === "all");
    Services.prefs.setBoolPref(privateOnly, https.value !== "off");
  });
  const tls = byId("tls-min");
  const showTls = () => { tls.value = Services.prefs.getIntPref(TLS_MIN); };
  tls.addEventListener("change", () => Services.prefs.setIntPref(TLS_MIN, Number(tls.value)));
  for (const [pref, show] of [[HTTPS_ONLY, showHttps], [privateOnly, showHttps], [TLS_MIN, showTls]]) {
    window.addEventListener("unload", watchPref(pref)(show), { once: true });
    show();
  }
  byId("open-certificates").addEventListener("click", () =>
    browserWindow().openDialog("chrome://pippki/content/certManager.xhtml", "", "chrome,centerscreen,resizable,dialog=no,width=820,height=560"));
}

// The add-on reads the same record: `paused` is the pause button of its own panel.
const PRISM_STATE = "prism.state";

async function showPrismPermission() {
  const allowed = await KuytuPrism.check().catch(() => null);
  byId("prism-shown").textContent = allowed
    ? text("Açık. Süren indirmeler tarayıcının indirme panelinde görünür; oradan duraklatabilir, sürdürebilir ve iptal edebilirsin.",
      "On. The running downloads are in the download panel of the browser, where you can pause, resume and cancel them.")
    : allowed === false
      ? text("Kapalı. Prism'de Ayarlar › MCP & CLI bölümündeki izni aç. Bu izin, bilgisayarındaki diğer programların da Prism'i yönetmesine olanak verir.",
        "Off. Turn on the permission in Prism under Settings › MCP & CLI. It also lets other programs on your computer control Prism.")
      : text("Prism açık değil. Prism'i aç, sonra yeniden denetle.", "Prism is not open. Open Prism, then check again.");
}

async function bindDownloads() {
  byId("prism-check").addEventListener("click", showPrismPermission);
  // The page of the last session loads before Prism answers its add-on.
  document.addEventListener("visibilitychange", () => { if (!document.hidden) showPrismPermission(); });
  window.addEventListener("hashchange", showPrismPermission);
  showPrismPermission();
  const box = byId("prism-downloads");
  const read = async () => (await PrismSettings.get({ [PRISM_STATE]: {} }))[PRISM_STATE];
  const show = async () => { box.checked = !(await read()).paused; };
  const failed = error => {
    console.error(error);
    box.checked = false;
    box.disabled = true;
    byId("downloads-note").textContent = text("Prism eklentisi kapalı ya da kurulu değil. Dosyaları tarayıcı indirir.",
      "The Prism add-on is off or not installed. The browser downloads the files.");
  };
  box.addEventListener("change", async () => {
    try {
      await PrismSettings.set({ [PRISM_STATE]: { ...await read(), paused: !box.checked } });
    } catch (error) {
      failed(error);
    }
  });
  try {
    await show();
    window.addEventListener("unload", PrismSettings.watch(() => show().catch(failed)), { once: true });
  } catch (error) {
    failed(error);
  }
}

function bindModes() {
  const launcher = Services.env.get("KUYTU_LAUNCHER");
  const temporary = /\/kuytu-private\.[^/]+$/.test(Services.env.get("KUYTU_PROFILE"));
  const current = temporary ? "private" : Services.env.get("KUYTU_MODE");
  for (const row of byId("modes").querySelectorAll("[data-mode]")) {
    const { mode } = row.dataset;
    const button = row.querySelector("button");
    row.querySelector(".current").hidden = mode !== current;
    button.hidden = !launcher || (mode === current && mode !== "private");
    button.setAttribute("aria-label", `${button.textContent}: ${row.querySelector("b").textContent}`);
    button.addEventListener("click", () => {
      const failed = () => {
        byId("modes-status").textContent = text("Bu kip açılamadı. Uygulama menüsünden Kuytu'yu başlatıp yeniden dene.",
          "This mode did not open. Start Kuytu from the application menu and try again.");
      };
      byId("modes-status").textContent = "";
      const args = mode === "private" ? ["--private"] : ["--mode", mode];
      try {
        const program = Cc["@mozilla.org/file/local;1"].createInstance(Ci.nsIFile);
        program.initWithPath(launcher);
        const process = Cc["@mozilla.org/process/util;1"].createInstance(Ci.nsIProcess);
        process.init(program);
        const start = Date.now();
        // The program runs until the browser of that mode closes, so only an early end is a failure.
        process.runwAsync(args, args.length, (_subject, topic) => {
          if (topic === "process-failed" || (process.exitValue && Date.now() - start < 10000)) failed();
        });
      } catch (error) {
        console.error(error);
        failed();
      }
    });
  }
}

const PLASMA = "kuytu_plasma_enabled";

/** Tabs in KRunner and pages to the phone. extension/plasma.js does the work. */
async function bindPlasma() {
  const box = byId("plasma");
  const note = byId("plasma-status");
  const show = async () => { box.checked = (await PanelSettings.get({ [PLASMA]: false }))[PLASMA]; };
  const failed = error => {
    console.error(error);
    box.disabled = true;
    note.textContent = text("Bu ayara ulaşılamadı. Kuytu eklentisinin açık olduğunu denetle.", "This setting is not available. Check that the Kuytu add-on is on.");
  };
  box.addEventListener("change", () => PanelSettings.set({ [PLASMA]: box.checked }).catch(failed));
  if (Services.env.get("KUYTU_MODE") === "strict") {
    box.disabled = true;
    note.textContent = text("Sıkı kip sekmelerini başka programlara hiç bildirmez.", "Strict mode never tells other programs about your tabs.");
  } else if (!await IOUtils.exists("/usr/bin/plasma-browser-integration-host")) {
    box.disabled = true;
    note.textContent = text("Bunun için plasma-browser-integration paketini kur, sonra Kuytu'yu yeniden başlat.", "Install the package plasma-browser-integration, then restart Kuytu.");
  }
  try {
    await show();
    window.addEventListener("unload", PanelSettings.watch(() => show().catch(failed)), { once: true });
  } catch (error) {
    failed(error);
  }
}

async function bindAddons() {
  const { AddonManager } = ChromeUtils.importESModule("resource://gre/modules/AddonManager.sys.mjs");
  const { GESTURES, SPONSORBLOCK } = ChromeUtils.importESModule("chrome://browser/content/kuytu-addon-move.sys.mjs");
  for (const [button, id, page] of [["gestures", GESTURES, "gesturefy"], ["sponsorblock", SPONSORBLOCK, "sponsorblock"]]) {
    const addon = await AddonManager.getAddonByID(id);
    byId(button).textContent = addon ? text("Ayarları", "Settings") : text("Eklentiyi kur", "Get the add-on");
    byId(button).addEventListener("click", () => {
      if (addon && !addon.isActive) browserWindow().BrowserAddonUI.openAddonsMgr(`addons://detail/${encodeURIComponent(id)}`);
      else browserWindow().openTrustedLinkIn(addon?.optionsURL ?? `https://addons.mozilla.org/firefox/addon/${page}/`, "tab");
    });
  }
}

function bindActions() {
  const openTab = (url, triggeringPrincipal) =>
    browserWindow().switchToTabHavingURI(url, true, { ignoreFragment: "whenComparing", triggeringPrincipal });
  byId("all-settings").addEventListener("click", () =>
    openTab("about:preferences", Services.scriptSecurityManager.getSystemPrincipal()));
  byId("open-reading").addEventListener("click", () =>
    openTab("about:kuytu-hafiza", Services.scriptSecurityManager.getSystemPrincipal()));
  const kuytu = WebExtensionPolicy.getByID("kuytu@kuytu.local")?.extension;
  const blocker = WebExtensionPolicy.getByID("uBlock0@raymondhill.net")?.extension;
  for (const [id, page, extension] of [
    ["open-connection", "ui/connection.html", kuytu],
    ["open-bridges", "ui/connection.html#bridges", kuytu],
    ["open-containers", "ui/containers.html", kuytu],
    ["open-security", "ui/sidebar.html", kuytu],
    ["open-scope", "ui/options.html#pentest-settings", kuytu],
    ["open-filters", "dashboard.html#3p-filters.html", blocker],
  ]) {
    byId(id).disabled = !extension;
    byId(id).addEventListener("click", () => openTab(extension.baseURI.resolve(page), extension.principal));
  }
  // The targets belong to the pentest profile.
  const pentest = Services.env.get("KUYTU_MODE") === "pentest";
  byId("security-scope").hidden = !pentest;
  byId("security-mode").hidden = pentest;
  byId("open-pentest").addEventListener("click", () => byId("modes").querySelector('[data-mode="pentest"] button').click());
  byId("import-data").addEventListener("click", () =>
    browserWindow().document.getElementById("kuytu-import-browser-data").doCommand());
  byId("kuytu-version").textContent = kuytu?.version ?? "";
  byId("engine-version").textContent = `Firefox ESR ${Services.appinfo.platformVersion}`;
}

/** Mark the section at the top of the window in the list on the left. */
function markSection() {
  const sections = [...document.querySelectorAll("section:not([data-filtered])")];
  if (!sections.length) return;
  const top = section => section.getBoundingClientRect().top;
  const target = document.querySelector("section:target");
  // The last sections are too short to reach the top of the window.
  const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
  const current = atEnd
    ? (target && top(target) >= 0 ? target : sections.at(-1))
    : sections.findLast(section => top(section) < 100) ?? sections[0];
  for (const link of document.querySelectorAll("nav a")) {
    if (link.hash === `#${current.id}`) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  }
}

bindAppearance();
bindLook();
bindHome();
bindConnection();
bindDownloads();
bindModes();
bindPlasma();
bindAddons();
bindActions();
document.addEventListener("scroll", markSection, { passive: true });
window.addEventListener("hashchange", markSection);
window.addEventListener("resize", markSection);
markSection();
