/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* The backup in one encrypted file. A restore only adds: it never deletes anything, and it
 * starts to write only after the whole file was decrypted and checked. */

import { ContextualIdentityService } from "resource://gre/modules/ContextualIdentityService.sys.mjs";
import { LoginHelper } from "resource://gre/modules/LoginHelper.sys.mjs";
import { SessionStore } from "resource:///modules/sessionstore/SessionStore.sys.mjs";
import { TabStateFlusher } from "resource:///modules/sessionstore/TabStateFlusher.sys.mjs";
import { KuytuApps } from "chrome://browser/content/kuytu-apps.sys.mjs";
import { ContainerFolders } from "chrome://browser/content/kuytu-container-folders.sys.mjs";
import { KuytuFeeds } from "chrome://browser/content/kuytu-feeds.sys.mjs";
import { KuytuReadLater } from "chrome://browser/content/kuytu-read-later.sys.mjs";
import { VaultError, deriveKey, seal, unseal } from "chrome://browser/content/kuytu-vault.sys.mjs";
import { kindOf, pair, rename, stable } from "chrome://browser/content/kuytu-merge.sys.mjs";
import { NewTabSettings } from "chrome://browser/content/kuytu-settings.sys.mjs";
import { ROUTES, readItems, withoutLogin, writeItems } from "chrome://browser/content/kuytu-items.sys.mjs";
import { KuytuWorkspaceGuard, isLockedId } from "chrome://browser/content/kuytu-workspace-guard.sys.mjs";

const KIND = "backup";
const MAX_FILE = 256 * 1024 * 1024;
const PICTURE = "kuytu_artwork_custom_image";
const ADDON = "kuytu@kuytu.local";
// Where the add-on notes the workspace of a tab and of a window (extension/workspace_tabs.js).
const TAB_WORKSPACE = `extension:${ADDON}:kuytu_workspace`;
// The choice "this tab uses Tor" (extension/tab_routes.js). Without it a restored tab would load directly.
const TAB_TOR = `extension:${ADDON}:kuytu_tab_tor`;
const WINDOW_WORKSPACE = `extension:${ADDON}:kuytu_active_workspace`;
// KuytuApps marks the window of an installed site.
const APP_WINDOW = `extension:${ADDON}:kuytu_app`;
export const PARTS = ["settings", "workspaces", "containers", "bookmarks", "newtab", "tabs", "reading", "apps", "logins"];
const PART_OF = { pref: "settings", filter: "settings", look: "settings", addon: "settings", workspace: "workspaces", container: "containers", site: "containers", bookmark: "bookmarks", order: "bookmarks", newtab: "newtab" };

const plain = value => value !== null && typeof value === "object" && !Array.isArray(value);
const isWeb = url => typeof url === "string" && /^https?:\/\//.test(url) && URL.canParse(url);

const containerId = userContextId => `container:firefox-container-${userContextId}`;

/** The number of a container for the engine. Throws when it does not exist: outside of its
 * container a page would use another login and another connection. */
function contextOf(container) {
  if (!container) return 0;
  const userContextId = Number(/^container:firefox-container-(\d+)$/.exec(container)?.[1]);
  if (!ContextualIdentityService.getPublicIdentityFromId(userContextId)) throw new Error("The container does not exist.");
  return userContextId;
}

/** The windows that belong to the backup, as the session store describes them. */
export function openTabs(containers) {
  const tabs = [];
  const groups = {};
  SessionStore.getCurrentState().windows.filter(win => !win.isPrivate && !win.extData?.[APP_WINDOW]).forEach((win, index) => {
    for (const { id, name, color, collapsed } of win.groups ?? []) groups[id] = { name, color, collapsed: !!collapsed };
    for (const { entries, index: at, userContextId, pinned, groupId, extData } of win.tabs) {
      const { url, title } = entries[at - 1] ?? entries.at(-1) ?? {};
      const container = userContextId ? containerId(userContextId) : undefined;
      // The tabs of a disposable container shall disappear with it.
      if (!isWeb(url) || (container && !containers.has(container))) continue;
      const workspace = extData?.[TAB_WORKSPACE] && JSON.parse(extData[TAB_WORKSPACE]);
      tabs.push({
        url, title: title || "", window: index, container, pinned: !!pinned, group: groupId,
        ...(workspace && { workspace: `workspace:${workspace}` }),
        ...(extData?.[TAB_TOR] && { tor: JSON.parse(extData[TAB_TOR]) }),
        ...(!pinned && isLockedId(workspace) && { locked: true }),
      });
    }
  });
  return { tabs, groups };
}

// Not the entries that the browser keeps for itself, such as the password of the sync.
const userLogins = async () => (await Services.logins.getAllLogins()).filter(({ origin }) => !origin.startsWith("chrome:"));

