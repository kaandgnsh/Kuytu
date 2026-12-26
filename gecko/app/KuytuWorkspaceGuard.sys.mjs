/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* The part of the workspaces that an add-on cannot do. The add-on (extension/workspace_options.js)
 * holds the lock and the container of each workspace; this module keeps the tabs of a locked
 * workspace out of the lists of the browser, and opens new tabs in the container. */

import { E10SUtils } from "resource://gre/modules/E10SUtils.sys.mjs";
import { ExtensionStorageIDB } from "resource://gre/modules/ExtensionStorageIDB.sys.mjs";
import { SessionStartup } from "resource:///modules/sessionstore/SessionStartup.sys.mjs";
import { SessionStore } from "resource:///modules/sessionstore/SessionStore.sys.mjs";

const ADDON = "kuytu@kuytu.local";
const OPTIONS_KEY = "kuytu_workspace_options_v1";
const UNLOCKED_KEY = "kuytu_workspaces_unlocked";
const TAB_KEY = `extension:${ADDON}:kuytu_workspace`;
const WINDOW_KEY = `extension:${ADDON}:kuytu_active_workspace`;
const GENERAL = "main";
// A copy that can be read before the first window shows a tab. It holds no password data.
const PREF = "kuytu.workspaces.options";
const LOCKS_PREF = "kuytu.workspaces.locks";
// The browser keeps the label of a group in the tab bar when all its tabs are hidden.
const GROUP_STYLE = "data:text/css,tab-group:not(:has(.tabbrowser-tab:not([hidden]))) { display: none !important; }";
// Pages of the browser itself; they need no container.
const INTERNAL = /^(?!about:(?:blank|newtab|home)$)(?:about|chrome|resource|moz-extension|javascript|data):/i;

/* id -> { container, lock } */
let options = {};
let unlocked = new Set();

const parse = value => {
  try {
    return JSON.parse(value);
  } catch (_error) {
    return undefined;
  }
};

/* The add-on hands its values over in a packed form. */
const unpack = value => (value?.deserialize ? value.deserialize(globalThis, true) : value);

/** What the browser needs to know from the data of the add-on. */
export function summary(stored) {
  return Object.fromEntries(Object.entries(stored ?? {}).map(([id, { cookieStoreId, lock }]) => [id, {
    container: Number(/^firefox-container-(\d+)$/.exec(cookieStoreId)?.[1] ?? 0),
    lock: !!lock,
  }]));
}

const needsPassword = id => Object.hasOwn(options, id) && options[id].lock && !unlocked.has(id);
/** Whether the workspace with this id is locked. */
export const isLockedId = id => needsPassword(id) && Services.prefs.getBoolPref(LOCKS_PREF, true);

/** Whether the workspace with this id has a password, open or not. */
export const hasLock = id => !!options[id]?.lock;

/** Whether the workspace of this tab is locked. A pinned tab belongs to every workspace. */
export function isLocked(tab) {
  return !tab.pinned && isLockedId(parse(SessionStore.getCustomTabValue(tab, TAB_KEY)));
}

/* A link from another program that started the browser. Its page opens in the first tab, which has
 * no container. */
const startedWithLink = ([address, options] = []) => address instanceof Ci.nsIArray
  || (options instanceof Ci.nsIPropertyBag2 && options.hasKey("fromExternal"));

/** Change the stored session so that no locked tab is in front when it comes back, and no
 * workspace that `mustLeave` names. */
