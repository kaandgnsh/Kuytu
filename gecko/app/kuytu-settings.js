/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* about:kuytu. kuytu-protections.js and kuytu-permissions.js fill their own sections. */

const { CustomizableUI } = ChromeUtils.importESModule(
  "moz-src:///browser/components/customizableui/CustomizableUI.sys.mjs"
);
const { NewTabSettings } = ChromeUtils.importESModule(
  "chrome://browser/content/kuytu-settings.sys.mjs"
);

const turkish = Services.locale.appLocaleAsBCP47.startsWith("tr");
const text = (tr, en) => (turkish ? tr : en);
const byId = id => document.getElementById(id);
const browserWindow = () => window.browsingContext.topChromeWindow;

if (!turkish) {
  document.documentElement.lang = "en";
  document.title = "Settings";
  document.querySelectorAll("[data-en]").forEach(node => { node.textContent = node.dataset.en; });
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

function bindActions() {
  const openTab = (url, triggeringPrincipal) =>
    browserWindow().switchToTabHavingURI(url, true, { ignoreFragment: "whenComparing", triggeringPrincipal });
  byId("all-settings").addEventListener("click", () =>
    openTab("about:preferences", Services.scriptSecurityManager.getSystemPrincipal()));
  const kuytu = WebExtensionPolicy.getByID("kuytu@kuytu.local")?.extension;
  for (const [id, page] of [
    ["open-connection", "ui/connection.html"],
    ["open-security", "ui/sidebar.html"],
    ["open-scope", "ui/options.html#pentest-settings"],
  ]) {
    byId(id).disabled = !kuytu;
    byId(id).addEventListener("click", () => openTab(kuytu.baseURI.resolve(page), kuytu.principal));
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
  const sections = [...document.querySelectorAll("section")];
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
bindHome();
bindModes();
bindActions();
document.addEventListener("scroll", markSection, { passive: true });
window.addEventListener("hashchange", markSection);
window.addEventListener("resize", markSection);
markSection();
