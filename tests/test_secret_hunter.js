"use strict";
const assert = require("node:assert/strict");
const { scanText } = require("../extension/secret_hunter.js");

const sample = `
  const aws = "AKIAIOSFODNN7EXAMPLE";
  const url = "/api/v2/users/export";
  //# sourceMappingURL=app.bundle.js.map
`;
const result = scanText(sample, "inline");
assert.equal(result.secrets.length, 1);
assert.equal(result.secrets[0].kind, "AWS Access Key");
assert.ok(result.secrets[0].preview.includes("…"));
assert.deepEqual(result.endpoints, ["/api/v2/users/export"]);
assert.deepEqual(result.sourceMaps, ["app.bundle.js.map"]);
console.log("secret hunter tests passed");
