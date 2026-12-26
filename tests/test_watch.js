"use strict";
const assert = require("node:assert/strict");
const { loadModule } = require("./helpers/load_module.js");

process.exitCode = 1;
Object.assign(globalThis, {
  JSWindowActorChild: class {}, JSWindowActorParent: class {}, CSS: { escape: text => text },
  ChromeUtils: { defineESModuleGetters() {} },
});

(async () => {
  const { judgeLook, changedPart } = await loadModule("KuytuWatch.sys.mjs", {
    "ActorManagerParent.sys.mjs": { ActorManagerParent: {} }, "HiddenFrame.sys.mjs": { HiddenFrame: class {} },
    "JSONFile.sys.mjs": { JSONFile: class {} }, "Timer.sys.mjs": { setInterval() {}, setTimeout },
    "kuytu-reading.sys.mjs": { canKeep() {}, pageAddress() {} }, "kuytu-settings.sys.mjs": { registerAboutPage() {} },
  });

  const watch = { text: "4.250 TL" };
  assert.equal(judgeLook(watch, "4.250 TL", 1), "");
  assert.equal(watch.unseen, undefined);
  assert.equal(judgeLook(watch, "3.990 TL", 2), "changed");
  assert.deepEqual([watch.previous, watch.text, watch.changed, watch.unseen], ["4.250 TL", "3.990 TL", 2, true]);
  assert.deepEqual([3, 4, 5, 6].map(now => judgeLook(watch, null, now)), ["", "", "missing", ""], "told once");
  assert.equal(watch.text, "3.990 TL", "a page that is down does not wipe the text");
  assert.equal(judgeLook(watch, "3.990 TL", 7), "");
  assert.equal(watch.misses, 0);

  assert.equal(changedPart("one two", "one ten"), "one ten");
  const long = "a".repeat(100);
  assert.equal(changedPart(`${long}b`, `${long}c`), `…${"a".repeat(30)}c`);
  assert.ok(changedPart("", "x".repeat(500)).length <= 160);

  const { selectorOf, cleanText } = await loadModule("KuytuWatchChild.sys.mjs", { "ContentDOMReference.sys.mjs": { ContentDOMReference: {} } });
  assert.equal(cleanText("  a\n\t b "), "a b");
  const ids = {};
  const document = { querySelectorAll: selector => ids[selector.slice(1)] ?? [] };
  const node = (localName, id, ...children) => {
    const made = { localName, id, children, ownerDocument: document };
    if (id) (ids[id] ??= []).push(made);
    for (const child of children) child.parentElement = made;
    return made;
  };
  const price = node("b", ""), second = node("p", "", price), numbered = node("div", "ad-48213", node("i", "")), twin = node("u", "twin"), other = node("u", "twin");
  const box = node("div", "box", node("p", ""), second);
  const body = node("body", "", box, numbered, twin, other);
  document.documentElement = node("html", "", body);
  assert.equal(selectorOf(price), "#box > p:nth-of-type(2) > b");
  assert.equal(selectorOf(numbered.children[0]), "body > div:nth-of-type(2) > i", "a name that changes with each load is not used");
  assert.equal(selectorOf(other), "body > u:nth-of-type(2)", "a name that is there twice is not used");
  process.exitCode = 0;
})();