export function clearState(state, isLockedWorkspace, mustLeave = isLockedWorkspace) {
  for (const win of state.windows) {
    const workspaceOf = tab => parse(tab.extData?.[TAB_KEY]) ?? GENERAL;
    const locked = win.tabs.filter(tab => !tab.pinned && isLockedWorkspace(workspaceOf(tab)));
    for (const tab of locked) tab.hidden = true;
    const active = parse(win.extData?.[WINDOW_KEY]) ?? GENERAL;
    if (!mustLeave(active) && !locked.includes(win.tabs[(win.selected || 1) - 1])) continue;
    const shown = mustLeave(active) ? GENERAL : active;
    win.extData = { ...win.extData, [WINDOW_KEY]: JSON.stringify(shown) };
    for (const tab of win.tabs) tab.hidden = !tab.pinned && workspaceOf(tab) !== shown;
    const own = win.tabs.filter(tab => !tab.pinned && !tab.hidden);
    let next = own.toSorted((a, b) => (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0))[0];
    if (!next) {
      next = {
        entries: [{ url: "about:newtab", triggeringPrincipal_base64: E10SUtils.SERIALIZED_SYSTEMPRINCIPAL }],
        extData: { [TAB_KEY]: JSON.stringify(shown) },
      };
      win.tabs.push(next);
    }
    win.selected = win.tabs.indexOf(next) + 1;
  }
}

function activeWorkspace(window) {
  try {
    return parse(SessionStore.getCustomWindowValue(window, WINDOW_KEY)) ?? GENERAL;
  } catch (_error) {
    // The session store does not know the window yet.
    return GENERAL;
  }
}

/** The container for a tab that the browser opens, or 0. A page that opens a tab names its own. */
export function containerFor(window, uri, params) {
  if (params.skipLoad || params.createLazyBrowser || (uri && uri !== window.BROWSER_NEW_TAB_URL && INTERNAL.test(uri))) return 0;
  // Links from other programs come with 0; the user did not choose that.
  if (params.userContextId != null && (params.userContextId || !params.fromExternal)) return 0;
  const { gBrowser } = window;
  const related = params.relatedToCurrent ?? !!params.referrerInfo?.originalReferrer;
  const opener = (params.openerBrowser && gBrowser.getTabForBrowser(params.openerBrowser)) || (related ? gBrowser.selectedTab : null);
  if (opener?.userContextId) return 0;
  const id = activeWorkspace(window);
  return Object.hasOwn(options, id) ? options[id].container : 0;
}

function list(window, tab, add) {
  const { linkedBrowser: browser, userContextId, group } = tab;
  const { UrlbarProviderOpenTabs: tabs } = window.gBrowser;
  if (!add && browser.registeredOpenURI) {
    tab.kuytuUnlisted = browser.registeredOpenURI;
    delete browser.registeredOpenURI;
    tabs.unregisterOpenTab(tab.kuytuUnlisted.spec, userContextId, group?.id, false);
  } else if (add && tab.kuytuUnlisted) {
    if (!browser.registeredOpenURI) {
      browser.registeredOpenURI = tab.kuytuUnlisted;
      tabs.registerOpenTab(tab.kuytuUnlisted.spec, userContextId, group?.id, false);
    }
    delete tab.kuytuUnlisted;
  }
}

/* Selects a tab that may be seen. */
function leave(window, tab) {
  const { gBrowser } = window;
  if (isLockedId(activeWorkspace(window))) SessionStore.setCustomWindowValue(window, WINDOW_KEY, JSON.stringify(GENERAL));
  gBrowser.selectedTab = gBrowser.visibleTabs.filter(other => other !== tab && !isLocked(other))
    .sort((a, b) => b.lastAccessed - a.lastAccessed)[0]
    ?? gBrowser.addTrustedTab(window.BROWSER_NEW_TAB_URL, { userContextId: 0 });
}

function hide(window, tab) {
  if (tab.selected) leave(window, tab);
  window.gBrowser.hideTab(tab, ADDON);
  window.gBrowser.discardBrowser(tab, true);
  list(window, tab, false);
}

function apply(window) {
  for (const tab of [...window.gBrowser?.tabs ?? []]) {
    if (isLocked(tab)) hide(window, tab);
    else list(window, tab, true);
  }
}

