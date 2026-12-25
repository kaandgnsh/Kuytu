/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Keeps the bookmarks, workspaces, containers and settings of several computers alike through
 * a folder that the user shares: Syncthing, a USB stick, a network folder. Each computer writes
 * one encrypted file of its own and reads the others, so no two computers write the same file.
 * There is no account and no server, and Kuytu itself sends nothing. */

import { clearInterval, setInterval, setTimeout } from "resource://gre/modules/Timer.sys.mjs";
import { deriveKey, digest, seal, unseal } from "chrome://browser/content/kuytu-vault.sys.mjs";
import { difference, keepNewFields, kindOf, mergeStates, noteChanges, pair, rename, stable } from "chrome://browser/content/kuytu-merge.sys.mjs";
import { readItems, writeItems } from "chrome://browser/content/kuytu-items.sys.mjs";

const lazy = {};
ChromeUtils.defineLazyGetter(lazy, "LoginInfo", () =>
  Components.Constructor("@mozilla.org/login-manager/loginInfo;1", Ci.nsILoginInfo, "init"));

const ENABLED_PREF = "kuytu.sync.enabled";
const KIND = "sync";
const INTERVAL = 5 * 60 * 1000;
const FIRST_AFTER = 15 * 1000;
const MAX_FILE = 128 * 1024 * 1024;
const MAX_LOST = 200;
// So many bookmarks gone at once look like a broken profile, not like a decision.
const MANY = 20;
const LOGIN = { origin: "chrome://kuytu", realm: "Kuytu sync" };

const newId = () => Services.uuid.generateUUID().toString().replace(/[{}-]/g, "").slice(0, 12);

/** `reason`: "folder", "password", "locked", "deletions" (`count` bookmarks) or "failed". */
export class SyncProblem extends Error {
  constructor(reason, details = {}) {
    super(`Kuytu sync: ${reason}`);
    Object.assign(this, { reason }, details);
  }
}

class Sync {
  #state = null;
  #timer = null;
  #running = null;
  #keys = new Map();
  /** What the page shows: { at, problem, files: [{ name, at, problem }] }. */
  status = { at: 0, problem: null, files: [] };

