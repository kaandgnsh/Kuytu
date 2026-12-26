/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Reads the settings, the workspaces, the containers and the bookmarks of this profile as a
 * flat map of items, and writes changes back. KuytuMerge.sys.mjs describes the items. */

import { PlacesUtils } from "resource://gre/modules/PlacesUtils.sys.mjs";
import { askAddon } from "chrome://browser/content/kuytu-addon.sys.mjs";
import { ContainerFolders } from "chrome://browser/content/kuytu-container-folders.sys.mjs";
import { NewTabSettings } from "chrome://browser/content/kuytu-settings.sys.mjs";
import { ROOTS, kindOf, lostParents } from "chrome://browser/content/kuytu-merge.sys.mjs";
import { KuytuLook } from "chrome://browser/content/kuytu-look.sys.mjs";
import { KuytuMemory } from "chrome://browser/content/kuytu-memory.sys.mjs";
import { FEATURES, KuytuFeatures } from "chrome://browser/content/kuytu-features.sys.mjs";
import { KuytuFilterLists } from "chrome://browser/content/kuytu-filter-lists.sys.mjs";

const { bookmarks: Bookmarks } = PlacesUtils;

// The engine marks the preferences that are a choice of the user and mean the same on every
// computer. Left out: what belongs to one profile, and marks that a tour was shown.
const SHARED = "services.sync.prefs.sync.";
const NOT_SHARED = /feature-tour|upgradeDialog|nimbus|shield|activeThemeID|personal_cert|disable_button|mode_ever|newtabpage/;
// Every switch of KuytuFeatures.sys.mjs, except those below, and what else the settings page holds.
const FEATURE_PREFS = FEATURES.flatMap(({ states, sites }) => [...Object.values(states ?? {}).flatMap(Object.keys), ...(sites ? [sites.pref] : [])]);
const OWN_PREFS = [
  "browser.uidensity", "browser.urlbar.trimURLs", "intl.locale.requested",
  "kuytu.ai.localAddress", "kuytu.ai.localModel", "kuytu.ai.sites", "kuytu.feeds.minutes", "kuytu.keys.excluded",
  "kuytu.focus.minutes", "kuytu.focus.sites", "kuytu.memory.blocked", "kuytu.readLater.removeRead", "security.tls.version.min",
  "sidebar.position_start", "sidebar.verticalTabs", "signon.rememberSignons",
];
// Only a restore, which the user confirms, may bring these to another computer: the first two ask a
// service on the internet or tell other programs about tabs, the next belong to a memory and a
// model that stay where they are, and the last start tools and can block every other site.
const BACKUP_PREFS = [
  "kuytu.leakCheck.auto", "kuytu.plasma.enabled",
  "kuytu.memory.embedModel", "kuytu.memory.keepDays", "kuytu.memory.maxMegabytes",
  "kuytu.tools.enabled", "kuytu.tools.capture", "network.proxy.allow_hijacking_localhost",
];
// Turning the memory on tests the keyring of the system.
const LEFT_OUT = ["kuytu.memory.enabled"];
/** The settings of the add-on that are a connection and can hold the login of a proxy. */
export const ROUTES = ["privateDefault", "normalRoute"];
const NEWTAB_KEYS = [
  "shortcuts", "customSearchEngines", "kuytu_search_engine_selected", "kuytu_newtab_parts",
  "kuytu_artwork_enabled", "kuytu_artwork_category", "kuytu_artwork_refresh",
];
const CONTAINER = "firefox-container-";
const TYPES = { bookmark: Bookmarks.TYPE_BOOKMARK, folder: Bookmarks.TYPE_FOLDER, separator: Bookmarks.TYPE_SEPARATOR };

// An add-on has another address in every profile, for example as the home page.
const setByAddon = name => Services.prefs.getPrefType(name) === Services.prefs.PREF_STRING && Services.prefs.getStringPref(name).includes("moz-extension://");

