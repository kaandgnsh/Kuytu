/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* The reading panel in a browser window: its place in the side bar, menus, keys and the
 * symbol for feeds in the address bar. */
{
  const COMMAND = "viewKuytuReadingSidebar";
  const PAGE = "chrome://browser/content/kuytu-reading.html";
  const turkish = Services.locale.appLocaleAsBCP47.startsWith("tr");
  const text = (tr, en) => (turkish ? tr : en);
  // about:kuytu-hafiza must be known before the session of the last time opens its tabs.
  const { canKeep, KuytuReading, pageAddress } = ChromeUtils.importESModule("chrome://browser/content/kuytu-reading.sys.mjs");
  const lazy = {};
  ChromeUtils.defineESModuleGetters(lazy, {
    KuytuFeeds: "chrome://browser/content/kuytu-feeds.sys.mjs",
    KuytuReadLater: "chrome://browser/content/kuytu-read-later.sys.mjs",
    PageActions: "resource:///modules/PageActions.sys.mjs",
  });

  const open = async view => {
    KuytuReading.view = view;
    await SidebarController.show(COMMAND);
    Services.obs.notifyObservers(null, "kuytu-reading-show", view);
  };
  const toggle = () => SidebarController.toggle(COMMAND);

  /** The little note under the menu button. The engine knows only its own sentences. */
  const note = (message, good) => {
    ConfirmationHint.show(document.getElementById("PanelUI-menu-button"), "confirmation-hint-page-bookmarked", { hideCheckmark: !good });
    const node = ConfirmationHint._message;
    node.removeAttribute("data-l10n-id");
    node.textContent = message;
  };

  const save = async tabs => {
    let saved = 0;
    for (const { linkedBrowser } of tabs) {
      if (await lazy.KuytuReadLater.save(linkedBrowser).catch(console.error)) saved++;
    }
    if (saved) note(saved > 1 ? text(`${saved} sayfa sonra okunacak`, `${saved} pages saved for later`) : text("Sonra okunacak", "Saved for later"), true);
    else note(text("Bu sayfa kaydedilemez", "This page cannot be saved"), false);
  };

  const addSidebar = () => {
    const label = text("Okuma ve hafıza", "Reading and memory");
    const sidebar = {
      url: PAGE, menuId: "menu_kuytuReadingSidebar", title: label, label, keyId: "kuytu-key-reading",
      iconUrl: "chrome://browser/skin/reader-mode.svg",
    };
    SidebarController.sidebars.set(COMMAND, sidebar);
    const item = SidebarController.createMenuItem(COMMAND, sidebar);
    item.setAttribute("label", label);
    document.getElementById("viewSidebarMenu").append(item);
  };

  const addKeys = () => {
    const keys = document.createXULElement("keyset");
    for (const [id, letter, command] of [["kuytu-key-reading", "F", toggle], ["kuytu-key-read-later", "L", () => save([gBrowser.selectedTab])]]) {
      const key = document.createXULElement("key");
      key.id = id;
      key.setAttribute("key", letter);
      key.setAttribute("modifiers", "accel,shift");
      key.addEventListener("command", command);
      keys.append(key);
    }
    document.documentElement.append(keys);
  };

  const menuItem = (kind, id, label, key, command) => {
    const item = document.createXULElement(kind);
    item.id = id;
    item.setAttribute("label", label);
    if (key) item.setAttribute("key", key);
    item.addEventListener("command", command);
    return item;
  };

  const addMenus = () => {
    const label = text("Sonra oku", "Read later");
    const pageItem = menuItem("menuitem", "kuytu-context-read-later", label, "kuytu-key-read-later", () => save([gBrowser.selectedTab]));
    const pageMenu = document.getElementById("contentAreaContextMenu");
    const savePage = document.getElementById("context-savepage");
    savePage.before(pageItem);
    const setDisabled = async (item, browsers) => {
      const usable = await Promise.all(browsers.map(canKeep));
      item.toggleAttribute("disabled", !usable.some(Boolean));
    };
    pageMenu.addEventListener("popupshowing", event => {
      if (event.target !== pageMenu) return;
      pageItem.hidden = !KuytuReading.isOn("later") || savePage.hidden || !pageAddress(gBrowser.selectedBrowser);
      if (!pageItem.hidden) setDisabled(pageItem, [gBrowser.selectedBrowser]).catch(console.error);
    });

    const chosen = () => (TabContextMenu.contextTab.multiselected ? gBrowser.selectedTabs : [TabContextMenu.contextTab]);
    const tabItem = menuItem("menuitem", "kuytu-tab-read-later", label, "", () => save(chosen()));
    document.getElementById("context_bookmarkTab").after(tabItem);
    const tabMenu = document.getElementById("tabContextMenu");
    tabMenu.addEventListener("popupshowing", event => {
      if (event.target !== tabMenu) return;
      tabItem.hidden = !KuytuReading.isOn("later");
      if (!tabItem.hidden && TabContextMenu.contextTab) setDisabled(tabItem, chosen().map(({ linkedBrowser }) => linkedBrowser)).catch(console.error);
    });

    const anchor = window.PanelMultiView.getViewNode(document, "appMenu-translate-button");
    const main = menuItem("toolbarbutton", "kuytu-appmenu-reading", text("Okuma ve hafıza", "Reading and memory"), "kuytu-key-reading", toggle);
    main.className = "subviewbutton";
    anchor?.after(main);
  };

  /** The symbol shows that the page has a feed; a click opens the panel, where the user follows it. */
  const showFeedSymbol = async win => {
    const action = lazy.PageActions.actionForID("kuytu-feeds");
    const browser = win.gBrowser?.selectedBrowser;
    if (!action || !browser) return;
    const visible = KuytuReading.isOn("feeds") && lazy.KuytuFeeds.offeredBy(browser).length > 0 && await canKeep(browser);
    if (browser === win.gBrowser?.selectedBrowser) action.setDisabled(!visible, win);
  };

  const addFeedSymbol = () => {
    if (!lazy.PageActions.actionForID("kuytu-feeds")) {
      lazy.PageActions.addAction(new lazy.PageActions.Action({
        id: "kuytu-feeds", title: text("Bu sayfanın akışını takip et", "Follow the feed of this page"),
        iconURL: "chrome://global/skin/icons/newsfeed.svg", pinnedToUrlbar: true, disabled: true, disablePrivateBrowsing: true,
        onCommand: event => event.target.documentGlobal.dispatchEvent(new CustomEvent("KuytuShowFeeds")),
        onLocationChange: win => { showFeedSymbol(win).catch(console.error); },
      }));
    }
    const update = browser => { if (browser === gBrowser.selectedBrowser) showFeedSymbol(window).catch(console.error); };
    Services.obs.addObserver(update, "kuytu-feeds-found");
    window.addEventListener("unload", () => Services.obs.removeObserver(update, "kuytu-feeds-found"), { once: true });
  };

  window.addEventListener("KuytuShowFeeds", () => open("feeds"));
  window.addEventListener("load", () => {
    addKeys();
    addSidebar();
    addMenus();
    KuytuReading.start();
    KuytuReading.onSwitch(window, () => {
      document.getElementById("kuytu-key-read-later").toggleAttribute("disabled", !KuytuReading.isOn("later"));
      if (lazy.PageActions.actionForID("kuytu-feeds")) showFeedSymbol(window).catch(console.error);
    });
    const ready = subject => {
      if (subject !== window) return;
      Services.obs.removeObserver(ready, "browser-delayed-startup-finished");
      addFeedSymbol();
    };
    Services.obs.addObserver(ready, "browser-delayed-startup-finished");
  }, { once: true });
}
