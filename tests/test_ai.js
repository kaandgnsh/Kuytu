"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "../gecko/app/KuytuAI.sys.mjs"), "utf8")
  .replace(/^import \{ GenAI.*$/m, "const GenAI = globalThis.fakeGenAI;").replace(/^import .*$/m, "");
const panel = fs.readFileSync(path.join(__dirname, "../gecko/app/kuytu-ai.js"), "utf8");

(async () => {
  const prefs = {};
  Object.assign(globalThis, {
    fakeGenAI: { chatProviders: new Map([
      ["https://claude.ai/new", { name: "Anthropic Claude", iconUrl: "a.svg" }],
      ["http://localhost:8080", { name: "localhost", hidden: true }],
    ]) },
    Services: {
      locale: { appLocaleAsBCP47: "tr" },
      prefs: { getStringPref: (name, value) => prefs[name] ?? value, setStringPref: (name, value) => { prefs[name] = value; } },
    },
  });
  const { KuytuAI, newestMessages, readEvents, siteAddress } = await import("data:text/javascript," + encodeURIComponent(source));

  // Addresses that the user types.
  assert.equal(siteAddress(" chat.deepseek.com "), "https://chat.deepseek.com/");
  assert.equal(siteAddress("http://192.168.1.5:3000/chat"), "http://192.168.1.5:3000/chat");
  for (const bad of ["", "deneme", "javascript://a.example/%0aalert(1)", "file:///etc/passwd", "https://user@a.example/", "a b.c"]) {
    assert.throws(() => siteAddress(bad), TypeError, bad);
  }

  // The list of services.
  KuytuAI.start();
  const names = () => KuytuAI.services.map(([, { name, own }]) => (own ? `${name}*` : name));
  assert.deepEqual(names(), ["Anthropic Claude", "Yerel model"]);
  const added = KuytuAI.add("www.a.example");
  KuytuAI.add("https://www.a.example/");
  assert.deepEqual([names(), prefs["kuytu.ai.sites"]], [["Anthropic Claude", "Yerel model", "a.example*"], '["https://www.a.example/"]']);
  KuytuAI.add("https://claude.ai/new");
  assert.equal(names().length, 3, "a known service stays the one of the engine");
  KuytuAI.remove(added);
  assert.deepEqual([names(), prefs["kuytu.ai.sites"]], [["Anthropic Claude", "Yerel model"], "[]"]);
  prefs["kuytu.ai.sites"] = "broken";
  assert.equal(names().length, 2);

  // The address of the local model.
  KuytuAI.address = "127.0.0.1:1234/v1";
  assert.equal(KuytuAI.address, "http://127.0.0.1:1234");
  assert.throws(() => { KuytuAI.address = "a b"; });
  KuytuAI.address = "  ";
  assert.equal(KuytuAI.address, "");

  // Events can be cut anywhere, also inside a letter.
  const bytes = new TextEncoder().encode('data: {"a":"ığş"}\r\n\r\n: note\ndata:{"a":2}\n\ndata: [DONE]\ndata: {"a":3}\n');
  for (const size of [1, 7, 1000]) {
    const chunks = async function* () { for (let i = 0; i < bytes.length; i += size) yield bytes.slice(i, i + size); };
    const seen = [];
    for await (const event of readEvents(chunks())) seen.push(event.a);
    assert.deepEqual(seen, ["ığş", 2]);
  }

  const message = n => ({ content: "x".repeat(n) });
  assert.deepEqual(newestMessages([message(5), message(5), message(5)], 10).length, 2);
  assert.deepEqual(newestMessages([message(5), message(50)], 10).length, 1);
  assert.deepEqual(newestMessages([message(5)], 10).length, 1);

  // The models of all programs that answer, without those that cannot chat.
  const asked = [];
  globalThis.fetch = async (url, options) => {
    asked.push([url, options]);
    if (url.startsWith("http://127.0.0.1:11434")) throw new TypeError("refused");
    if (url.endsWith("/v1/models")) return { json: async () => ({ data: [{ id: "nomic-embed-text" }, { id: "qwen" }] }) };
    if (JSON.parse(options.body).model === "missing") return { ok: false, status: 404, text: async () => '{"error":{"message":"model not found"}}' };
    const lines = ['{"choices":[{"delta":{"reasoning":"hm"}}]}', '{"choices":[{"delta":{"content":"Mer"}}]}', '{"choices":[{"delta":{"content":"haba"}}]}', '{"choices":[]}', "[DONE]"];
    return { ok: true, body: new Response(lines.map(line => `data: ${line}\n\n`).join("")).body };
  };
  const model = (address, program) => ({ id: `${address} qwen`, name: "qwen", address, program });
  assert.deepEqual(await KuytuAI.findModels(), [model("http://127.0.0.1:1234", "LM Studio"), model("http://127.0.0.1:8080", "llama.cpp")]);
  KuytuAI.address = "192.168.1.5:5000";
  assert.deepEqual((await KuytuAI.findModels())[0], model("http://192.168.1.5:5000", "192.168.1.5:5000"));
  KuytuAI.address = "";
  const collect = async model => { const parts = []; for await (const part of KuytuAI.chat({ address: "http://127.0.0.1:1234", model, messages: [{ role: "user", content: "selam" }] })) parts.push(part); return parts; };
  assert.deepEqual(await collect("qwen"), [{ thinking: true }, { text: "Mer" }, { text: "haba" }]);
  await assert.rejects(collect("missing"), /^Error: model not found$/);
  assert.ok(asked.every(([, { credentials }]) => credentials === "omit"));

  // The answer of a model is text. No part of it may become HTML.
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|DOMParser|setHTML/.test(panel));
  const element = (name, properties = {}, ...children) => ({ name, ...properties, children, append(...more) { this.children.push(...more); }, addEventListener() {}, get localName() { return name; } });
  const cut = panel.slice(panel.indexOf("/** Build the parts of one line"), panel.indexOf("function questionNode"));
  const renderAnswer = new Function("element", "browserWindow", "nullPrincipal", `${cut} return renderAnswer;`)(element);
  const plain = node => (typeof node === "string" ? node : [node.name, node.textContent ?? node.children.map(plain)]);
  assert.deepEqual(renderAnswer("<think>hm\nhm</think>\n## Başlık\nBir **kalın** ve `kod` <img src=x>\n- a\n- b\n1. c\n```js\nif (a) {\n- b\n```\n> alıntı\nson").map(plain), [
    ["h3", ["Başlık"]], ["p", ["Bir ", ["strong", ["kalın"]], " ve ", ["code", "kod"], " <img src=x>"]],
    ["ul", [["li", ["a"]], ["li", ["b"]]]], ["ol", [["li", ["c"]]]], ["pre", [["code", ["if (a) {\n", "- b\n"]]]], ["blockquote", ["alıntı"]], ["p", ["son"]],
  ]);
  assert.deepEqual(renderAnswer("**`a()` b**").map(plain), [["p", [["strong", [["code", "a()"], " b"]]]]]);
  assert.deepEqual(renderAnswer("<think>still").length, 0);
  assert.deepEqual(renderAnswer("[a](javascript:alert(1)) [b](https://b.example/)").map(plain), [["p", ["[a](javascript:alert(1)) ", ["a", "b"]]]]);
  console.log("AI panel tests passed");
})().catch(error => { console.error(error); process.exit(1); });
