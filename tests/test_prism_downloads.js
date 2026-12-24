"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "../gecko/app/KuytuPrism.sys.mjs"), "utf8")
  .replace(/^import .*$/gm, "")
  .replace("const INTERVAL = 1000", "const INTERVAL = 5")
  .concat("\nconst { Downloads, NativeManifests, Subprocess, BrowserWindowTracker } = globalThis.fakes;");

const settle = () => new Promise(resolve => setTimeout(resolve, 60));

(async () => {
  // Prism: its list, the commands it got and whether its process lives.
  const prism = { open: true, allowed: true, items: [], commands: [] };
  const answer = ([name, id]) => {
    if (name !== "list" && name !== "get") prism.commands.push([name, id]);
    if (!prism.allowed) return { problem: "Prism: turn it on in Prism › Settings › MCP & CLI." };
    const item = prism.items.find(entry => entry.id === id);
    if (name === "list") return { reply: { downloads: prism.items.filter(entry => entry.status !== "completed") } };
    if (name === "get") return item ? { reply: { download: item } } : { problem: "no download" };
    if (name === "pause") item.status = "paused";
    if (name === "resume") item.status = "downloading";
    if (name === "remove") prism.items = prism.items.filter(entry => entry !== item);
    return { reply: { count: 1 } };
  };
  const pipe = text => { const parts = [text.slice(0, 7), text.slice(7), ""].filter((part, i) => part || i === 2); return { readString: async () => parts.shift() ?? "" }; };

  // The parts of the Firefox class that the module uses.
  class Download {
    stopped = true; canceled = false; error = null; succeeded = false; _finalized = false;
    constructor({ source: from, target }) { this.source = from; this.target = { path: target }; }
    start() {
      if (this._finalized) return Promise.reject(new Error("finalized"));
      Object.assign(this, { stopped: false, canceled: false, error: null });
      return this.attempt = (async () => {
        try {
          await this.saver.execute((bytes, total, partial) => Object.assign(this, { bytes, total, partial }));
          this.succeeded = true;
        } catch (error) {
          if (!this.canceled) this.error = error;
          throw error;
        } finally {
          this.stopped = true;
        }
      })();
    }
    cancel() {
      if (this.stopped) return;
      this.canceled = true;
      this.saver.cancel();
    }
  }
  const list = [];
  const notes = [];
  const window = { gNotificationBox: { appendNotification: (...args) => notes.push(args) } };
  const prefs = {};
  Object.assign(globalThis, {
    Ci: {},
    PathUtils: { join: (...parts) => parts.join("/") },
    IOUtils: { readJSON: async () => ({ pid: 42 }), exists: async file => prism.open && file === "/proc/42" },
    Services: {
      dirsvc: { get: () => ({ path: "/home/x" }) },
      env: { get: () => "" },
      locale: { appLocaleAsBCP47: "tr" },
      prefs: { getBoolPref: (name, value) => prefs[name] ?? value, setBoolPref: (name, value) => { prefs[name] = value; } },
    },
    fakes: {
      BrowserWindowTracker: { getTopWindow: () => window },
      Downloads: {
        PUBLIC: 1,
        createDownload: async options => new Download(options),
        getList: async () => ({ add: async d => { list.push(d); }, remove: async d => { list.splice(list.indexOf(d), 1); } }),
      },
      NativeManifests: { lookupManifest: async () => ({ manifest: { path: "/opt/prism-native-host" } }) },
      Subprocess: {
        call: async ({ command, arguments: args }) => {
          assert.equal(command, "/opt/prism-native-host");
          assert.equal(args.at(-1), "--json");
          const { reply, problem = "" } = answer(args);
          return { stdout: pipe(reply ? JSON.stringify(reply) : ""), stderr: pipe(problem), wait: async () => ({ exitCode: reply ? 0 : 1 }) };
        },
      },
    },
  });
  process.on("unhandledRejection", error => { throw error; });
  const { KuytuPrism } = await import("data:text/javascript," + encodeURIComponent(source));
  const item = (id, more) => ({ id, url: `https://a.example/${id}`, path: `/d/${id}`, status: "downloading", downloaded: 10, size: 100, ...more });

  assert.equal(await KuytuPrism.check(), null, "Prism never answered its add-on");
  prism.items = [item("a"), item("old", { status: "paused" }), item("broken", { status: "failed" })];
  await KuytuPrism.follow({}, { isNew: true });
  await settle();
  // Only what runs appears, with its progress.
  assert.equal(list.length, 1);
  const [a] = list;
  assert.deepEqual([a.target.path, a.bytes, a.total, a.partial, a.stopped], ["/d/a", 10, 100, true, false]);
  assert.equal(a.openDownloadsListOnStart, true);
  assert.equal(a.saver.runsElsewhere, true);
  assert.equal(a.saver.toSerializable(), null, "a new start must not download the file again");

  // Pause and resume in the browser reach Prism once.
  a.attempt.catch(() => {});
  a.cancel();
  await settle();
  assert.deepEqual([prism.commands, a.stopped, a.canceled], [[["pause", "a"]], true, true]);
  a.start().catch(() => {});
  await settle();
  assert.deepEqual([prism.commands.at(-1), a.stopped], [["resume", "a"], false]);
  // The same in Prism itself needs no command.
  prism.commands.length = 0;
  prism.items[0].status = "paused";
  await settle();
  assert.equal(a.canceled, true);
  Object.assign(prism.items[0], { status: "downloading", downloaded: 60, size: null });
  await settle();
  assert.deepEqual([a.stopped, a.bytes, a.total, prism.commands], [false, 60, -1, []]);

  // A failure shows its reason; Prism tries again and completes under another name.
  Object.assign(prism.items[0], { status: "failed", error: "disk full" });
  await settle();
  assert.equal(a.error.message, "disk full");
  prism.items[0].status = "retrying";
  await settle();
  assert.deepEqual([a.error, a.stopped], [null, false]);
  Object.assign(prism.items[0], { status: "completed", path: "/d/a (1)", downloaded: 100, size: 100 });
  await settle();
  assert.deepEqual([a.succeeded, a.target.path, a.partial, prism.commands], [true, "/d/a (1)", false, []]);

  // Cancel takes the download off both lists.
  prism.items.push(item("b"), item("c"));
  await settle();
  const [, b, c] = list;
  b.cancel();
  await b.attempt.catch(() => {});
  await b.saver.removeData();
  await settle();
  assert.deepEqual([prism.commands, list.includes(b), prism.items.some(entry => entry.id === "b")], [[["pause", "b"], ["remove", "b"]], false, false]);

  // When the browser closes or clears its list, Prism goes on.
  prism.commands.length = 0;
  c._finalized = true;
  c.cancel();
  await c.saver.removeData();
  await c.saver.removeData(true);
  assert.deepEqual(prism.commands, []);
  await settle();
  assert.equal(list.at(-1).source.url, "https://a.example/c");
  assert.notEqual(list.at(-1), c, "a running download comes back into the list");

  // The user closed Prism: nothing starts it again.
  prism.open = false;
  await settle();
  assert.deepEqual([list.at(-1).canceled, prism.commands, await KuytuPrism.check()], [true, [], null]);

  // Without the permission the user gets one hint.
  Object.assign(prism, { open: true, allowed: false });
  for (let i = 0; i < 2; i++) {
    await KuytuPrism.follow({}, { isNew: true });
    await settle();
  }
  assert.equal(await KuytuPrism.check(), false);
  assert.equal(notes.length, 1);
  assert.match(notes[0][1].label, /MCP & CLI/);
  console.log("prism download tests passed");
})().catch(error => { console.error(error); process.exit(1); });
