/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* How the data of several computers comes together. No browser code, so it runs in the tests.
 *
 * All data is a flat map of items: "bookmark:<guid>", "order:<folder guid>", "container:<id>",
 * "site:<host>", "workspace:<id>", "pref:<name>", "addon:<key>", "newtab:<key>". An item of the sync is
 * { v: { <device>: <counter> }, at: <ms>, value }; a deleted one has no value. `v` counts the
 * changes of each computer, so "newer" never depends on a clock: a change made after seeing
 * another one always wins. `at` only orders two changes that did not know each other. */

export const ROOTS = ["menu________", "toolbar_____", "unfiled_____", "mobile______"];
const UNFILED = "unfiled_____";

/** JSON with sorted keys, so that equal values have equal text. */
export function stable(value) {
  return JSON.stringify(value, (_key, part) =>
    part && typeof part === "object" && !Array.isArray(part)
      ? Object.fromEntries(Object.keys(part).sort().map(key => [key, part[key]]))
      : part);
}
// Each computer has its own date for a bookmark that both already had, and an existing bookmark
// keeps its date, so the date never counts as a difference.
const comparable = value => stable(value?.added === undefined ? value : { ...value, added: undefined });
const same = (a, b) => comparable(a) === comparable(b);
const live = item => item?.value !== undefined;
const covers = (a, b) => Object.entries(b).every(([device, count]) => (a[device] ?? 0) >= count);
export const kindOf = id => id.slice(0, id.indexOf(":"));

/** Join two versions of an item. `lost` is a value that was replaced without being seen. */
export function mergeItem(a, b) {
  const [aKnowsB, bKnowsA] = [covers(a.v, b.v), covers(b.v, a.v)];
  // Two computers with a copy of one profile can count alike and still differ.
  if (aKnowsB && (!bKnowsA || same(a.value, b.value))) return { item: a };
  if (bKnowsA && !aKnowsB) return { item: b };
  const v = { ...a.v };
  for (const [device, count] of Object.entries(b.v)) v[device] = Math.max(v[device] ?? 0, count);
  // An edit beats a deletion: what someone still works on stays.
  if (!live(a) || !live(b)) return { item: { ...(live(a) ? a : b), v } };
  if (same(a.value, b.value)) return { item: { ...a, at: Math.max(a.at, b.at), v } };
  const aWins = a.at !== b.at ? a.at > b.at : comparable(a.value) > comparable(b.value);
  const [winner, loser] = aWins ? [a, b] : [b, a];
  return { item: { ...winner, v }, lost: loser.value };
}

/** The same text gives the same bookmark id on every computer. */
async function guidFor(text) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return bytes.slice(0, 9).toBase64({ alphabet: "base64url" });
}

/** Join the items of other computers into `mine`. `lost` lists what the user should know. */
export async function mergeStates(mine, others) {
  const items = { ...mine };
  const lost = [];
  for (const other of others) {
    for (const [id, theirs] of Object.entries(other)) {
      if (!Object.hasOwn(items, id)) {
        items[id] = theirs;
        continue;
      }
      const result = mergeItem(items[id], theirs);
      items[id] = result.item;
      if (result.lost === undefined || kindOf(id) === "order") continue;
      if (kindOf(id) === "bookmark" && result.lost.url !== result.item.value.url) {
        // Two addresses for one bookmark: keep the second one beside it.
        const copy = `bookmark:${await guidFor(id + comparable(result.lost))}`;
        const added = { v: result.item.v, at: result.item.at, value: result.lost };
        items[copy] = Object.hasOwn(items, copy) ? mergeItem(items[copy], added).item : added;
      } else {
        lost.push({ id, value: result.lost, kept: result.item.value });
      }
    }
  }
  return { items, lost };
}

/** Compare what the browser holds now with the last sync, and count the changes of `device`.
 * `knows(id)` is false for items of a newer Kuytu: they are passed on, not deleted. */
export function noteChanges(items, values, device, { now, joins, knows = () => true }) {
  const next = { ...items };
  const change = (id, value) => {
    const v = { ...items[id]?.v };
    v[device] = (v[device] ?? 0) + 1;
    // Nobody knows how old the data of a computer is that joins now, so the shared data wins.
    next[id] = { v, at: joins ? 0 : Math.max(1, now), ...(value !== undefined && { value }) };
  };
  let deleted = 0;
  for (const [id, value] of Object.entries(values)) {
    if (!live(items[id]) || !same(items[id].value, value)) change(id, value);
  }
  for (const id of Object.keys(items)) {
    if (!live(items[id]) || Object.hasOwn(values, id) || !knows(id)) continue;
    change(id);
    if (kindOf(id) === "bookmark") deleted++;
  }
  return { items: next, deleted };
}

