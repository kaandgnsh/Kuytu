/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Takes location, device, author and comments out of JPEG, PNG, WebP and PDF files. The picture
 * itself is copied byte by byte, never drawn again, so it loses no quality. */

const latin = bytes => {
  let text = "";
  for (let at = 0; at < bytes.length; at += 32768) text += String.fromCharCode.apply(null, bytes.subarray(at, at + 32768));
  return text;
};
const isText = (bytes, at, text) => latin(bytes.subarray(at, at + text.length)) === text;

function join(parts) {
  const all = new Uint8Array(parts.reduce((sum, { length }) => sum + length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

// ---------- JPEG ----------

/** How the camera was held (1 to 8), from the Exif block. The picture would lie on its side without it. */
function orientationOf(exif) {
  const view = new DataView(exif.buffer, exif.byteOffset, exif.length);
  const little = isText(exif, 0, "II");
  try {
    const directory = view.getUint32(4, little);
    for (let index = 0; index < view.getUint16(directory, little); index++) {
      const entry = directory + 2 + index * 12;
      if (view.getUint16(entry, little) === 0x0112) return view.getUint16(entry + 8, little);
    }
  } catch {
    // A damaged block says nothing.
  }
  return 1;
}

const orientationBlock = value => Uint8Array.of(0xff, 0xe1, 0, 34, ...[..."Exif\0\0MM\0*"].map(letter => letter.charCodeAt(0)),
  0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, value, 0, 0, 0, 0, 0, 0);

/** Which application blocks the picture needs: the size, the colours. */
const isNeeded = (marker, body) =>
  (marker === 0xe0 && isText(body, 0, "JFIF\0")) ||
  (marker === 0xe2 && isText(body, 0, "ICC_PROFILE\0")) ||
  (marker === 0xee && isText(body, 0, "Adobe"));

function cleanJpeg(bytes) {
  const blocks = [];
  let orientation = 1;
  let at = 2;
  for (;;) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1];
    if (marker === 0xff) { // Filling.
      at++;
      continue;
    }
    // What follows the picture is no picture: a phone hides a short video there, with its own location.
    if (marker === 0xd9) break;
    if (at + 4 > bytes.length) return null;
    let end = at + 2 + (bytes[at + 2] << 8 | bytes[at + 3]);
    if (end > bytes.length) return null;
    const body = bytes.subarray(at + 4, end);
    const isApplication = marker >= 0xe0 && marker <= 0xef;
    if (marker === 0xe1 && isText(body, 0, "Exif\0\0")) orientation = orientationOf(body.subarray(6));
    if (marker === 0xda) {
      // The data of the picture runs until a real marker.
      while (end < bytes.length && !(bytes[end] === 0xff && bytes[end + 1] !== 0 && !(bytes[end + 1] >= 0xd0 && bytes[end + 1] <= 0xd7))) end++;
      if (end >= bytes.length) return null;
    }
    if (isApplication ? isNeeded(marker, body) : marker !== 0xfe) blocks.push({ marker, data: bytes.subarray(at, end) });
    at = end;
  }
  if (orientation > 1 && orientation <= 8) blocks.splice(blocks[0]?.marker === 0xe0 ? 1 : 0, 0, { data: orientationBlock(orientation) });
  return join([bytes.subarray(0, 2), ...blocks.map(({ data }) => data), Uint8Array.of(0xff, 0xd9)]);
}

// ---------- PNG and WebP ----------

function cleanPng(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const kept = [bytes.subarray(0, 8)];
  for (let at = 8; at + 12 <= bytes.length;) {
    const end = at + 12 + view.getUint32(at);
    const name = latin(bytes.subarray(at + 4, at + 8));
    if (end > bytes.length) return null;
    if (!["tEXt", "zTXt", "iTXt", "eXIf", "tIME", "caBX"].includes(name)) kept.push(bytes.subarray(at, end));
    if (name === "IEND") return join(kept);
    at = end;
  }
  return null;
}

function cleanWebp(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const kept = [bytes.slice(0, 12)];
  const until = Math.min(bytes.length, 8 + view.getUint32(4, true));
  for (let at = 12; at + 8 <= until;) {
    const size = view.getUint32(at + 4, true);
    const end = at + 8 + size + size % 2;
    if (at + 8 + size > until) return null;
    const name = latin(bytes.subarray(at, at + 4));
    if (!["EXIF", "XMP ", "C2PA"].includes(name)) {
      const chunk = bytes.slice(at, end);
      if (name === "VP8X") chunk[8] &= ~0x0c; // The marks that say "there is Exif" and "there is XMP".
      kept.push(chunk);
    }
    at = end;
  }
  const cleaned = join(kept);
  new DataView(cleaned.buffer).setUint32(4, cleaned.length - 8, true);
  return cleaned;
}

// ---------- PDF ----------

async function pump(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}

/** The end of the dictionary that starts at `at`, or -1. Texts and inner dictionaries are skipped. */
function dictionaryEnd(text, at) {
  let depth = 0;
  for (let index = at; index < text.length; index++) {
    if (text[index] === "(") index = stringEnd(text, index);
    else if (text.startsWith("<<", index)) { depth++; index++; }
    else if (text.startsWith(">>", index)) { index++; if (--depth === 0) return index + 1; }
  }
  return -1;
}

/** The place of the bracket that closes a text. */
function stringEnd(text, at) {
  let depth = 0;
  for (let index = at; index < text.length; index++) {
    if (text[index] === "\\") index++;
    else if (text[index] === "(") depth++;
    else if (text[index] === ")" && --depth === 0) return index;
  }
  return text.length;
}

/** Empty every text of a dictionary. The length stays, because a PDF counts its bytes. */
function emptyTexts(text) {
  let made = "";
  for (let at = 0; at < text.length;) {
    if (text[at] === "(") {
      const end = stringEnd(text, at);
      made += "()".padEnd(end + 1 - at);
      at = end + 1;
    } else if (text[at] === "<" && text[at + 1] !== "<") {
      const end = text.indexOf(">", at);
      if (end < 0) return made + text.slice(at);
      made += "<>".padEnd(end + 1 - at);
      at = end + 1;
    } else {
      const step = text.startsWith("<<", at) ? 2 : 1;
      made += text.slice(at, at + step);
      at += step;
    }
  }
  return made;
}

async function cleanPdf(original) {
  const bytes = original.slice();
  const text = latin(bytes);
  // A change would break the signature, and an encrypted file shows nothing to change.
  if (/\/Encrypt\b/.test(text) || /\/ByteRange\s*\[/.test(text)) return null;
  const put = (at, value) => { for (let index = 0; index < value.length; index++) bytes[at + index] = value.charCodeAt(index); };

  /** The streams whose dictionary fits: [{ dictionary, start, end }]. */
  const streams = pattern => [...text.matchAll(/\bobj\s*(?=<<)/g)].flatMap(({ 0: { length }, index }) => {
    const from = index + length;
    const to = dictionaryEnd(text, from);
    const dictionary = text.slice(from, to);
    const head = to > 0 && pattern.test(dictionary) && /^\s*stream(?:\r\n|\n)/.exec(text.slice(to, to + 32));
    if (!head) return [];
    const start = to + head[0].length;
    const size = Number(/\/Length\s+(\d+)(?!\s+\d+\s+R)/.exec(dictionary)?.[1]);
    const end = /^\s*endstream/.test(text.slice(start + size, start + size + 16)) ? start + size : text.indexOf("endstream", start);
    return end < 0 ? [] : [{ dictionary, start, end }];
  });

  const empty = await pump(new Uint8Array(1).fill(32), new CompressionStream("deflate"));
  for (const { dictionary, start, end } of streams(/\/Type\s*\/Metadata\b/)) {
    const isPacked = /\/Filter\b/.test(dictionary);
    if (isPacked && end - start < empty.length) return null;
    bytes.fill(isPacked ? 0 : 32, start, end);
    if (isPacked) bytes.set(empty, start);
  }

  // The object with author, program and dates, once for each time the file was saved.
  const wanted = new Set([...text.matchAll(/\/Info\s+(\d+)\s+\d+\s+R/g)].map(([, number]) => Number(number)));
  const found = new Set();
  for (const match of text.matchAll(/(?<!\d)(\d+)\s+\d+\s+obj\s*(?=<<)/g)) {
    if (!wanted.has(Number(match[1]))) continue;
    const from = match.index + match[0].length;
    const to = dictionaryEnd(text, from);
    if (to < 0) return null;
    put(from, emptyTexts(text.slice(from, to)));
    found.add(Number(match[1]));
  }
  if (found.size === wanted.size) return bytes;

  // Newer files pack such objects into a compressed stream.
  for (const { dictionary, start, end } of streams(/\/Type\s*\/ObjStm\b/)) {
    if (!/\/Filter\s*(?:\[\s*)?\/FlateDecode\b/.test(dictionary) || /\/DecodeParms\b/.test(dictionary)) return null;
    const inner = latin(await pump(bytes.subarray(start, end), new DecompressionStream("deflate")));
    const first = Number(/\/First\s+(\d+)/.exec(dictionary)?.[1]);
    const head = inner.slice(0, first).trim().split(/\s+/).map(Number);
    let changed = inner;
    for (let index = 0; index < head.length; index += 2) {
      if (!wanted.has(head[index])) continue;
      const from = first + head[index + 1];
      const to = dictionaryEnd(inner, from);
      if (to < 0) return null;
      changed = changed.slice(0, from) + emptyTexts(inner.slice(from, to)) + changed.slice(to);
      found.add(head[index]);
    }
    if (changed === inner) continue;
    const packed = await pump(Uint8Array.from(changed, letter => letter.charCodeAt(0)), new CompressionStream("deflate"));
    if (packed.length > end - start) return null;
    bytes.fill(0, start, end);
    bytes.set(packed, start);
  }
  return found.size === wanted.size ? bytes : null;
}

// ---------- All ----------

const KINDS = [
  [bytes => bytes[0] === 0xff && bytes[1] === 0xd8, cleanJpeg],
  [bytes => isText(bytes, 0, "\x89PNG\r\n\x1a\n"), cleanPng],
  [bytes => isText(bytes, 0, "RIFF") && isText(bytes, 8, "WEBP"), cleanWebp],
  [bytes => isText(bytes, 0, "%PDF-"), cleanPdf],
];
// Formats with the same data inside that Kuytu cannot clean; the user shall know.
const HARD = /\.(?:heic|heif|avif|tiff?|dng|cr[23]|nef|arw)$/i;
const EASY = /\.(?:jpe?g|jfif|png|webp|pdf)$/i;
// shortcut: a larger file is reported as not cleaned; read it in parts if people upload such files.
const MAX_SIZE = 100 * 1024 * 1024;

/** Whether a file is worth a look, by its name. */
export const mayHide = ({ name, type }) => EASY.test(name) || HARD.test(name) || /^image\/(?:jpeg|png|webp)$|^application\/pdf$/.test(type);

/** Return { state, bytes }: "cleaned" with the new content, "same" when there was nothing, or "failed". */
export async function cleanFile(file) {
  if (HARD.test(file.name) || file.size > MAX_SIZE) return { state: "failed" };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const clean = KINDS.find(([fits]) => fits(bytes))?.[1];
  // Something else with the name of a picture.
  if (!clean) return { state: "same" };
  let cleaned = null;
  try {
    cleaned = await clean(bytes);
  } catch (error) {
    console.error("Kuytu: a file was not cleaned.", error);
  }
  if (!cleaned) return { state: "failed" };
  const isSame = cleaned.length === bytes.length && cleaned.every((value, index) => value === bytes[index]);
  return isSame ? { state: "same" } : { state: "cleaned", bytes: cleaned };
}
