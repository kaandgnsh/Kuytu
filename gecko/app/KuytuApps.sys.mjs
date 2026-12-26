/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Installs a site as an app with a window and a menu entry of its own.
 * The engine does the work (browser/components/taskbartabs). It is off on Linux because its
 * menu entry starts the bare program file, takes no name or container from the user, and
 * keeps the address bar. This file replaces these parts.
 * gecko-prepare-migration.py registers start, initAppWindow and initWindow. */

const PREF = "browser.taskbarTabs.enabled";
// Hides only the offer to install; the menu entries of installed apps keep working.
const OFFER_PREF = "kuytu.apps.enabled";
const KUYTU_ADDON = "kuytu@kuytu.local";
const STYLES = "chrome://browser/content/kuytu-apps.css";
const MAX_NAME = 60;

const lazy = {};
// Node reads this file for the tests.
globalThis.ChromeUtils?.defineESModuleGetters(lazy, {
  AppConstants: "resource://gre/modules/AppConstants.sys.mjs",
  BrowserDOMWindow: "resource:///modules/BrowserDOMWindow.sys.mjs",
  ContextualIdentityService: "resource://gre/modules/ContextualIdentityService.sys.mjs",
  ExtensionParent: "resource://gre/modules/ExtensionParent.sys.mjs",
  ManifestObtainer: "resource://gre/modules/ManifestObtainer.sys.mjs",
  RoutingSettings: "chrome://browser/content/kuytu-settings.sys.mjs",
  PrivateBrowsingUtils: "resource://gre/modules/PrivateBrowsingUtils.sys.mjs",
  SessionStore: "resource:///modules/sessionstore/SessionStore.sys.mjs",
  ShellService: "moz-src:///browser/components/shell/ShellService.sys.mjs",
  TaskbarTabs: "resource:///modules/taskbartabs/TaskbarTabs.sys.mjs",
  TaskbarTabsPageAction: "resource:///modules/taskbartabs/TaskbarTabsPageAction.sys.mjs",
  TaskbarTabsPin: "resource:///modules/taskbartabs/TaskbarTabsPin.sys.mjs",
  TaskbarTabsRegistry: "resource:///modules/taskbartabs/TaskbarTabsRegistry.sys.mjs",
  TaskbarTabsUtils: "resource:///modules/taskbartabs/TaskbarTabsUtils.sys.mjs",
});

const text = (tr, en) => (Services.locale.appLocaleAsBCP47.startsWith("tr") ? tr : en);

/** Make a name from a web page safe to show and to store: one line, no hidden characters. */
export function cleanName(name) {
  // Control characters, and those that turn the direction of the text. Emoji need the two exceptions.
  const line = String(name ?? "").replace(/(?![\u200c\u200d])[\p{C}\p{Zl}\p{Zp}]/gu, " ").replace(/\s+/g, " ").trim();
  return [...line].slice(0, MAX_NAME).join("").trim();
}

/** One argument of the Exec key, quoted as the desktop entry specification asks. */
const execArgument = value => `"${value.replace(/["`$\\]/g, "\\$&").replaceAll("%", "%%")}"`;

/** The text of a menu entry. */
export function desktopEntry({ id, name, comment, launcher, args, icon }) {
  const entry = {
    Type: "Application",
    Version: "1.5",
    Name: name,
    Comment: comment,
    // The desktop hides the entry when Kuytu is no longer there.
    TryExec: launcher,
    // GLib and KDE look for a program with "%" in its path before they decode "%%".
    Exec: [...(launcher.includes("%") ? ["env"] : []), launcher, ...args].map(execArgument).join(" "),
    Icon: icon,
    Terminal: "false",
    StartupNotify: "true",
    StartupWMClass: id,
    Categories: "Network;",
  };
  const lines = Object.entries(entry).map(([key, value]) => {
    if (/\p{Cc}/u.test(value)) throw new Error(`The menu entry cannot hold this ${key}.`);
    return `${key}=${value.replaceAll("\\", "\\\\")}\n`;
  });
  return `[Desktop Entry]\n${lines.join("")}`;
}

const withoutWww = host => host.replace(/^www\./, "");

