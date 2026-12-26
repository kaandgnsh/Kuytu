/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Shows the running downloads of Prism among the downloads of the browser: progress, speed,
 * pause, resume and cancel work in the usual panel. Prism does the work. Everything goes
 * through its own command line tool, which answers only while Prism allows it in
 * Settings > MCP & CLI. */

import { BrowserWindowTracker } from "resource:///modules/BrowserWindowTracker.sys.mjs";
import { Downloads } from "resource://gre/modules/Downloads.sys.mjs";
import { NativeManifests } from "resource://gre/modules/NativeManifests.sys.mjs";
import { Subprocess } from "resource://gre/modules/Subprocess.sys.mjs";
import { setTimeout } from "resource://gre/modules/Timer.sys.mjs";

const RUNNING = new Set(["queued", "connecting", "downloading", "retrying", "processing"]);
const INTERVAL = 1000;
// Prism can first ask the user where to save a file.
const WAIT_FOR_NEW = 120000;
const WAIT_SHORT = 5000;
const HINT_PREF = "kuytu.prism.hintShown";

async function readAll(pipe) {
  let text = "", part;
  while ((part = await pipe.readString())) text += part;
  return text;
}

/** Its tool would start Prism again when the user closed it. Prism notes its process here. */
async function isPrismOpen() {
  // Prism is only bundled on Linux; Windows has no /proc and no Prism bundle.
  if (Services.appinfo?.OS === "WINNT") return false;
  const home = Services.dirsvc.get("Home", Ci.nsIFile).path;
  const folder = Services.env.get("PRISM_DATA_DIR") ||
    PathUtils.join(Services.env.get("XDG_DATA_HOME") || PathUtils.join(home, ".local", "share"), "prism");
  try {
    const { pid } = await IOUtils.readJSON(PathUtils.join(folder, "ipc.json"));
    return await IOUtils.exists(`/proc/${Number(pid)}`);
  } catch {
    return false;
  }
}

/** Takes the place of the part of a Firefox download that fetches the file. */
class PrismSaver {
  // The engine must not warn about this download or stop it when the browser closes, and must
  // not show it to add-ons: the one of Prism would send it to Prism again.
  runsElsewhere = true;
  running = true;
  completed = false;

  constructor(prism, id, download) {
    Object.assign(this, { prism, id, download });
  }

  execute(setBytes) {
    return new Promise((resolve, reject) => {
      Object.assign(this, { setBytes, finish: resolve, fail: reject });
      if (this.completed) {
        resolve();
      } else if (!this.running) {
        this.running = true;
        this.prism.command("resume", this.id).catch(reject);
      }
    });
  }

  cancel() {
    if (this.running && !this.download._finalized) {
      this.running = false;
      this.prism.command("pause", this.id).catch(console.error);
    }
    this.fail(new Error("Paused"));
  }

  /** The user cancelled the download. Clearing the list of the browser changes nothing in Prism. */
  async removeData(canRemoveFinalTarget = false) {
    if (canRemoveFinalTarget || this.download._finalized) return;
    await this.prism.command("remove", this.id);
    await this.prism.forget(this.id);
  }

  toSerializable() {
    return null;
  }
}

export class PrismDownloads {
  /** Null until Prism answered once; then whether it lets the browser see its downloads. */
  allowed = null;
  #tool = null;
  #downloads = new Map();
  #timer = null;
  #until = 0;
  #announce = false;
  #changes = 0;
  #last = Promise.resolve();
  #updating = null;

  /** Prism answered its add-on, so it runs. Look at its downloads now. */
  async follow(context, { isNew }) {
    this.#tool ??= (await NativeManifests.lookupManifest("stdio", "dev.prism.host", context))?.manifest.path;
    if (isNew) this.#announce = true;
    this.watch(isNew ? WAIT_FOR_NEW : WAIT_SHORT);
  }

