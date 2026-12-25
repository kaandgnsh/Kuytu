"use strict";
const assert = require("node:assert/strict");
const { loadModule } = require("./helpers/load_module.js");

(async () => {
  const { bestPassage, chunks, fold, prepare, rankByMeaning, readQuestion, search, similarity, smallVector, stems, wordPattern } = await loadModule("KuytuMemorySearch.sys.mjs");

  // One letter stays one letter, so a place in the folded text is the same place in the text.
  assert.equal(fold("IĞDIR İĞDE ığdır Çöğüş"), "igdir igde igdir cogus");
  for (const text of ["İstanbul'da IŞIK", "ﬁ ß é e\u0301 😀 ığ", "ΑΒΓ Привет"]) assert.equal(fold(text).length, text.length, text);

  // Turkish endings, also with the consonant that changes.
  const finds = (word, text) => wordPattern(fold(word)).test(fold(text));
  for (const [word, text] of [
    ["ağ", "ağları"], ["ağlarını", "ağ"], ["ağlar", "bu ağda"], ["kitap", "kitabı okudum"], ["kitabını", "kitaplar"], ["çocuk", "çocuğun"],
    ["evlerimizden", "ev"], ["güvenlik", "güvenliği"], ["veritabanı", "veritabanlarına"], ["tabanı", "tabanlar"], ["ışık", "IŞIĞIN"], ["İstanbul", "istanbul'da"],
    ["networks", "network"], ["policy", "policy"], ["image", "images"], ["日本", "東京は日本の首都"],
  ]) assert.ok(finds(word, text), `${word} finds ${text}`);
  for (const [word, text] of [["ağ", "ağaç ve ağır"], ["ev", "evet"], ["at", "atom"], ["kira", "kiraz"]]) assert.ok(!finds(word, text), `${word} does not find ${text}`);
  assert.deepEqual(stems("ağlarda".replace("ğ", "g")).slice(0, 2), ["ag", "aglar"]);

  // Questions in both languages, with the time that they name.
  const now = new Date(2026, 11, 23, 15).getTime(); // a Wednesday
  const day = (month, date) => new Date(2026, month - 1, date).getTime();
  assert.deepEqual(readQuestion("Geçen hafta okuduğum Docker'ın ağları hakkındaki yazı", now), { words: ["docker", "aglari"], range: [day(12, 14), day(12, 21)] });
  assert.deepEqual(readQuestion("the article about Docker networks that I read last week", now), { words: ["docker", "networks"], range: [day(12, 14), day(12, 21)] });
  assert.deepEqual(readQuestion("dün ne okudum?", now), { words: [], range: [day(12, 22), day(12, 23)] });
  assert.deepEqual(readQuestion("3 gün önce mercimek", now).range, [day(12, 19), day(12, 21)]);
  assert.deepEqual(readQuestion("geçen ay kira", now).range, [day(11, 1), day(12, 1)]);
  assert.deepEqual(readQuestion("Dünkü Docker yazısı", now), { words: ["docker"], range: [day(12, 22), day(12, 23)] });
  assert.deepEqual(readQuestion("geçen haftaki çorba", now), { words: ["corba"], range: [day(12, 14), day(12, 21)] });
  assert.deepEqual(readQuestion("ne nasıl", now), { words: ["ne", "nasil"], range: null });
  assert.deepEqual(readQuestion("", now), { words: [], range: null });

  const filler = "Bu paragraf başka konulardan söz eder ve yalnız uzunluk katar. ".repeat(12);
  const page = (title, text, time = day(12, 16)) => prepare({ url: `https://a.example/${title}`, title, text, time });
  const pages = [
    page("Docker ağları nasıl çalışır", `${filler}Köprü ağı, konteynerlerin birbirini adıyla bulmasını sağlar. ${filler}`),
    page("Docker kurulumu", `Docker paketini kur. ${filler}`),
    page("Mercimek çorbası tarifi", `Mercimeği yıka, soğanı kavur. ${filler}`),
    page("Sosyal ağlar", `Ağların gücü üzerine. ${filler}`),
    page("Docker ağları, eski yazı", "Docker ağları eskiden farklıydı.", day(9, 1)),
  ];
  const titles = async (question, options) => (await search(pages, question, { now, ...options })).map(row => row.page.title);
  assert.equal((await titles("docker ağlarını"))[0].startsWith("Docker ağları"), true);
  assert.equal((await titles("geçen hafta okuduğum docker ağları"))[0], "Docker ağları nasıl çalışır", "the named time decides between two good pages");
  assert.equal((await titles("DOCKER AĞLARI")).includes("Mercimek çorbası tarifi"), false);
  assert.equal((await titles("mercimeğin çorbası"))[0], "Mercimek çorbası tarifi");
  assert.deepEqual(await titles("uzay gemisi"), []);
  assert.equal((await titles("1 eylül"))[0], undefined);
  assert.equal((await titles("geçen hafta ne okudum")).length, 4, "a time alone lists its pages");

  // The passage holds the words, and the marks stand on them.
  const [{ passage }] = await search(pages, "köprü konteyner", { now });
  assert.deepEqual(passage.marks.map(([start, end]) => passage.text.slice(start, end)), ["Köprü", "konteynerlerin"]);
  assert.ok(passage.text.length < 330);
  assert.deepEqual(bestPassage(prepare({ title: "", text: "kısa" }), ["yok"]), { text: "kısa", marks: [] });

  // Parts for the model cover the text without a gap.
  const long = filler.repeat(3);
  const parts = chunks(long);
  assert.equal(parts.map(({ text }) => text).join(""), long);
  assert.ok(parts.every(({ start, text }) => long.startsWith(text, start) && text.length <= 700));
  assert.equal(chunks("a".repeat(1e5)).length, 40);
  assert.deepEqual(chunks("  "), []);

  // Meaning finds a page without a common word, and says which part it was.
  assert.ok(Math.abs(similarity(smallVector([0.1, 0.2]), smallVector([1, 2])) - 1) < 0.001);
  assert.equal(similarity(smallVector([0, 0]), smallVector([1, 0])), 0);
  pages[2].vectors = [smallVector([0, 1]), smallVector([1, 0])];
  pages[3].vectors = [smallVector([-1, 0])];
  pages[1].vectors = [smallVector([1, 0, 0])];
  assert.deepEqual((await rankByMeaning(pages, smallVector([1, 0.1]))).map(row => [row.page.title, row.part]), [["Mercimek çorbası tarifi", 1]]);
  assert.deepEqual(await titles("sıcak başlangıç yemeği", { vector: smallVector([1, 0]) }), ["Mercimek çorbası tarifi"]);

  // The model gets a longer passage than the list shows.
  const lengthy = prepare({ url: "https://a.example/long", title: "Köprü", text: "köprü " + "başka bir söz ".repeat(300), time: now });
  for (const question of ["köprü", "bugün"]) {
    const [short] = await search([lengthy], question, { now });
    const [wide] = await search([lengthy], question, { now, size: 1200 });
    assert.ok(short.passage.text.length < 330 && wide.passage.text.length >= 1190, question);
  }

  // Hostile text: thousands of hits do not make a search slow.
  const big = prepare({ url: "https://a.example/big", title: "ağ", text: "ağ ".repeat(33000), time: now });
  const begin = Date.now();
  assert.equal((await search([big], "ağ docker")).length, 1);
  wordPattern("a".repeat(5000)).test("a".repeat(100000));
  assert.ok(Date.now() - begin < 1500, "the search is fast");
  console.log("memory search tests passed");
})().catch(error => { console.error(error); process.exit(1); });