function prefNames(whole) {
  const marks = Services.prefs.getBranch(SHARED);
  return new Set([
    ...marks.getChildList("").filter(name => marks.getBoolPref(name, false) && !NOT_SHARED.test(name)),
    ...FEATURE_PREFS, ...OWN_PREFS, ...BACKUP_PREFS,
  ].filter(name => !LEFT_OUT.includes(name) && (whole || !BACKUP_PREFS.includes(name)) && !setByAddon(name)));
}

function readPref(name) {
  const { prefs } = Services;
  return {
    [prefs.PREF_BOOL]: () => prefs.getBoolPref(name),
    [prefs.PREF_INT]: () => prefs.getIntPref(name),
    [prefs.PREF_STRING]: () => prefs.getStringPref(name),
  }[prefs.getPrefType(name)]();
}

function writePref(name, value) {
  if (value === null) Services.prefs.clearUserPref(name);
  else if (typeof value === "boolean") Services.prefs.setBoolPref(name, value);
  else if (Number.isInteger(value)) Services.prefs.setIntPref(name, value);
  else if (typeof value === "string") Services.prefs.setStringPref(name, value);
  else throw new TypeError(`${name} has no usable value`);
}

function readFolder(node, items) {
  const children = node.children ?? [];
  if (children.length) items[`order:${node.guid}`] = children.map(({ guid }) => guid);
  for (const child of children) {
    const type = Object.keys(TYPES).find(key => TYPES[key] === child.typeCode);
    items[`bookmark:${child.guid}`] = {
      type, parent: node.guid, title: child.title ?? "", added: Math.floor(child.dateAdded / 1000),
      ...(type === "bookmark" && { url: child.uri }),
      ...(child.keyword && { keyword: child.keyword }),
      ...(child.tags && { tags: child.tags.split(",").sort() }),
    };
    if (type === "folder") readFolder(child, items);
  }
}

/** A route without the login of its proxy. */
export function withoutLogin({ proxy, ...route }) {
  if (!proxy) return route;
  const { username, password, ...rest } = proxy;
  return { ...route, proxy: rest };
}

/** Return { values, knows, fields }: all items of this profile, whether this version of Kuytu
 * understands an id, and the fields that it can store. Throws when a part cannot be read: a
 * missing part is not a deleted one. `logins` keeps the user name and the password of proxies.
 * `whole` is for the backup: also what belongs to this computer or to the person in front of it, such
 * as the locks of workspaces, the download folders of containers, the connection of normal windows,
 * the bridges of Tor, the look of sites (a list of visited hosts) and the lists of uBlock Origin,
 * which it downloads from the internet. */
