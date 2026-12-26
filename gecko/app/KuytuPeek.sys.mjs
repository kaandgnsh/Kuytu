/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Quick look: Shift+click opens a link in a frame over the page. Esc closes it, Alt+Enter keeps it.
 * The frame is an ordinary tab, so its container, its connection and every guard work as always;
 * only its panel is drawn smaller, over a still picture of the page that it came from. */

import { ClickHandlerParent } from "resource:///actors/ClickHandlerParent.sys.mjs";

const PREF = "kuytu.peek.enabled";
const HTML = "http://www.w3.org/1999/xhtml";
const say = (tr, en) => (Services.locale.appLocaleAsBCP47.startsWith("tr") ? tr : en);

let isPeekClick = false;
let isPatched = false;
// Map(tab -> elements that were added to its panel)
const open = new WeakMap();

const wantsPeek = data =>
  data.shiftKey && !data.ctrlKey && !data.altKey && !data.metaKey && data.button === 0 && Services.prefs.getBoolPref(PREF, true);

/** Turn the frame into an ordinary tab. The page is not loaded again. */
function keep(tab) {
  const parts = open.get(tab);
  if (!parts) return;
  open.delete(tab);
  parts.panel.removeAttribute("kuytu-peek");
  for (const part of parts.added) part.remove();
}

function show(tab, parent) {
  const { documentGlobal: window, ownerDocument: document } = tab;
  const panel = tab.linkedBrowser.closest(".browserSidebarContainer");
  const make = (name, className, text) => {
    const element = document.createElementNS(HTML, name);
    element.className = className;
    if (text) element.textContent = text;
    return element;
  };
  const picture = make("canvas", "kuytu-peek-back");
  picture.addEventListener("click", () => window.gBrowser.removeTab(tab));
  const bar = make("div", "kuytu-peek-bar");
  const button = (label, key, run) => {
    const element = make("button", "kuytu-peek-button", label);
    element.append(make("kbd", "", key));
    element.addEventListener("click", run);
    return element;
  };
  bar.append(
    button(say("Sekme yap", "Keep as tab"), "Alt+Enter", () => { keep(tab); tab.linkedBrowser.focus(); }),
    button(say("Kapat", "Close"), "Esc", () => window.gBrowser.removeTab(tab)),
  );
  panel.prepend(picture, bar);
  panel.setAttribute("kuytu-peek", "true");
  open.set(tab, { panel, added: [picture, bar] });

  parent.linkedBrowser.browsingContext?.currentWindowGlobal
    ?.drawSnapshot(null, window.devicePixelRatio, "rgba(0,0,0,0)")
    .then(image => {
      picture.width = image.width;
      picture.height = image.height;
      picture.getContext("2d").drawImage(image, 0, 0);
      image.close();
    })
    // Without the picture the frame stands on an empty ground.
    .catch(() => {});
}

export const KuytuPeek = {
  attach(window) {
    if (!isPatched) {
      isPatched = true;
      const click = ClickHandlerParent.prototype.contentAreaClick;
      ClickHandlerParent.prototype.contentAreaClick = function (data) {
        isPeekClick = wantsPeek(data);
        try {
          return click.call(this, data);
        } finally {
          isPeekClick = false;
        }
      };
    }

    window.windowUtils.loadSheetUsingURIString("chrome://browser/content/kuytu-peek.css", window.windowUtils.AUTHOR_SHEET);
    const { gBrowser } = window;
    const openLinkIn = window.openLinkIn;
    window.openLinkIn = (url, where, params) => {
      // Site apps and popups have no tab bar where the page could go afterwards.
      if (!isPeekClick || where !== "window" || !window.toolbar.visible) return openLinkIn(url, where, params);
      const parent = gBrowser.selectedTab;
      if (open.has(parent)) return openLinkIn(url, "current", params);
      return openLinkIn(url, "tab", {
        ...params,
        inBackground: false,
        resolveOnNewTabCreated: browser => show(gBrowser.getTabForBrowser(browser), parent),
      });
    };

    window.addEventListener("keydown", event => {
      const tab = gBrowser.selectedTab;
      if (!open.has(tab) || window.document.activeElement !== tab.linkedBrowser || window.document.fullscreenElement) return;
      if (event.ctrlKey || event.shiftKey || event.metaKey) return;
      if (event.key === "Escape" && !event.altKey) gBrowser.removeTab(tab);
      else if (event.key === "Enter" && event.altKey) keep(tab);
      else return;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
    // Whoever goes to another tab wants to come back to a whole page.
    gBrowser.tabContainer.addEventListener("TabSelect", ({ detail: { previousTab } }) => {
      if (previousTab && !previousTab.closing) keep(previousTab);
    });
    window.addEventListener("TabSplitViewActivate", () => keep(gBrowser.selectedTab));
  },
};
