const assert = require("node:assert/strict");

async function main() {
  const {
    firefoxCookieExpiryToUnixSeconds,
    parseOriginAttributes,
  } = await import("../gecko/app/KuytuFirefoxCookies.sys.mjs");

  assert.equal(firefoxCookieExpiryToUnixSeconds(1893456000), 1893456000);
  assert.equal(firefoxCookieExpiryToUnixSeconds(0), 0);
  assert.equal(firefoxCookieExpiryToUnixSeconds(-1), 0);
  assert.equal(firefoxCookieExpiryToUnixSeconds("invalid"), 0);

  const attrs = parseOriginAttributes(
    "^privateBrowsingId=0&userContextId=0&partitionKey=%28https%2Cexample.com%29"
  );
  assert.equal(attrs.privateBrowsingId, 0);
  assert.equal(attrs.userContextId, 0);
  assert.equal(attrs.partitionKey, "(https,example.com)");
  assert.throws(
    () => parseOriginAttributes("^unknownAttribute=1"),
    /Unsupported Firefox origin attribute/
  );

  console.log("Firefox cookie expiry and origin-attribute tests passed.");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
