"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = name => fs.readFileSync(path.join(__dirname, "../gecko/app", name), "utf8");
const child = read("kuytu-phishing-list-child.js");
const LIST = "curben-phishing";
const PREF = "kuytu.phishingList.added";

/** uBlock Origin with the selection of a user, as far as the script uses it. */
function fakeBlocker(selected) {
  const blocker = {
    isReadyPromise: Promise.resolve(),
    availableFilterLists: { [LIST]: {}, easylist: {}, "TUR-0": {} },
    selectedFilterLists: selected,
    loads: 0,
    applyFilterListSelection({ toSelect = [], toRemove = [], merge }) {
      if (toSelect.length) blocker.selectedFilterLists = [...new Set([...(merge ? blocker.selectedFilterLists : []), ...toSelect])];
      blocker.selectedFilterLists = blocker.selectedFilterLists.filter(list => !toRemove.includes(list));
    },
    loadFilterLists: async () => { blocker.loads++; },
  };
  return blocker;
}

/** An extension whose background page runs the real child script. */
function fakeExtension(blocker) {
  const toParent = new Map();
  const toChild = new Map();
  const send = (listeners, name, data) => queueMicrotask(() => listeners.get(name)?.({ data }));
  return {
    id: "uBlock0@raymondhill.net",
    promiseBackgroundStarted: async () => {},
    backgroundContext: { xulBrowser: { messageManager: {
      addMessageListener: (name, listener) => toParent.set(name, listener),
      removeMessageListener: name => toParent.delete(name),
      sendAsyncMessage: (name, data) => send(toChild, name, data),
      loadFrameScript: () => vm.runInNewContext(child, {
        content: { wrappedJSObject: { "\u00b5Block": blocker }, setTimeout: run => setTimeout(run, 1) },
        Cu: { cloneInto: value => value },
        addMessageListener: (name, listener) => toChild.set(name, listener),
        removeMessageListener: name => toChild.delete(name),
        sendAsyncMessage: (name, data) => send(toParent, name, data),
      }),
    } } },
  };
}

const source = read("KuytuPhishingList.sys.mjs").replace(/^import .*$/gm, "")
  .concat("\nconst { ExtensionParent, FilterSettings } = globalThis.fakes;\n");
let loads = 0;

/** One start of the browser. */
async function start(blocker, prefs, mode = "normal") {
  const extension = blocker && fakeExtension(blocker);
  const ready = [];
  Object.assign(globalThis, {
    Services: {
      env: { get: () => mode },
      prefs: { getBoolPref: (name, standard) => prefs[name] ?? standard, setBoolPref: (name, value) => { prefs[name] = value; } },
    },
    WebExtensionPolicy: { getByID: () => (extension ? { extension } : null) },
    fakes: {
      ExtensionParent: { apiManager: { on: (_event, listener) => ready.push(listener) } },
      FilterSettings: { get: async () => ({ selectedFilterLists: blocker.selectedFilterLists }) },
    },
  });
  const { KuytuPhishingList } = await import(`data:text/javascript,${encodeURIComponent(source)}//${loads++}`);
  KuytuPhishingList.start();
  await new Promise(resolve => setTimeout(resolve, 20));
  return { KuytuPhishingList, ready };
}

(async () => {
  // The lists of the user stay, in their order, and the new one joins them once.
  const prefs = {};
  const blocker = fakeBlocker(["user-filters", "easylist", "https://lists.example/mine.txt"]);
  const { KuytuPhishingList } = await start(blocker, prefs);
  assert.deepEqual(blocker.selectedFilterLists, ["user-filters", "easylist", "https://lists.example/mine.txt", LIST]);
  assert.equal(blocker.loads, 1);
  assert.equal(prefs[PREF], true);
  assert.equal(await KuytuPhishingList.isOn(), true);

  // A list that is turned off stays off after the next start, wherever it was turned off.
  await KuytuPhishingList.set(false);
  assert.equal(await KuytuPhishingList.isOn(), false);
  await start(blocker, prefs);
  assert.deepEqual(blocker.selectedFilterLists, ["user-filters", "easylist", "https://lists.example/mine.txt"]);

  // A blocker without this list: nothing is noted, so the next start tries again.
  const old = {};
  const without = fakeBlocker(["easylist"]);
  delete without.availableFilterLists[LIST];
  const { error } = console;
  console.error = () => {};
  await start(without, old);
  console.error = error;
  assert.deepEqual(without.selectedFilterLists, ["easylist"]);
  assert.equal(old[PREF], undefined);

  // The page of the blocker loads before its start script has run.
  const early = {};
  const starting = fakeBlocker(["easylist"]);
  const { availableFilterLists } = starting;
  Object.assign(starting, { isReadyPromise: undefined, availableFilterLists: {} });
  setTimeout(() => {
    starting.isReadyPromise = new Promise(resolve => setTimeout(() => {
      starting.availableFilterLists = availableFilterLists;
      resolve();
    }, 3));
  }, 5);
  await start(starting, early);
  assert.deepEqual(starting.selectedFilterLists, ["easylist", LIST]);
  assert.equal(early[PREF], true);

  // The first start of a profile: the blocker arrives later. Other add-ons do not count.
  const late = {};
  const { KuytuPhishingList: empty, ready } = await start(null, late);
  assert.equal(await empty.isOn(), null);
  const arrived = fakeBlocker(["easylist"]);
  await ready[0]("ready", { ...fakeExtension(arrived), id: "other@example" });
  assert.deepEqual(arrived.selectedFilterLists, ["easylist"]);
  await ready[0]("ready", fakeExtension(arrived));
  assert.deepEqual(arrived.selectedFilterLists, ["easylist", LIST]);

  for (const mode of ["strict", "pentest"]) {
    const kept = fakeBlocker(["easylist"]);
    await start(kept, {}, mode);
    assert.deepEqual(kept.selectedFilterLists, ["easylist"], mode);
  }

  // A choice in the settings counts as well, so the list never comes back by itself.
  const chosen = {};
  const byHand = fakeBlocker(["easylist"]);
  const { KuytuPhishingList: settings } = await start(byHand, chosen, "pentest");
  await settings.set(true);
  await settings.set(false);
  await start(byHand, chosen);
  assert.deepEqual(byHand.selectedFilterLists, ["easylist"]);
  console.log("phishing list tests passed");
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
