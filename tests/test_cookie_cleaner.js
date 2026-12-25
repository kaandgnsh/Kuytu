"use strict";
const assert = require("node:assert/strict");
const { loadModule } = require("./helpers/load_module.js");
const { fakePrefs } = require("./helpers/prefs.js");

process.exitCode = 1;
const timers = [];
const deleted = [];
let quit;
const windows = [];
const uri = address => {
  const { protocol, hostname } = new URL(address);
  return { hostname, schemeIs: scheme => protocol === `${scheme}:` };
};
const prefs = fakePrefs();
Object.assign(globalThis, {
  Ci: { nsIClearDataService: { CLEAR_COOKIES: 1 } },
  Services: {
    prefs,
    io: { newURI: uri },
    eTLD: { getSchemelessSite: ({ hostname }) => {
      const parts = hostname.split(".");
      if (parts.length < 2) throw new Error("no site");
      return parts.slice(-2).join(".");
    } },
    wm: { getEnumerator: () => windows },
    obs: { addObserver: listener => { quit = listener; } },
    clearData: { deleteDataFromSite: (site, { userContextId }, _byUser, flags) => deleted.push([site, userContextId, flags]) },
  },
});

const open = (address, userContextId = 0) => ({ userContextId, closing: false, linkedBrowser: { currentURI: uri(address) } });
function makeWindow(tabs, isPrivate = false) {
  const listeners = {};
  let progress;
  const window = {
    isPrivate, closed: false, document: { getElementById: () => null },
    addEventListener: (type, listener) => { listeners[type] = listener; },
    gBrowser: {
      tabs,
      addTabsProgressListener: listener => { progress = listener; },
      getTabForBrowser: browser => tabs.find(tab => tab.linkedBrowser === browser),
      tabContainer: { addEventListener: (type, listener) => { listeners[type] = listener; } },
    },
    go: (tab, address) => {
      tab.linkedBrowser.currentURI = uri(address);
      progress.onLocationChange(tab.linkedBrowser, { isTopLevel: true }, null, tab.linkedBrowser.currentURI);
    },
    close: tab => { tab.closing = true; listeners.TabClose({ target: tab }); tabs.splice(tabs.indexOf(tab), 1); },
    unload: () => { window.closed = true; listeners.unload(); },
  };
  windows.push(window);
  return window;
}
/** Let the waiting time pass. */
const wait = () => { timers.splice(0).forEach(run => run()); return deleted.splice(0); };

(async () => {
  const { cleanSites, KuytuCookieCleaner: cleaner } = await loadModule("KuytuCookieCleaner.sys.mjs", {
    "PrivateBrowsingUtils.sys.mjs": { PrivateBrowsingUtils: { isWindowPrivate: window => window.isPrivate } },
    "Timer.sys.mjs": { setTimeout: run => timers.push(run) },
  });
  assert.deepEqual(cleanSites(" https://www.example.com/a?b, foo.org;www.foo.org\n!! localhost"), ["example.com", "foo.org"]);

  const [shop, shop2, work, mail] = [open("https://shop.example/"), open("https://www.shop.example/x"), open("https://shop.example/", 2), open("https://mail.test/")];
  const window = makeWindow([shop, shop2, work, mail]);
  cleaner.attach(window);

  // Off by default.
  window.close(shop2);
  assert.deepEqual(wait(), []);
  prefs.setBoolPref("kuytu.cookies.deleteOnClose", true);

  // Only the last tab of a site counts, and each container for itself. Nothing but cookies goes.
  const other = open("https://shop.example/");
  window.gBrowser.tabs.push(other);
  window.close(other);
  assert.deepEqual(wait(), []);
  window.close(shop);
  assert.deepEqual(deleted, [], "a closed tab can be opened again");
  assert.deepEqual(wait(), [["shop.example", 0, 1]]);

  // Another site in the same tab; a sign-in that comes back in time keeps its cookies.
  window.go(mail, "https://mail.test/inbox");
  window.go(mail, "https://login.example/");
  window.go(mail, "https://mail.test/");
  assert.deepEqual(wait(), [["login.example", 0, 1]]);

  // The exceptions of the user, also for a subdomain.
  prefs.setStringPref("kuytu.cookies.keepSites", "mail.test");
  window.go(mail, "https://a.mail.test/");
  window.go(mail, "https://end.example/");
  assert.deepEqual(wait(), []);

  // Private windows are not touched.
  const hidden = open("https://secret.example/");
  const secret = makeWindow([hidden], true);
  cleaner.attach(secret);
  assert.deepEqual(wait(), []);
  windows.pop();

  // A window that closes, while another one still shows the site.
  const second = makeWindow([open("https://end.example/"), open("https://alone.example/")]);
  cleaner.attach(second);
  second.unload();
  assert.deepEqual(wait(), [["alone.example", 0, 1]]);
  windows.pop();

  // At the end of the browser: tabs that come back keep their cookies.
  quit();
  assert.deepEqual(deleted.splice(0), []);
  prefs.setIntPref("browser.startup.page", 1);
  quit();
  assert.deepEqual(deleted.splice(0).sort(), [["end.example", 0, 1], ["shop.example", 2, 1]]);
  process.exitCode = 0;
  console.log("cookie cleaner tests passed");
})().catch(error => { console.error(error); process.exit(1); });
