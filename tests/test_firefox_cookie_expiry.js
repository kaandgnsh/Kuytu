const assert = require("node:assert/strict");

async function main() {
  const {
    firefoxCookieExpiryToUnixMilliseconds,
    parseOriginAttributes,
  } = await import("../gecko/app/KuytuFirefoxCookies.sys.mjs");

  assert.equal(firefoxCookieExpiryToUnixMilliseconds(1893456000), 1893456000000);
  assert.equal(firefoxCookieExpiryToUnixMilliseconds(1893456000000), 1893456000000);
  assert.equal(firefoxCookieExpiryToUnixMilliseconds(0), 0);
  assert.equal(firefoxCookieExpiryToUnixMilliseconds(-1), 0);
  assert.equal(firefoxCookieExpiryToUnixMilliseconds("invalid"), 0);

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