export const KuytuWorkspaceGuard = {
  isAnyLocked: () => Object.keys(options).some(isLockedId),

  /** Runs once, before the first window gets its tabs. */
  start(window) {
    if (this.started) return;
    this.started = true;
    options = parse(Services.prefs.getStringPref(PREF, "{}")) ?? {};
    const hasLink = startedWithLink(window.arguments);
    const mustLeave = id => isLockedId(id) || (hasLink && !!options[id]?.container);
    SessionStartup.onceInitialized.then(() => {
      if (SessionStartup.state?.windows) clearState(SessionStartup.state, isLockedId, mustLeave);
    }).catch(console.error);
    let locksOn = Services.prefs.getBoolPref(LOCKS_PREF, true);
    Services.prefs.addObserver(LOCKS_PREF, () => {
      const on = Services.prefs.getBoolPref(LOCKS_PREF, true);
      // The switch must not open a workspace without its password.
      if (locksOn && !on && Object.keys(options).some(needsPassword)) {
        Services.prefs.setBoolPref(LOCKS_PREF, true);
        return;
      }
      locksOn = on;
      for (const window of Services.wm.getEnumerator("navigator:browser")) apply(window);
    });
    ExtensionStorageIDB.addOnChangedListener(ADDON, changes => {
      if (changes[OPTIONS_KEY]) {
        options = summary(unpack(changes[OPTIONS_KEY].newValue));
        Services.prefs.setStringPref(PREF, JSON.stringify(options));
      }
      if (changes[UNLOCKED_KEY]) unlocked = new Set(unpack(changes[UNLOCKED_KEY].newValue));
      if (!changes[OPTIONS_KEY] && !changes[UNLOCKED_KEY]) return;
      for (const window of Services.wm.getEnumerator("navigator:browser")) apply(window);
    });
  },

  /** Call this after tabs were opened out of sight, for example by a restore. */
  apply,

  /** Call this while the window loads: a tab must not start before the guard listens. */
  attach(window) {
    this.start(window);
    const turnAway = ({ target }) => {
      if (!isLocked(target)) return;
      if (target.selected) leave(window, target);
      window.setTimeout(() => apply(window));
    };
    // In the capture phase this runs before the session store loads the page of the tab.
    window.addEventListener("TabSelect", turnAway, true);
    window.addEventListener("SSTabRestoring", turnAway, true);
    window.addEventListener("SSWindowRestored", () => apply(window));
  },

  /** Call this when the window has loaded. */
  attachTabs(window) {
    const { gBrowser, gTabsPanel, FirefoxViewHandler } = window;
    if (window.PrivateBrowsingUtils.isWindowPrivate(window)) return;
    window.windowUtils.loadSheetUsingURIString(GROUP_STYLE, window.windowUtils.AUTHOR_SHEET);
    const { addTab, getAllTabGroups, getAllDuplicateTabsToClose } = gBrowser;
    gBrowser.addTab = function (uri, params = {}) {
      const userContextId = containerFor(window, uri, params);
      return addTab.call(this, uri, userContextId ? { ...params, userContextId } : params);
    };
    // The name of a group tells as much as the title of a tab.
    gBrowser.getAllTabGroups = function (...rest) {
      return getAllTabGroups.apply(this, rest).filter(group => !group.tabs.length || !group.tabs.every(isLocked));
    };
    // Otherwise "Close duplicate tabs" would also close tabs of other workspaces, out of sight.
    gBrowser.getAllDuplicateTabsToClose = () => getAllDuplicateTabsToClose.call({ tabs: gBrowser.visibleTabs });

    gTabsPanel.hasHiddenTabsExcludingFxView = () => (
      gBrowser.tabs.some(tab => tab.hidden && tab !== FirefoxViewHandler.tab && !isLocked(tab))
    );
    const { init } = gTabsPanel;
    gTabsPanel.init = function () {
      const isNew = !this._initialized;
      init.call(this);
      for (const panel of isNew ? [this.hiddenTabsPopup, this.hiddenAudioTabsPopup] : []) {
        const { filterFn } = panel;
        panel.filterFn = tab => filterFn(tab) && !isLocked(tab);
      }
    };
  },
};