export async function readItems({ logins = false, whole = false } = {}) {
  const names = prefNames(whole);
  const values = {};
  for (const name of names) {
    if (Services.prefs.prefHasUserValue(name)) values[`pref:${name}`] = readPref(name);
  }
  // Without uBlock Origin there is nothing to read or to turn on.
  const filters = whole && KuytuFilterLists.running ? FEATURES.filter(({ lists }) => lists).map(({ id }) => id) : [];
  const states = filters.length ? await KuytuFeatures.states() : {};
  // null: the user chose some lists of a group in uBlock Origin itself.
  for (const id of filters) if (states[id]) values[`filter:${id}`] = states[id] === "on";
  const addon = await askAddon({ type: "kuytu_data_read" });
  if (!whole) {
    delete addon.settings.normalRoute;
    delete addon.settings.torBridges;
  }
  const looks = whole ? KuytuLook.pack() : null;
  for (const [host, value] of Object.entries(looks ?? {})) values[`look:${host}`] = value;
  const route = value => (logins ? value : withoutLogin(value));
  for (const [key, value] of Object.entries(addon.settings)) values[`addon:${key}`] = ROUTES.includes(key) ? route(value) : value;
  const placed = ({ container, ...value }) => ({ ...value, ...(container && { container: `container:${container}` }) });
  for (const [id, { options, ...value }] of addon.workspaces) {
    const { lock, ...more } = options;
    const kept = whole && lock ? { ...more, lock } : more;
    values[`workspace:${id}`] = placed({ ...value, ...(Object.keys(kept).length && { options: kept }) });
  }
  const folders = whole ? ContainerFolders.all() : {};
  for (const [id, value] of addon.containers) {
    const downloadFolder = folders[id.slice(CONTAINER.length)];
    values[`container:${id}`] = { ...value, route: route(value.route), ...(downloadFolder && { downloadFolder }) };
  }
  for (const [host, value] of addon.sites) values[`site:${host}`] = placed(value);
  for (const [key, value] of Object.entries(await NewTabSettings.get(NEWTAB_KEYS))) values[`newtab:${key}`] = value;
  const tree = await PlacesUtils.promiseBookmarksTree(Bookmarks.rootGuid);
  for (const root of tree.children) if (ROOTS.includes(root.guid)) readFolder(root, values);

  const knows = id => {
    const kind = kindOf(id);
    const name = id.slice(kind.length + 1);
    if (kind === "pref") return names.has(name);
    if (kind === "addon") return addon.known.includes(name);
    if (kind === "newtab") return NEWTAB_KEYS.includes(name);
    if (kind === "filter") return filters.includes(name);
    if (kind === "look") return looks !== null;
    return ["workspace", "container", "site", "bookmark", "order"].includes(kind);
  };
  const fields = { workspace: ["name", "color", "pinned", "options", "container"], container: ["name", "color", "icon", "route"], site: ["container"] };
  return { values, knows, fields };
}

function bookmarkInfo(guid, { type, title, url, added, keyword, tags }) {
  return {
    guid, type: TYPES[type],
    ...(type !== "separator" && { title }),
    ...(type === "bookmark" && { url }),
    ...(keyword && { keyword }), ...(tags?.length && { tags }),
    // A clock that is ahead would make the date invalid here.
    ...(added > 0 && added <= Date.now() && { dateAdded: new Date(added) }),
  };
}

/** Bring the bookmarks to the values of `changes`. `all` is the complete state after it. */
async function writeBookmarks(changes, before, all, failed) {
  const ids = Object.keys(changes).filter(id => kindOf(id) === "bookmark");
  const homeless = lostParents(all);
  const parentOf = id => homeless[id] ?? all[id].parent;
  const wanted = new Set([...ids.filter(id => changes[id]), ...Object.keys(homeless)]);

  // New items go in as whole branches: thousands of single ones would take minutes.
  const fresh = [...wanted].filter(id => !before[id]);
  const nodes = new Map(fresh.map(id => [id, bookmarkInfo(id.slice(9), all[id])]));
  const branches = new Map();
  for (const id of fresh) {
    const parent = parentOf(id);
    const folder = nodes.get(`bookmark:${parent}`);
    if (folder) (folder.children ??= []).push(nodes.get(id));
    else branches.set(parent, [...(branches.get(parent) ?? []), nodes.get(id)]);
  }
  for (const [guid, children] of branches) {
    try {
      await Bookmarks.insertTree({ guid, children }, { fixupOrSkipInvalidEntries: true });
    } catch (error) {
      console.error("Kuytu: bookmarks were not added.", error);
    }
  }

  for (const id of wanted) {
    if (!before[id]) continue;
    const { title, url, keyword, tags = [], type } = all[id];
    const guid = id.slice(9);
    const old = before[id];
    try {
      const change = {
        ...(title !== old.title && type !== "separator" && { title }),
        ...(url !== old.url && { url }),
        ...(parentOf(id) !== old.parent && { parentGuid: parentOf(id), index: Bookmarks.DEFAULT_INDEX }),
      };
      if (Object.keys(change).length) await Bookmarks.update({ guid, ...change });
      if (type !== "bookmark") continue;
      if (keyword !== old.keyword) {
        if (old.keyword) await PlacesUtils.keywords.remove(old.keyword);
        if (keyword) await PlacesUtils.keywords.insert({ keyword, url });
      }
      if (String(tags) !== String(old.tags ?? [])) {
        const uri = Services.io.newURI(url);
        PlacesUtils.tagging.untagURI(uri, null);
        if (tags.length) PlacesUtils.tagging.tagURI(uri, tags);
      }
    } catch (error) {
      console.error("Kuytu: a bookmark was not changed.", error);
      failed.add(id);
    }
  }

  // Inner items first, so that a folder is empty when its turn comes.
  const depth = id => (before[id] ? 1 + depth(`bookmark:${before[id].parent}`) : 0);
  for (const id of ids.filter(key => changes[key] === null && before[key]).sort((a, b) => depth(b) - depth(a))) {
    await Bookmarks.remove(id.slice(9), { preventRemovalOfNonEmptyFolders: true }).catch(error => {
      console.error("Kuytu: a bookmark was not deleted.", error);
      failed.add(id);
    });
  }
  for (const id of Object.keys(changes).filter(key => kindOf(key) === "order" && changes[key])) {
    const guid = id.slice(6);
    // The folder itself can be gone. The order is not worth an error.
    if (ROOTS.includes(guid) || all[`bookmark:${guid}`]) await Bookmarks.reorder(guid, changes[id]).catch(() => {});
  }
}

