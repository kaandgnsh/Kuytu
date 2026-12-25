"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

/** Read a menu entry as the desktop does: one key per line, then the escapes, then the arguments. */
function readEntry(file) {
  const lines = file.split("\n");
  assert.equal(lines.shift(), "[Desktop Entry]");
  assert.equal(lines.pop(), "");
  const entry = {};
  for (const line of lines) {
    const [, key, value] = line.match(/^([A-Za-z]+)=(.*)$/);
    assert.ok(!(key in entry), `${key} is there twice`);
    entry[key] = value.replace(/\\(.)/g, "$1");
  }
  entry.Exec = entry.Exec.match(/"(?:\\.|[^"\\])*"/g)
    .map(part => part.slice(1, -1).replace(/\\(.)/g, "$1").replace(/%(.)/g, (_all, code) => {
      assert.equal(code, "%", "a field code");
      return "%";
    }));
  return entry;
}

(async () => {
  const { KuytuApps, cleanName, comesBackTo, desktopEntry } = await import("../gecko/app/KuytuApps.sys.mjs");

  assert.equal(cleanName("  Posta \t kutusu "), "Posta kutusu");
  assert.equal(cleanName("Not\nExec=sh -c id\r\n[Desktop Action a]"), "Not Exec=sh -c id [Desktop Action a]");
  assert.equal(cleanName("a\0b\x1b[31mc\x7fd\u0085e\u2028f\u2029g"), "a b [31mc d e f g");
  // Characters that turn the direction of the text can make a name look like another one.
  assert.equal(cleanName("\u202egro.elpmaxe\u202c \u2066x\u2069\u200f\ufeff"), "gro.elpmaxe x");
  assert.equal(cleanName("نص عربي"), "نص عربي");
  assert.equal(cleanName("Aile 👨‍👩‍👧"), "Aile 👨‍👩‍👧");
  assert.equal([...cleanName("👍".repeat(5000))].length, 60);
  for (const empty of [undefined, null, "", " \n\u202e "]) assert.equal(cleanName(empty), "");

  const parts = {
    id: "kuytu.webapp-1", comment: "example.org", icon: "/home/a b/50%/i.png",
    launcher: "/home/a b/$HOME/`id`/\"q\"/back\\slash/50%u/kuytu", args: ["-taskbar-tab", "1", "-new-window", "https://example.org/"],
  };
  for (const page of ["Exec=sh -c id", "%u %F %%", "\"; id; $(id) `id` '", "\\n\\s\\\\", "x\nExec=id\n[Desktop Action b]", "-new-window", "=", "a".repeat(9000)]) {
    const name = cleanName(page);
    const entry = readEntry(desktopEntry({ ...parts, name }));
    assert.equal(entry.Name, name);
    assert.equal(entry.Icon, parts.icon);
    assert.equal(entry.TryExec, parts.launcher);
    assert.equal(entry.StartupWMClass, parts.id);
    assert.deepEqual(entry.Exec, ["env", parts.launcher, ...parts.args]);
  }
  assert.deepEqual(readEntry(desktopEntry({ ...parts, name: "Ad", launcher: "/usr/bin/kuytu" })).Exec, ["/usr/bin/kuytu", ...parts.args]);
  // Nothing from a page may reach the file with a line break, whichever way it takes.
  for (const key of ["name", "comment", "icon", "launcher", "id"]) {
    for (const bad of ["a\nExec=id", "a\rb", "a\0b"]) assert.throws(() => desktopEntry({ ...parts, name: "Ad", [key]: bad }));
  }
  assert.throws(() => desktopEntry({ ...parts, name: "Ad", args: ["a\nExec=id"] }));

  assert.ok(comesBackTo("https://login.example.net/in?continue=https%3A%2F%2Fwww.example.org%2Finbox", "example.org"));
  assert.ok(comesBackTo("https://login.example.net/authorize?client_id=1&redirect_uri=https://example.org/cb", "www.example.org"));
  for (const other of ["https://example.net/", "https://example.net/?q=https://example.org/", "https://example.net/?next=/home", "https://example.net/?next=https://example.org.evil.example/"]) {
    assert.ok(!comesBackTo(other, "example.org"), other);
  }

  // The engine calls these by name; a wrong one would only be an error in the console.
  const prepare = fs.readFileSync(path.join(__dirname, "../scripts/gecko-prepare-migration.py"), "utf8");
  const called = [...prepare.matchAll(/\("browser-[a-z-]+", "(\w+)"\)/g)].map(match => match[1]);
  assert.equal(called.length, 3);
  for (const name of called) assert.equal(typeof KuytuApps[name], "function", name);

  console.log("app tests passed");
})().catch(error => { console.error(error); process.exit(1); });
