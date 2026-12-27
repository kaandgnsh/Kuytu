"use strict";
const assert = require("node:assert/strict");
const { createSnapshot, diffSnapshots } = require("../extension/session_snapshots.js");
const { expandAtCursor, DEFAULT_SNIPPETS } = require("../extension/text_expander.js");
const { decodeJwt, findJwts } = require("../extension/jwt_inspector.js");
const { classifyLinkStatus, checkDeadBookmarks } = require("../extension/bookmarks_clean.js");
const { recordWsFrame, filterWsFrames } = require("../extension/ws_inspector.js");
const { checkCertificate } = require("../extension/cert_watch.js");
const { extractHeadings, updateReadingProgress } = require("../extension/reading_progress.js");
const { clampGainPercent, normalizeBands, PRESETS } = require("../extension/audio_eq.js");
const { formatJson, diffLines } = require("../extension/dev_utils.js");
const { contrastReport } = require("../extension/color_tools.js");
const { filterLinks, toMarkdownLinks } = require("../extension/link_extractor.js");
const { startPomodoro, remainingMs, formatRemaining } = require("../extension/pomodoro.js");

(async () => {
  // 1. Session snapshots
  const s1 = createSnapshot("İş", [{ url: "https://a.example", title: "A" }, { url: "about:kuytu" }]);
  const s2 = createSnapshot("İş 2", [{ url: "https://a.example", title: "A" }, { url: "https://b.example", title: "B" }]);
  assert.equal(s1.tabs.length, 1);
  const diff = diffSnapshots(s1.tabs, s2.tabs);
  assert.equal(diff.added.length, 1);
  assert.equal(diff.unchangedCount, 1);

  // 2. Text expander
  const exp = expandAtCursor("Bugün ;tarih", 12, DEFAULT_SNIPPETS, new Date("2026-12-27T12:00:00Z"));
  assert.equal(exp.changed, true);
  assert.equal(exp.text, "Bugün 2026-12-27");

  // 3. JWT inspector (read-only)
  const b64u = obj => Buffer.from(JSON.stringify(obj)).toString("base64url");
  const sampleJwt = `${b64u({ alg: "HS256", typ: "JWT" })}.${b64u({ sub: "user1", exp: 1000 })}.sig`;
  assert.deepEqual(findJwts(`Bearer ${sampleJwt}`), [sampleJwt]);
  const dec = decodeJwt(sampleJwt);
  assert.equal(dec.payload.sub, "user1");
  assert.equal(dec.expired, true);

  // 4. Dead bookmark checker
  assert.equal(classifyLinkStatus(404), "dead");
  assert.equal(classifyLinkStatus(200), "alive");
  const dead = await checkDeadBookmarks(
    [{ id: "1", url: "https://ok.example" }, { id: "2", url: "https://gone.example" }],
    async url => ({ status: url.includes("gone") ? 404 : 200 })
  );
  assert.equal(dead.length, 1);
  assert.equal(dead[0].id, "2");

  // 5. WebSocket inspector
  const ws = recordWsFrame([], { url: "wss://chat.example", direction: "in", data: '{"msg":"hi"}' });
  assert.equal(filterWsFrames(ws, "hi").length, 1);

  // 6. TLS cert watch
  const c1 = checkCertificate({}, { host: "bank.example", fingerprint: "AA:BB", issuer: "LE" });
  assert.equal(c1.status, "new");
  const c2 = checkCertificate(c1.store, { host: "bank.example", fingerprint: "CC:DD", issuer: "Unknown" });
  assert.equal(c2.status, "changed");
  assert.equal(c2.previous.fingerprint, "AA:BB");

  // 7. Reading progress + TOC
  assert.equal(extractHeadings([{ level: 2, text: "Intro" }, { level: 5, text: "Skip" }]).length, 1);
  const prog = updateReadingProgress({}, "https://docs.example/a#h1", 0.42);
  assert.equal(prog["https://docs.example/a"].ratio, 0.42);

  // 8. Audio EQ
  assert.equal(clampGainPercent(450), 300);
  assert.deepEqual(normalizeBands(PRESETS.voice), [-3, 1, 5, 4, -1]);

  // 9. Dev utils (JSON + line diff)
  assert.equal(formatJson('{"a":1}'), '{\n  "a": 1\n}');
  assert.ok(diffLines('a\nb', 'a\nc').includes('- b\n+ c'));

  // 10. WCAG color contrast
  const c = contrastReport('#ffffff', '#000000');
  assert.equal(c.ratio, 21);
  assert.equal(c.aaaNormal, true);

  // 11. Link extractor
  const links = filterLinks([{ url: 'https://a.example/x.pdf', text: 'Rapor' }, { url: 'https://a.example/x.pdf', text: 'Dup' }], 'pdf');
  assert.equal(links.length, 1);
  assert.equal(toMarkdownLinks(links), '- [Rapor](https://a.example/x.pdf)');

  // 12. Pomodoro
  const p = startPomodoro(25, 'work', 1000);
  assert.equal(formatRemaining(remainingMs(p, 1000)), '25:00');

  console.log("extra power tools tests passed");
})().catch(error => { console.error(error); process.exit(1); });
