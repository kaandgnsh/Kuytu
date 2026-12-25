'use strict';
const assert = require('node:assert/strict');

(async () => {
  const { hintLabels, isExcluded } = await import('../gecko/app/KuytuKeysChild.sys.mjs');
  assert.deepEqual(hintLabels(0), []);
  for (const count of [1, 2, 24, 25, 26, 49, 50, 200, 625]) {
    const hints = hintLabels(count);
    assert.equal(hints.length, count);
    assert.equal(new Set(hints).size, count, `${count}: two links have the same letters`);
    for (const hint of hints) assert.match(hint, /^[a-hj-z]{1,2}$/);
    // Typing one hint must not pass another one on the way.
    assert.ok(!hints.some((hint) => hints.some((other) => other !== hint && other.startsWith(hint))), `${count}: a hint starts another one`);
  }
  assert.ok(hintLabels(25).every((hint) => hint.length === 1));

  const list = 'mail.example.org, https://Example.com/app *.example.net\n';
  for (const host of ['mail.example.org', 'a.mail.example.org', 'example.com', 'www.example.com', 'example.net', 'a.example.net']) assert.ok(isExcluded(host, list), host);
  for (const host of ['example.org', 'notexample.com', 'com', '', 'example.com.evil.test']) assert.ok(!isExcluded(host, list), host);
  assert.ok(!isExcluded('example.org', ''));
  console.log('keyboard hint tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
