/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* The backup in one encrypted file. A restore only adds: it never deletes anything, and it
 * starts to write only after the whole file was decrypted and checked. */

import { ContextualIdentityService } from "resource://gre/modules/ContextualIdentityService.sys.mjs";
import { LoginHelper } from "resource://gre/modules/LoginHelper.sys.mjs";
import { SessionStore } from "resource:///modules/sessionstore/SessionStore.sys.mjs";
import { TabStateFlusher } from "resource:///modules/sessionstore/TabStateFlusher.sys.mjs";
import { VaultError, deriveKey, seal, unseal } from "chrome://browser/content/kuytu-vault.sys.mjs";
import { kindOf, pair, rename, stable } from "chrome://browser/content/kuytu-merge.sys.mjs";
import { NewTabSettings } from "chrome://browser/content/kuytu-settings.sys.mjs";
import { readItems, withoutLogin, writeItems } from "chrome://browser/content/kuytu-items.sys.mjs";

const KIND = "backup";
const MAX_FILE = 256 * 1024 * 1024;
const PICTURE = "kuytu_artwork_custom_image";
const ADDON = "kuytu@kuytu.local";
// Where the add-on notes the workspace of a tab and of a window (extension/workspace_tabs.js).
const TAB_WORKSPACE = `extension:${ADDON}:kuytu_workspace`;
const WINDOW_WORKSPACE = `extension:${ADDON}:kuytu_active_workspace`;
export const PARTS = ["settings", "workspaces", "containers", "bookmarks", "newtab", "tabs", "logins"];
const PART_OF = { pref: "settings", addon: "settings", workspace: "workspaces", container: "containers", site: "containers", bookmark: "bookmarks", order: "bookmarks", newtab: "newtab" };

const plain = value => value !== null && typeof value === "object" && !Array.isArray(value);
const isWeb = url => typeof url === "string" && /^https?:\/\//.test(url) && URL.canParse(url);

/** The windows that belong to the backup, as the session store describes them. */
function openTabs(containers) {
  const tabs = [];
  const groups = {};
  SessionStore.getCurrentState().windows.filter(win => !win.isPrivate).forEach((win, index) => {
    for (const { id, name, color, collapsed } of win.groups ?? []) groups[id] = { name, color, collapsed: !!collapsed };
    for (const { entries, index: at, userContextId, pinned, groupId, extData } of win.tabs) {
      const { url, title } = entries[at - 1] ?? entries.at(-1) ?? {};
      const container = userContextId ? `container:firefox-container-${userContextId}` : undefined;
      // The tabs of a disposable container shall disappear with it.
      if (!isWeb(url) || (container && !containers.has(container))) continue;
      const workspace = extData?.[TAB_WORKSPACE];
      tabs.push({
        url, title: title || "", window: index, container, pinned: !!pinned, group: groupId,
        ...(workspace && { workspace: `workspace:${JSON.parse(workspace)}` }),
      });
    }
  });
  return { tabs, groups };
}

// Not the entries that the browser keeps for itself, such as the password of the sync.
const userLogins = async () => (await Services.logins.getAllLogins()).filter(({ origin }) => !origin.startsWith("chrome:"));

export const KuytuBackup = {
  /** Return the text of a new backup file. `logins` also stores the saved passwords and the
   * logins of proxies; ask the user first. */
  async create(password, { logins = false } = {}) {
    const { values } = await readItems({ logins, locks: true });
    // On another computer the number of a container can belong to another one.
    const mark = Services.uuid.generateUUID().toString().slice(1, 9);
    const names = Object.fromEntries(Object.keys(values).filter(id => kindOf(id) === "container")
      .map(id => [id, `container:${mark}-${id.slice(10)}`]));
    // The session store learns the address of a new tab with a delay.
    await Promise.all([...Services.wm.getEnumerator("navigator:browser")].map(win => TabStateFlusher.flushWindow(win)));
    const { tabs, groups } = openTabs(new Set(Object.keys(names)));
    const { [PICTURE]: picture } = await NewTabSettings.get({ [PICTURE]: "" });
    const data = {
      created: Date.now(),
      items: rename(values, names),
      picture,
      tabs: tabs.map(tab => ({ ...tab, container: names[tab.container] })),
      groups,
      ...(logins && { logins: LoginHelper.loginsToVanillaObjects(await userLogins()) }),
    };
    return seal(KIND, data, await deriveKey(password));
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
      (data.logins && !Array.isArray(data.logins))) throw new VaultError("damaged");
    return data;
  },

  /** Compare a decrypted backup with this profile. Returns what a restore would do, for each
   * part { total, added: [names], changed: [names] }, and the changes for restore(). */
  async plan(data) {
    const { values, knows } = await readItems({ logins: true, locks: true });
    const names = pair(values, data.items);
    const items = rename(data.items, Object.fromEntries(Object.entries(names).map(([local, id]) => [id, local])));
    const parts = Object.fromEntries(PARTS.map(part => [part, { total: 0, added: [], changed: [] }]));
    const changes = {};
    for (const [id, value] of Object.entries(items)) {
      const kind = kindOf(id);
      if (!knows(id) || kind === "order") continue;
      const part = parts[PART_OF[kind]];
      const label = value?.name ?? value?.title ?? id.slice(kind.length + 1);
      part.total++;
      if (!Object.hasOwn(values, id)) {
        part.added.push(label || value.url || "");
      } else if (kind === "bookmark" || kind === "workspace" || stable(value) === stable(values[id])) {
        // What this profile has stays as it is.
        continue;
      } else if (kind === "container" && [values[id].route, withoutLogin(values[id].route)].some(route => stable(route) === stable(value.route))) {
        continue;
      } else if (id === "addon:privateDefault" && stable(value) === stable(withoutLogin(values[id]))) {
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
    return { created: data.created, parts, changes, values, tabs: missing, groups: data.groups, picture: data.picture, logins: data.logins };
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
    for (const { url, title, container, workspace, pinned, group } of tabs) {
      const userContextId = Number(/^container:firefox-container-(\d+)$/.exec(container ?? "")?.[1] ?? 0);
      // Outside of its container the page would use another login and another connection.
      if (container && !ContextualIdentityService.getPublicIdentityFromId(userContextId)) continue;
      const tab = gBrowser.addTab(url, {
        triggeringPrincipal: Services.scriptSecurityManager.createNullPrincipal({ userContextId }),
        inBackground: true, createLazyBrowser: true, lazyTabTitle: title, userContextId, bulkOrderedOpen: true,
      });
      opened++;
      if (pinned) gBrowser.pinTab(tab);
      const id = workspace?.slice(10) ?? "main";
      SessionStore.setCustomTabValue(tab, TAB_WORKSPACE, JSON.stringify(id));
      if (id !== active && !pinned) gBrowser.hideTab(tab, ADDON);
      if (group && !pinned) members.set(group, [...(members.get(group) ?? []), tab]);
    }
    for (const [id, own] of members) {
      const { name = "", color, collapsed } = groups[id] ?? {};
      const created = gBrowser.addTabGroup(own, { label: name, ...(color && { color }), insertBefore: own[0] });
      if (created) created.collapsed = !!collapsed;
    }
    return opened;
  },
};
