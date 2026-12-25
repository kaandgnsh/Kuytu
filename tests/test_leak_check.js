"use strict";
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");

(async () => {
  const { countLeaks, parseRange } = await import("../gecko/app/KuytuLeakCheck.sys.mjs");
  const suffix = letter => letter.repeat(35);

  // Lines end with CRLF; padding has the count 0.
  const answer = [`${suffix("A")}:3`, `${suffix("B")}:0`, `${suffix("c")}:12345678`].join("\r\n");
  assert.deepEqual([...parseRange(answer)], [[suffix("A"), 3], [suffix("C"), 12345678]]);
  // Another page or a broken answer must not look like "no leak".
  for (const broken of ["", "<html>Sign in</html>", `${"A".repeat(34)}:3`, `${suffix("G")}:3`, `${suffix("A")}:x`, suffix("A")]) {
    assert.throws(() => parseRange(broken), /unknown answer/, broken);
  }

  // Only the first five characters of the hash are asked for.
  const password = "örnek parola 1";
  const hash = createHash("sha1").update(password).digest("hex").toUpperCase();
  const asked = [];
  const service = count => async (...sent) => {
    asked.push(sent);
    return `${suffix("0")}:9\r\n${hash.slice(5)}:${count}\r\n${suffix("F")}:0`;
  };
  assert.equal(await countLeaks(password, service(7)), 7);
  assert.equal(await countLeaks(password, service(0)), 0);
  assert.equal(await countLeaks("another one", service(7)), 0);
  assert.deepEqual(asked[0], [hash.slice(0, 5)]);
  await assert.rejects(countLeaks(password, async () => { throw new Error("offline"); }), /offline/);
  console.log("leak check tests passed");
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
