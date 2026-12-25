"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const FILTERED_SCHEMES = new Set(["about", "resource", "chrome", "file", "blob", "moz-extension", "data"]);

function makeURI(spec) {
  const parsed = new URL(spec);
  return {
    spec: parsed.href,
    scheme: parsed.protocol.slice(0, -1),
    host: parsed.hostname,
  };
}

const mockIO = {
  newURI: makeURI,
  createExposableURI(uri) {
    const parsed = new URL(uri.spec);
    parsed.username = "";
    parsed.password = "";
    return makeURI(parsed.href);
  },
};

const mockBrowserUtils = {
  getShareableURL(uri) {
    if (!uri) return null;
    let current = uri;
    if (current.spec.startsWith("about:reader?")) {
      const raw = new URL(current.spec).searchParams.get("url");
      if (!raw) return null;
      current = makeURI(raw);
    }
    if (current.spec.length > 65535) return null;
    return FILTERED_SCHEMES.has(current.scheme) ? null : current;
  },
};

(async () => {
  const {
    ENABLED_PREF,
    KuytuShare,
    buildQRCode,
    copyLinkText,
    decodeDataURI,
    qrFilename,
    shareableURL,
  } = await import("../gecko/app/KuytuShare.sys.mjs");

  const deps = { browserUtils: mockBrowserUtils, io: mockIO };

  // Shareable pages, reader mode, and non-shareable schemes.
  assert.equal(shareableURL(makeURI("https://example.org/sayfa?a=1#b"), deps), "https://example.org/sayfa?a=1#b");
  assert.equal(shareableURL("http://example.org/test", deps), "http://example.org/test");
  assert.equal(
    shareableURL(makeURI("about:reader?url=https%3A%2F%2Fexample.org%2Fyazi"), deps),
    "https://example.org/yazi"
  );
  for (const blocked of [
    null,
    undefined,
    "",
    "not a url",
    "about:blank",
    "about:kuytu",
    "about:reader?url=file%3A%2F%2F%2Fetc%2Fpasswd",
    "chrome://browser/content/browser.xhtml",
    "resource:///modules/BrowserDOMWindow.sys.mjs",
    "file:///etc/passwd",
    "data:text/html,hello",
    "blob:https://example.org/1234",
    "moz-extension://1111-2222/index.html",
    `https://example.org/${"a".repeat(66000)}`,
  ]) {
    assert.equal(shareableURL(blocked, deps), null, String(blocked));
  }

  // Credentials are stripped from normal, reader-mode and link URLs.
  assert.equal(shareableURL("https://alice:secret@example.org/account", deps), "https://example.org/account");
  assert.equal(shareableURL("https://alice@example.org/account", deps), "https://example.org/account");
  assert.equal(
    shareableURL(makeURI("about:reader?url=https%3A%2F%2Falice%3Asecret%40example.org%2Fdoc"), deps),
    "https://example.org/doc"
  );

  // Link context menu accepts only http and https.
  assert.equal(shareableURL("https://example.org/link", { ...deps, httpOnly: true }), "https://example.org/link");
  assert.equal(shareableURL("http://user:pw@example.org/link", { ...deps, httpOnly: true }), "http://example.org/link");
  for (const nonHttp of ["mailto:a@example.org", "javascript:alert(1)", "tel:+90123456", "ftp://example.org/f"]) {
    assert.equal(shareableURL(nonHttp, { ...deps, httpOnly: true }), null, nonHttp);
  }

  // QR generation success and too-long fallback.
  const ok = await buildQRCode("https://example.org/", {
    generateQRCode: async url => `data:image/png;base64,${Buffer.from(url).toString("base64")}`,
  });
  assert.equal(ok.tooLong, false);
  assert.ok(ok.dataURI.startsWith("data:image/png;base64,"));
  assert.equal(Buffer.from(decodeDataURI(ok.dataURI)).toString(), "https://example.org/");
  assert.throws(() => decodeDataURI("https://example.org/not-data"));

  const tooLong = await buildQRCode(`https://example.org/${"x".repeat(4000)}`, {
    generateQRCode: async () => { throw new Error("Message too large"); },
  });
  assert.equal(tooLong.dataURI, null);
  assert.equal(tooLong.tooLong, true);

  // Clipboard helper receives private/sensitive flag matching the window.
  const calls = [];
  const clipboard = { copyString: (...args) => calls.push(args) };
  const privateBrowsing = { isWindowPrivate: win => !!win.isPrivate };
  copyLinkText("https://example.org/norm", { isPrivate: false }, { clipboard, privateBrowsing, sensitive: 1, notSensitive: 0 });
  copyLinkText("https://example.org/priv", { isPrivate: true }, { clipboard, privateBrowsing, sensitive: 1, notSensitive: 0 });
  assert.deepEqual(calls, [
    ["https://example.org/norm", null, 0],
    ["https://example.org/priv", null, 1],
  ]);

  // Safe filename derivation.
  const nameDeps = {
    io: mockIO,
    eTLD: { getSchemelessSite: uri => uri.host.split(".").slice(-2).join(".") },
    idn: { domainToDisplay: value => value },
  };
  assert.equal(qrFilename("https://sub.example.org/a/b", nameDeps), "qrcode-example.org.png");
  assert.equal(qrFilename("https://127.0.0.1:8080/", { io: mockIO, eTLD: { getSchemelessSite: () => { throw new Error("ip"); } }, idn: nameDeps.idn }), "qrcode-127.0.0.1.png");

  // Registration, preferences and settings switch stay in sync.
  const prepare = fs.readFileSync(path.join(__dirname, "../scripts/gecko-prepare-migration.py"), "utf8");
  assert.ok(prepare.includes("browser/base/content/kuytu-share.sys.mjs"));
  assert.ok(prepare.includes("browser/base/content/kuytu-share.css"));
  const manifest = prepare.match(/category browser-window-delayed-startup chrome:\/\/browser\/content\/kuytu-share\.sys\.mjs KuytuShare\.(\w+)/);
  assert.ok(manifest, "manifest entry missing");
  assert.equal(typeof KuytuShare[manifest[1]], "function");

  const prefs = fs.readFileSync(path.join(__dirname, "../gecko/branding/pref/kuytu.js"), "utf8");
  assert.ok(prefs.includes(`pref("${ENABLED_PREF}", true);`));
  assert.ok(prefs.includes('pref("browser.shareqrcode.enabled", false);'));

  const settingsHtml = fs.readFileSync(path.join(__dirname, "../gecko/app/kuytu-settings.html"), "utf8");
  assert.ok(settingsHtml.includes(`data-pref="${ENABLED_PREF}"`));

  console.log("share tests passed");
})().catch(error => { console.error(error); process.exit(1); });