export const KuytuBackup = {
  /** Return { text, locked }: a new backup file, and how many tabs of locked workspaces are not in
   * it. `logins` also stores the saved passwords and the logins of proxies; ask the user first. */
  async create(password, { logins = false } = {}) {
    const { values } = await readItems({ logins, whole: true });
    // On another computer the number of a container can belong to another one.
    const mark = Services.uuid.generateUUID().toString().slice(1, 9);
    const names = Object.fromEntries(Object.keys(values).filter(id => kindOf(id) === "container")
      .map(id => [id, `container:${mark}-${id.slice(10)}`]));
    // The session store learns the address of a new tab with a delay.
    await Promise.all([...Services.wm.getEnumerator("navigator:browser")].map(win => TabStateFlusher.flushWindow(win)));
    const { tabs, groups } = openTabs(new Set(Object.keys(names)));
    const { [PICTURE]: picture } = await NewTabSettings.get({ [PICTURE]: "" });
    const apps = (await KuytuApps.pack()).map(({ userContextId, ...app }) => ({ ...app, ...(userContextId && { container: names[containerId(userContextId)] ?? "gone" }) }));
    // Whoever does not know the password of a workspace must not learn its pages through a backup.
    const open = tabs.filter(({ locked }) => !locked);
    const data = {
      created: Date.now(),
      items: rename(values, names),
      picture,
      tabs: open.map(tab => ({ ...tab, container: names[tab.container] })),
      groups: Object.fromEntries(Object.entries(groups).filter(([id]) => open.some(({ group }) => group === id))),
      readLater: await KuytuReadLater.pack(),
      feeds: KuytuFeeds.pack(),
      apps,
      ...(logins && { logins: LoginHelper.loginsToVanillaObjects(await userLogins()) }),
    };
    return { text: await seal(KIND, data, await deriveKey(password)), locked: tabs.length - open.length };
  },

  /** Decrypt a file. Throws VaultError; nothing of the profile was touched then. */
  async open(path, password) {
    let text;
    try {
      if ((await IOUtils.stat(path)).size > MAX_FILE) throw new Error("too large");
      text = await IOUtils.readUTF8(path);
    } catch (error) {
      console.error("Kuytu: the backup was not read.", error);
      throw new VaultError("damaged");
    }
    const data = await unseal(text, KIND, (salt, iterations) => deriveKey(password, salt, iterations));
    if (!plain(data) || !plain(data.items) || !Array.isArray(data.tabs) || !plain(data.groups) || !Number.isFinite(data.created) ||
      ["logins", "readLater", "feeds", "apps"].some(key => data[key] !== undefined && !Array.isArray(data[key]))) throw new VaultError("damaged");
    return data;
  },

  /** Compare a decrypted backup with this profile. Returns what a restore would do, for each
   * part { total, added: [names], changed: [names] }, and the changes for restore(). */
  async plan(data) {
    const { values, knows } = await readItems({ logins: true, whole: true });
    const names = pair(values, data.items);
    const items = rename(data.items, Object.fromEntries(Object.entries(names).map(([local, id]) => [id, local])));
    const parts = Object.fromEntries(PARTS.map(part => [part, { total: 0, added: [], changed: [] }]));
    const changes = {};
    for (const [id, value] of Object.entries(items)) {
      const kind = kindOf(id);
      // A folder of another computer would only bring a warning with each download.
      if (value?.downloadFolder && !ContainerFolders.isUsable(value.downloadFolder)) delete value.downloadFolder;
      if (!knows(id) || kind === "order") continue;
      const part = parts[PART_OF[kind]];
      const label = value?.name ?? value?.title ?? id.slice(kind.length + 1);
      part.total++;
      if (!Object.hasOwn(values, id)) {
        part.added.push(label || value.url || "");
      } else if (kind === "bookmark" || kind === "workspace" || stable(value) === stable(values[id])) {
        // What this profile has stays as it is.
        continue;
      } else if (kind === "container" && (values[id].downloadFolder || !value.downloadFolder) && [values[id].route, withoutLogin(values[id].route)].some(route => stable(route) === stable(value.route))) {
        continue;
      } else if (kind === "addon" && ROUTES.includes(id.slice(6)) && values[id] && stable(value) === stable(withoutLogin(values[id]))) {
        continue;
      } else {
        part.changed.push(label);
      }
      changes[id] = value;
    }
    // The order of a folder matters only for folders that get new entries.
    for (const [id, value] of Object.entries(items)) {
      const guid = id.slice(6);
      if (kindOf(id) === "order" && Object.values(changes).some(change => change?.parent === guid)) changes[id] = value;
    }
    if (data.picture) {
      const { [PICTURE]: picture } = await NewTabSettings.get({ [PICTURE]: "" });
      parts.newtab.total++;
      if (picture !== data.picture) parts.newtab[picture ? "changed" : "added"].push(PICTURE);
    }
    const local = Object.fromEntries(Object.entries(names).map(([id, name]) => [name, id]));
    const open = new Set(openTabs(new Set(Object.keys(values))).tabs.map(tab => `${tab.container} ${tab.url}`));
    const tabs = data.tabs.filter(tab => isWeb(tab?.url)).map(tab => ({
      ...tab, container: local[tab.container] ?? tab.container, workspace: local[tab.workspace] ?? tab.workspace,
    }));
    const missing = tabs.filter(tab => !open.has(`${tab.container} ${tab.url}`));
    Object.assign(parts.tabs, { total: tabs.length, added: missing.map(({ title, url }) => title || url) });
    parts.logins.total = data.logins?.length ?? 0;

    const readLater = (data.readLater ?? []).filter(({ url }) => !KuytuReadLater.find(url));
    const feeds = (data.feeds ?? []).filter(({ url }) => !KuytuFeeds.isFollowed(url));
    Object.assign(parts.reading, {
      total: (data.readLater?.length ?? 0) + (data.feeds?.length ?? 0), added: [...readLater, ...feeds].map(({ title, url }) => title || url),
    });
    const installed = new Set((await KuytuApps.pack()).map(({ userContextId, startUrl }) => `${userContextId ? containerId(userContextId) : undefined} ${startUrl}`));
    const apps = (data.apps ?? []).map(app => ({ ...app, container: local[app.container] ?? app.container }))
      .filter(({ container, startUrl }) => !installed.has(`${container} ${startUrl}`));
    Object.assign(parts.apps, { total: data.apps?.length ?? 0, added: KuytuApps.obstacle ? [] : apps.map(({ name }) => name), impossible: !!KuytuApps.obstacle });
    return { created: data.created, parts, changes, values, tabs: missing, groups: data.groups, picture: data.picture, logins: data.logins, readLater, feeds, apps };
  },

  /** Write the chosen parts of a plan. Returns { failed, tabs, logins }. */
  async restore(plan, chosen, window) {
    const wanted = Object.fromEntries(Object.entries(plan.changes).filter(([id]) => chosen.has(PART_OF[kindOf(id)])));
    const { failed, names } = await writeItems(wanted, plan.values);
    if (chosen.has("newtab") && plan.picture) await NewTabSettings.set({ [PICTURE]: plan.picture });
    const result = { failed: failed.size, tabs: 0, logins: 0 };
    if (chosen.has("tabs")) {
      const exists = id => Object.hasOwn(plan.values, id) || Object.hasOwn(wanted, id);
      result.tabs = this.reopen(plan.tabs.map(tab => ({
        ...tab, container: names[tab.container] ?? tab.container, workspace: exists(tab.workspace) ? tab.workspace : undefined,
      })), plan.groups, window);
    }
    if (chosen.has("reading")) {
      await KuytuReadLater.unpack(plan.readLater);
      KuytuFeeds.unpack(plan.feeds);
    }
    for (const app of chosen.has("apps") ? plan.apps : []) {
      try {
        await KuytuApps.unpack(app, contextOf(names[app.container] ?? app.container));
      } catch (error) {
        console.error("Kuytu: an app was not installed.", error);
        result.failed++;
      }
    }
    if (chosen.has("logins") && plan.logins) {
      const summary = await LoginHelper.maybeImportLogins(plan.logins);
      result.logins = summary.filter(({ result: what }) => what === "added" || what === "modified").length;
      result.failed += summary.filter(({ result: what }) => what.startsWith("error")).length;
    }
    return result;
  },

  /** Open the tabs at the end of this window. Each page loads when the user opens its tab. */
  reopen(tabs, groups, window) {
    const { gBrowser } = window;
    const active = JSON.parse(SessionStore.getCustomWindowValue(window, WINDOW_WORKSPACE) || '"main"');
    const members = new Map();
    let opened = 0;
    for (const { url, title, container, workspace, pinned, group, tor } of tabs) {
      let userContextId;
      try {
        userContextId = contextOf(container);
      } catch {
        continue;
      }
      const tab = gBrowser.addTab(url, {
        triggeringPrincipal: Services.scriptSecurityManager.createNullPrincipal({ userContextId }),
        inBackground: true, createLazyBrowser: true, lazyTabTitle: title, userContextId, bulkOrderedOpen: true,
      });
      opened++;
      if (pinned) gBrowser.pinTab(tab);
      const id = workspace?.slice(10) ?? "main";
      SessionStore.setCustomTabValue(tab, TAB_WORKSPACE, JSON.stringify(id));
      if (typeof tor === "boolean") SessionStore.setCustomTabValue(tab, TAB_TOR, JSON.stringify(tor));
      if (id !== active && !pinned) gBrowser.hideTab(tab, ADDON);
      if (group && !pinned) members.set(group, [...(members.get(group) ?? []), tab]);
    }
    for (const [id, own] of members) {
      const { name = "", color, collapsed } = groups[id] ?? {};
      const created = gBrowser.addTabGroup(own, { label: name, ...(color && { color }), insertBefore: own[0] });
      if (created) created.collapsed = !!collapsed;
    }
    // A workspace of the backup comes back locked.
    KuytuWorkspaceGuard.apply(window);
    return opened;
  },
};