/** What has to change in the browser: { id: value }, null for a deletion. */
export function difference(items, values, knows = () => true) {
  const changes = {};
  for (const [id, item] of Object.entries(items)) {
    if (!knows(id)) continue;
    if (live(item)) {
      if (!same(item.value, values[id])) changes[id] = item.value;
    } else if (Object.hasOwn(values, id)) {
      changes[id] = null;
    }
  }
  return changes;
}

/** Give every bookmark a folder that exists: its own was deleted, or two folders were moved
 * into each other. Returns { id: guid of the folder } for those that need another one. */
export function lostParents(values) {
  const moved = {};
  const parentOf = guid => moved[`bookmark:${guid}`] ?? values[`bookmark:${guid}`]?.parent;
  for (const id of Object.keys(values).filter(key => kindOf(key) === "bookmark").sort()) {
    const seen = new Set();
    let guid = id.slice(9);
    while (!ROOTS.includes(guid) && !seen.has(guid)) {
      seen.add(guid);
      const parent = parentOf(guid);
      if (!ROOTS.includes(parent) && values[`bookmark:${parent}`]?.type !== "folder") {
        moved[`bookmark:${guid}`] = UNFILED;
        break;
      }
      guid = parent;
    }
    // Back at a folder that was already passed: the circle opens here.
    if (!ROOTS.includes(parentOf(guid) ?? guid)) moved[`bookmark:${guid}`] = UNFILED;
  }
  return moved;
}

function childrenOf(values) {
  const children = new Map();
  for (const [id, value] of Object.entries(values)) {
    if (kindOf(id) !== "bookmark") continue;
    if (!children.has(value.parent)) children.set(value.parent, []);
    children.get(value.parent).push(id);
  }
  for (const [parent, ids] of children) {
    const order = new Map((values[`order:${parent}`] ?? []).map((guid, index) => [`bookmark:${guid}`, index]));
    ids.sort((a, b) => (order.get(a) ?? Infinity) - (order.get(b) ?? Infinity) || (a < b ? -1 : 1));
  }
  return children;
}

/** Find items that are the same thing under two ids: imported from one browser on two
 * computers, or a container of the same name. Returns { id in local: id in foreign }. */
export function pair(local, foreign) {
  const names = {};
  const taken = new Set();
  for (const kind of ["container", "workspace"]) {
    const theirs = Object.keys(foreign).filter(id => kindOf(id) === kind && !Object.hasOwn(local, id));
    for (const id of Object.keys(local).filter(key => kindOf(key) === kind && !Object.hasOwn(foreign, key))) {
      const match = theirs.find(other => !taken.has(other) && foreign[other].name === local[id].name);
      if (!match) continue;
      names[id] = match;
      taken.add(match);
    }
  }
  const mine = childrenOf(local);
  const theirs = childrenOf(foreign);
  const content = ({ type, title, url }) => (type === "bookmark" ? url : type === "folder" ? `folder ${title}` : type);
  const walk = (parent, foreignParent) => {
    const free = (mine.get(parent) ?? []).filter(id => !Object.hasOwn(foreign, id));
    for (const other of theirs.get(foreignParent) ?? []) {
      let match = Object.hasOwn(local, other) ? other : null;
      if (!match) {
        const index = free.findIndex(id => content(local[id]) === content(foreign[other]));
        if (index < 0) continue;
        [match] = free.splice(index, 1);
        names[match] = other;
      }
      if (foreign[other].type === "folder") walk(match.slice(9), other.slice(9));
    }
  };
  for (const root of ROOTS) walk(root, root);
  return names;
}

/** Replace ids, also inside of the values that point to other items. */
export function rename(values, names) {
  const nameOf = id => names[id] ?? id;
  const guidOf = guid => nameOf(`bookmark:${guid}`).slice(9);
  const result = {};
  for (const [id, value] of Object.entries(values)) {
    const kind = kindOf(id);
    if (kind === "order") result[`order:${guidOf(id.slice(6))}`] = value && value.map(guidOf);
    else if (kind === "bookmark" && value) result[nameOf(id)] = { ...value, parent: guidOf(value.parent) };
    // A workspace and a site name the container that they open in.
    else result[nameOf(id)] = value?.container ? { ...value, container: nameOf(value.container) } : value;
  }
  return result;
}

/** A newer Kuytu can store more about an item than this one. Such a field is not deleted, only
 * unknown here, so it is taken from the last sync. `fields` is { kind: [names] }. */
export function keepNewFields(values, items, fields) {
  const result = { ...values };
  for (const [id, value] of Object.entries(values)) {
    const known = fields[kindOf(id)];
    if (!known || !live(items[id])) continue;
    const others = Object.entries(items[id].value).filter(([name]) => !known.includes(name) && !Object.hasOwn(value, name));
    if (others.length) result[id] = { ...Object.fromEntries(others), ...value };
  }
  return result;
}
