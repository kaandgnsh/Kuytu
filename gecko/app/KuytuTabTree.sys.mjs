/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Vertical tabs as a tree: a tab that was opened from another one stands below it, one step in.
 * The order of the tabs stays the one of the browser; the tree only shows it. */

import { SessionStore } from "resource:///modules/sessionstore/SessionStore.sys.mjs";

const PREF = "kuytu.tabs.tree";
const ID = "kuytu-tree-id";
const PARENT = "kuytu-tree-parent";
const CLOSED = "kuytu-tree-closed";
const MAX_DEPTH = 6;
const say = (tr, en) => (Services.locale.appLocaleAsBCP47.startsWith("tr") ? tr : en);

/** Work out the tree from the order. `items` are [{ id, parent, closed, place }]. A tab belongs to its
 *  parent only while it stands right below it, so a tab that is dragged away leaves the tree.
 *  Returns for each item { depth, below, hidden }: how many tabs stand below it, and whether one
 *  above it is folded. */
export function arrange(items) {
  const above = [];
  return items.map(({ id, parent, closed, place }) => {
    const at = parent ? above.findLastIndex(one => one.id === parent && one.place === place) : -1;
    above.length = at + 1;
    const row = { depth: above.length, below: 0, hidden: above.some(one => one.closed) };
    for (const one of above) one.row.below++;
    above.push({ id, closed, place, row });
    return row;
  });
}

const get = (tab, name) => SessionStore.getCustomTabValue(tab, name);
const set = (tab, name, value) => (value ? SessionStore.setCustomTabValue(tab, name, value) : SessionStore.deleteCustomTabValue(tab, name));

function idOf(tab) {
  if (!get(tab, ID)) set(tab, ID, Services.uuid.generateUUID().toString().slice(1, 9));
  return get(tab, ID);
}

const isOn = () => Services.prefs.getBoolPref(PREF, true);