/** Does this address of another site come back to `host`? Login pages carry such a parameter. */
export function comesBackTo(address, host) {
  return [...new URL(address).searchParams].some(([key, value]) =>
    /^(continue|next|service|goto|dest(ination)?|(redirect|return|callback).*)$/i.test(key) &&
      withoutWww(URL.parse(value)?.host ?? "") === withoutWww(host));
}

/** The host of a web page with its port; empty for the pages of the browser. */
const hostOf = uri => (/^https?$/.test(uri.scheme) ? withoutWww(uri.hostPort) : "");
const siteOf = uri => Services.eTLD.getSchemelessSite(uri);

const launcherPath = () => Services.env.get("KUYTU_LAUNCHER");

/** Why this Kuytu cannot install apps, or null. The settings page explains it. */
function findObstacle() {
  if (lazy.AppConstants?.platform === "win") return "windows";
  if (/[/\\]kuytu-private\.[^/\\]+$/.test(Services.env.get("KUYTU_PROFILE"))) return "temporary";
  if (Services.env.get("FLATPAK_ID")) return "flatpak";
  // Without the start script the profile would open without its settings.
  if (!launcherPath()) return "launcher";
  return null;
}

// The engine keeps its list private, but every call to it passes through its prototype.
const LIST = Symbol("the list itself");
const getList = () => lazy.TaskbarTabs.getTaskbarTab(LIST);

const entryId = app =>
  app.shortcutRelativePath?.replace(/\.desktop$/, "") ?? lazy.TaskbarTabsUtils._determineNewDesktopEntryName(app.id);
const entryPath = app => lazy.ShellService._getLinuxDesktopEntryPath(entryId(app));
const iconPath = app => PathUtils.join(lazy.TaskbarTabsUtils.getTaskbarTabsFolder().path, "icons", `${app.id}.png`);

async function writeEntry(app) {
  const { asciiHostPort } = Services.io.newURI(app.startUrl);
  const path = entryPath(app);
  await IOUtils.makeDirectory(PathUtils.parent(path));
  await IOUtils.writeUTF8(path, desktopEntry({
    id: entryId(app),
    name: app.name,
    comment: asciiHostPort,
    launcher: launcherPath(),
    // The address is only used when the list of the profile no longer knows the app.
    args: ["--mode", Services.env.get("KUYTU_MODE") || "normal", "-taskbar-tab", app.id, "-new-window", `https://${asciiHostPort}/`, "-container", String(app.userContextId)],
    icon: iconPath(app),
  }));
}

/** Write the entries that are missing or start another Kuytu, for example after a new installation. */
async function repairEntries() {
  for (const { id } of (await getList()).toJSON().taskbarTabs) {
    const app = await lazy.TaskbarTabs.getTaskbarTab(id);
    const entry = await IOUtils.readUTF8(entryPath(app)).catch(() => "");
    if (!entry.includes(`\nTryExec=${launcherPath().replaceAll("\\", "\\\\")}\n`)) await writeEntry(app);
  }
}

/** Return the containers that stay; a disposable one is deleted with its last tab. */
const lastingContainers = () =>
  lazy.ContextualIdentityService.getPublicIdentities().filter(({ icon, color }) => !(icon === "fence" && color === "toolbar"));

/** Does the tab use Tor or a proxy that ends with the tab? The app would connect without it. */
async function losesRoute(tab) {
  const KEY = "kuytu_routing_state_v1";
  const { [KEY]: state } = await lazy.RoutingSettings.get({ [KEY]: {} });
  if (state.tabTorOverrides?.[lazy.ExtensionParent.apiManager.global.tabTracker.getId(tab)]) return true;
  if (!tab.userContextId || lastingContainers().some(({ userContextId }) => userContextId === tab.userContextId)) return false;
  const store = `firefox-container-${tab.userContextId}`;
  return !!state.disposableContainers?.[store]?.tor || (state.containerRoutes?.[store]?.kind ?? "direct") !== "direct";
}

/** Should a link that asked for a new window stay in the window of the app? */
function staysInApp(window, uri, { openWindowInfo }) {
  if (!uri || !lazy.TaskbarTabsUtils.isTaskbarTabWindow(window)) return false;
  const current = window.gBrowser.currentURI;
  // Firefox itself turns a link to another host into a new window. The page asked for one itself
  // when the host is the same, and with window.open, which keeps the opener.
  if (!openWindowInfo.forceNoOpener || !hostOf(uri) || hostOf(uri) === hostOf(current)) return false;
  return siteOf(uri) === siteOf(current) || comesBackTo(uri.spec, current.hostPort);
}

