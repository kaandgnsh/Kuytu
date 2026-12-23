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
      button("kuytu-appmenu-import", turkish ? "Başka tarayıcıdan veri aktar…" : "Import from another browser…", () =>
        document.getElementById("kuytu-import-browser-data").doCommand())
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

  const addWindowItem = (id, label, name) => {
    const item = document.createXULElement("menuitem");
    item.id = id;
    item.setAttribute("label", label);
    item.addEventListener("command", () => {
      const open = Services.wm.getMostRecentWindow(`kuytu:${name}`);
      if (open) {
        open.focus();
        return;
      }
      window.openDialog(`chrome://browser/content/kuytu-${name}.xhtml`, "_blank",
        "chrome,dialog=no,resizable,centerscreen,width=760,height=560");
    });
    document.getElementById("menu_ToolsPopup").append(item);
  };

  // Each module starts once, whichever window opens first.
  const startGuards = async () => {
    ChromeUtils.importESModule("chrome://browser/content/kuytu-paste-guard.sys.mjs").KuytuPasteGuard.start();
    await ChromeUtils.importESModule("chrome://browser/content/kuytu-addon-guard.sys.mjs").KuytuAddonGuard.start();
  };

  // The engine reads these when the title changes the next time; show the choice at once.
  const watchTitlePrefs = () => {
    const update = () => setTimeout(() => gBrowser.updateTitlebar(), 0);
    Services.prefs.addObserver("privacy.exposeContentTitleInWindow", update);
    window.addEventListener("unload", () => Services.prefs.removeObserver("privacy.exposeContentTitleInWindow", update), { once: true });
  };

  window.addEventListener("load", () => {
    applyDefaultLayout();
    addVerticalTabsItem();
    addWindowItem("kuytu-site-permissions", turkish ? "Site izinleri" : "Site permissions", "permissions");
    addWindowItem("kuytu-protections", turkish ? "Korumalar" : "Protections", "protections");
    addMainMenuItems();
    watchTitlePrefs();
    startGuards().catch(error => console.error("Kuytu: a protection did not start.", error));
    confirmBuiltinAddons().catch(error => console.error("Kuytu: add-on defaults were not saved.", error));
  }, { once: true });
}