/** Write `changes` ({ id: value }, null deletes). `before` is what readItems() returned.
 * Returns { failed: Set of ids, names: { id: id that the browser gave } }. */
export async function writeItems(changes, before) {
  const failed = new Set();
  const names = {};
  const forAddon = [];
  const filters = {};
  for (const [id, value] of Object.entries(changes)) {
    const kind = kindOf(id);
    const name = id.slice(kind.length + 1);
    try {
      if (kind === "pref") {
        // The mode "always" also sets a preference of the engine.
        if (name === "kuytu.darkPages") KuytuLook.mode = value ?? "system";
        writePref(name, value);
        // What was kept of a site leaves the memory when the site is blocked, as on its own page.
        if (name === "kuytu.memory.blocked") KuytuMemory.removeBlocked().catch(console.error);
      }
      else if (kind === "look") KuytuLook.restore(name, value);
      else if (kind === "filter") filters[name] = value ? "on" : "off";
      // An empty value makes the page use its default.
      else if (kind === "newtab") await NewTabSettings.set({ [name]: value });
      else if (kind === "addon") forAddon.push({ id, change: { kind: "setting", id: name, value } });
      else if (["workspace", "container", "site"].includes(kind)) {
        forAddon.push({ id, change: { kind, id: name, value: value?.container ? { ...value, container: value.container.slice(10) } : value } });
      }
    } catch (error) {
      console.error(`Kuytu: ${id} was not written.`, error);
      failed.add(id);
    }
  }
  if (Object.keys(filters).length) {
    await KuytuFeatures.set(filters).catch(error => {
      console.error("Kuytu: the filter lists were not written.", error);
      for (const name of Object.keys(filters)) failed.add(`filter:${name}`);
    });
  }
  if (forAddon.length) {
    const written = await askAddon({ type: "kuytu_data_write", changes: forAddon.map(({ change }) => change) });
    written.forEach((name, index) => {
      const { id, change } = forAddon[index];
      if (name === null) failed.add(id);
      else if (name !== change.id) names[id] = `${change.kind}:${name}`;
      if (name !== null && change.value?.downloadFolder) ContainerFolders.set(name.slice(CONTAINER.length), change.value.downloadFolder);
    });
  }
  const all = { ...before, ...changes };
  for (const id of Object.keys(all)) if (all[id] === null) delete all[id];
  await writeBookmarks(changes, before, all, failed);
  // An address that this version refuses is left out silently. It must not count as deleted.
  const added = Object.keys(changes).filter(id => kindOf(id) === "bookmark" && changes[id] && !before[id]);
  for (const id of added) {
    if (!await Bookmarks.fetch(id.slice(9))) failed.add(id);
  }
  return { failed, names };
}