export const KuytuApps = {
  obstacle: null,

  /** Runs once, before the command line opens a window. */
  start() {
    this.obstacle = findObstacle();
    Services.prefs.getDefaultBranch("").setBoolPref(PREF, !this.obstacle);
    if (this.obstacle) {
      Services.prefs.lockPref(PREF);
      return;
    }
    const { getTaskbarTab } = lazy.TaskbarTabsRegistry.prototype;
    lazy.TaskbarTabsRegistry.prototype.getTaskbarTab = function (id) {
      return id === LIST ? this : getTaskbarTab.call(this, id);
    };
    lazy.ShellService.createLinuxDesktopEntry = async (_entryId, _name, [, id]) => writeEntry(await lazy.TaskbarTabs.getTaskbarTab(id));
    const { pinTaskbarTab } = lazy.TaskbarTabsPin;
    // The engine does not wait for the entry and only logs an error.
    lazy.TaskbarTabsPin.pinTaskbarTab = (...args) => (this.pinned = pinTaskbarTab.apply(lazy.TaskbarTabsPin, args));
    // A site without an icon got a black globe, which nobody sees on a dark panel.
    lazy.TaskbarTabsUtils.getDefaultIcon = () =>
      lazy.TaskbarTabsUtils._imageFromLocalURI(Services.io.newURI("chrome://branding/content/icon128.png"));
    // The engine installs the page on the first click, without a question.
    lazy.TaskbarTabsPageAction.handleEvent = event => {
      if (!event.button) this.choose(event.target.documentGlobal);
    };
    const { createContentWindowInFrame } = lazy.BrowserDOMWindow.prototype;
    lazy.BrowserDOMWindow.prototype.createContentWindowInFrame = function (uri, params, ...rest) {
      if (!staysInApp(this.win, uri, params)) return createContentWindowInFrame.call(this, uri, params, ...rest);
      const { triggeringPrincipal, referrerInfo, policyContainer } = params;
      this.win.gBrowser.selectedBrowser.loadURI(uri, { triggeringPrincipal, referrerInfo, policyContainer });
      throw Components.Exception("The link stays in the window of the app.", Cr.NS_ERROR_ABORT);
    };
    // The logins of the container are gone, and its connection too.
    Services.obs.addObserver(async ({ wrappedJSObject: { userContextId } }) => {
      for (const app of (await getList()).toJSON().taskbarTabs) {
        if (app.userContextId === Number(userContextId)) await this.remove(app.id);
      }
    }, "contextual-identity-deleted");
    ChromeUtils.idleDispatch(() => repairEntries().catch(error => console.error("Kuytu: a menu entry was not repaired.", error)));
  },

  /** Return id, name, address, container and icon of every app. */
  async list() {
    return (await getList()).toJSON().taskbarTabs.map(({ id, name, startUrl, userContextId }) => ({
      id, name, startUrl, icon: iconPath({ id }),
      container: userContextId ? lazy.ContextualIdentityService.getUserContextLabel(userContextId) : "",
    }));
  },

  async open(id) {
    await lazy.TaskbarTabs.openWindow(await lazy.TaskbarTabs.getTaskbarTab(id));
  },

  async rename(id, wanted) {
    const name = cleanName(wanted);
    if (!name) return;
    const app = await lazy.TaskbarTabs.getTaskbarTab(id);
    // The engine has no way to change a name; what it stores comes from this property.
    Object.defineProperty(app, "name", { value: name, configurable: true });
    (await getList()).patchTaskbarTab(app, {});
    await writeEntry(app);
  },

  /** Remove the app, its menu entry and its icon. */
  async remove(id) {
    await lazy.TaskbarTabs.removeTaskbarTab(id);
  },

  /** Install the page in `browser` and return the app. */
  async install({ browser, url, name, userContextId, manifest }) {
    if (browser.currentURI.prePath !== url.prePath) {
      throw new Error(text("Sayfa bu arada değişti. Yeniden dene.", "The page changed in the meantime. Try again."));
    }
    return this.create(url, userContextId, {
      browser,
      createdForUrl: url,
      manifest: {
        name: cleanName(name) || url.asciiHost,
        start_url: manifest?.start_url ?? url.spec,
        scope: manifest?.scope ?? "/",
        // The engine reads the manifest a second time and expects its original form.
        icons: manifest?.icons?.map(icon => ({ ...icon, sizes: icon.sizes?.join(" "), purpose: icon.purpose?.join(" ") })),
      },
    });
  },

  /** Register an app and wait for its menu entry. */
  async create(url, userContextId, details) {
    const { taskbarTab: app, created } = await lazy.TaskbarTabs.findOrCreateTaskbarTab(url, userContextId, details);
    if (created) {
      await this.pinned;
      if (!app.shortcutRelativePath) {
        await this.remove(app.id);
        throw new Error(text("Uygulama menüsüne giriş eklenemedi.", "The entry in the application menu could not be made."));
      }
    }
    return app;
  },

  /** All apps with their icons, for the backup. */
  async pack() {
    if (this.obstacle) return [];
    return Promise.all((await getList()).toJSON().taskbarTabs.map(async ({ id, name, startUrl, scopes, userContextId }) => ({
      name, startUrl, scope: new URL(scopes[0]?.prefix ?? "/", startUrl).href, userContextId,
      icon: await IOUtils.read(iconPath({ id })).then(bytes => bytes.toBase64(), () => null),
    })));
  },

  /** Install an app of a backup again. The icon comes from the file, so nothing is loaded. */
  async unpack({ name, startUrl, scope, icon }, userContextId) {
    const url = Services.io.newURI(startUrl);
    if (!url.schemeIs("https")) throw new Error("Only a page with encryption can be an app.");
    return this.create(url, userContextId, {
      createdForUrl: url,
      manifest: {
        name: cleanName(name) || url.asciiHost, start_url: startUrl, scope,
        icons: icon ? [{ src: `data:image/png;base64,${icon}`, sizes: "256x256", type: "image/png" }] : [],
      },
    });
  },

  /** The app of the page in the selected tab, whether it can become one, and the tab. */
  async look(window) {
    const tab = window.gBrowser.selectedTab;
    const uri = tab.linkedBrowser.currentURI;
    const available = uri.schemeIs("https") && lazy.TaskbarTabsUtils.isEnabled();
    return { tab, available, app: available ? await lazy.TaskbarTabs.findTaskbarTab(uri, tab.userContextId) : null };
  },

  /** Open the app of this page, or ask for the name and container of a new one. */
  async choose(window) {
    // A second click must not open the window twice.
    if (this.choosing) return;
    this.choosing = true;
    try {
      const { tab, app, available } = await this.look(window);
      if (app) await this.show(window, tab, app);
      else if (available) await this.ask(window, tab);
    } finally {
      this.choosing = false;
    }
  },

  /** Move the tab into the window of the app, as Chrome does. */
  async show(window, tab, app) {
    const { TaskbarTabs } = lazy;
    // The last tab stays, because its window would close.
    if (tab.userContextId === app.userContextId && window.gBrowser.visibleTabs.length > 1) await TaskbarTabs.replaceTabWithWindow(app, tab);
    else await TaskbarTabs.openWindow(app);
  },

  async ask(window, tab) {
    const { document, gBrowser } = window;
    const browser = tab.linkedBrowser;
    const url = Services.io.createExposableURI(browser.currentURI);
    document.getElementById("kuytu-app-panel")?.remove();
    const panel = window.MozXULElement.parseXULToFragment(`
      <panel id="kuytu-app-panel" type="arrow" orient="vertical" role="dialog" aria-labelledby="kuytu-app-title">
        <html:form>
          <html:h2 id="kuytu-app-title"/>
          <html:p id="kuytu-app-site"><html:img alt=""/><html:span/></html:p>
          <html:label for="kuytu-app-name"/>
          <html:input id="kuytu-app-name" type="text" maxlength="${MAX_NAME}" required="required"/>
          <html:label for="kuytu-app-container"/>
          <html:select id="kuytu-app-container"/>
          <html:p id="kuytu-app-note"/>
          <html:p id="kuytu-app-error" role="alert"/>
          <html:div><html:button type="button"/><html:button type="submit" class="primary"/></html:div>
        </html:form>
      </panel>`).firstElementChild;
    const part = selector => panel.querySelector(selector);
    const [name, containers, note, error] = ["name", "container", "note", "error"].map(id => part(`#kuytu-app-${id}`));
    const [cancel, install] = panel.querySelectorAll("button");
    part("h2").textContent = text("Bu siteyi uygulama olarak kur", "Install this site as an app");
    part("span").textContent = url.displayHostPort;
    part("img").src = gBrowser.getIcon(tab) || "chrome://global/skin/icons/defaultFavicon.svg";
    part('label[for="kuytu-app-name"]').textContent = text("Ad", "Name");
    part('label[for="kuytu-app-container"]').textContent = text("Konteyner", "Container");
    cancel.textContent = text("Vazgeç", "Cancel");
    install.textContent = text("Kur", "Install");
    note.textContent = text("Uygulama menüsüne eklenir ve kendi penceresinde açılır. Oturumların tarayıcıyla ortaktır.",
      "It is added to the application menu and opens in a window of its own. It shares your logins with the browser.");
    const identities = lastingContainers();
    containers.append(new window.Option(text("Konteynersiz", "No container"), 0),
      ...identities.map(({ userContextId }) => new window.Option(lazy.ContextualIdentityService.getUserContextLabel(userContextId), userContextId)));
    containers.value = identities.some(({ userContextId }) => userContextId === tab.userContextId) ? tab.userContextId : 0;
    for (const node of [containers, containers.previousElementSibling]) node.hidden = !identities.length;

    name.value = cleanName(browser.contentTitle) || url.displayHost;
    const manifest = lazy.ManifestObtainer.browserObtainManifest(browser).catch(() => null);
    const suggested = name.value;
    manifest.then(found => {
      const own = cleanName(found?.name || found?.short_name);
      if (own && name.value === suggested) name.value = own;
    });

    cancel.addEventListener("click", () => panel.hidePopup());
    part("form").addEventListener("submit", async event => {
      event.preventDefault();
      if (install.disabled) return;
      install.disabled = true;
      error.textContent = "";
      try {
        const app = await this.install({ browser, url, name: name.value, userContextId: Number(containers.value), manifest: await manifest });
        panel.hidePopup();
        await this.show(window, tab, app);
      } catch (problem) {
        console.error(problem);
        error.textContent = problem.message;
        install.disabled = false;
      }
    });
    panel.addEventListener("popupshown", event => {
      if (event.target === panel) name.select();
    });
    panel.addEventListener("popuphidden", event => {
      if (event.target === panel) panel.remove();
    });
    if (await losesRoute(tab)) {
      install.disabled = true;
      error.textContent = text("Bu sekmenin Tor ya da vekil sunucu bağlantısı sekmeyle birlikte biter; uygulama onsuz bağlanırdı. Siteyi bu bağlantıyı kullanan kalıcı bir konteynerde açıp oradan kur.",
        "The Tor or proxy connection of this tab ends with the tab, and the app would connect without it. Open the site in a lasting container that uses this connection and install it there.");
    }
    document.getElementById("mainPopupSet").append(panel);
    const button = document.getElementById("taskbar-tabs-button");
    panel.openPopup(button.checkVisibility() ? button : document.getElementById("PanelUI-menu-button"), "bottomright topright");
  },

  /** Give the window of an app its own look. Runs before it is shown. */
  initAppWindow(window) {
    const { document, gBrowser } = window;
    if (!lazy.TaskbarTabsUtils.isTaskbarTabWindow(window)) return;
    window.windowUtils.loadSheetUsingURIString(STYLES, window.windowUtils.AUTHOR_SHEET);
    // The workspaces of the Kuytu add-on would hide the only tab.
    lazy.SessionStore.setCustomWindowValue(window, `extension:${KUYTU_ADDON}:kuytu_app`, "true");

    const title = document.createElement("span");
    title.id = "kuytu-app-page";
    document.getElementById("urlbar-container").after(title);
    const showTitle = () => { title.textContent = gBrowser.selectedBrowser.contentTitle; };
    gBrowser.tabContainer.addEventListener("TabAttrModified", showTitle);

    const found = lazy.TaskbarTabs.getTaskbarTab(lazy.TaskbarTabsUtils.getTaskbarTabIdFromWindow(window))
      .then(({ startUrl }) => Services.io.newURI(startUrl));
    const follow = async () => {
      const start = await found;
      const { selectedBrowser: browser, currentURI: uri } = gBrowser;
      if (window.closed) return;
      // The address shows as soon as the page is not the one that the user installed.
      document.documentElement.toggleAttribute("kuytu-offsite",
        uri.spec !== "about:blank" && !(uri.schemeIs("https") && hostOf(uri) === hostOf(start)));
      // Firefox opens links of such a tab in a new one when they lead to another host. A login
      // on another site must be able to come back.
      browser.browsingContext.isAppTab = !!hostOf(uri) && siteOf(uri) === siteOf(start);
    };
    gBrowser.addProgressListener({
      onLocationChange: ({ isTopLevel }) => { if (isTopLevel) follow().catch(console.error); },
    });
    follow().catch(console.error);

    this.addItems(window, () => ({ label: text("Bu sayfayı Kuytu penceresinde aç", "Open this page in a Kuytu window") }), () => {
      gBrowser.selectedBrowser.browsingContext.isAppTab = false;
      lazy.TaskbarTabs.ejectWindow(window);
    });
  },

  /** Offer the installation in a normal window: address bar, page menu and main menu. */
  initWindow(window) {
    const { document, gBrowser } = window;
    if (lazy.TaskbarTabsUtils.isTaskbarTabWindow(window) || !window.toolbar.visible ||
        lazy.PrivateBrowsingUtils.isWindowPrivate(window) || !lazy.TaskbarTabsUtils.isEnabled()) return;
    window.windowUtils.loadSheetUsingURIString(STYLES, window.windowUtils.AUTHOR_SHEET);
    const button = document.getElementById("taskbar-tabs-button");
    button.removeAttribute("data-l10n-id");
    const describe = async () => {
      const { app, available: possible } = await this.look(window);
      const available = possible && Services.prefs.getBoolPref(OFFER_PREF, true);
      const label = app
        ? text(`“${app.name}” uygulamasında aç`, `Open in the app “${app.name}”`)
        : text("Bu siteyi uygulama olarak kur", "Install this site as an app");
      // The engine shows the button on pages without encryption as well.
      button.style.display = available ? "" : "none";
      button.setAttribute("tooltiptext", label);
      button.setAttribute("aria-label", label);
      return { label: app ? label : `${label}…`, hidden: !available };
    };
    gBrowser.addProgressListener({
      onLocationChange: ({ isTopLevel }) => { if (isTopLevel) describe().catch(console.error); },
    });
    const update = () => describe().catch(console.error);
    Services.prefs.addObserver(OFFER_PREF, update);
    window.addEventListener("unload", () => Services.prefs.removeObserver(OFFER_PREF, update), { once: true });
    this.addItems(window, describe, () => this.choose(window).catch(console.error));
  },

  /** Add an item to the page menu and to the main menu. `describe` returns its label. */
  addItems(window, describe, command) {
    const { document } = window;
    const add = (type, id, className, before) => {
      const item = document.createXULElement(type);
      item.id = id;
      item.className = className;
      item.addEventListener("command", command);
      before.after(item);
      return item;
    };
    const savePage = document.getElementById("context-savepage");
    const inPage = add("menuitem", "kuytu-context-app", "", savePage);
    const inMenu = add("toolbarbutton", "kuytu-appmenu-app", "subviewbutton",
      window.PanelMultiView.getViewNode(document, "appMenu-save-file-button2"));
    const update = async () => {
      const { label, hidden = false } = await describe();
      for (const item of [inPage, inMenu]) item.setAttribute("label", label);
      inPage.hidden = hidden || savePage.hidden;
      inMenu.hidden = hidden;
    };
    for (const [root, event] of [[document.getElementById("contentAreaContextMenu"), "popupshowing"], [document.getElementById("appMenu-popup"), "popupshowing"]]) {
      root?.addEventListener(event, ({ target }) => { if (target === root) update().catch(console.error); });
    }
  },
};