  get #path() {
    return PathUtils.join(PathUtils.profileDir, "kuytu-sync.json");
  }

  /** A temporary profile is deleted when it closes and must not take part. */
  get possible() {
    return !/\/kuytu-private\.[^/]+$/.test(PathUtils.profileDir);
  }

  get enabled() {
    return this.possible && Services.prefs.getBoolPref(ENABLED_PREF, false);
  }

  /** The profiles of the modes are separate on purpose, so their files are too. */
  get #prefix() {
    return `kuytu-${Services.env.get("KUYTU_MODE") || "normal"}-`;
  }

  async #load() {
    this.#state ??= await IOUtils.readJSON(this.#path).catch(() => null);
    return this.#state;
  }

  async #save() {
    await IOUtils.writeJSON(this.#path, this.#state, { tmpPath: `${this.#path}.tmp` });
    await IOUtils.setPermissions(this.#path, 0o600);
  }

  async folder() {
    return (await this.#load())?.folder ?? "";
  }

  /** Values that another computer replaced without having seen them. */
  async lost() {
    return (await this.#load())?.lost ?? [];
  }

  #notify() {
    Services.obs.notifyObservers(null, "kuytu-sync-changed");
  }

  start() {
    if (!this.enabled || this.#timer) return;
    const run = () => void this.round().catch(() => {});
    this.#timer = setInterval(run, INTERVAL);
    setTimeout(run, FIRST_AFTER);
  }

  async enable(folder, password) {
    if (!this.possible) throw new SyncProblem("failed");
    if (!await IOUtils.exists(folder)) throw new SyncProblem("folder");
    this.#keys.clear();
    // A wrong password must show now, and not as a second set of files that nobody can join.
    const others = await this.#read(folder, null, password);
    if (others.some(({ problem }) => problem === "password")) throw new SyncProblem("password");
    this.#state = { version: 1, folder, device: newId(), items: null, names: {}, written: "", lost: [], salt: null };
    await this.#save();
    await this.#storePassword(password);
    Services.prefs.setBoolPref(ENABLED_PREF, true);
    this.start();
    return this.round();
  }

  /** Stop. The files in the folder and the data on this computer stay. */
  async disable() {
    Services.prefs.setBoolPref(ENABLED_PREF, false);
    clearInterval(this.#timer);
    this.#timer = null;
    await this.#running?.catch(() => {});
    this.#keys.clear();
    this.#state = null;
    await IOUtils.remove(this.#path, { ignoreAbsent: true });
    await this.#storePassword(null);
    this.status = { at: 0, problem: null, files: [] };
    this.#notify();
  }

  // The passwords of the browser are the safest place that it has, also with a primary password.
  async #logins() {
    return Services.logins.searchLoginsAsync({ origin: LOGIN.origin, httpRealm: LOGIN.realm });
  }

  async #storePassword(password) {
    for (const login of await this.#logins()) await Services.logins.removeLoginAsync(login);
    if (password) await Services.logins.addLoginAsync(new lazy.LoginInfo(LOGIN.origin, null, LOGIN.realm, "sync", password, "", ""));
  }

  async #password() {
    // A timer must not open the question for the primary password.
    if (!Services.logins.isLoggedIn) throw new SyncProblem("locked");
    const [login] = await this.#logins();
    if (!login) throw new SyncProblem("password");
    return login.password;
  }

  #keyFor(password) {
    return (salt, iterations) => {
      const id = `${iterations} ${salt.toBase64()}`;
      if (!this.#keys.has(id)) this.#keys.set(id, deriveKey(password, salt, iterations));
      return this.#keys.get(id);
    };
  }

  /** Read the files of the folder: [{ device, digest, data, problem }]. One bad file, for
   * example a half copied one, does not stop the others and deletes nothing. */
  async #read(folder, own, password) {
    const files = [];
    for (const path of await IOUtils.getChildren(folder).catch(() => { throw new SyncProblem("folder"); })) {
      const file = PathUtils.filename(path);
      // Syncthing keeps a second version as "….sync-conflict-….kuytu"; it is read like any other.
      if (!file.startsWith(this.#prefix) || !file.endsWith(".kuytu")) continue;
      const device = file.slice(this.#prefix.length).split(".")[0];
      const entry = { device, own: file === own, name: device };
      files.push(entry);
      try {
        const { size, lastModified } = await IOUtils.stat(path);
        entry.at = lastModified;
        if (size > MAX_FILE) throw new Error("too large");
        const text = await IOUtils.readUTF8(path);
        entry.digest = await digest(text);
        // The usual case: nobody else touched the file of this computer.
        if (entry.own && entry.digest === this.#state?.written) continue;
        entry.data = await unseal(text, KIND, this.#keyFor(password));
        if (!entry.data?.items || typeof entry.data.items !== "object") throw new Error("no items");
        entry.name = String(entry.data.name || device).slice(0, 64);
      } catch (error) {
        entry.problem = error.reason ?? "damaged";
      }
    }
    return files;
  }

  /** Sync now. `deletions`: "send" or "undo", the answer to SyncProblem "deletions". */
  round({ deletions } = {}) {
    this.#running ??= this.#round(deletions)
      .then(
        files => { this.status = { at: Date.now(), problem: null, files }; },
        error => {
          const problem = error instanceof SyncProblem ? error : new SyncProblem("failed");
          if (problem !== error) console.error("Kuytu: the sync failed.", error);
          this.status = { ...this.status, problem };
          throw problem;
        }
      )
      .finally(() => {
        this.#running = null;
        this.#notify();
      });
    return this.#running;
  }

  async #round(deletions) {
    const state = await this.#load();
    if (!state) throw new SyncProblem("folder");
    const password = await this.#password();
    const own = () => `${this.#prefix}${state.device}.kuytu`;
    const files = await this.#read(state.folder, own(), password);
    const others = files.filter(({ data }) => data).map(({ data }) => data.items);
    // Someone else wrote the file of this computer: the profile was copied or set back. With a
    // new name the changes of both are counted apart again.
    if (files.some(file => file.own && file.digest !== state.written)) state.device = newId();

    const joins = !state.items && others.length > 0;
    const { values, knows, fields } = await readItems();
    this.#nameItems(state, values, others);
    const shared = keepNewFields(rename(values, state.names), state.items ?? {}, fields);
    const noted = noteChanges(state.items ?? {}, shared, state.device, { now: Date.now(), joins, knows });
    let mine = noted.items;
    if (noted.deleted > MANY && noted.deleted > Object.keys(shared).filter(id => kindOf(id) === "bookmark").length && deletions !== "send") {
      if (deletions !== "undo") throw new SyncProblem("deletions", { count: noted.deleted });
      // Forget that they are missing, so that they are written back below.
      mine = { ...mine, ...Object.fromEntries(Object.entries(state.items).filter(([id, item]) => ["bookmark", "order"].includes(kindOf(id)) && item.value)) };
    }
    const merged = await mergeStates(mine, others);
    await this.#apply(state, merged.items, shared, knows);
    state.lost = [...merged.lost.map(entry => ({ ...entry, at: Date.now() })), ...state.lost].slice(0, MAX_LOST);
    await this.#write(state, own(), password);
    return files.filter(file => !file.own).map(({ name, at, problem }) => ({ name, at, problem }));
  }

  /** Containers have a number that means something else on another computer, and bookmarks that
   * were imported twice have two ids. Give each item the name that all computers use. */
  #nameItems(state, values, others) {
    const known = id => Object.hasOwn(state.names, id) || Object.hasOwn(state.items ?? {}, id);
    const mine = rename(values, state.names);
    const foreign = {};
    for (const items of others) {
      for (const [id, { value }] of Object.entries(items)) {
        if (value !== undefined && !Object.hasOwn(state.items ?? {}, id)) foreign[id] = value;
      }
    }
    // Folders that are already shared lead to the new items inside of them.
    for (const [id, value] of Object.entries(mine)) {
      if (Object.hasOwn(state.items ?? {}, id) && ["bookmark", "order"].includes(kindOf(id))) foreign[id] ??= value;
    }
    Object.assign(state.names, pair(mine, foreign));
    for (const id of Object.keys(values)) {
      if (kindOf(id) === "container" && !known(id)) state.names[id] = `container:${newId()}`;
    }
  }

  async #apply(state, items, shared, knows) {
    const changes = difference(items, shared, knows);
    const back = Object.fromEntries(Object.entries(state.names).map(([local, name]) => [name, local]));
    const { failed, names } = await writeItems(rename(changes, back), rename(shared, back));
    for (const [id, given] of Object.entries(names)) state.names[given] = state.names[id] ?? id;
    // What could not be written keeps its old state, so the next round tries it again.
    const before = state.items ?? {};
    for (const id of failed) {
      const name = state.names[id] ?? id;
      if (before[name]) items[name] = before[name];
      else delete items[name];
    }
    state.items = items;
  }

  async #write(state, file, password) {
    const path = PathUtils.join(state.folder, file);
    const content = await digest(stable(state.items));
    if (content !== state.content || !await IOUtils.exists(path)) {
      const lock = await this.#keyFor(password)(
        state.salt ? Uint8Array.fromBase64(state.salt) : crypto.getRandomValues(new Uint8Array(16)), state.iterations);
      Object.assign(state, { salt: lock.salt, iterations: lock.iterations, content });
      const text = await seal(KIND, { name: Services.dns.myHostName, items: state.items }, lock);
      const { written } = state;
      state.written = await digest(text);
      // Saved first: a file that this profile does not know would look like a stranger's.
      await this.#save();
      try {
        await IOUtils.writeUTF8(path, text, { tmpPath: `${path}.tmp` });
      } catch (error) {
        console.error("Kuytu: the sync file was not written.", error);
        Object.assign(state, { written, content: "" });
        await this.#save();
        throw new SyncProblem("folder");
      }
      return;
    }
    await this.#save();
  }

  /** Take a replaced value back after all, or only forget it. */
  async settle(index, restore) {
    await this.#running?.catch(() => {});
    const state = await this.#load();
    const [entry] = state.lost.splice(index, 1);
    if (restore && entry) {
      const { values } = await readItems();
      const back = Object.fromEntries(Object.entries(state.names).map(([local, name]) => [name, local]));
      await writeItems(rename({ [entry.id]: entry.value }, back), values);
    }
    await this.#save();
    if (restore) await this.round();
    this.#notify();
  }
}

export const KuytuSync = new Sync();
