/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Finds pages of the Kuytu memory by words and by meaning. Nothing here touches the disk or
 * the network. A page is { title, text } and gets its folded forms from prepare(). */

const DAY = 86400000;
const PASSAGE = 280;
const CHUNK = 700;
// shortcut: the end of a very long page is found by its words only; raise it for whole books.
const MAX_CHUNKS = 40;

/** Lower case without accents, one letter for one letter: "Iğdır" and "ığdir" become the same. */
export function fold(text) {
  return text.replace(/[\u00c0-\u024f\u1e00-\u1eff]/g, letter => letter.normalize("NFD")[0]).replaceAll("ı", "i").toLowerCase();
}

export function prepare(page) {
  return Object.assign(page, { foldedTitle: fold(page.title), folded: fold(page.text) });
}

// Words of a question that say nothing about the page.
const FILLERS = new Set(fold(`
  acaba ama ben bana benim bir biri bu da daha de diye en gibi hakkında hakkındaki hangi hani her hem için ile ilgili
  ki mı mi mu mü nasıl ne neden nerede neydi o olan olarak okudum okuduğum okuduğumuz okumuştum bak baktığım gördüğüm
  sayfa sayfası sayfayı site siteyi şey şu var vardı ve veya ya yazı yazısı yazıyı makale makalesi makaleyi haber bul bulur musun göster
  a about an and are article articles at by did do does find for from had have how i in is it me my of on one or page pages
  post read reading saw show site that the there this to was were what when where which who with you
`).split(/\s+/).filter(Boolean));

const midnight = time => new Date(time).setHours(0, 0, 0, 0);
const monday = time => { const date = new Date(midnight(time)); return date.setDate(date.getDate() - ((date.getDay() + 6) % 7)); };
const month = (time, back = 0) => { const date = new Date(time); return new Date(date.getFullYear(), date.getMonth() - back, 1).getTime(); };
const back = (time, days) => { const date = new Date(time); return date.setDate(date.getDate() - days); };

// Longer phrases first: "last week" is not "week".
const TIMES = [
  [/\b(?:evvelsi|onceki) gun(?:ku)?\b|\bday before yesterday\b/, now => [back(midnight(now), 2), back(midnight(now), 1)]],
  [/\bdun(?:ku)?\b|\byesterday\b/, now => [back(midnight(now), 1), midnight(now)]],
  [/\bbugun(?:ku)?\b|\btoday\b/, now => [midnight(now), Infinity]],
  [/\bgecen hafta(?:ki)?\b|\blast week\b/, now => [back(monday(now), 7), monday(now)]],
  [/\bbu hafta(?:ki)?\b|\bthis week\b/, now => [monday(now), Infinity]],
  [/\bgecen ay(?:ki)?\b|\blast month\b/, now => [month(now, 1), month(now)]],
  [/\bbu ay(?:ki)?\b|\bthis month\b/, now => [month(now), Infinity]],
  [/\b(\d{1,3}) (?:gun once(?:ki)?|days? ago)\b/, (now, days) => [back(midnight(now), Number(days) + 1), back(midnight(now), Number(days) - 1)]],
  [/\bgecen(?:lerde)?\b|\brecently\b/, now => [now - 30 * DAY, Infinity]],
];

