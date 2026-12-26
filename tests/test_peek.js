"use strict";
const assert = require("node:assert/strict");
const { loadModule } = require("./helpers/load_module.js");
const { fakePrefs } = require("./helpers/prefs.js");

process.exitCode = 1;
const element = () => {
  const attributes = new Map();
  return {
    children: [], append(...parts) { this.children.push(...parts); }, prepend(...parts) { this.children.unshift(...parts); },
    addEventListener() {}, focus() {}, remove() { this.removed = true; },
    setAttribute: (name, value) => attributes.set(name, value), removeAttribute: name => attributes.delete(name), hasAttribute: name => attributes.has(name),
  };
};
const document = { createElementNS: element, activeElement: null, fullscreenElement: null };
const calls = [], closed = [], keys = {};
const makeTab = () => {
  const panel = element();
  const tab = { ownerDocument: document, panel, linkedBrowser: { closest: () => panel, focus() {}, browsingContext: null } };
  tab.linkedBrowser.tab = tab;
  return tab;
};
const page = makeTab();
let onSelect;
const window = {
  document, toolbar: { visible: true }, windowUtils: { loadSheetUsingURIString() {} },
  addEventListener: (type, listener) => { keys[type] = listener; },
  openLinkIn(url, where, params) {
    calls.push(where);
    if (where !== "tab") return;
    const tab = makeTab();
    tab.documentGlobal = window;
    window.gBrowser.selectedTab = tab;
    params.resolveOnNewTabCreated(tab.linkedBrowser);
  },
};
window.gBrowser = {
  selectedTab: page, getTabForBrowser: browser => browser.tab, removeTab: tab => closed.push(tab),
  tabContainer: { addEventListener: (_type, listener) => { onSelect = listener; } },
};
globalThis.Services = { prefs: fakePrefs(), locale: { appLocaleAsBCP47: "tr" } };
class ClickHandlerParent {
  contentAreaClick(data) { window.openLinkIn("https://a.example/", data.where ?? "window", {}); }
}

(async () => {
  const { KuytuPeek } = await loadModule("KuytuPeek.sys.mjs", { "ClickHandlerParent.sys.mjs": { ClickHandlerParent } });
  KuytuPeek.attach(window);
  const click = (extra = {}) => { calls.length = 0; new ClickHandlerParent().contentAreaClick({ button: 0, shiftKey: true, ...extra }); return calls[0]; };
  const press = (key, extra = {}) => {
    let used = false;
    document.activeElement = window.gBrowser.selectedTab.linkedBrowser;
    keys.keydown({ key, ...extra, preventDefault: () => { used = true; }, stopImmediatePropagation() {} });
    return used;
  };
  const reset = () => { window.gBrowser.selectedTab = page; };

  assert.equal(press("Escape"), false, "an ordinary tab keeps its keys");
  assert.equal(click(), "tab");
  const first = window.gBrowser.selectedTab;
  assert.ok(first.panel.hasAttribute("kuytu-peek"));
  assert.equal(click(), "current", "a link inside the frame stays in the frame");
  assert.equal(press("Escape", { ctrlKey: true }), false);
  assert.equal(press("Escape"), true);
  assert.deepEqual(closed, [first]);

  reset(); click();
  const second = window.gBrowser.selectedTab;
  assert.equal(press("Enter"), false, "Enter alone belongs to the page");
  assert.equal(press("Enter", { altKey: true }), true);
  assert.ok(!second.panel.hasAttribute("kuytu-peek") && second.panel.children.every(part => part.removed));
  assert.equal(press("Escape"), false, "a kept tab is an ordinary tab");

  reset(); click();
  const third = window.gBrowser.selectedTab;
  onSelect({ detail: { previousTab: third } });
  assert.ok(!third.panel.hasAttribute("kuytu-peek"), "going to another tab keeps the page");

  reset();
  assert.equal(click({ ctrlKey: true }), "window", "other keys keep their meaning");
  window.openLinkIn("https://a.example/", "window", {});
  assert.equal(calls.at(-1), "window", "the menu still opens a window");
  window.toolbar.visible = false;
  assert.equal(click(), "window", "a site app has no tab bar");
  window.toolbar.visible = true;
  Services.prefs.setBoolPref("kuytu.peek.enabled", false);
  assert.equal(click(), "window");
  process.exitCode = 0;
})();
