/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* Window defaults that preferences alone cannot set. Runs in every browser window. */
{
  const LAYOUT_PREF = "kuytu.ui.layoutVersion";
  const turkish = Services.locale.appLocaleAsBCP47.startsWith("tr");
  const VERTICAL_TABS_PREF = "sidebar.verticalTabs";

  // Runs once per profile, so a button the user removes stays removed.
  const applyDefaultLayout = () => {
    if (Services.prefs.getIntPref(LAYOUT_PREF, 0) >= 1) return;
    Services.prefs.setIntPref(LAYOUT_PREF, 1);
    CustomizableUI.addWidgetToArea("fullscreen-button", CustomizableUI.AREA_NAVBAR);
    cleanFirstRun();
  };

  // The preinstalled add-ons each open a welcome page, and the first window opens
  // before the Kuytu new tab page is registered.
  const cleanFirstRun = () => {
    const WELCOME = /^(moz-extension:\/\/[^/]+\/(views\/installation|help)\/index\.html|https:\/\/lawrencehook\.com\/rein\/welcome)/;
    const listener = {
      onLocationChange(browser, progress, _request, location) {
        if (!progress.isTopLevel) return;
        if (WELCOME.test(location.spec)) {
          // Other listeners of this event still need the tab.
          setTimeout(() => {
            const tab = gBrowser.getTabForBrowser(browser);
            if (tab) gBrowser.removeTab(tab);
          }, 0);
        } else if (location.spec === "about:home") showNewTabPage();
      },
    };
    const showNewTabPage = () => {
      if (!BROWSER_NEW_TAB_URL.startsWith("moz-extension:")) return;
      for (const { linkedBrowser } of gBrowser.tabs) {
        if (linkedBrowser.currentURI.spec !== "about:home") continue;
        linkedBrowser.fixupAndLoadURIString(BROWSER_NEW_TAB_URL, {
          triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
          loadFlags: Ci.nsIWebNavigation.LOAD_FLAGS_REPLACE_HISTORY,
        });
      }
    };
    gBrowser.addTabsProgressListener(listener);
    Services.obs.addObserver(showNewTabPage, "newtab-url-changed");
    showNewTabPage();
    const stop = () => {
      gBrowser.removeTabsProgressListener(listener);
      Services.obs.removeObserver(showNewTabPage, "newtab-url-changed");
    };
    const timer = setTimeout(stop, 60000);
    window.addEventListener("unload", () => clearTimeout(timer), { once: true });
  };

  // Firefox warns when an add-on takes over the new tab, the home page or hides
  // tabs. These two add-ons are part of Kuytu, so the warning would be wrong.
  const confirmBuiltinAddons = async () => {
    const { ExtensionSettingsStore } = ChromeUtils.importESModule(
      "resource://gre/modules/ExtensionSettingsStore.sys.mjs"
    );
    await ExtensionSettingsStore.initialize();
    for (const [id, type] of [
      ["newtab@kuytu-browser.local", "newTabNotification"],
      ["newtab@kuytu-browser.local", "homepageNotification"],
      ["kuytu@kuytu.local", "tabHideNotification"],
    ]) {
      await ExtensionSettingsStore.addSetting(id, type, id, true, () => false);
    }
  };

  const toggleVerticalTabs = () => {
    const enable = !Services.prefs.getBoolPref(VERTICAL_TABS_PREF, false);
    Services.prefs.setBoolPref(VERTICAL_TABS_PREF, enable);
    // Without vertical tabs the empty launcher strip would stay behind.
    if (!enable) window.SidebarController._state.launcherVisible = false;
  };

  // The menu bar is hidden by default, so the main menu offers the Kuytu items too.
  const addMainMenuItems = () => {
    const anchor = window.PanelMultiView.getViewNode(document, "appMenu-translate-button");
    if (!anchor) return;
    const button = (id, label, command) => {
      const item = document.createXULElement("toolbarbutton");
      item.id = id;
      item.className = "subviewbutton";
      item.setAttribute("label", label);
      item.addEventListener("command", command);
      return item;
    };
    anchor.after(
      button("kuytu-appmenu-vertical-tabs", turkish ? "Dikey sekmeleri aç/kapat" : "Toggle vertical tabs", toggleVerticalTabs),
      button("kuytu-appmenu-permissions", turkish ? "Site izinleri" : "Site permissions", () =>
        document.getElementById("kuytu-site-permissions").doCommand()),
      button("kuytu-appmenu-protections", turkish ? "Korumalar" : "Protections", () =>
        document.getElementById("kuytu-protections").doCommand()),
      button("kuytu-appmenu-security", turkish ? "Güvenlik paneli" : "Security panel", () =>
        document.getElementById("kuytu-security-panel").doCommand()),
      button("kuytu-appmenu-import", turkish ? "Başka tarayıcıdan veri aktar…" : "Import from another browser…", () =>
        document.getElementById("kuytu-import-browser-data").doCommand()),
      button("kuytu-appmenu-backup", turkish ? "Yedek ve eşitleme" : "Backup and sync", () => openPage("about:kuytu-yedek")),
      button("kuytu-appmenu-tab-times", turkish ? "Eski sekmeler" : "Earlier tabs", () => openPage("about:kuytu-sekmeler")),
      button("kuytu-appmenu-focus", turkish ? "Odak modu" : "Focus mode", () => openPage("about:kuytu-odak")),
      button("kuytu-appmenu-tidy", turkish ? "Sekmeleri topla" : "Tidy the tabs", () => openPage("about:kuytu-topla")),
      button("kuytu-appmenu-watch", turkish ? "İzlenen sayfalar" : "Watched pages", () => openPage("about:kuytu-izlenen")),
      button("kuytu-appmenu-status", turkish ? "Kuytu durumu" : "Kuytu status", () => openPage("about:kuytu-durum"))
    );
  };

  const addVerticalTabsItem = () => {
    const popup = document.getElementById("menu_viewPopup");
    const item = document.createXULElement("menuitem");
    item.id = "kuytu-vertical-tabs";
    item.setAttribute("type", "checkbox");
    item.setAttribute("label", turkish ? "Dikey sekmeler" : "Vertical tabs");
    item.addEventListener("command", toggleVerticalTabs);
    popup.addEventListener("popupshowing", () => {
      item.toggleAttribute("checked", Services.prefs.getBoolPref(VERTICAL_TABS_PREF, false));
    });
    popup.insertBefore(item, document.getElementById("fullScreenItem"));
  };

  // about:kuytu must be known before the session of the last time opens its tabs.
  ChromeUtils.importESModule("chrome://browser/content/kuytu-settings.sys.mjs");

  const openSettings = section => switchToTabHavingURI(`about:kuytu${section ? `#${section}` : ""}`, true, {
    ignoreFragment: section ? "whenComparingAndReplace" : "whenComparing",
    triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
  });

  const openPage = url => switchToTabHavingURI(url, true, { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() });

  // "Settings" opens the Kuytu page. A caller that names a pane still gets the Firefox page.
  const openFirefoxSettings = window.openPreferences;
  window.openPreferences = (pane, args) => (pane || args ? openFirefoxSettings(pane, args) : openSettings());

  const addSettingsKey = () => {
    const key = document.createXULElement("key");
    key.id = "kuytu-settings-key";
    key.setAttribute("key", ",");
    key.setAttribute("modifiers", "accel");
    key.addEventListener("command", () => openSettings());
    // Gecko reads the keys of a set when the set enters the document.
    const keys = document.createXULElement("keyset");
    keys.append(key);
    document.documentElement.append(keys);
    for (const item of [document.getElementById("menu_preferences"),
      window.PanelMultiView.getViewNode(document, "appMenu-settings-button")]) {
      item?.setAttribute("key", key.id);
    }
  };

  const addSettingsItem = (id, label, section) => {
    const item = document.createXULElement("menuitem");
    item.id = id;
    item.setAttribute("label", label);
    item.addEventListener("command", () => openSettings(section));
    document.getElementById("menu_ToolsPopup").append(item);
  };

  const SECURITY_PANEL = "kuytu_kuytu_local-sidebar-action";

  // The module of the settings page runs once; the button belongs to all windows.
  const addSecurityPanel = async () => {
    const item = document.createXULElement("menuitem");
    item.id = "kuytu-security-panel";
    item.setAttribute("label", turkish ? "Güvenlik paneli" : "Security panel");
    item.addEventListener("command", () => SidebarController.toggle(SECURITY_PANEL));
    document.getElementById("menu_ToolsPopup").append(item);

    // Settings > Cyber security can take all of it out of sight; the data stays.
    const ENABLED = "kuytu.security.enabled";
    const enabled = () => Services.prefs.getBoolPref(ENABLED, true);
    const show = (_subject, topic) => {
      const { CustomizableUI } = ChromeUtils.importESModule("moz-src:///browser/components/customizableui/CustomizableUI.sys.mjs");
      for (const node of [item, window.PanelMultiView.getViewNode(document, "kuytu-appmenu-security"),
        CustomizableUI.getWidget("kuytu-security-button").forWindow(window).node,
        document.getElementById(SidebarController.sidebars.get(SECURITY_PANEL)?.menuId)]) {
        if (node) node.hidden = !enabled();
      }
      if (!enabled() && SidebarController.currentID === SECURITY_PANEL) SidebarController.hide();
      // The strip beside vertical tabs. Only a change of the switch may touch what the user chose there.
      if (topic === "nsPref:changed") SidebarController.SidebarManager.updateToolsPref("kuytu@kuytu.local", !enabled());
    };
    Services.prefs.addObserver(ENABLED, show);
    window.addEventListener("unload", () => Services.prefs.removeObserver(ENABLED, show), { once: true });
    window.addEventListener("SidebarItemAdded", show);
    show();

    // The first pentest window shows where the tools are.
    const SHOWN = "kuytu.security.panelShown";
    if (!enabled() || Services.env.get("KUYTU_MODE") !== "pentest" || Services.prefs.getBoolPref(SHOWN, false)) return;
    // The last session also restores whether a sidebar was open.
    await SessionStore.promiseAllWindowsRestored;
    while (!SidebarController.sidebars.has(SECURITY_PANEL)) {
      await new Promise(resolve => window.addEventListener("SidebarItemAdded", resolve, { once: true }));
    }
    await SidebarController.show(SECURITY_PANEL);
    Services.prefs.setBoolPref(SHOWN, true);
  };

  // The style sheet shows this number on a closed tab group.
  const countGroupTabs = () => {
    const update = ({ target }) => {
      const group = target.group ?? target;
      const label = group.querySelector?.(".tab-group-label-hover-highlight");
      label?.setAttribute("kuytu-count", group.tabs.filter(tab => !tab.closing).length);
    };
    for (const type of ["TabGroupCreate", "TabGrouped", "TabUngrouped", "TabClose", "TabGroupCollapse"]) {
      gBrowser.tabContainer.addEventListener(type, update);
    }
  };

  // The engine opens the name and color of a group only with a right click on its label.
  const addGroupEditing = () => {
    const editor = gBrowser.tabGroupMenu;
    document.documentElement.style.setProperty("--kuytu-unnamed-group", turkish ? '"Adsız"' : '"Unnamed"');
    // The first click folds the group, which can move its label away from the second click.
    let pressed = null;
    gBrowser.tabContainer.addEventListener("mousedown", event => {
      if (event.button) return;
      if (event.detail === 1) {
        const group = event.target.closest?.(".tab-group-label")?.group;
        pressed = group && { group, collapsed: group.collapsed };
      } else if (event.detail === 2 && pressed) {
        event.preventDefault();
        event.stopPropagation();
      }
    }, true);
    // Two clicks between two tabs would also change the size of the window.
    gBrowser.tabContainer.addEventListener("mouseup", event => {
      if (!event.button && event.detail === 2 && pressed) event.preventDefault();
    }, true);
    gBrowser.tabContainer.addEventListener("click", event => {
      if (event.button || event.detail !== 2 || !pressed) return;
      event.stopPropagation();
      pressed.group.collapsed = pressed.collapsed;
      editor.openEditModal(pressed.group);
    }, true);

    const item = document.createXULElement("menuitem");
    item.id = "kuytu-edit-tab-group";
    item.setAttribute("label", turkish ? "Grubun adını ve rengini değiştir…" : "Change the name and color of the group…");
    item.addEventListener("command", () => editor.openEditModal(TabContextMenu.contextTab.group));
    const sleepGroup = document.createXULElement("menuitem");
    sleepGroup.id = "kuytu-sleep-tab-group";
    sleepGroup.setAttribute("label", turkish ? "Gruptaki sekmeleri uyut" : "Sleep tabs in group");
    sleepGroup.addEventListener("command", () => {
      const group = TabContextMenu.contextTab?.group;
      if (!group) return;
      const targets = group.tabs.filter(t => !t.closing && !t.selected && !t.pinned && !t.soundPlaying && !t.hasAttribute("pending"));
      if (targets.length) gBrowser.explicitUnloadTabs(targets);
    });
    document.getElementById("context_ungroupTab").before(item, sleepGroup);
    const menu = document.getElementById("tabContextMenu");
    menu.addEventListener("popupshowing", event => {
      if (event.target === menu) {
        const grp = TabContextMenu.contextTab.group;
        item.hidden = !grp;
        sleepGroup.hidden = !grp;
      }
    });

    // A color picked with the mouse took the focus, and the name typed after it was lost.
    editor.addEventListener("click", event => {
      if (event.detail && event.target.matches(".tab-group-editor-swatches input")) editor.querySelector("#tab-group-name").focus();
    });
  };

  // A page prepared before the new tab address changed must not be opened later.
  const renewPreparedPage = () => {
    const renew = () => {
      NewTabPagePreloading.removePreloadedBrowser(window);
      requestIdleCallback(() => NewTabPagePreloading.maybeCreatePreloadedBrowser(window));
    };
    Services.obs.addObserver(renew, "newtab-url-changed");
    window.addEventListener("unload", () => Services.obs.removeObserver(renew, "newtab-url-changed"), { once: true });
  };

  // Chromium browsers open a private window with Ctrl+Shift+N. Firefox reopens a closed
  // window with it, which Ctrl+Shift+T does as well. Ctrl+Shift+P keeps working.
  const addPrivateWindowKey = () => {
    if (!document.getElementById("key_privatebrowsing")) return;
    document.getElementById("key_undoCloseWindow").remove();
    const keyset = document.createXULElement("keyset");
    const key = document.createXULElement("key");
    key.id = "kuytu-key-private-window";
    key.setAttribute("key", "N");
    key.setAttribute("modifiers", "accel,shift");
    key.setAttribute("command", "Tools:PrivateBrowsing");
    keyset.append(key);
    document.getElementById("mainKeyset").after(keyset);
    // The main menu is still a template here.
    const templates = [...document.querySelectorAll("template")].map(template => template.content).filter(Boolean);
    for (const root of [document, ...templates]) {
      for (const item of root.querySelectorAll('[key="key_privatebrowsing"]')) item.setAttribute("key", key.id);
    }
  };

  // The guards start once, whichever window opens first.
  const startGuards = async () => {
    ChromeUtils.importESModule("chrome://browser/content/kuytu-container-folders.sys.mjs").KuytuContainerFolders.start();
    ChromeUtils.importESModule("chrome://browser/content/kuytu-paste-guard.sys.mjs").KuytuPasteGuard.start();
    ChromeUtils.importESModule("chrome://browser/content/kuytu-download-guard.sys.mjs").KuytuDownloadGuard.start();
    ChromeUtils.importESModule("chrome://browser/content/kuytu-ai.sys.mjs").KuytuAI.start();
    ChromeUtils.importESModule("chrome://browser/content/kuytu-keys.sys.mjs").KuytuKeys.start();
    ChromeUtils.importESModule("chrome://browser/content/kuytu-site-search.sys.mjs").KuytuSiteSearch.start();
    ChromeUtils.importESModule("chrome://browser/content/kuytu-sync.sys.mjs").KuytuSync.start();
    ChromeUtils.importESModule("chrome://browser/content/kuytu-upstream.sys.mjs").KuytuUpstream.start();
    ChromeUtils.importESModule("chrome://browser/content/kuytu-lookalike.sys.mjs").KuytuLookalike.start();
    ChromeUtils.importESModule("chrome://browser/content/kuytu-leak-check.sys.mjs").KuytuLeakCheck.start();
    ChromeUtils.importESModule("chrome://browser/content/kuytu-tab-care.sys.mjs").KuytuTabCare.start();
    ChromeUtils.importESModule("chrome://browser/content/kuytu-url-cleaner.sys.mjs").KuytuUrlCleaner.start();
    ChromeUtils.importESModule("chrome://browser/content/kuytu-tab-archive.sys.mjs").KuytuTabArchive.start();
    ChromeUtils.importESModule("chrome://browser/content/kuytu-file-cleaner.sys.mjs").KuytuFileCleaner.start();
    ChromeUtils.importESModule("chrome://browser/content/kuytu-watch.sys.mjs").KuytuWatch.start().catch(console.error);
    ChromeUtils.importESModule("chrome://browser/content/kuytu-tab-times.sys.mjs").KuytuTabTimes.start().catch(console.error);
    await ChromeUtils.importESModule("chrome://browser/content/kuytu-addon-guard.sys.mjs").KuytuAddonGuard.start();
  };

  // A download that was started in Prism itself appears when the user opens the panel.
  const refreshPrismDownloads = () => {
    document.addEventListener("popupshowing", event => {
      if (event.target.id !== "downloadsPanel") return;
      ChromeUtils.importESModule("chrome://browser/content/kuytu-prism.sys.mjs").KuytuPrism.watch();
    });
  };

  // The engine reads these when the title changes the next time; show the choice at once.
  const watchTitlePrefs = () => {
    const update = () => setTimeout(() => gBrowser.updateTitlebar(), 0);
    Services.prefs.addObserver("privacy.exposeContentTitleInWindow", update);
    window.addEventListener("unload", () => Services.prefs.removeObserver("privacy.exposeContentTitleInWindow", update), { once: true });
  };

  // All modes share one taskbar icon, so the window title names the mode.
  const nameMode = () => {
    const mode = {
      strict: turkish ? "Sıkı kip" : "Strict mode",
      pentest: turkish ? "Pentest kipi" : "Pentest mode",
    }[Services.env.get("KUYTU_MODE")];
    if (!mode) return;
    const title = gBrowser.getWindowTitleForBrowser;
    gBrowser.getWindowTitleForBrowser = browser => `${title.call(gBrowser, browser)} — ${mode}`;
    gBrowser.updateTitlebar();
  };

  Services.scriptloader.loadSubScript("chrome://browser/content/kuytu-split-view.js", window);
  Services.scriptloader.loadSubScript("chrome://browser/content/kuytu-reading-ui.js", window);
  Services.scriptloader.loadSubScript("chrome://browser/content/kuytu-tab-picker.js", window);
  Services.scriptloader.loadSubScript("chrome://browser/content/kuytu-menus.js", window);

  // Before the session comes back: a locked workspace must not appear even for a moment.
  const { KuytuWorkspaceGuard } = ChromeUtils.importESModule("chrome://browser/content/kuytu-workspace-guard.sys.mjs");
  KuytuWorkspaceGuard.attach(window);
  const { KuytuQuiet } = ChromeUtils.importESModule("chrome://browser/content/kuytu-quiet.sys.mjs");
  KuytuQuiet.start();
  // Before the first page loads, for a new profile.
  ChromeUtils.importESModule("chrome://browser/content/kuytu-features.sys.mjs").KuytuFeatures.start();

  window.addEventListener("load", () => {
    ChromeUtils.importESModule("chrome://browser/content/kuytu-look.sys.mjs").KuytuLook.watch(window);
    KuytuWorkspaceGuard.attachTabs(window);
    KuytuQuiet.attach(window);
    ChromeUtils.importESModule("chrome://browser/content/kuytu-container-folders.sys.mjs").KuytuContainerFolders.attach(window);
    ChromeUtils.importESModule("chrome://browser/content/kuytu-cookie-cleaner.sys.mjs").KuytuCookieCleaner.attach(window);
    ChromeUtils.importESModule("chrome://browser/content/kuytu-cookie-banners.sys.mjs").KuytuCookieBanners.attach(window);
    ChromeUtils.importESModule("chrome://browser/content/kuytu-peek.sys.mjs").KuytuPeek.attach(window);
    ChromeUtils.importESModule("chrome://browser/content/kuytu-media.sys.mjs").KuytuMedia.attach(window);
    ChromeUtils.importESModule("chrome://browser/content/kuytu-watch.sys.mjs").KuytuWatch.attach(window);
    ChromeUtils.importESModule("chrome://browser/content/kuytu-tab-tree.sys.mjs").KuytuTabTree.attach(window);
    ChromeUtils.importESModule("chrome://browser/content/kuytu-focus.sys.mjs").KuytuFocus.attach(window);
    ChromeUtils.importESModule("chrome://browser/content/kuytu-card.sys.mjs").KuytuCard.attach(window);
    ChromeUtils.importESModule("chrome://browser/content/kuytu-compact.sys.mjs").KuytuCompact.attach(window);
    ChromeUtils.importESModule("chrome://browser/content/kuytu-palette.sys.mjs").KuytuPalette.attach(window);
    ChromeUtils.importESModule("chrome://browser/content/kuytu-lockdown.sys.mjs").KuytuLockdown.start();
    ChromeUtils.importESModule("chrome://browser/content/kuytu-app-update.sys.mjs").KuytuAppUpdate.start();
    ChromeUtils.importESModule("chrome://browser/content/kuytu-theme-studio.sys.mjs").KuytuThemeStudio.attach(window);
    const syncDimSleeping = () => {
      document.documentElement.toggleAttribute("data-kuytu-dim-sleeping", Services.prefs.getBoolPref("kuytu.tabs.dimSleeping", true));
    };
    syncDimSleeping();
    Services.prefs.addObserver("kuytu.tabs.dimSleeping", syncDimSleeping);
    window.addEventListener("unload", () => Services.prefs.removeObserver("kuytu.tabs.dimSleeping", syncDimSleeping), { once: true });
    ChromeUtils.importESModule("chrome://browser/content/kuytu-break-mode.sys.mjs").KuytuBreakMode.attach(window);
    window.addEventListener("keydown", event => {
      if (!Services.prefs.getBoolPref("kuytu.smartCopy.enabled", true)) return;
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === "c") {
        const sel = window.getSelection?.()?.toString?.() || "";
        if (sel) return;
        const b = gBrowser.selectedBrowser;
        const spec = b?.currentURI?.spec || "";
        if (!/^https?:\/\//i.test(spec)) return;
        event.preventDefault();
        const { KuytuUrlCleaner } = ChromeUtils.importESModule("chrome://browser/content/kuytu-url-cleaner.sys.mjs");
        const clean = KuytuUrlCleaner.cleanUrl(spec);
        const text = event.altKey ? `[${(b.contentTitle || clean).replace(/[\[\]]/g, "")}](${clean})` : clean;
        Cc["@mozilla.org/widget/clipboardhelper;1"].getService(Ci.nsIClipboardHelper).copyString(text);
      }
    }, true);
    ChromeUtils.importESModule("chrome://browser/content/kuytu-tidy.sys.mjs");
    applyDefaultLayout();
    addPrivateWindowKey();
    ChromeUtils.importESModule("chrome://browser/content/kuytu-panic.sys.mjs").KuytuPanic.addKey(window);
    countGroupTabs();
    addGroupEditing();
    renewPreparedPage();
    addVerticalTabsItem();
    addSettingsItem("kuytu-site-permissions", turkish ? "Site izinleri" : "Site permissions", "permissions");
    addSettingsKey();
    addSettingsItem("kuytu-protections", turkish ? "Korumalar" : "Protections", "protections");
    addSettingsItem("kuytu-installed-apps", turkish ? "Kurulu uygulamalar" : "Installed apps", "apps");
    addMainMenuItems();
    watchTitlePrefs();
    refreshPrismDownloads();
    nameMode();
    addSecurityPanel().catch(error => console.error("Kuytu: the security panel did not open.", error));
    ChromeUtils.importESModule("chrome://browser/content/kuytu-site-search.sys.mjs").KuytuSiteSearch.attach(window);
    startGuards().catch(error => console.error("Kuytu: a protection did not start.", error));
    SessionStore.promiseAllWindowsRestored
      .then(() => ChromeUtils.importESModule("chrome://browser/content/kuytu-addon-move.sys.mjs").moveOldSettings())
      .catch(error => console.error("Kuytu: old add-on settings were not moved.", error));
    confirmBuiltinAddons().catch(error => console.error("Kuytu: add-on defaults were not saved.", error));
  }, { once: true });
}
