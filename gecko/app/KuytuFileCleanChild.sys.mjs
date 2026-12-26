/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Runs in every page. When the user gives a page a picture or a PDF, in a file field or by dropping
 * it, the page gets a copy without location, device and author (KuytuFileClean.sys.mjs). The event
 * stops before the page sees it and comes again with the clean files. */

import { cleanFile, mayHide } from "chrome://browser/content/kuytu-file-clean.sys.mjs";

// Such a page belongs to the user, for example a photo server at home that sorts by place and date.
const LOCAL = /^[\d.]+$|^\[|^[^.]+$|\.(?:local|localhost|localdomain|lan|home|internal|intranet|test|arpa)$/i;

/** Whether files for this host stay as they are. */
export const keepsFiles = (host, sites) => LOCAL.test(host) || sites.split(/[\s,]+/).some(site => site && (host === site || host.endsWith(`.${site}`)));

export class KuytuFileCleanChild extends JSWindowActorChild {
  #own = false;
  #accepts = false;

  get isWanted() {
    const { protocol, hostname } = this.document.location;
    return /^https?:$/.test(protocol) && !keepsFiles(hostname, Services.cpmm.sharedData.get("kuytu-files-keep") ?? "");
  }

  handleEvent(event) {
    if (this.#own || !event.isTrusted) return;
    if (event.type === "dragover") {
      // This listener runs after the page, so it knows whether the page wants the file.
      this.#accepts = event.defaultPrevented;
      return;
    }
    const target = event.composedTarget;
    const isField = target?.localName === "input" && target.type === "file";
    if (event.type === "drop") {
      const { dataTransfer } = event;
      // A file field takes the drop itself and then says "input". A folder has no files to read here.
      if (isField || !this.#accepts || !this.#isWork([...dataTransfer.files]) ||
          [...dataTransfer.items].some(item => item.webkitGetAsEntry?.()?.isDirectory)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      this.#dropAgain(event, target, dataTransfer).catch(console.error);
      return;
    }
    if (!isField || target.webkitdirectory) return;
    // "change" follows "input" at once. Both wait.
    if (event.type === "input") {
      const files = [...target.files];
      if (!this.#isWork(files)) return;
      target.mozSetFileArray([]);
      this.waiting = target;
      this.#fill(target, files).catch(console.error);
    } else if (this.waiting !== target) return;
    event.stopImmediatePropagation();
  }

  #isWork(files) {
    return files.some(mayHide) && this.isWanted;
  }

  async #clean(files) {
    const { contentWindow } = this;
    const report = { cleaned: 0, failed: 0 };
    const made = [];
    for (const file of files) {
      // A copy that belongs to this module: it may not read the bytes of an object of the page.
      const { state, bytes } = mayHide(file) ? await cleanFile(new File([file], file.name)) : {};
      if (state in report) report[state]++;
      made.push(bytes ? new contentWindow.File([Cu.cloneInto(bytes, contentWindow)], file.name, { type: file.type, lastModified: file.lastModified }) : file);
    }
    if (report.cleaned || report.failed) this.sendAsyncMessage("Files", report);
    return made;
  }

  #send(target, event) {
    this.#own = true;
    try {
      // Sent from here it counts as an event of the browser, not of the page.
      target.dispatchEvent(event);
    } finally {
      this.#own = false;
    }
  }

  async #fill(target, files) {
    const { Event } = this.contentWindow;
    // Without a clean copy the page gets what the user chose, and the user reads that.
    const made = await this.#clean(files).catch(error => {
      console.error(error);
      return files;
    });
    if (this.waiting === target) this.waiting = null;
    target.mozSetFileArray(made);
    this.#send(target, new Event("input", { bubbles: true, composed: true }));
    this.#send(target, new Event("change", { bubbles: true }));
  }

  async #dropAgain({ clientX, clientY, screenX, screenY, ctrlKey, shiftKey, altKey, metaKey }, target, old) {
    const { contentWindow } = this;
    // Both are empty as soon as the event is over.
    const texts = [...old.types].filter(type => type !== "Files").map(type => [type, old.getData(type)]);
    const files = [...old.files];
    const made = await this.#clean(files).catch(error => {
      console.error(error);
      return files;
    });
    // The page only sees what was put in with its own rights.
    const sandbox = Cu.Sandbox(contentWindow, { sandboxPrototype: contentWindow, sandboxName: "Kuytu: dropped files" });
    const fill = Cu.evalInSandbox("(files, texts) => { const all = new DataTransfer(); for (const [type, text] of texts) all.setData(type, text); for (const file of files) all.items.add(file); return all; }", sandbox);
    // Files copied into the sandbox would belong to it, and the page could not read them.
    const dataTransfer = fill(Cu.cloneInto(made, contentWindow, { wrapReflectors: true }), Cu.cloneInto(texts, sandbox));
    this.#send(target, new contentWindow.DragEvent("drop", {
      bubbles: true, cancelable: true, composed: true, view: contentWindow, dataTransfer,
      clientX, clientY, screenX, screenY, ctrlKey, shiftKey, altKey, metaKey,
    }));
  }
}