/** Split a question into its search words and the time it names: { words, range }. */
export function readQuestion(question, now = Date.now()) {
  let rest = fold(question.normalize("NFC"));
  let range = null;
  for (const [phrase, times] of TIMES) {
    const found = rest.match(phrase);
    if (!found) continue;
    range = times(now, found[1]);
    rest = rest.replace(phrase, " ");
    break;
  }
  // "Docker'ın" is the word Docker with an ending.
  const all = rest.replace(/(\p{L}{2,})['\u2019]\p{L}{1,6}/gu, "$1").match(/[\p{L}\p{N}]+/gu) ?? [];
  const words = all.filter(word => word.length > 1 && !FILLERS.has(word));
  return { range, words: [...new Set(words.length || range ? words : all)].slice(0, 12) };
}

// The endings of a Turkish noun in their order: plural, owner, case. English has only its plural.
const PLURAL = "l[ae]r";
const ENDINGS = "(?:[iu]m[iu]z|[iu]n[iu]z|[iu]m|[iu]n|s?[iu])?(?:n?[iu]n?|n?[dt][ae]n?|[ny]?[ae]|y?l[ae]|n?c[ae]|(?:n?[dt][ae])?ki)?";
const WITH_PLURAL = new RegExp(`^${PLURAL}${ENDINGS}$`);
const WITH_ENDING = new RegExp(`^${ENDINGS}$`);
const SOFT = { p: "[pb]", b: "[pb]", t: "[td]", d: "[td]", k: "[kg]", g: "[kg]" };

/** Return what a word can be without its endings, the shortest first: "tabanı" is "taba" with
 *  one ending or "taban" with another. The word itself is the last one. */
export function stems(word) {
  const english = word.replace(/(?:(?<=(?:[sxz]|[cs]h))e|(?<=[^aeiou])ie|(?<=[^s]))s$/, "");
  if (english !== word && english.length > 2) return [english, word];
  const found = [];
  for (let length = 2; length < word.length; length++) {
    const ending = word.slice(length);
    // Two letters are a word only where the plural ending shows it: "ağ-lar".
    if (WITH_PLURAL.test(ending) || (length > 2 && WITH_ENDING.test(ending))) found.push(word.slice(0, length));
  }
  return [...found, word];
}

/** Return a pattern that finds a folded word with other endings: "ağlarını" also finds "ağ". */
export function wordPattern(word) {
  // \b knows only Latin letters, and other scripts do not always put spaces between words.
  if (/[^a-z0-9]/.test(word)) return new RegExp(word, "g");
  const forms = stems(word);
  const soften = text => text.slice(0, -1) + (SOFT[text.at(-1)] ?? text.at(-1));
  // A long word is known by its start, whatever follows.
  if (forms[0].length >= 5) return new RegExp(`\\b${forms[0].length > 8 ? forms[0].slice(0, 8) : soften(forms[0])}`, "g");
  return new RegExp(`\\b(?:${forms.map(soften).join("|")})(?:(?:${PLURAL})?${ENDINGS}|e?s)\\b`, "g");
}

const inRange = ({ time }, range) => time >= range[0] && time < range[1];
const count = (text, pattern) => text.match(pattern)?.length ?? 0;

/** Rank pages by the words of a question (BM25): [{ page, score }], best first.
 *  `pause` runs between two pages, so that a long search does not stop the browser. */
export async function rankByWords(pages, { words }, pause = () => {}) {
  if (!pages.length || !words.length) return [];
  const patterns = words.map(wordPattern);
  const found = patterns.map(() => 0);
  const rows = [];
  let total = 0;
  for (const page of pages) {
    total += page.folded.length;
    // A word in the title says more than one in the text.
    const hits = patterns.map(pattern => 5 * count(page.foldedTitle, pattern) + count(page.folded, pattern));
    if (hits.some(Boolean)) rows.push({ page, hits });
    hits.forEach((number, index) => { if (number) found[index]++; });
    await pause();
  }
  const average = total / pages.length || 1;
  const weights = found.map(number => Math.log(1 + (pages.length - number + 0.5) / (number + 0.5)));
  for (const row of rows) {
    const length = 0.25 + 0.75 * row.page.folded.length / average;
    const sum = row.hits.reduce((score, number, index) => score + weights[index] * number * 2.2 / (number + 1.2 * length), 0);
    // A page with every word of the question comes before one that repeats a single word.
    row.score = sum * (row.hits.filter(Boolean).length / words.length) ** 2;
  }
  return rows.map(({ page, score }) => ({ page, score })).sort((a, b) => b.score - a.score);
}

/** Return the part of a page that fits a question best, and where its words stand:
 *  { text, marks: [[start, end]] }. */
export function bestPassage(page, words, size = PASSAGE) {
  const spots = words.map(wordPattern).flatMap((pattern, word) =>
    [...page.folded.matchAll(pattern)].slice(0, 200).map(({ index, 0: { length } }) => ({ index, end: index + length, word })))
    .sort((a, b) => a.index - b.index);
  let best = 0, most = 0;
  for (let first = 0, last = 0; first < spots.length; first++) {
    while (last < spots.length && spots[last].end - spots[first].index <= size) last++;
    const near = spots.slice(first, last);
    const value = new Set(near.map(({ word }) => word)).size * 100 + near.length;
    if (value > most) [best, most] = [spots[first].index, value];
  }
  return cut(page.text, Math.max(0, best - 60), size, spots);
}

function cut(text, start, size, spots = []) {
  const words = /[\p{L}\p{N}]/u;
  while (start > 0 && words.test(text[start]) && words.test(text[start - 1])) start--;
  let end = Math.min(text.length, start + size);
  while (end < text.length && words.test(text[end]) && words.test(text[end - 1])) end++;
  const marks = [];
  for (const spot of spots) {
    let stop = spot.end;
    while (stop < text.length && words.test(text[stop])) stop++;
    if (spot.index >= Math.max(start, start + (marks.at(-1)?.[1] ?? 0)) && stop <= end) marks.push([spot.index - start, stop - start]);
  }
  return { text: text.slice(start, end), marks };
}

/** Cut a text into the parts that a model turns into vectors: [{ start, text }]. */
export function chunks(text) {
  const parts = [];
  for (let start = 0; start < text.length && parts.length < MAX_CHUNKS;) {
    let end = start + CHUNK;
    if (end < text.length) {
      const piece = text.slice(start, end);
      const stop = Math.max(piece.lastIndexOf("\n"), piece.lastIndexOf(". "), piece.lastIndexOf("? "), piece.lastIndexOf("! "));
      end = start + (stop > CHUNK / 2 ? stop + 1 : Math.max(piece.lastIndexOf(" "), CHUNK / 2));
    }
    if (text.slice(start, end).trim()) parts.push({ start, text: text.slice(start, end) });
    start = end;
  }
  return parts;
}

/** A vector with one byte for each number is exact enough to compare and four times smaller. */
export function smallVector(vector) {
  const largest = vector.reduce((most, value) => Math.max(most, Math.abs(value)), 0) || 1;
  return Int8Array.from(vector, value => Math.round(value * 127 / largest));
}

export function similarity(a, b) {
  let product = 0, lengthA = 0, lengthB = 0;
  for (let i = 0; i < a.length; i++) {
    product += a[i] * b[i];
    lengthA += a[i] * a[i];
    lengthB += b[i] * b[i];
  }
  return product / (Math.sqrt(lengthA * lengthB) || 1);
}

/** Rank pages by the vector of a question: [{ page, score, part }]. `part` is the closest chunk. */
export async function rankByMeaning(pages, vector, pause = () => {}) {
  const rows = [];
  for (const page of pages) {
    if (!page.vectors?.length || page.vectors[0].length !== vector.length) continue;
    const scores = page.vectors.map(other => similarity(vector, other));
    const score = Math.max(...scores);
    rows.push({ page, score, part: scores.indexOf(score) });
    await pause();
  }
  rows.sort((a, b) => b.score - a.score);
  // How close "close" is depends on the model, so only the pages near the best one count.
  return rows.filter(({ score }) => score > 0.2 && score > rows[0].score * 0.75).slice(0, 20);
}

/** Join both lists. A page that is high in one of them, or in both, comes first. Pages from
 *  the time that the question names come before all others. */
export function joinRanks(byWords, byMeaning, range = null) {
  const joined = new Map();
  for (const list of [byWords, byMeaning]) {
    list.forEach(({ page, part }, place) => {
      const row = joined.get(page) ?? { page, score: 0 };
      row.score += 1 / (20 + place);
      if (part !== undefined) row.part = part;
      joined.set(page, row);
    });
  }
  const best = (a, b) => b.score - a.score || b.page.time - a.page.time;
  return [...joined.values()].sort((a, b) => (range && inRange(b.page, range) - inRange(a.page, range)) || best(a, b));
}

/** Search `pages`: [{ page, score, passage }]. `vector` belongs to the question and is optional. */
export async function search(pages, question, { vector = null, now = Date.now(), limit = 30, size = PASSAGE, pause } = {}) {
  const asked = readQuestion(question, now);
  const { words, range } = asked;
  // "What did I read yesterday?" names only a time.
  if (!words.length && range) {
    return pages.filter(page => inRange(page, range)).sort((a, b) => b.time - a.time).slice(0, limit)
      .map(page => ({ page, score: 0, passage: cut(page.text, 0, size) }));
  }
  const rows = joinRanks(await rankByWords(pages, asked, pause), vector ? await rankByMeaning(pages, vector, pause) : [], range);
  return rows.slice(0, limit).map(({ page, score, part }) => {
    const passage = bestPassage(page, words, size);
    // Without a common word the closest part of the page is the reason why it is here.
    return { page, score, passage: passage.marks.length || part === undefined ? passage : cut(page.text, chunks(page.text)[part]?.start ?? 0, size) };
  });
}
