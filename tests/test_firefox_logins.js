const assert = require("node:assert/strict");

// Made-up values in the shape that Firefox writes to logins.json.
const der = (tag, ...parts) => {
  const body = Buffer.concat(parts);
  const length = body.length < 0x80 ? [body.length] : body.length < 0x100 ? [0x81, body.length] : [0x82, body.length >> 8, body.length & 0xff];
  return Buffer.concat([Buffer.from([tag, ...length]), body]);
};
const value = (cipher, iv, data) =>
  der(0x30, der(0x04, Buffer.alloc(16, 7)), der(0x30, der(0x06, Buffer.from(cipher, "hex")), der(0x04, iv)), der(0x04, data)).toString("base64");
const hex = bytes => Buffer.from(bytes).toString("hex");

import("../gecko/app/KuytuFirefoxLogins.sys.mjs").then(({ parseEncryptedValue }) => {
  for (const [cipher, mechanism, ivLength] of [["2a864886f70d0307", 0x136, 8], ["60864801650304012a", 0x1085, 16]]) {
    // A long password needs the long form of the length.
    for (const size of [16, 160, 512]) {
      const parsed = parseEncryptedValue(value(cipher, Buffer.alloc(ivLength, 1), Buffer.alloc(size, 9)));
      assert.equal(parsed.mechanism, mechanism);
      assert.equal(hex(parsed.keyId), "07".repeat(16));
      assert.equal(hex(parsed.iv), "01".repeat(ivLength));
      assert.equal(hex(parsed.data), "09".repeat(size));
    }
  }
  const good = Buffer.from(value("2a864886f70d0307", Buffer.alloc(8), Buffer.alloc(16)), "base64");
  assert.throws(() => parseEncryptedValue(value("2a864886f70d0302", Buffer.alloc(8), Buffer.alloc(16))), /cipher/);
  for (const bad of ["", "AA==", good.subarray(0, 20).toString("base64"), "not base64!"]) {
    assert.throws(() => parseEncryptedValue(bad));
  }
}).catch(error => { console.error(error); process.exitCode = 1; });
