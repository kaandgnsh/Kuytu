/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* Split view with up to four tabs. gecko/patches/split-view-four-panes.patch lets the
 * engine hold more than two; this file adds the menus, the drop area and the dividers. */
{
  const MAX_PANES = 4;
  const TAB_DROP_TYPE = "application/x-moz-tabbrowser-tab";
  const turkish = Services.locale.appLocaleAsBCP47.startsWith("tr");
  const text = (tr, en) => (turkish ? tr : en);
  const hasRoom = (split, count = 1) => split && split.tabs.length + count <= MAX_PANES;

  /** Put tabs next to `base`: into its split view, or into a new one. */
  const splitWith = (base, tabs) => {
    if (base.splitview) base.splitview.addTabs(tabs);
    else gBrowser.addTabSplitView([base, ...tabs], { insertBefore: base });
  };

  /** Put these tabs into a new split view, in this order. A tab leaves its old one. */
  const openTogether = tabs => {
    for (const tab of tabs) if (tab.pinned) gBrowser.unpinTab(tab);
    gBrowser.addTabSplitView(tabs, { insertBefore: tabs[0] });
    if (!tabs.includes(gBrowser.selectedTab)) gBrowser.selectedTab = tabs[0];
  };
  window.KuytuSplitView = { MAX_PANES, open: openTogether };

  /** Open the page that lists the open tabs in a new pane; the tab picked there replaces it. */
  const addPane = split => {
    const tab = gBrowser.addTrustedTab("about:opentabs");
    split.addTabs([tab]);
    gBrowser.selectedTab = tab;
  };

  /** Take one tab out; the others stay together. */
  const leaveSplit = tab => {
    const split = tab.splitview;
    gBrowser.handleTabMove(tab, () => gBrowser.tabContainer.insertBefore(tab, split.nextElementSibling));
  };

  const menuItem = (id, label, command) => {
    const item = document.createXULElement("menuitem");
    item.id = id;
    item.setAttribute("label", label);
    item.addEventListener("command", command);
    return item;
  };

  const addTabMenuItems = () => {
    const menu = document.getElementById("tabContextMenu");
    const openInSplit = document.getElementById("context_moveTabToSplitView");
    // The split view on the screen, or else the last one that is not full.
    const targetSplit = count =>
      [gBrowser.activeSplitView, ...gBrowser.splitViews.toReversed()].find(split => hasRoom(split, count));
    const add = menuItem("kuytu-split-add", "", () => {
      const { contextTab, contextTabs } = TabContextMenu;
      if (contextTab.splitview) {
        addPane(contextTab.splitview);
        return;
      }
      const split = targetSplit(contextTabs.length);
      split.addTabs(contextTabs);
      if (split !== gBrowser.activeSplitView) gBrowser.selectedTab = contextTab;
    });
    const leave = menuItem("kuytu-split-leave", text("Bu sekmeyi ayrık görünümden çıkar", "Take this tab out of the split view"), () =>
      leaveSplit(TabContextMenu.contextTab));
    openInSplit.after(add, leave);
    menu.addEventListener("popupshowing", event => {
      if (event.target !== menu) return;
      const { contextTab, contextTabs } = TabContextMenu;
      const split = contextTab.splitview;
      const outside = contextTabs.every(tab => !tab.splitview && !tab.pinned);
      leave.hidden = !split || split.tabs.length < 3;
      add.hidden = split ? !hasRoom(split) : !outside || !targetSplit(contextTabs.length);
      add.setAttribute("label", split
        ? text("Ayrık görünüme sekme ekle", "Add a tab to the split view")
        : text("Var olan ayrık görünüme ekle", "Add to the existing split view"));
      // Firefox allows two selected tabs here.
      if (outside && contextTabs.length > 1) openInSplit.disabled = contextTabs.length > MAX_PANES;
    });
  };

  // The menu of the address bar button and of the small label on each pane.
  const addPaneMenuItems = () => {
    const menu = document.getElementById("split-view-menu");
    const add = menuItem("kuytu-split-menu-add", text("Sekme ekle", "Add a tab"), () => addPane(gBrowser.activeSplitView));
    menu.prepend(add);
    const close = menu.querySelector("[command=splitViewCmd_closeTabs]");
    menu.addEventListener("popupshowing", () => {
      const split = gBrowser.activeSplitView;
      add.hidden = !hasRoom(split);
      if (split?.tabs.length > 2) {
        close.removeAttribute("data-l10n-id");
        close.setAttribute("label", text("Hepsini kapat", "Close all tabs"));
      } else document.l10n.setAttributes(close, "split-view-menuitem-close-both-tabs");
    });
  };

  // Alt+click splits two tabs in Firefox; here it also adds to the split view on the screen.
  const addAltClick = () => {
    gBrowser.tabContainer.addEventListener("click", event => {
      const tab = event.target.closest?.(".tabbrowser-tab");
      if (!event.altKey || event.button || !tab || tab.splitview || tab.pinned || !hasRoom(gBrowser.activeSplitView)) return;
      if (event.target.closest(".tab-close-button, .tab-icon-overlay, .tab-audio-button")) return;
      event.stopPropagation();
      gBrowser.activeSplitView.addTabs([tab]);
    }, true);
  };

  // A tab dropped on the right edge of the page opens next to the page.
  const addDropArea = () => {
    const area = document.createElement("div");
    area.id = "kuytu-split-drop";
    area.hidden = true;
    gBrowser.tabbox.append(area);
    let previous = null;
    let dragged = null;
    let base = null;
    gBrowser.tabContainer.addEventListener("TabSelect", event => {
      previous = event.detail.previousTab;
    });
    gBrowser.tabContainer.addEventListener("dragstart", ({ target }) => {
      // The target is a text node when the drag starts on the title.
      const tab = (target.closest ? target : target.parentElement)?.closest(".tabbrowser-tab");
      if (!tab || tab.pinned || tab.splitview || tab.multiselected) return;
      // Pressing the mouse button on a tab already selected it.
      base = tab.selected ? previous : gBrowser.selectedTab;
      if (!base?.isConnected || base === tab || base.pinned || base.closing || (base.splitview && !hasRoom(base.splitview))) return;
      dragged = tab;
      area.textContent = text(`“${base.label}” ile yan yana aç`, `Open next to “${base.label}”`);
    });
    const show = () => {
      if (dragged) area.hidden = false;
    };
    gBrowser.tabpanels.addEventListener("dragenter", show, true);
    gBrowser.tabpanels.addEventListener("dragover", show, true);
    const finish = () => {
      area.hidden = true;
      area.classList.remove("over");
      dragged = null;
    };
    gBrowser.tabContainer.addEventListener("dragend", finish);
    area.addEventListener("dragover", event => {
      if (!dragged || event.dataTransfer.mozGetDataAt(TAB_DROP_TYPE, 0) !== dragged) return;
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = "move";
      area.classList.add("over");
    });
    area.addEventListener("dragleave", () => area.classList.remove("over"));
    area.addEventListener("drop", event => {
      if (!dragged) return;
      event.preventDefault();
      event.stopPropagation();
      const [target, tab] = [base, dragged];
      finish();
      // The drag must end before the tab moves in the tab bar.
      setTimeout(() => {
        if (target.isConnected && tab.isConnected) splitWith(target, [tab]);
      }, 0);
    });
  };

  // One divider per direction. Its place is a percentage, so it survives a new window size.
  const addDividers = () => {
    const panels = gBrowser.tabpanels;
    for (const [axis, label] of [
      ["x", text("Sol ve sağ bölmenin genişliğini ayarla", "Resize the left and right panes")],
      ["y", text("Üst ve alt bölmenin yüksekliğini ayarla", "Resize the upper and lower panes")],
    ]) {
      const divider = document.createElement("div");
      divider.className = "kuytu-pane-divider";
      divider.dataset.axis = axis;
      divider.tabIndex = 0;
      divider.setAttribute("role", "separator");
      divider.setAttribute("aria-orientation", axis === "x" ? "vertical" : "horizontal");
      divider.setAttribute("aria-label", label);
      divider.setAttribute("aria-valuemin", 20);
      divider.setAttribute("aria-valuemax", 80);
      let place = 50;
      const move = value => {
        place = Math.min(80, Math.max(20, value));
        panels.style.setProperty(`--kuytu-pane-${axis}`, `${place}%`);
        divider.setAttribute("aria-valuenow", Math.round(place));
      };
      move(place);
      divider.addEventListener("pointerdown", event => {
        if (event.button) return;
        divider.setPointerCapture(event.pointerId);
        divider.classList.add("dragging");
      });
      divider.addEventListener("pointermove", event => {
        if (!divider.hasPointerCapture(event.pointerId)) return;
        const box = panels.getBoundingClientRect();
        move(axis === "x"
          ? ((window.RTL_UI ? box.right - event.clientX : event.clientX - box.left) / box.width) * 100
          : ((event.clientY - box.top) / box.height) * 100);
      });
      divider.addEventListener("lostpointercapture", () => divider.classList.remove("dragging"));
      divider.addEventListener("dblclick", () => move(50));
      divider.addEventListener("keydown", event => {
        const step = { ArrowLeft: -2, ArrowUp: -2, ArrowRight: 2, ArrowDown: 2 }[event.key];
        if (!step) return;
        event.preventDefault();
        move(place + (window.RTL_UI && axis === "x" ? -step : step));
      });
      // The panel list keeps the selected panel by element, so extra children are safe.
      const selected = panels.selectedPanel;
      panels.append(divider);
      panels.selectedPanel = selected;
    }
  };

  window.addEventListener("load", () => {
    window.windowUtils.loadSheetUsingURIString("chrome://browser/content/kuytu-split-view.css", window.windowUtils.AUTHOR_SHEET);
    addTabMenuItems();
    addPaneMenuItems();
    addAltClick();
    addDropArea();
    addDividers();
    // A tab that moves to another process, for example after a restart, loses the link to
    // the small address label of its pane, which then stays at "about:blank".
    gBrowser.tabContainer.addEventListener("TabRemotenessChange", ({ target: tab }) => {
      if (tab.splitview) document.getElementById(tab.linkedPanel)?.querySelector("split-view-footer")?.setTab(tab);
    });
    // Closing a pane keeps the others on the screen.
    gBrowser.tabContainer.addEventListener("TabClose", ({ target: tab }) => {
      const others = tab.splitview?.tabs.filter(other => other !== tab && !other.closing) ?? [];
      if (tab.selected && others.length > 1) {
        gBrowser.selectedTab = others[Math.min(tab.splitview.tabs.indexOf(tab), others.length - 1)];
      }
    });
  }, { once: true });
}
