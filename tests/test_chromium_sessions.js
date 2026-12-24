const assert = require("node:assert/strict");
const { webcrypto } = require("node:crypto");
async function main() {
const { parseChromiumSession, parseFirefoxSessionState } = await import("../gecko/app/KuytuChromiumSessions.sys.mjs");
const { deriveLinuxCookieKey, decryptLinuxChromiumSessionCommand } = await import("../gecko/app/KuytuChromiumCookies.sys.mjs");
const { parseOriginAttributes } = await import("../gecko/app/KuytuFirefoxCookies.sys.mjs");
const { buildFirefoxBookmarkTree, buildFirefoxHistoryPageInfos } = await import("../gecko/app/KuytuFirefoxPlaces.sys.mjs");
global.crypto = webcrypto;

function pad4(buffer) {
  const size = (buffer.length + 3) & ~3;
  return Buffer.concat([buffer, Buffer.alloc(size - buffer.length)]);
}
function i32(value) {
  const b = Buffer.alloc(4);
  b.writeInt32LE(value);
  return b;
}
function u32(value) {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(value);
  return b;
}
function u64(value) {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(BigInt(value));
  return b;
}
function bool(value) {
  return Buffer.from([value ? 1 : 0]);
}
function pickleString(value) {
  const b = Buffer.from(value, "utf8");
  return Buffer.concat([i32(b.length), pad4(b)]);
}
function pickleString16(value) {
  const b = Buffer.from(value, "utf16le");
  return Buffer.concat([i32(value.length), pad4(b)]);
}
function pickle(payload) {
  return Buffer.concat([u32(payload.length), payload]);
}
function command(id, payload) {
  const data = Buffer.concat([Buffer.from([id]), payload]);
  const length = Buffer.alloc(2);
  length.writeUInt16LE(data.length);
  return Buffer.concat([length, data]);
}
function navigation(tabId, index, url, title) {
  const payload = Buffer.concat([
    i32(tabId), i32(index), pickleString(url), pickleString16(title),
    i32(0), u32(0),
  ]);
  return pickle(payload);
}
function groupAssociation(tabId, high, low, hasGroup = true) {
  // The layout of real files: 32 bytes with the padding of the C++ structure.
  return Buffer.concat([i32(tabId), Buffer.alloc(4), u64(high), u64(low), bool(hasGroup), Buffer.alloc(7)]);
}
function groupMetadata(high, low, title, color, collapsed) {
  return pickle(Buffer.concat([
    u64(high), u64(low), pickleString16(title), u32(color), bool(collapsed),
  ]));
}
function groupMetadataLegacy(high, low, title, color) {
  return pickle(Buffer.concat([
    u64(high), u64(low), pickleString16(title), u32(color),
  ]));
}
function fixture() {
  const commands = [
    command(0, Buffer.concat([i32(1), i32(10)])),
    command(2, Buffer.concat([i32(10), i32(0)])),
    command(12, Buffer.concat([i32(10), bool(true), Buffer.alloc(3)])),
    command(6, navigation(10, 0, "https://example.com/", "Example")),
    command(0, Buffer.concat([i32(1), i32(11)])),
    command(2, Buffer.concat([i32(11), i32(1)])),
    command(6, navigation(11, 0, "https://mozilla.org/", "Mozilla")),
    command(25, groupAssociation(11, 0x1234, 0x5678)),
    command(27, groupMetadata(0x1234, 0x5678, "Research", 1, true)),
    command(0, Buffer.concat([i32(2), i32(12)])),
    command(2, Buffer.concat([i32(12), i32(0)])),
    command(6, navigation(12, 0, "https://second-window.example/", "Second window")),
    command(25, groupAssociation(12, 0x3333, 0x4444)),
    command(26, groupMetadataLegacy(0x3333, 0x4444, "Legacy", 0xff0000ff)),
  ];
  return Buffer.concat([Buffer.from("SNSS"), u32(1), ...commands]);
}

const parsed = await parseChromiumSession(new Uint8Array(fixture()));
assert.equal(parsed.tabs.length, 3);
assert.deepEqual(parsed.tabs.map(tab => tab.url), [
  "https://example.com/",
  "https://mozilla.org/",
  "https://second-window.example/",
]);
assert.equal(parsed.tabs[2].sourceWindowId, 2);
assert.equal(parsed.tabs[0].groupId, null);
assert.ok(parsed.tabs[1].groupId);
assert.equal(parsed.tabs[0].pinned, true);
assert.equal(parsed.tabs[0].sourceWindowId, 1);
assert.equal(parsed.groups.length, 2);
const currentGroup = parsed.groups.find(group => group.label === "Research");
const legacyGroup = parsed.groups.find(group => group.label === "Legacy");
assert.equal(currentGroup.color, "blue");
assert.equal(currentGroup.collapsed, true);
assert.equal(legacyGroup.color, "gray");
assert.equal(legacyGroup.collapsed, false);

const unsafe = Buffer.concat([
  Buffer.from("SNSS"), u32(1),
  command(0, Buffer.concat([i32(1), i32(5)])),
  command(2, Buffer.concat([i32(5), i32(0)])),
  command(6, navigation(5, 0, "javascript:alert(1)", "Unsafe")),
]);
assert.equal((await parseChromiumSession(new Uint8Array(unsafe))).tabs.length, 0);

await assert.rejects(() => parseChromiumSession(new Uint8Array(
  Buffer.concat([Buffer.from("SNSS"), u32(2)])
)), /unsupported/);
await assert.rejects(() => parseChromiumSession(new Uint8Array(Buffer.from("not snss"))), /not a Chromium SNSS/);



// Vivaldi 156: 21 holds the data of a tab, 22 the data of a window, and the later commands are two higher.
const vivaldiTab = (id, data) => command(21, pickle(Buffer.concat([i32(id), pickleString(JSON.stringify(data))])));
const stack = { ext_id: "x", group: "8e3f", fixedGroupTitle: "İş", groupColor: "color3" };
const vivaldi = await parseChromiumSession(new Uint8Array(Buffer.concat([
  Buffer.from("SNSS"), u32(3),
  ...[30, 31, 32].flatMap((id, i) => [
    command(0, Buffer.concat([i32(1), i32(id)])), command(2, Buffer.concat([i32(id), i32(i)])),
    command(6, navigation(id, 0, `https://${id}.example/`, "")),
  ]),
  vivaldiTab(30, stack), vivaldiTab(31, stack), vivaldiTab(32, { ...stack, group: "gone" }), vivaldiTab(32, {}),
  command(25, Buffer.concat([i32(8), i32(1), i32(0)])), command(27, groupAssociation(30, 0, 0).fill(0, 4)),
])), null, "vivaldi");
assert.deepEqual(vivaldi.tabs.map(tab => tab.groupId), ["vivaldi:8e3f", "vivaldi:8e3f", null]);
assert.deepEqual(vivaldi.groups, [{ id: "vivaldi:8e3f", label: "İş", color: "red", collapsed: false }]);

const v5Secret = "fixture-v5-safe-storage";
const v5RawKey = await deriveLinuxCookieKey(v5Secret);
const v5AesKey = await webcrypto.subtle.importKey(
  "raw",
  v5RawKey,
  { name: "AES-CBC" },
  false,
  ["encrypt"]
);
async function encryptedV5Command(id, payload) {
  const plain = Buffer.concat([Buffer.from([id]), payload]);
  const cipher = await webcrypto.subtle.encrypt(
    { name: "AES-CBC", iv: Buffer.alloc(16, 0x20) },
    v5AesKey,
    plain
  );
  const encrypted = Buffer.concat([Buffer.from("v11"), Buffer.from(cipher)]);
  const size = Buffer.alloc(4);
  size.writeUInt32LE(encrypted.length);
  return Buffer.concat([size, encrypted]);
}
const v5Commands = [
  await encryptedV5Command(0, Buffer.concat([i32(2), i32(20)])),
  await encryptedV5Command(2, Buffer.concat([i32(20), i32(0)])),
  await encryptedV5Command(6, navigation(20, 0, "https://v5.example/", "Encrypted session")),
  await encryptedV5Command(25, groupAssociation(20, 0x1111, 0x2222)),
  await encryptedV5Command(27, groupMetadata(0x1111, 0x2222, "V5 Group", 4, false)),
];
const v5File = Buffer.concat([Buffer.from("SNSS"), u32(5), ...v5Commands]);
const v5Parsed = await parseChromiumSession(
  new Uint8Array(v5File),
  encrypted => decryptLinuxChromiumSessionCommand(encrypted, v5RawKey)
);
assert.equal(v5Parsed.version, 5);
assert.equal(v5Parsed.tabs.length, 1);
assert.equal(v5Parsed.tabs[0].url, "https://v5.example/");
assert.equal(v5Parsed.groups[0].label, "V5 Group");
await assert.rejects(
  () => parseChromiumSession(new Uint8Array(v5File)),
  /requires the source browser's OS keyring/
);

const firefox = parseFirefoxSessionState({
  windows: [{
    groups: [{ id: "g1", name: "Work", color: "purple", collapsed: true }],
    tabs: [
      { entries: [{ url: "https://example.org/", title: "Firefox tab" }], index: 1, groupId: "g1" },
      { entries: [{ url: "javascript:alert(1)" }], index: 1 },
      { entries: [{ url: "https://user:pass@example.com/" }], index: 1 },
      { entries: [{ url: "https://pinned.example/" }], index: 1, pinned: true },
    ],
  }, {
    tabs: [
      { entries: [{ url: "https://second-window.example/", title: "Second window" }], index: 1 },
    ],
  }, {
    isPrivate: true,
    tabs: [
      { entries: [{ url: "https://private.example/", title: "Private tab" }], index: 1 },
    ],
  }],
});
assert.equal(firefox.tabs.length, 3);
assert.equal(firefox.tabs[0].groupId, "firefox-0-g1");
assert.equal(firefox.tabs[0].sourceWindowId, 0);
assert.equal(firefox.groups[0].label, "Work");
assert.equal(firefox.groups[0].color, "purple");
assert.equal(firefox.groups[0].collapsed, true);
assert.equal(firefox.tabs[1].pinned, true);
assert.equal(firefox.tabs[2].sourceWindowId, 1);
assert.equal(firefox.tabs[2].url, "https://second-window.example/");
assert.equal(firefox.ignoredUnsafeOrEmptyTabs, 3);




const firefoxOriginAttributes = parseOriginAttributes(
  "^privateBrowsingId=0&userContextId=0&partitionKey=%28https%2Cexample.com%29&firstPartyDomain=example.com"
);
assert.equal(firefoxOriginAttributes.privateBrowsingId, 0);
assert.equal(firefoxOriginAttributes.userContextId, 0);
assert.equal(firefoxOriginAttributes.partitionKey, "(https,example.com)");
assert.equal(firefoxOriginAttributes.firstPartyDomain, "example.com");
assert.throws(() => parseOriginAttributes("^addonId=unexpected"), /Unsupported Firefox origin attribute/);

const bookmarkTree = buildFirefoxBookmarkTree([
  { id: 2, parent: 1, position: 0, type: 2, title: "Bookmarks Menu", guid: "menu________" },
  { id: 3, parent: 1, position: 1, type: 2, title: "Bookmarks Toolbar", guid: "toolbar_____" },
  { id: 10, parent: 2, position: 0, type: 2, title: "Development", guid: "folder______" },
  { id: 11, parent: 10, position: 0, type: 1, title: "MDN", url: "https://developer.mozilla.org/", guid: "bookmark___" },
  { id: 12, parent: 2, position: 1, type: 1, title: "Unsafe", url: "javascript:alert(1)", guid: "unsafe______" },
  { id: 13, parent: 2, position: 2, type: 3, title: "", guid: "separator___" },
]);
assert.equal(bookmarkTree.length, 1);
assert.equal(bookmarkTree[0].title, "Firefox'tan aktarıldı");
assert.equal(bookmarkTree[0].children[0].children.length, 2);
assert.equal(bookmarkTree[0].children[0].children[0].children[0].url, "https://developer.mozilla.org/");

const historyPages = buildFirefoxHistoryPageInfos([
  { url: "https://example.net/", title: "Example", visit_date: 1700000000000000, visit_type: 1 },
  { url: "https://example.net/", title: "Example", visit_date: 1700000001000000, visit_type: 2 },
  { url: "javascript:alert(1)", title: "Unsafe", visit_date: 1700000002000000, visit_type: 1 },
]);
assert.equal(historyPages.length, 1);
assert.equal(historyPages[0].visits.length, 2);
assert.equal(historyPages[0].visits[1].transition, 2);

console.log("Chromium SNSS and Firefox Places parser tests passed.");
}
main().catch(error => { console.error(error); process.exitCode = 1; });
