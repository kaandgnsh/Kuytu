"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = name => fs.readFileSync(path.join(__dirname, "../gecko/app", name), "utf8");
const child = read("kuytu-filter-lists-child.js");
const LIST = "curben-phishing";
const PREF = "kuytu.filterLists.waiting";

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

const source = read("KuytuFilterLists.sys.mjs").replace(/^import .*$/gm, "")
  .concat("\nconst { ExtensionParent, FilterSettings } = globalThis.fakes;\n");
let loads = 0;
const pause = () => new Promise(resolve => setTimeout(resolve, 20));

/** One start of the browser. */
async function start(blocker, prefs) {
  const extension = blocker && fakeExtension(blocker);
  const ready = [];
  Object.assign(globalThis, {
    Services: { prefs: {
      getStringPref: (name, standard) => prefs[name] ?? standard,
      setStringPref: (name, value) => { prefs[name] = value; },
      clearUserPref: name => { delete prefs[name]; },
    } },
    WebExtensionPolicy: { getByID: () => (extension ? { extension } : null) },
    fakes: {
      ExtensionParent: { apiManager: { on: (_event, listener) => ready.push(listener) } },
      FilterSettings: { get: async () => ({ selectedFilterLists: blocker.selectedFilterLists }) },
    },
  });
  const { KuytuFilterLists } = await import(`data:text/javascript,${encodeURIComponent(source)}//${loads++}`);
  KuytuFilterLists.start();
  await pause();
  return { lists: KuytuFilterLists, ready };
}

(async () => {
  // The lists of the user stay, in their order. One load for a choice of several lists.
  const mine = ["user-filters", "easylist", "https://lists.example/mine.txt"];
  const prefs = {};
  const blocker = fakeBlocker(mine);
  const { lists } = await start(blocker, prefs);
  assert.equal(blocker.loads, 0, "nothing to do");
  await lists.select({ [LIST]: true, "TUR-0": true });
  assert.deepEqual(blocker.selectedFilterLists, [...mine, LIST, "TUR-0"]);
  assert.equal(blocker.loads, 1);
  assert.deepEqual(prefs, {}, "nothing waits");
  await lists.select({ [LIST]: true });
  assert.equal(blocker.loads, 1, "it is on already");

  // A list that is turned off stays off after the next start.
  await lists.select({ [LIST]: false, "TUR-0": false });
  assert.equal((await lists.selected()).has(LIST), false);
  await start(blocker, prefs);
  assert.deepEqual(blocker.selectedFilterLists, mine);

  // Two quick clicks: the last one counts, and the switch shows it at once.
  const first = lists.select({ [LIST]: true });
  const second = lists.select({ [LIST]: false });
  assert.equal((await lists.selected()).has(LIST), false);
  await Promise.all([first, second]);
  assert.deepEqual([blocker.selectedFilterLists, prefs], [mine, {}]);

  // A blocker without this list: the others change, and the next start tries again.
  const old = {};
  const without = fakeBlocker(["easylist"]);
  const { [LIST]: list } = without.availableFilterLists;
  delete without.availableFilterLists[LIST];
  const { lists: lacking } = await start(without, old);
  await assert.rejects(lacking.select({ [LIST]: true, "TUR-0": true }), /curben-phishing/);
  assert.deepEqual(without.selectedFilterLists, ["easylist", "TUR-0"]);
  assert.equal((await lacking.selected()).has(LIST), false, "a choice that failed is not shown as on");
  assert.deepEqual(JSON.parse(old[PREF]), { [LIST]: true, "TUR-0": true });
  without.availableFilterLists[LIST] = list;
  await start(without, old);
  assert.deepEqual([without.selectedFilterLists, old], [["easylist", "TUR-0", LIST], {}]);

  // The page of the blocker loads before its start script has run.
  const early = { [PREF]: JSON.stringify({ [LIST]: true }) };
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
  assert.deepEqual([starting.selectedFilterLists, early], [["easylist", LIST], {}]);

  // The first start of a profile: the blocker arrives later. Other add-ons do not count.
  const late = {};
  const { lists: empty, ready } = await start(null, late);
  await empty.select({ [LIST]: true });
  assert.deepEqual([empty.running, await empty.selected()], [false, null]);
  const arrived = fakeBlocker(["easylist"]);
  const extension = fakeExtension(arrived);
  WebExtensionPolicy.getByID = () => ({ extension });
  ready[0]("ready", { ...extension, id: "other@example" });
  await pause();
  assert.deepEqual(arrived.selectedFilterLists, ["easylist"]);
  ready[0]("ready", extension);
  await pause();
  assert.deepEqual([arrived.selectedFilterLists, late], [["easylist", LIST], {}]);
  console.log("filter list tests passed");
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
