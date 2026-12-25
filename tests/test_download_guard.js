"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "../gecko/app/KuytuDownloadGuard.sys.mjs"), "utf8")
  .replace(/^import .*$/gm, "")
  .concat(`
    const NativeApp = class { send(holder) { this.sent.push(holder); } on(_type, f) { this.listeners.add(f); } off(_type, f) { this.listeners.delete(f); } };
    const followed = [];
    const KuytuPrism = { follow: async (context, { isNew }) => { followed.push([context, isNew]); } };
    export { NativeApp, followed };`);

(async () => {
  const observers = {};
  let tabs = [];
  Object.assign(globalThis, {
    Ci: {
      nsIHttpChannel: "http",
      nsIProxiedChannel: { [Symbol.hasInstance]: () => true },
      nsIContentPolicy: { TYPE_DOCUMENT: 6 },
      nsILoadInfo: { Unknown: 0, Local: 1, Private: 2, Public: 3 },
    },
    Services: {
      obs: { addObserver: (listener, topic) => { observers[topic] = listener; } },
      tm: { dispatchToMainThread: run => run() },
      wm: { getEnumerator: () => [{ gBrowser: { tabs } }, {}] },
    },
    BrowsingContext: { get: id => (id ? { browserId: id } : null) },
  });
  const { KuytuDownloadGuard, NativeApp, RouteMemory, messageUrls, followed } =
    await import("data:text/javascript," + encodeURIComponent(source));
  KuytuDownloadGuard.start();
  KuytuDownloadGuard.start();

  const load = (url, { tab = 1, container = 0, proxy = null, document = true, space = 3 } = {}) => {
    const channel = {
      URI: { spec: url, host: new URL(url).hostname }, proxyInfo: proxy && { type: proxy },
      loadInfo: { ipAddressSpace: space, targetBrowsingContextID: tab, externalContentPolicyType: document ? 6 : 3, originAttributes: { userContextId: container } },
      QueryInterface() { return this; },
    };
    observers["http-on-examine-response"](channel);
  };
  const openTab = (url, browserId, userContextId = 0) => ({ userContextId, linkedBrowser: { browserId, currentURI: { spec: url } } });
  const send = (message, name = "dev.prism.host") => {
    const app = Object.assign(new NativeApp(), { name, context: "context", listeners: new Set(), sent: [], replies: [], emit(_type, reply) { this.replies.push(reply); } });
    app.send({ deserialize: () => new TextEncoder().encode(JSON.stringify(message)).buffer });
    assert.equal(app.sent.length + app.replies.length, 1);
    if (app.replies.length) assert.deepEqual([app.replies[0].id, app.replies[0].ok], [message.id, false]);
    // Only an accepted message makes the browser look at the downloads of Prism.
    followed.length = 0;
    for (const reply of [{ id: "other", ok: true }, { id: message.id, ok: message.type !== "refused" }]) {
      [...app.listeners].forEach(listener => listener("message", reply));
    }
    assert.equal(app.listeners.size, 0);
    const shown = app.sent.length === 1 && name === "dev.prism.host" && message.type !== "refused";
    assert.deepEqual(followed, shown ? [["context", message.type !== "hello"]] : []);
    return app.sent.length === 1;
  };
  const download = (url, pageUrl) => ({ id: "a-1", type: "download", url, pageUrl });

  // A plain tab may use Prism.
  load("https://plain.example/file.zip");
  assert.equal(send(download("https://plain.example/file.zip", "https://plain.example/")), true);
  assert.equal(send({ id: "a-2", type: "hello" }), true);
  assert.equal(send({ id: "a-7", type: "refused" }), true);

  // A proxy, Tor or a container keeps the file in the browser.
  load("https://proxy.example/file.zip", { proxy: "http" });
  load("https://tor.example/file.zip", { proxy: "socks" });
  load("https://box.example/file.zip", { container: 3 });
  for (const host of ["proxy", "tor", "box"]) assert.equal(send(download(`https://${host}.example/file.zip#a`)), false, host);
  assert.equal(send({ id: "a-3", type: "batch", items: [{ url: "https://plain.example/a" }, { url: "https://tor.example/file.zip" }] }), false);
  // Another program is not concerned.
  assert.equal(send(download("https://tor.example/file.zip"), "org.kuytu.daemon"), true);
  // The same file over the plain connection again.
  load("https://proxy.example/file.zip", { proxy: "direct" });
  assert.equal(send(download("https://proxy.example/file.zip")), true);

  // A link that was never fetched counts by its tab, also when the page changed its address itself.
  load("https://video.example/", { tab: 7, proxy: "socks" });
  tabs.push(openTab("https://video.example/watch?v=1#t", 7), openTab("https://plain.example/", 1), openTab("https://bank.example/", 9, 2));
  assert.equal(send({ id: "a-4", type: "video", pageUrl: "https://video.example/watch?v=1", streams: [] }), false);
  assert.equal(send(download("https://cdn.example/x.zip", "https://bank.example/")), false);
  assert.equal(send(download("https://cdn.example/x.zip", "https://plain.example/")), true);
  // A part of the page from this computer does not free the tab; a new page does.
  load("http://127.0.0.1/pixel", { tab: 7, document: false });
  assert.equal(send({ id: "a-5", type: "video", pageUrl: "https://video.example/watch?v=1" }), false);
  load("https://video.example/watch?v=1", { tab: 7 });
  assert.equal(send({ id: "a-6", type: "video", pageUrl: "https://video.example/watch?v=1" }), true);

  // The memory asks for the connection alone: a container is not a proxy.
  const isProxied = (url, browserId) => KuytuDownloadGuard.isProxied({ browserId, currentURI: { spec: url } });
  load("https://box.example/", { tab: 20, container: 3 });
  load("https://onion.example/", { tab: 21, proxy: "socks" });
  assert.deepEqual([isProxied("https://box.example/", 20), isProxied("https://onion.example/", 21), isProxied("https://onion.example/#a", 22)], [false, true, true]);
  load("http://router.example/", { space: 2 });
  // Behind a proxy the address belongs to the proxy, which is on this computer.
  load("https://far.example/", { space: 1, proxy: "socks" });
  assert.deepEqual(["router.example", "far.example", "plain.example"].map(KuytuDownloadGuard.isPrivateHost), [true, false, false]);

  assert.deepEqual([...messageUrls('{"url":"https://a.example/#x","n":1,"items":[{"url":"ftp://b.example/"}],"title":"c https://no"}')],
    ["https://a.example/", "ftp://b.example/"]);
  const memory = new RouteMemory();
  for (let i = 0; i <= 5000; i++) memory.record({ url: `https://x.example/${i}`, isProtected: true });
  assert.deepEqual([memory.isProtectedUrl("https://x.example/0"), memory.isProtectedUrl("https://x.example/5000")], [false, true]);
  console.log("download guard tests passed");
})().catch(error => { console.error(error); process.exit(1); });
