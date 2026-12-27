/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Containers whose tabs look like any other tab: no colored line, no name in the address bar, in
 * the tooltip and in the lists. Temporary containers are like that from the start; for others the
 * user decides in the menu of a tab. Lists of containers to choose from still show every name. */

import { askAddon } from "chrome://browser/content/kuytu-addon.sys.mjs";
import { ContextualIdentityService } from "resource://gre/modules/ContextualIdentityService.sys.mjs";
import { ExtensionParent } from "resource://gre/modules/ExtensionParent.sys.mjs";
import { PrivateBrowsingUtils } from "resource://gre/modules/PrivateBrowsingUtils.sys.mjs";
import { UrlbarProviderOpenTabs } from "moz-src:///browser/components/urlbar/UrlbarProviderOpenTabs.sys.mjs";
import { UrlbarUtils } from "moz-src:///browser/components/urlbar/UrlbarUtils.sys.mjs";

const TEMPORARY_PREF = "kuytu.containers.quietTemporary";
// What the user chose in the menu: { container: whether it is quiet }.
const CHOICE_PREF = "kuytu.containers.quiet";
const turkish = Services.locale.appLocaleAsBCP47.startsWith("tr");
const text = (tr, en) => (turkish ? tr : en);

const windows = () => [...Services.wm.getEnumerator("navigator:browser")].filter(window => window.gBrowser);

function choices() {
  try {
    return JSON.parse(Services.prefs.getStringPref(CHOICE_PREF, "{}"));
  } catch (_error) {
    return {};
  }
}

/** The name and the icon that extension/containers.js gives. They are there before the first tab
 * is, unlike the storage of the add-on. */
export const isTemporary = identity => identity?.icon === "fence" && /^(?:Geçici|Temporary)(?: \d+)?$/.test(identity.name ?? "");

/** Whether the tabs of this container show no sign of it. */
export function isQuiet(userContextId) {
  const id = Number(userContextId);
  if (!id) return false;
  const chosen = choices();
  if (Object.hasOwn(chosen, id)) return chosen[id] === true;
  return Services.prefs.getBoolPref(TEMPORARY_PREF, true)
    && isTemporary(ContextualIdentityService.getPublicIdentityFromId(id));
}

/** The name of the container of a tab for a list of tabs, or "". */
export const nameOf = tab => (tab.userContextId && !isQuiet(tab.userContextId)
  ? ContextualIdentityService.getUserContextLabel(tab.userContextId) : "");

function showAddress(window) {
  const icons = window.document.getElementById("userContext-icons");
  if (icons) icons.style.display = isQuiet(window.gBrowser.selectedTab?.userContextId) ? "none" : "";
}

function refresh() {
  for (const window of windows()) {
    for (const tab of window.gBrowser.tabs) if (tab.userContextId) ContextualIdentityService.setTabStyle(tab);
    showAddress(window);
  }
}

/** Open a new tab in a new temporary container, with the connection of the tab in front. */
export async function openTemporary(window) {
  if (PrivateBrowsingUtils.isWindowPrivate(window)) return;
  await askAddon({
    type: "kuytu_container_disposable",
    tabId: ExtensionParent.apiManager.global.tabTracker.getId(window.gBrowser.selectedTab),
  });
}

export const KuytuQuiet = {
  /** Runs once, before the first tab comes back. */
  start() {
    if (this.started) return;
    this.started = true;
    const { setTabStyle } = ContextualIdentityService;
    ContextualIdentityService.setTabStyle = function (tab) {
      setTabStyle.call(this, tab);
      if (!isQuiet(tab.getAttribute("usercontextid"))) return;
      // The line of the tab and the list of all tabs take their color from this class.
      for (const name of [...tab.classList]) if (name.startsWith("identity-color-")) tab.classList.remove(name);
    };
    // "Switch to tab" in the address bar names the container in two places.
    const { isContainerUserContextId } = UrlbarProviderOpenTabs;
    UrlbarProviderOpenTabs.isContainerUserContextId = id => isContainerUserContextId.call(UrlbarProviderOpenTabs, id) && !isQuiet(id);
    const { createTabSwitchSecondaryAction } = UrlbarUtils;
    UrlbarUtils.createTabSwitchSecondaryAction = function (id) {
      return createTabSwitchSecondaryAction.call(this, isQuiet(id) ? 0 : id);
    };
    Services.prefs.addObserver(TEMPORARY_PREF, refresh);
    Services.prefs.addObserver(CHOICE_PREF, refresh);
    Services.obs.addObserver(({ wrappedJSObject: { userContextId } }) => {
      const { [userContextId]: gone, ...rest } = choices();
      if (gone !== undefined) Services.prefs.setStringPref(CHOICE_PREF, JSON.stringify(rest));
    }, "contextual-identity-deleted");
  },

  /** Call this when a window has loaded. */
  attach(window) {
    const { gBrowser, document } = window;
    const { getTabTooltip } = gBrowser;
    gBrowser.getTabTooltip = function (tab, ...rest) {
      if (!isQuiet(tab.userContextId)) return getTabTooltip.call(this, tab, ...rest);
      // The original asks the service for the name; for this one call it knows none.
      ContextualIdentityService.getUserContextLabel = () => "";
      try {
        return getTabTooltip.call(this, tab, ...rest);
      } finally {
        delete ContextualIdentityService.getUserContextLabel;
      }
    };
    gBrowser.tabContainer.addEventListener("TabSelect", () => showAddress(window));
    showAddress(window);
    if (PrivateBrowsingUtils.isWindowPrivate(window)) return;

    const report = error => console.error("Kuytu: a temporary container was not opened.", error);
    const label = text("Yeni geçici konteyner", "New temporary container");
    // The menu of the "+" button. Firefox makes a copy of it for each button and fills it each time.
    window.addEventListener("popupshowing", ({ target }) => {
      if (target.id !== "new-tab-button-popup" && !target.classList?.contains("new-tab-popup")) return;
      if (target.querySelector(".kuytu-new-temporary")) return;
      const item = document.createXULElement("menuitem");
      item.className = "kuytu-new-temporary";
      item.setAttribute("label", label);
      item.setAttribute("acceltext", "Alt+Shift+T");
      item.addEventListener("command", event => {
        // The button around the menu would open a normal tab as well.
        event.stopPropagation();
        openTemporary(window).catch(report);
      });
      const first = target.querySelector("menuseparator");
      if (first) first.before(item);
      else target.prepend(item);
    });

    const keys = document.createXULElement("keyset");
    const key = document.createXULElement("key");
    key.id = "kuytu-key-temporary";
    key.setAttribute("key", "T");
    key.setAttribute("modifiers", "alt,shift");
    key.addEventListener("command", () => openTemporary(window).catch(report));
    keys.append(key);
    document.documentElement.append(keys);
  },

  /** What the menu of a tab offers: null, or the words and what a click does. */
  entryFor({ userContextId }) {
    const identity = userContextId ? ContextualIdentityService.getPublicIdentityFromId(userContextId) : null;
    if (!identity) return null;
    const quiet = isQuiet(userContextId);
    const name = ContextualIdentityService.getUserContextLabel(userContextId);
    return {
      label: quiet ? text(`Konteyner işaretini göster (${name})`, `Show the container mark (${name})`)
        : text("Konteyner işaretini gizle", "Hide the container mark"),
      toggle: () => Services.prefs.setStringPref(CHOICE_PREF, JSON.stringify({ ...choices(), [userContextId]: !quiet })),
    };
  },
};
