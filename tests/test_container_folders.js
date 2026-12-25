"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "../gecko/app/KuytuContainerFolders.sys.mjs"), "utf8")
  .replace(/^import .*$/gm, "")
  .concat(`
    const Downloads = {
      async getPreferredDownloadsDirectory() { return "/general"; },
      async createDownload(properties) { return properties; },
    };
    class DownloadLastDir {
      async getFileAsync() { return "/last"; }
      setFile(address, file) { DownloadLastDir.written.push(file); }
    }
    DownloadLastDir.written = [];
    // Like the engine: asks for the folders within the call, and remembers the folder at its end.
    class nsUnknownContentTypeDialog {
      async promptForSaveToFileAsync(launcher) {
        const last = new DownloadLastDir();
        const answers = [Downloads.getPreferredDownloadsDirectory(), last.getFileAsync(launcher.source)];
        const [preferred, remembered] = await Promise.all(answers);
        last.setFile(launcher.source, "/chosen");
        return remembered ?? preferred;
      }
    }
    export { DownloadLastDir, Downloads, nsUnknownContentTypeDialog };`);

(async () => {
  const observers = {};
  const contexts = {};
  const usable = new Set(["/bank", "/shop"]);
  const files = [];
  const messages = [];
  let stored = "{}";
  const box = {
    PRIORITY_WARNING_MEDIUM: 5,
    getNotificationWithValue: () => null,
    appendNotification: async (_id, { label }) => { messages.push(label); },
  };
  Object.assign(globalThis, {
    Ci: { nsIHttpChannel: "http", nsIFile: "file" },
    Cc: { "@mozilla.org/file/local;1": { createInstance: () => ({
      initWithPath(value) { this.path = value; },
      isDirectory() { return usable.has(this.path); },
      isWritable: () => true,
    }) } },
    Services: {
      locale: { appLocaleAsBCP47: "tr-TR" },
      prefs: { getStringPref: () => stored, setStringPref: (_name, value) => { stored = value; } },
      obs: { addObserver: (listener, topic) => { observers[topic] = listener; } },
      wm: { getMostRecentWindow: () => ({ gNotificationBox: box }) },
    },
    BrowsingContext: { get: id => contexts[id] ?? null },
    IOUtils: {
      remove: async file => { files.push(["remove", file]); },
      createUniqueFile: async (folder, name) => { files.push(["create", `${folder}/${name}`]); return `${folder}/${name}`; },
    },
    PathUtils: { filename: file => file.split("/").at(-1) },
  });
  const { ContainerFolders, DownloadLastDir, Downloads, KuytuContainerFolders, folderFor, nsUnknownContentTypeDialog } =
    await import("data:text/javascript," + encodeURIComponent(source));
  KuytuContainerFolders.start();
  KuytuContainerFolders.start();

  ContainerFolders.set(1, "/bank");
  ContainerFolders.set(2, "/gone");
  ContainerFolders.set(3, "/shop");
  ContainerFolders.set(3, null);
  assert.deepEqual(ContainerFolders.all(), { 1: "/bank", 2: "/gone" });
  assert.deepEqual([0, 1, 2, 3].map(id => folderFor(id)), [null, "/bank", null, null]);

  const tab = (id, userContextId) => { contexts[id] = { originAttributes: { userContextId }, get top() { return this; } }; };
  tab(10, 0);
  tab(11, 1);
  tab(12, 2);
  const ask = (browsingContextId, url = "https://a.example/f") =>
    new nsUnknownContentTypeDialog().promptForSaveToFileAsync({ browsingContextId, source: { spec: url } });

  // The container decides, and its folder does not become the last folder of the site.
  assert.equal(await ask(11), "/bank");
  assert.deepEqual(DownloadLastDir.written, []);
  assert.equal(await ask(10), "/last");
  assert.deepEqual(DownloadLastDir.written, ["/chosen"]);
  // Two at the same time do not mix.
  assert.deepEqual(await Promise.all([ask(11), ask(10), ask(11)]), ["/bank", "/last", "/bank"]);
  // A folder that is gone: the general one, with a message.
  assert.deepEqual(messages, []);
  assert.equal(await ask(12), "/last");
  assert.equal(messages.length, 1);
  assert.match(messages[0], /\/gone/);

  // "Save link as" has no tab; the answer of the server tells the container.
  const respond = (url, tabId, userContextId) => observers["http-on-examine-response"]({
    URI: { spec: url }, loadInfo: { targetBrowsingContextID: tabId, originAttributes: { userContextId } }, QueryInterface() { return this; },
  });
  respond("https://b.example/f", 11, 1);
  assert.equal(await ask(0, "https://b.example/f"), "/bank");
  assert.equal(contexts[11].downloadFolderOverride, "/bank");
  respond("https://b.example/f", 10, 0);
  assert.equal(await ask(0, "https://b.example/f"), "/last");
  assert.equal(contexts[10].downloadFolderOverride, undefined);
  respond("https://b.example/g", 12, 2);
  assert.equal(contexts[12].downloadFolderOverride, "");

  // "Save page as" and "Save image as".
  const window = {
    gBrowser: { selectedTab: { userContextId: 1 } },
    async promiseTargetFile(_params, _skipPrompt, address) {
      const last = new DownloadLastDir();
      const preferred = await Downloads.getPreferredDownloadsDirectory();
      const remembered = await last.getFileAsync(address);
      last.setFile(address, "/chosen page");
      return remembered ?? preferred;
    },
  };
  KuytuContainerFolders.attach(window);
  DownloadLastDir.written.length = 0;
  assert.equal(await window.promiseTargetFile({}, false, "address"), "/bank");
  assert.deepEqual(DownloadLastDir.written, []);
  window.gBrowser.selectedTab = { userContextId: 0 };
  assert.equal(await window.promiseTargetFile({}, false, "address"), "/last");
  assert.deepEqual(DownloadLastDir.written, ["/chosen page"]);

  // The video button of Kuytu; other add-ons and tabs without a container stay as they are.
  const video = (addonId, userContextId) => Downloads.createDownload({
    source: { url: "https://v.example/", userContextId, loadingPrincipal: { addonId } },
    target: { path: "/general/video.mp4", partFilePath: "/general/video.mp4.part" },
  });
  assert.deepEqual((await video("kuytu@kuytu.local", 1)).target, { path: "/bank/video.mp4", partFilePath: "/bank/video.mp4.part" });
  assert.deepEqual(files, [["remove", "/general/video.mp4"], ["create", "/bank/video.mp4"]]);
  assert.equal((await video("kuytu@kuytu.local", 0)).target.path, "/general/video.mp4");
  assert.equal((await video("other@example", 1)).target.path, "/general/video.mp4");
  assert.equal(await Downloads.getPreferredDownloadsDirectory(), "/general");
  console.log("container folder tests passed");
})().catch(error => { console.error(error); process.exit(1); });