export const KuytuTabTree = {
  /** The tabs below a tab, as the tree shows them. */
  below(tab) {
    const tabs = tab.documentGlobal.gBrowser.visibleTabs;
    const at = tabs.indexOf(tab);
    return at < 0 || !isOn() ? [] : tabs.slice(at + 1, at + 1 + (tab.kuytuBelow ?? 0));
  },

  attach(window) {
    if (!window.toolbar.visible) return;
    const { document, gBrowser } = window;
    const { tabContainer } = gBrowser;
    window.windowUtils.loadSheetUsingURIString("chrome://browser/content/kuytu-tab-tree.css", window.windowUtils.AUTHOR_SHEET);

    const read = tabs => arrange(tabs.map(tab => ({
      id: get(tab, ID), parent: isOn() && !tab.pinned ? get(tab, PARENT) : "", closed: !!get(tab, CLOSED), place: tab.pinned ? "pinned" : tab.group?.id ?? "",
    })));
    const opened = new Set();
    const moved = new Set();
    /** The browser puts a new tab beside the last one that the same page opened, or beside the current
     *  one. Here it goes below the whole branch, so that it does not cut tabs from their parent. */
    const place = tab => {
      const all = gBrowser.visibleTabs;
      const tabs = all.filter(other => other !== tab);
      if (!tabContainer.verticalMode || tab.closing || tab.splitview) return;
      const rows = read(tabs);
      const parent = get(tab, PARENT);
      let top = parent ? tabs.findIndex(other => get(other, ID) === parent) : all.indexOf(tab);
      if (!parent && rows[top]?.depth) while (rows[top].depth) top--;
      else if (!parent) return;
      const last = tabs[top + rows[top]?.below];
      if (last && !last.splitview && all[all.indexOf(tab) - 1] !== last) gBrowser.moveTabAfter(tab, last);
    };
    const show = () => {
      for (const tab of opened) place(tab);
      opened.clear();
      const tabs = gBrowser.visibleTabs;
      const rows = read(tabs);
      tabs.forEach((tab, index) => {
        const { depth, below, hidden } = rows[index];
        tab.kuytuBelow = below;
        // Dragged out of its branch: it does not go back when the tabs between them close.
        if (!depth && moved.has(tab) && isOn() && !tab.pinned) set(tab, PARENT, "");
        if (depth) tab.style.setProperty("--kuytu-depth", Math.min(depth, MAX_DEPTH));
        else tab.style.removeProperty("--kuytu-depth");
        tab.toggleAttribute("kuytu-below-folded", hidden);
        let fold = tab.querySelector(".kuytu-fold");
        if (!below) {
          fold?.remove();
          return;
        }
        if (!fold) {
          fold = document.createElement("span");
          fold.className = "kuytu-fold";
          tab.querySelector(".tab-content").prepend(fold);
        }
        const closed = !!get(tab, CLOSED);
        fold.classList.toggle("closed", closed);
        fold.textContent = closed ? below : "";
        fold.title = closed ? say(`${below} alt sekmeyi göster`, `Show ${below} tabs below`) : say("Alt sekmeleri katla", "Fold the tabs below");
      });
      moved.clear();
    };
    let waiting = false;
    const refresh = () => {
      if (waiting) return;
      waiting = true;
      window.requestAnimationFrame(() => {
        waiting = false;
        show();
      });
    };

    // A session that comes back has its own order.
    let restoring = false;
    window.addEventListener("SSWindowStateBusy", () => { restoring = true; });
    window.addEventListener("SSWindowStateReady", () => { restoring = false; });

    tabContainer.addEventListener("TabOpen", ({ target }) => {
      // Only a tab that a page opened belongs below it; a new empty tab starts for itself.
      const parent = target.openerTab;
      if (isOn()) {
        if (parent && !parent.pinned && !get(target, PARENT)) set(target, PARENT, idOf(parent));
        if (!restoring) opened.add(target);
      }
      refresh();
    });
    tabContainer.addEventListener("TabClose", ({ target }) => {
      const id = get(target, ID);
      const next = get(target, PARENT);
      if (id) for (const tab of gBrowser.tabs) if (get(tab, PARENT) === id) set(tab, PARENT, next);
      refresh();
    });
    // Whoever reaches a folded tab with the keyboard or from a list wants to see it.
    tabContainer.addEventListener("TabSelect", ({ target }) => {
      if (!target.hasAttribute("kuytu-below-folded")) return;
      const tabs = gBrowser.visibleTabs;
      tabs.slice(0, tabs.indexOf(target)).filter(tab => this.below(tab).includes(target)).forEach(tab => set(tab, CLOSED, ""));
      refresh();
    });
    tabContainer.addEventListener("TabMove", ({ target }) => {
      if (!restoring) moved.add(target);
      refresh();
    });
    for (const type of ["TabPinned", "TabUnpinned", "TabShow", "TabHide", "TabGrouped", "TabUngrouped", "SSTabRestoring"]) tabContainer.addEventListener(type, refresh);
    for (const type of ["mousedown", "click", "dblclick"]) {
      tabContainer.addEventListener(type, event => {
        const fold = event.target.closest?.(".kuytu-fold");
        if (!fold || event.button) return;
        // The tab must not be selected or dragged.
        event.preventDefault();
        event.stopPropagation();
        if (type !== "click") return;
        const tab = fold.closest(".tabbrowser-tab");
        const close = !get(tab, CLOSED);
        set(tab, CLOSED, close ? "1" : "");
        if (close && this.below(tab).includes(gBrowser.selectedTab)) gBrowser.selectedTab = tab;
        refresh();
      }, true);
    }

    const item = document.createXULElement("menuitem");
    item.id = "kuytu-tree-close";
    item.addEventListener("command", () => {
      const tab = window.TabContextMenu.contextTab;
      gBrowser.removeTabs([tab, ...this.below(tab)]);
    });
    document.getElementById("context_closeTab").after(item);
    const menu = document.getElementById("tabContextMenu");
    menu.addEventListener("popupshowing", event => {
      if (event.target !== menu) return;
      const { contextTab } = window.TabContextMenu;
      const count = tabContainer.verticalMode && contextTab ? this.below(contextTab).length : 0;
      item.hidden = !count;
      item.setAttribute("label", say(`Alt sekmeleriyle kapat (${count + 1})`, `Close with the tabs below (${count + 1})`));
    });

    Services.prefs.addObserver(PREF, refresh);
    window.addEventListener("unload", () => Services.prefs.removeObserver(PREF, refresh), { once: true });
    refresh();
  },
};
