"use strict";
const assert = require("node:assert/strict");
const { generateCatchAll } = require("../extension/email_mask.js");

assert.equal(generateCatchAll("mail.ornek.com", "www.github.com", "ab123"), "github-ab123@mail.ornek.com");
assert.throws(() => generateCatchAll("invalid", "example.com"));
console.log("email mask tests passed");
