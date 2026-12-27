"use strict";
const assert = require("node:assert/strict");
const { loadModule } = require("./helpers/load_module.js");

(async () => {
  const { cleanUrl } = await loadModule("KuytuUrlCleaner.sys.mjs");
  assert.equal(
    cleanUrl("https://example.com/page?utm_source=x&utm_medium=y&id=42&fbclid=abc"),
    "https://example.com/page?id=42"
  );
  assert.equal(
    cleanUrl("https://www.google.com/url?q=https%3A%2F%2Fexample.org%2Fa%3Fgclid%3D123%26ok%3D1&sa=t"),
    "https://example.org/a?ok=1"
  );
  assert.equal(
    cleanUrl("https://l.facebook.com/l.php?u=https%3A%2F%2Fyoutu.be%2Fabc%3Fsi%3Dtrackme"),
    "https://youtu.be/abc"
  );
  assert.equal(cleanUrl("about:kuytu"), "about:kuytu");
  assert.equal(cleanUrl("https://example.com/keep?q=hello"), "https://example.com/keep?q=hello");
  console.log("url cleaner tests passed");
})().catch(error => { console.error(error); process.exit(1); });
