/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* The context menus of Kuytu. Firefox fills its own menus as always; when one opens, this file
 * puts the entries in the order of kuytu-menu-layout.sys.mjs and gives them shorter names. When the
 * menu closes, everything goes back, so Firefox and the add-ons always find what they expect. */
{
  const ENABLED_PREF = "kuytu.menus.enabled";
  const { LAYOUTS, LINK_GROUP, MORE, plan, wordsFor } = ChromeUtils.importESModule("chrome://browser/content/kuytu-menu-layout.sys.mjs");
  const { KuytuQuiet } = ChromeUtils.importESModule("chrome://browser/content/kuytu-quiet.sys.mjs");
  const turkish = Services.locale.appLocaleAsBCP47.startsWith("tr");
  const text = (tr, en) => (turkish ? tr : en);
  const byId = id => document.getElementById(id);

  const element = (type, id, label, command) => {
    const node = document.createXULElement(type);
    node.id = id;
    const at = label.indexOf("&");
    node.setAttribute("label", label.replace("&", ""));
    if (at >= 0) node.setAttribute("accesskey", label[at + 1]);
    if (command) node.addEventListener("command", command);
    return node;
  };

  /* Entries of Kuytu. They are also there when the menus of Firefox are chosen. */

  const { KuytuTabPicker, KuytuSplitView } = window;
  const GROUP = text("Açık sekmelerden gr&up oluştur…", "Group &from open tabs…");
  const SPLIT = text("Açık sekmeler&i yan yana aç…", "Open tabs s&ide by side…");

  const OPEN_IN_GROUP = text("G&rupta aç", "Open in &group");
  const NEW_GROUP = text("&Yeni grup", "&New group");

  const canGroup = () => gBrowser._tabGroupsEnabled;
  const canSplit = () => Services.prefs.getBoolPref("browser.tabs.splitView.enabled", false);
  const isSeen = group => group.tabs.some(tab => !tab.hidden);
  // A pinned tab would lose its pin. The panel says so.
  const splitsAtOnce = tabs => tabs.length > 1 && tabs.length <= KuytuSplitView.MAX_PANES && !tabs.some(tab => tab.pinned);

  /** In the tab bar, chosen tabs need no panel. */
  const fromBar = kind => {
    const chosen = gBrowser.selectedTabs;
    if (kind === "group" && chosen.length > 1) KuytuTabPicker.group(chosen, { ask: true });
    else if (kind === "split" && splitsAtOnce(chosen)) KuytuSplitView.open(chosen);
    else KuytuTabPicker.open(kind, { chosen, anchor: gBrowser.selectedTab });
  };

  const addTabEntries = () => {
    const pick = kind => {
      const { contextTab, contextTabs } = TabContextMenu;
      if (kind === "group" && contextTabs.length > 1) KuytuTabPicker.group(contextTabs, { ask: true });
      else KuytuTabPicker.open(kind, { chosen: contextTabs, anchor: contextTab });
    };
    byId("context_moveTabToGroup").after(element("menuitem", "kuytu-tabs-to-group", GROUP, () => pick("group")));
    byId("context_moveTabToSplitView").after(element("menuitem", "kuytu-tabs-to-split", SPLIT, () => pick("split")));
    byId("toolbar-context-openANewTab").after(
      element("menuitem", "kuytu-bar-group", GROUP, () => fromBar("group")),
      element("menuitem", "kuytu-bar-split", SPLIT, () => fromBar("split"))
    );
    byId("context_reopenInContainer").after(element("menuitem", "kuytu-tab-quiet", "", () => KuytuQuiet.entryFor(TabContextMenu.contextTab)?.toggle()));
    // The list of all tabs is still a template here.
    const last = byId("allTabsMenu-container")?.content.getElementById("allTabsMenu-containerTabsButton");
    const button = (id, label, kind) => {
      const node = element("toolbarbutton", id, label.replace("&", ""), () =>
        KuytuTabPicker.open(kind, { chosen: gBrowser.selectedTabs, anchor: byId("alltabs-button") }));
      node.className = "subviewbutton";
      return node;
    };
    last?.after(button("kuytu-all-tabs-group", GROUP, "group"), button("kuytu-all-tabs-split", SPLIT, "split"));
  };

  const setLabel = (item, label) => {
    item.setAttribute("label", label.replace("&", ""));
    item.setAttribute("accesskey", label[label.indexOf("&") + 1]);
  };

  /** Runs after Firefox has filled the menu. */
  const update = {
    tabContextMenu() {
      const { contextTab, contextTabs } = TabContextMenu;
      const several = contextTabs.length > 1;
      const enough = KuytuTabPicker.choices().length > 1;
      const toGroup = byId("kuytu-tabs-to-group");
      toGroup.hidden = !canGroup();
      toGroup.disabled = !several && !enough;
      setLabel(toGroup, several ? text(`Yeni gr&up (${contextTabs.length} sekme)`, `New gro&up (${contextTabs.length} tabs)`) : GROUP);
      if (several) byId("context_moveTabToNewGroup").hidden = true;
      const direct = byId("context_moveTabToSplitView");
      const toSplit = byId("kuytu-tabs-to-split");
      toSplit.hidden = !canSplit() || !!contextTab.splitview || (several && !direct.hidden && !direct.disabled);
      toSplit.disabled = !enough;
      const quiet = several ? null : KuytuQuiet.entryFor(contextTab);
      const mark = byId("kuytu-tab-quiet");
      mark.hidden = !quiet;
      if (quiet) mark.setAttribute("label", quiet.label);
      // The groups of other workspaces are out of sight.
      for (const item of byId("context_moveTabToGroupPopupMenu").querySelectorAll(":scope > [tab-group-id]")) {
        const group = gBrowser.getTabGroupById(item.getAttribute("tab-group-id"));
        item.hidden = !!group && !isSeen(group);
      }
    },
    "toolbar-context-menu"() {
      const outside = byId("toolbar-context-openANewTab").hidden;
      const chosen = gBrowser.selectedTabs;
      const enough = KuytuTabPicker.choices().length > 1;
      const [group, split] = [byId("kuytu-bar-group"), byId("kuytu-bar-split")];
      group.hidden = outside || !canGroup();
      split.hidden = outside || !canSplit();
      group.disabled = split.disabled = !enough;
      setLabel(group, chosen.length > 1 ? text("Seçili sekmelerden gr&up oluştur", "Group the &selected tabs") : GROUP);
      setLabel(split, splitsAtOnce(chosen)
        ? text("Seçili sekmeler&i yan yana aç", "Open the selected tabs s&ide by side") : SPLIT);
    },
  };

  /* Bookmarks: open in a group. */

  /** Runs `open` and returns the tab that it opened in this window. */
  const catchTab = open => {
    let tab = null;
    const found = ({ target }) => { tab = target; };
    gBrowser.tabContainer.addEventListener("TabOpen", found, { once: true });
    open();
    gBrowser.tabContainer.removeEventListener("TabOpen", found);
    return tab;
  };

  const addBookmarkGroups = () => {
    const menu = element("menu", "placesContext_kuytu-group", OPEN_IN_GROUP);
    menu.setAttribute("selection-type", "single");
    menu.setAttribute("node-type", "link");
    const popup = document.createXULElement("menupopup");
    menu.append(popup);
    byId("placesContext_open:newtab").after(menu);
    popup.addEventListener("popupshowing", () => {
      const groups = canGroup() ? gBrowser.getAllTabGroups({ sortByLastSeenActive: true }).filter(isSeen) : [];
      popup.replaceChildren(
        element("menuitem", "", NEW_GROUP),
        ...(groups.length ? [document.createXULElement("menuseparator")] : []),
        ...groups.map(group => TabContextMenu._createTabGroupMenuItem(group, false))
      );
    });
    popup.addEventListener("command", ({ target }) => {
      const trigger = PlacesUIUtils.lastContextMenuTriggerNode;
      const node = PlacesUIUtils.getViewForNode(trigger)?.selectedNode || trigger;
      const tab = catchTab(() => PlacesUIUtils._openNodeIn(node, "tab", window));
      if (!tab) return;
      const group = gBrowser.getTabGroupById(target.getAttribute("tab-group-id"));
      if (group) group.addTabs([tab]);
      else KuytuTabPicker.group([tab], { ask: true });
    });
  };

  /* Order and words. */

  /** Gives the texts in `root` the words of Kuytu. Returns what undoes it. */
  const rename = root => {
    const changed = [];
    for (const node of root.querySelectorAll("[data-l10n-id]")) {
      const id = node.getAttribute("data-l10n-id");
      const words = wordsFor(id, JSON.parse(node.getAttribute("data-l10n-args") || "null"), turkish);
      if (!words) continue;
      const isText = node.localName === "h1";
      changed.push({ node, id, words, isText, old: ["label", "accesskey"].map(name => [name, node.getAttribute(name)]) });
      node.removeAttribute("data-l10n-id");
    }
    const apply = () => {
      for (const { node, words, isText } of changed) {
        if (isText) node.textContent = words.label;
        else for (const name of ["label", "accesskey"]) if (node.getAttribute(name) !== words[name]) node.setAttribute(name, words[name]);
      }
    };
    apply();
    // A translation of Firefox that was already on its way would come after this.
    root.addEventListener("popupshown", event => { if (event.target === root) apply(); }, { once: true });
    return () => {
      for (const { node, id, old, isText } of changed) {
        for (const [name, value] of isText ? [] : old) {
          if (value === null) node.removeAttribute(name);
          else node.setAttribute(name, value);
        }
        if (!node.hasAttribute("data-l10n-id")) node.setAttribute("data-l10n-id", id);
      }
    };
  };

  /** Hides separators without an entry on both sides, and an empty submenu "More". */
  const tidy = popup => {
    // Written once at the end: a value that changes back and forth would call the observer forever.
    const separators = new Map();
    let last = null;
    let filled = false;
    const set = (node, hidden) => { if (node.hidden !== hidden) node.hidden = hidden; };
    for (const node of popup.children) {
      if (node.classList.contains("kuytu-gone")) continue;
      if (node.localName === "menuseparator") {
        separators.set(node, true);
        if (filled) last = node;
      } else {
        if (node.id === MORE) set(node, !tidy(node.menupopup));
        if (node.hidden) continue;
        if (last) separators.set(last, false);
        last = null;
        filled = true;
      }
    }
    for (const [node, hidden] of separators) set(node, hidden);
    return filled;
  };

  /** The groups in the submenu of the add-on get their colors. The add-on has its own language setting. */
  const dressGroups = menu => {
    setLabel(menu, OPEN_IN_GROUP);
    const fresh = menu.querySelector(`#${LINK_GROUP}-new`);
    if (fresh) setLabel(fresh, NEW_GROUP);
    const { global } = ChromeUtils.importESModule("resource://gre/modules/ExtensionParent.sys.mjs").ExtensionParent.apiManager;
    for (const group of gBrowser.getAllTabGroups()) {
      const item = menu.querySelector(`#${CSS.escape(`${LINK_GROUP}-${global.getExtTabGroupIdForInternalTabGroupId(group.id)}`)}`);
      if (!item) continue;
      const colored = TabContextMenu._createTabGroupMenuItem(group, false);
      item.className = colored.className;
      item.style.cssText = colored.style.cssText;
    }
  };

  const demoted = {
    // The questions for the model are about the selected text first, and about the page second.
    contentAreaContextMenu: () => (window.gContextMenu?.isContentSelected ? [] : ["context-ask-chat"]),
    tabContextMenu() {
      const { contextTab, contextTabs } = TabContextMenu;
      return [
        ...(contextTabs.length > 1 ? [] : ["context_moveTabToSplitView"]),
        ...(contextTab.soundPlaying || contextTab.muted ? [] : ["context_toggleMuteTab", "context_toggleMuteSelectedTabs"]),
      ];
    },
    // On the empty bookmark bar these two are what one looks for.
    placesContext: () => (["placesContext_deleteBookmark", "placesContext_deleteFolder"].some(id => !byId(id).hidden)
      ? ["placesContext_new:bookmark", "placesContext_new:folder"] : []),
  };

  const open = new Map();

  const arrange = menu => {
    const layout = LAYOUTS[menu.id];
    if (layout.only && byId(layout.only).hidden) return;
    const children = [...menu.children];
    const more = element("menu", MORE, text("Di&ğer", "Mor&e"));
    more.append(document.createXULElement("menupopup"));
    const lifted = menu.id === "contentAreaContextMenu" ? byId(LINK_GROUP) : null;
    const home = lifted?.parentNode;
    if (lifted) dressGroups(lifted);
    // The menu of the bookmarks also holds a script.
    const nodes = [...children.filter(node => node.localName !== "script"), more, ...(lifted && home !== menu ? [lifted] : [])];
    const { first, more: rest, gone } = plan(nodes, layout, demoted[menu.id]?.());
    // A class and not "hidden": Firefox shows some of them again while the menu is open.
    for (const node of gone) node.classList.add("kuytu-gone");
    for (const node of menu.querySelectorAll(":scope > .badge-new")) {
      node.classList.remove("badge-new");
      node.removeAttribute("badge");
    }
    const separators = [];
    const fill = (popup, groups) => {
      const all = document.createDocumentFragment();
      for (const group of groups) {
        if (!group.length) continue;
        separators.push(document.createXULElement("menuseparator"));
        all.append(...group, separators.at(-1));
      }
      popup.append(all);
    };
    fill(more.firstElementChild, rest);
    fill(menu, first);
    menu.append(...gone);
    // Such an entry would close only the submenu.
    const single = [...more.querySelectorAll("[closemenu=single]")];
    for (const node of single) node.removeAttribute("closemenu");
    const undoNames = rename(menu);
    tidy(menu);
    // Some entries appear later, for example the saved passwords.
    const observer = new MutationObserver(() => tidy(menu));
    observer.observe(menu, { attributes: true, attributeFilter: ["hidden"], childList: true, subtree: true });
    open.set(menu, () => {
      observer.disconnect();
      undoNames();
      for (const node of single) node.setAttribute("closemenu", "single");
      if (lifted && home !== menu) home.append(lifted);
      // An add-on has already taken its entries away.
      menu.append(...children.filter(node => node.isConnected));
      for (const node of [more, ...separators]) node.remove();
      for (const node of gone) node.classList.remove("kuytu-gone");
    });
  };

  const restore = menu => {
    open.get(menu)?.();
    open.delete(menu);
  };

  const onShowing = event => {
    const menu = event.target;
    if (event.defaultPrevented) return;
    if (menu.parentNode === gBrowser.tabGroupMenu) {
      restore(menu);
      if (Services.prefs.getBoolPref(ENABLED_PREF, true)) open.set(menu, rename(menu));
      return;
    }
    if (!Object.hasOwn(LAYOUTS, menu.id)) return;
    restore(menu);
    update[menu.id]?.();
    if (Services.prefs.getBoolPref(ENABLED_PREF, true)) arrange(menu);
  };

  window.addEventListener("load", () => {
    window.windowUtils.loadSheetUsingURIString("chrome://browser/content/kuytu-menus.css", window.windowUtils.AUTHOR_SHEET);
    addTabEntries();
    addBookmarkGroups();
    // At the window the event comes after all listeners of the menu itself.
    window.addEventListener("popupshowing", onShowing);
    window.addEventListener("popuphidden", ({ target }) => restore(target));
  }, { once: true });
}
