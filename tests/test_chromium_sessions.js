const assert = require("node:assert/strict");
async function main() {
const { parseChromiumSession, parseFirefoxSessionState } = await import("../gecko/app/KuytuChromiumSessions.sys.mjs");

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
  return Buffer.concat([i32(b.length), pad4(b)]);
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
  return Buffer.concat([i32(tabId), u64(high), u64(low), bool(hasGroup), Buffer.alloc(3)]);
}
function groupMetadata(high, low, title, color, collapsed) {
  return pickle(Buffer.concat([
    u64(high), u64(low), pickleString16(title), u32(color), bool(collapsed),
  ]));
}
function fixture() {
  const commands = [
    command(0, Buffer.concat([i32(1), i32(10)])),
    command(2, Buffer.concat([i32(10), i32(0)])),
    command(6, navigation(10, 0, "https://example.com/", "Example")),
    command(25, groupAssociation(10, 0x1234, 0x5678)),
    command(0, Buffer.concat([i32(1), i32(11)])),
    command(2, Buffer.concat([i32(11), i32(1)])),
    command(6, navigation(11, 0, "https://mozilla.org/", "Mozilla")),
    command(25, groupAssociation(11, 0x1234, 0x5678)),
    command(27, groupMetadata(0x1234, 0x5678, "Research", 1, true)),
  ];
  return Buffer.concat([Buffer.from("SNSS"), u32(1), ...commands]);
}

const parsed = parseChromiumSession(new Uint8Array(fixture()));
assert.equal(parsed.tabs.length, 2);
assert.deepEqual(parsed.tabs.map(tab => tab.url), [
  "https://example.com/",
  "https://mozilla.org/",
]);
assert.equal(parsed.tabs[0].groupId, parsed.tabs[1].groupId);
assert.equal(parsed.groups.length, 1);
assert.equal(parsed.groups[0].label, "Research");
assert.equal(parsed.groups[0].color, "blue");
assert.equal(parsed.groups[0].collapsed, true);

const unsafe = Buffer.concat([
  Buffer.from("SNSS"), u32(1),
  command(0, Buffer.concat([i32(1), i32(5)])),
  command(2, Buffer.concat([i32(5), i32(0)])),
  command(6, navigation(5, 0, "javascript:alert(1)", "Unsafe")),
]);
assert.equal(parseChromiumSession(new Uint8Array(unsafe)).tabs.length, 0);

assert.throws(() => parseChromiumSession(new Uint8Array(
  Buffer.concat([Buffer.from("SNSS"), u32(5)])
)), /unsupported or encrypted/);
assert.throws(() => parseChromiumSession(new Uint8Array(Buffer.from("not snss"))), /not a Chromium SNSS/);


const firefox = parseFirefoxSessionState({
  windows: [{
    groups: [{ id: "g1", name: "Work", color: "purple", collapsed: true }],
    tabs: [
      { entries: [{ url: "https://example.org/", title: "Firefox tab" }], index: 1, groupId: "g1" },
      { entries: [{ url: "javascript:alert(1)" }], index: 1 },
      { entries: [{ url: "https://pinned.example/" }], index: 1, pinned: true },
    ],
  }],
});
assert.equal(firefox.tabs.length, 2);
assert.equal(firefox.tabs[0].groupId, "firefox-0-g1");
assert.equal(firefox.groups[0].label, "Work");
assert.equal(firefox.groups[0].color, "purple");
assert.equal(firefox.groups[0].collapsed, true);
assert.equal(firefox.tabs[1].pinned, true);
assert.equal(firefox.ignoredUnsafeOrEmptyTabs, 1);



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
