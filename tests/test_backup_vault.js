"use strict";
// The encrypted file of the backup and the sync.
const assert = require("node:assert/strict");

(async () => {
  const { VAULT_VERSION, deriveKey, digest, seal, unseal } = await import("../gecko/app/KuytuVault.sys.mjs");
  const DATA = { items: { "bookmark:abcdefghijkl": { title: "Örnek ☕", url: "https://example.org/?a=1" } }, tabs: [] };
  // The real number of rounds makes a test slow.
  const lock = await deriveKey("doğru parola", undefined, 1000);
  const keyFor = password => (salt, iterations) => deriveKey(password, salt, iterations);
  const text = await seal("backup", DATA, lock);
  const reason = (file, password = "doğru parola", kind = "backup") => unseal(file, kind, keyFor(password)).then(() => "opened", error => error.reason);

  assert.deepEqual(await unseal(text, "backup", keyFor("doğru parola")), DATA);
  assert.ok(!text.includes("example.org") && !text.includes("bookmark"), "the file shows its content");
  assert.notEqual(text, await seal("backup", DATA, lock), "two files share a nonce");
  // The same letters typed on another keyboard can have another form.
  assert.equal(await reason(text, "doğru parola".normalize("NFD")), "opened");

  assert.equal(await reason(text, "yanlış parola"), "password");
  assert.equal(await reason(text, ""), "password");
  assert.equal(await reason(text, undefined, "sync"), "kind");

  // Cut at any place, also in the middle of a line.
  for (const length of [0, 1, 40, text.indexOf("\n"), text.indexOf("\n") + 1, text.length - 80, text.length - 66, text.length - 1]) {
    assert.equal(await reason(text.slice(0, length)), "damaged", `cut at ${length}`);
  }
  // One changed byte in each part.
  const [header, body] = text.split("\n");
  for (const at of [header.indexOf("iterations"), header.length - 6, header.length + 10, header.length + body.length - 9, text.length - 5]) {
    const changed = text.slice(0, at) + (text[at] === "A" ? "B" : "A") + text.slice(at + 1);
    assert.equal(await reason(changed), "damaged", `changed at ${at}`);
  }
  // Someone who also renews the checksum still cannot change the data or the header.
  const forge = async lines => `${lines.join("\n")}\n${await digest(lines.join("\n"))}\n`;
  assert.equal(await reason(await forge([header, `${body.slice(0, 8)}${body[8] === "A" ? "B" : "A"}${body.slice(9)}`])), "password");
  assert.equal(await reason(await forge([header.replace('"backup"', '"sync"'), body]), undefined, "sync"), "password");
  assert.equal(await reason(await forge([header.replace("1000", "999999999999"), body])), "damaged");
  assert.equal(await reason("null\n\n\n"), "damaged");
  assert.equal(await reason(await forge(['{"format":"kuytu-vault","version":1,"kind":"backup"}', body])), "damaged");

  // A newer version is named as such, whatever else it holds.
  assert.equal(await reason(JSON.stringify({ format: "kuytu-vault", version: VAULT_VERSION + 1 }) + "\nanything"), "newer");
  assert.equal(await reason(await forge([header.replace(`"version":${VAULT_VERSION}`, `"version":${VAULT_VERSION + 1}`), body])), "newer");
  console.log("backup file tests passed");
})().catch(error => { console.error(error); process.exit(1); });
