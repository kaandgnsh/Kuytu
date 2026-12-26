"use strict";
const assert = require("node:assert/strict");
const zlib = require("node:zlib");
const { loadModule } = require("./helpers/load_module.js");

process.exitCode = 1;
const bytes = (...parts) => Buffer.concat(parts.map(part => (typeof part === "string" ? Buffer.from(part, "latin1") : Buffer.from(part))));
const text = value => Buffer.from(value).toString("latin1");
const block = (marker, body) => bytes([0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 255], body);
const file = (name, content) => new File([content], name);

const tiff = orientation => bytes("II*\0", [8, 0, 0, 0, 2, 0], [0x12, 1, 3, 0, 1, 0, 0, 0, orientation, 0, 0, 0], [0x0f, 1, 2, 0, 4, 0, 0, 0], "Cam\0", [0, 0, 0, 0]);
const scan = bytes(block(0xda, [1, 1, 0, 0, 63, 0]), [1, 2, 0xff, 0, 3, 0xff, 0xd0, 4]);
const jpeg = (...blocks) => bytes([0xff, 0xd8], ...blocks, scan, block(0xc4, "table"), scan, [0xff, 0xd9]);

(async () => {
  const { cleanFile, mayHide } = await loadModule("KuytuFileClean.sys.mjs");
  const run = async (name, content) => {
    const { state, bytes: cleaned } = await cleanFile(file(name, content));
    return { state, text: cleaned && text(cleaned), length: cleaned?.length };
  };

  // JPEG: the picture, its colours and its position stay; everything about the user goes.
  const jfif = block(0xe0, "JFIF\0rest"), icc = block(0xe2, "ICC_PROFILE\0colours");
  const photo = bytes(jpeg(jfif, block(0xe1, bytes("Exif\0\0", tiff(6))), block(0xe1, "http://ns.adobe.com/xap/1.0/\0GPS"), icc, block(0xed, "Photoshop City"), block(0xfe, "comment")), "video of the phone GPS");
  let result = await run("a.jpg", photo);
  assert.equal(result.state, "cleaned");
  assert.doesNotMatch(result.text, /Cam|GPS|City|comment|video/);
  assert.ok(result.text.includes("ICC_PROFILE") && result.text.includes("JFIF") && result.text.includes(text(scan)));
  assert.match(result.text, /Exif\0\0MM\0\*\0\0\0\x08\0\x01\x01\x12\0\x03\0\0\0\x01\0\x06/);
  assert.equal((await run("b.jpg", jpeg(jfif, icc))).state, "same");
  assert.equal((await run("c.jpg", photo.subarray(0, 60))).state, "failed", "half a file is not touched");
  assert.equal((await run("d.jpg", "no picture")).state, "same");

  const chunk = (name, body) => bytes([0, 0, 0, body.length], name, body, "crc!");
  const png = bytes("\x89PNG\r\n\x1a\n", chunk("IHDR", "size"), chunk("tEXt", "Author Ali"), chunk("eXIf", "GPS"), chunk("IDAT", "picture"), chunk("IEND", ""));
  result = await run("a.png", png);
  assert.equal(result.text, text(bytes("\x89PNG\r\n\x1a\n", chunk("IHDR", "size"), chunk("IDAT", "picture"), chunk("IEND", ""))));

  const part = (name, body) => bytes(name, [body.length, 0, 0, 0], body, body.length % 2 ? [0] : []);
  const webp = body => bytes("RIFF", [body.length + 4, 0, 0, 0], "WEBP", body);
  result = await run("a.webp", webp(bytes(part("VP8X", [0x1c, 0, 0, 0, 1, 0, 0, 1, 0, 0]), part("VP8 ", "abc"), part("EXIF", "GPS1"))));
  assert.equal(result.text, text(webp(bytes(part("VP8X", [0x10, 0, 0, 0, 1, 0, 0, 1, 0, 0]), part("VP8 ", "abc")))));

  // PDF: nothing moves, so the table of the file stays right.
  const info = "<</Author(Ali \\) (x) Ornek)/Title<FEFF0041>/N 3>>";
  const pdf = bytes(`%PDF-1.4\n1 0 obj\n${info}\nendobj\n2 0 obj\n<</Type/Metadata/Length 9>>\nstream\n<x>Ali</x\nendstream\nendobj\n3 0 obj <</Author(page text)>> endobj\ntrailer <</Info 1 0 R>>`);
  result = await run("a.pdf", pdf);
  assert.equal(result.length, pdf.length);
  assert.doesNotMatch(result.text, /Ali|FEFF/);
  assert.match(result.text, /\/Author\(\) +\/Title<> +\/N 3>>/);
  assert.match(result.text, /page text/, "other objects stay");

  const packedPdf = inner => {
    const packed = zlib.deflateSync(Buffer.from(inner, "latin1"));
    return bytes(`%PDF-1.5\n5 0 obj\n<</Type/ObjStm/N 2/First 9/Filter/FlateDecode/Length ${packed.length}>>\nstream\n`, packed, "\nendstream\nendobj\n6 0 obj <</Type/XRef/Info 7 0 R>>");
  };
  const packedFile = packedPdf(`8 0 7 5  <<>> <</Author(Ali Ornek with a long name)>>`);
  result = await run("b.pdf", packedFile);
  assert.deepEqual([result.state, result.length], ["cleaned", packedFile.length]);
  const from = result.text.indexOf("stream\n") + 7;
  assert.match(zlib.inflateSync(Buffer.from(result.text.slice(from), "latin1"), { finishFlush: zlib.constants.Z_SYNC_FLUSH }).toString("latin1"), /\/Author\(\) +>>$/);
  assert.equal((await run("c.pdf", bytes(pdf, "/Encrypt 9 0 R"))).state, "failed");
  assert.equal((await run("d.pdf", bytes(pdf, "/ByteRange [0 1 2 3]"))).state, "failed", "a signature stays valid");
  assert.equal((await run("e.heic", "x")).state, "failed");

  assert.ok(mayHide({ name: "A.JPG", type: "" }) && mayHide({ name: "x", type: "application/pdf" }) && !mayHide({ name: "a.zip", type: "application/zip" }));

  Object.assign(globalThis, { JSWindowActorChild: class {}, JSWindowActorParent: class {} });
  const { keepsFiles } = await loadModule("KuytuFileCleanChild.sys.mjs", { "kuytu-file-clean.sys.mjs": { cleanFile, mayHide } });
  const sites = "photos.google.com, dropbox.com";
  assert.deepEqual(["photos.google.com", "mail.google.com", "www.dropbox.com", "notdropbox.com", "192.168.1.5", "nas", "foto.lan"].map(host => keepsFiles(host, sites)), [true, false, true, false, true, true, true]);
  const { cleanHosts } = await loadModule("KuytuFileCleaner.sys.mjs", { "ActorManagerParent.sys.mjs": { ActorManagerParent: {} } });
  assert.deepEqual(cleanHosts("https://www.photos.google.com/x, dropbox.com dropbox.com"), ["photos.google.com", "dropbox.com"]);
  process.exitCode = 0;
})();
