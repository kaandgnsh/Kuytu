const assert = require("node:assert/strict");
const { webcrypto, pbkdf2Sync } = require("node:crypto");

async function main() {
  global.crypto = webcrypto;
  const {
    deriveLinuxCookieKey,
    decryptLinuxChromiumValue,
    decodeChromiumCookieValue,
    chromiumCookieExpiryToUnixMilliseconds,
    chromiumTimestampToUnixMilliseconds,
    chromiumSameSiteToGecko,
    chromiumPartitionKeyToGecko,
  } = await import("../gecko/app/KuytuChromiumCookies.sys.mjs");

  const rawKey = await deriveLinuxCookieKey("fixture-safe-storage-secret");
  const windowsEpoch = 11644473600000000n;
  const futureSeconds = 1893456000;
  const futureExpiry = windowsEpoch + BigInt(futureSeconds) * 1000000n;
  assert.equal(
    chromiumCookieExpiryToUnixMilliseconds(futureExpiry.toString()),
    futureSeconds * 1000
  );
  assert.equal(chromiumCookieExpiryToUnixMilliseconds("0"), 0);
  assert.ok(chromiumCookieExpiryToUnixMilliseconds((windowsEpoch + 1n).toString()) < futureSeconds * 1000);
  assert.equal(
    chromiumTimestampToUnixMilliseconds((windowsEpoch + 1700000000123456n).toString()),
    1700000000123
  );
  assert.equal(chromiumTimestampToUnixMilliseconds(0), 0);
  assert.equal(chromiumSameSiteToGecko(-1), 256); // Unspecified
  assert.equal(chromiumSameSiteToGecko(0), 0); // None
  assert.equal(chromiumSameSiteToGecko(1), 1); // Lax
  assert.equal(chromiumSameSiteToGecko(2), 2); // Strict
  assert.equal(chromiumSameSiteToGecko(99), 256);
  const baseDomain = host => host.split(".").slice(-2).join(".");
  assert.equal(
    chromiumPartitionKeyToGecko("https://sub.example.com", false, baseDomain),
    "(https,example.com)"
  );
  assert.equal(
    chromiumPartitionKeyToGecko("https://sub.example.com", true, baseDomain, ".www.example.com"),
    "(https,example.com,f)"
  );
  assert.equal(
    chromiumPartitionKeyToGecko("https://sub.example.com", true, baseDomain, ".embedded.test"),
    "(https,example.com)",
    "an ordinary third-party frame has no ancestor mark in Gecko"
  );
  assert.equal(
    chromiumPartitionKeyToGecko("https://sub.example.com:8443", true, baseDomain, "example.com"),
    "(https,example.com,8443,f)"
  );
  assert.equal(chromiumPartitionKeyToGecko("file:///tmp/a", false), null);
  assert.equal(chromiumPartitionKeyToGecko("https://example.com/path", false), null);
  assert.equal(chromiumPartitionKeyToGecko("", false), "");
  assert.deepEqual(Buffer.from(rawKey), pbkdf2Sync("fixture-safe-storage-secret", "saltysalt", 1, 16, "sha1"));
  const key = await webcrypto.subtle.importKey(
    "raw",
    rawKey,
    { name: "AES-CBC" },
    false,
    ["encrypt"]
  );
  const plaintext = new TextEncoder().encode("session=fixture-cookie");
  const iv = new Uint8Array(16).fill(0x20);
  const encrypted = await webcrypto.subtle.encrypt(
    { name: "AES-CBC", iv },
    key,
    plaintext
  );
  const v10 = new Uint8Array(3 + encrypted.byteLength);
  v10.set([0x76, 0x31, 0x30], 0);
  v10.set(new Uint8Array(encrypted), 3);
  assert.equal(await decryptLinuxChromiumValue(v10, rawKey), null);
  assert.equal(
    await decryptLinuxChromiumValue(new Uint8Array([0x76, 0x32, 0x30, 1]), rawKey),
    null
  );
  const v11 = new Uint8Array(v10);
  v11.set([0x76, 0x31, 0x31], 0);
  assert.equal(
    await decryptLinuxChromiumValue(v11, rawKey),
    "session=fixture-cookie"
  );
  assert.equal(
    await decryptLinuxChromiumValue(new Uint8Array(), rawKey),
    null
  );
  const bytes = text => new TextEncoder().encode(text);
  const digest = new Uint8Array(await webcrypto.subtle.digest("SHA-256", bytes(".example.org")));
  assert.equal(await decodeChromiumCookieValue(new Uint8Array([...digest, ...bytes("new")]), ".example.org"), "new");
  assert.equal(await decodeChromiumCookieValue(bytes("old"), ".example.org"), "old");
  console.log("Chromium Linux cookie crypto tests passed.");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