  watch(duration = WAIT_SHORT) {
    this.#until = Math.max(this.#until, Date.now() + duration);
    if (!this.#tool || this.#timer) return;
    const poll = async () => {
      let running = false;
      try {
        running = await this.#update();
      } catch (error) {
        console.error("Kuytu: Prism did not list its downloads.", error);
      }
      const goOn = this.allowed && (running || Date.now() < this.#until);
      this.#timer = goOn ? setTimeout(poll, INTERVAL) : null;
      if (!goOn) this.#announce = false;
    };
    this.#timer = setTimeout(poll, 0);
  }

  /** Ask now whether the browser may see the downloads. Null: Prism is not open. */
  async check() {
    this.allowed = null;
    if (this.#tool) await this.#update();
    return this.allowed;
  }

  /** What works right now, also before Prism answered its add-on for the first time. */
  async status() {
    const extension = WebExtensionPolicy.getByID("prism@prismdl.site")?.extension;
    if (!extension) return { addon: false };
    this.#tool ??= (await NativeManifests.lookupManifest("stdio", "dev.prism.host", { extension }))?.manifest.path;
    return { addon: true, installed: !!this.#tool && await IOUtils.exists(this.#tool), open: await isPrismOpen(), allowed: await this.check() };
  }

  /** Change something in Prism. A list that was asked for earlier is then out of date. */
  async command(...args) {
    this.#changes++;
    try {
      return await this.#ask(...args);
    } finally {
      this.#changes++;
      this.watch();
    }
  }

  async forget(id) {
    const download = this.#downloads.get(id);
    if (!download) return;
    this.#downloads.delete(id);
    this.#pause(download);
    await (await Downloads.getList(Downloads.PUBLIC)).remove(download);
  }

  /** Run the tool of Prism, one call after the other. */
  #ask(...args) {
    const run = async () => {
      const process = await Subprocess.call({ command: this.#tool, arguments: [...args, "--json"], stderr: "pipe" });
      const [reply, problem] = await Promise.all([readAll(process.stdout), readAll(process.stderr)]);
      const { exitCode } = await process.wait();
      if (exitCode) throw new Error(problem.trim());
      return JSON.parse(reply);
    };
    const result = this.#last.then(run);
    this.#last = result.catch(() => {});
    return result;
  }

  /** Bring the list of the browser up to date. Returns whether Prism still downloads. */
  #update() {
    this.#updating ??= this.#readList().finally(() => { this.#updating = null; });
    return this.#updating;
  }

  async #readList() {
    if (!await isPrismOpen()) {
      for (const download of this.#downloads.values()) this.#pause(download);
      return false;
    }
    const changes = this.#changes;
    let items;
    try {
      ({ downloads: items } = await this.#ask("list", "--status", "unfinished", "--limit", "500"));
      this.allowed = true;
    } catch (error) {
      if (!error.message.includes("MCP & CLI")) throw error;
      this.allowed = false;
      if (this.#announce) this.#explain();
      return false;
    }
    if (changes !== this.#changes) return true;
    for (const item of items) await this.#show(item);
    const unfinished = new Set(items.map(item => item.id));
    for (const [id, download] of this.#downloads) {
      if (!unfinished.has(id)) await this.#end(id, download);
    }
    return items.some(item => RUNNING.has(item.status));
  }

  async #show(item) {
    const running = RUNNING.has(item.status);
    let download = this.#downloads.get(item.id);
    // The user cleared it from the list of the browser. It comes back when it runs again.
    if (!download || download._finalized) {
      if (!running) return;
      download = await Downloads.createDownload({ source: { url: item.url || "about:blank" }, target: item.path });
      download.saver = new PrismSaver(this, item.id, download);
      download.openDownloadsListOnStart = this.#announce;
      this.#downloads.set(item.id, download);
      download.start().catch(() => {});
      await (await Downloads.getList(Downloads.PUBLIC)).add(download);
    }
    const { saver } = download;
    if (running) {
      saver.running = true;
      if (download.stopped || download.canceled) download.start().catch(() => {});
      saver.setBytes?.(item.downloaded, item.size ?? -1, true);
    } else if (item.status === "failed") {
      saver.running = false;
      saver.fail?.(new Error(item.error || "Prism"));
    } else {
      this.#pause(download);
    }
  }

  /** Prism stopped by itself, so it needs no command. */
  #pause(download) {
    download.saver.running = false;
    download.cancel();
  }

  /** The download left the list of unfinished ones: it is complete, or Prism dropped it. */
  async #end(id, download) {
    const { download: item } = await this.#ask("get", id).catch(() => ({}));
    if (item?.status !== "completed" || item.inTrash) {
      await this.forget(id);
      return;
    }
    this.#downloads.delete(id);
    const { saver } = download;
    download.target.path = item.path;
    saver.completed = true;
    if (download.stopped || download.canceled) download.start().catch(() => {});
    saver.setBytes?.(item.downloaded, item.size ?? item.downloaded, false);
    saver.finish?.();
  }

  /** Tell the user once where Prism keeps the permission. */
  #explain() {
    const window = BrowserWindowTracker.getTopWindow();
    if (!window || Services.prefs.getBoolPref(HINT_PREF, false)) return;
    Services.prefs.setBoolPref(HINT_PREF, true);
    const turkish = Services.locale.appLocaleAsBCP47.startsWith("tr");
    window.gNotificationBox.appendNotification("kuytu-prism", {
      label: turkish
        ? "Prism indirmelerini burada da görebilirsin: Prism › Ayarlar › MCP & CLI bölümündeki izni aç."
        : "You can also see the Prism downloads here: turn on the permission in Prism › Settings › MCP & CLI.",
      priority: window.gNotificationBox.PRIORITY_INFO_MEDIUM,
    }, [{
      label: turkish ? "Ayrıntılar" : "Details",
      accessKey: turkish ? "A" : "D",
      callback: () => {
        window.switchToTabHavingURI("about:kuytu#downloads", true, {
          ignoreFragment: "whenComparingAndReplace",
          triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
        });
      },
    }]);
  }
}

export const KuytuPrism = new PrismDownloads();
