/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* The AI panel in the side bar. It replaces genai/chat.html of the engine, which has room for
 * one service at a time. The engine still sends its prompts here: see `browserPromise`. */

const { GenAI } = ChromeUtils.importESModule("resource:///modules/GenAI.sys.mjs");
const { asData, KuytuAI } = ChromeUtils.importESModule("chrome://browser/content/kuytu-ai.sys.mjs");

const PROVIDER_PREF = "browser.ml.chat.provider";
const browserWindow = window.browsingContext.topChromeWindow;
const isPrivate = browserWindow.PrivateBrowsingUtils.isWindowPrivate(browserWindow);
const turkish = Services.locale.appLocaleAsBCP47.startsWith("tr");
const text = (tr, en) => (turkish ? tr : en);
const byId = id => document.getElementById(id);
const nullPrincipal = () => Services.scriptSecurityManager.createNullPrincipal({});

if (!turkish) {
  document.documentElement.lang = "en";
  document.title = "AI";
  for (const node of document.querySelectorAll("*")) {
    if (node.dataset.en) node.textContent = node.dataset.en;
    if (node.dataset.enTitle) node.title = node.dataset.enTitle;
    if (node.dataset.enLabel) node.setAttribute("aria-label", node.dataset.enLabel);
    if (node.dataset.enPlaceholder) node.placeholder = node.dataset.enPlaceholder;
  }
}
for (const node of document.querySelectorAll("button.icon")) node.setAttribute("aria-label", node.title);

const element = (name, properties = {}, ...children) => {
  const node = Object.assign(document.createElement(name), properties);
  node.append(...children);
  return node;
};

// ---- The services ----------------------------------------------------------------------

/** The open browser of each service. */
const browsers = new Map();
let current = "";

function createBrowser() {
  const browser = document.createXULElement("browser");
  for (const [name, value] of Object.entries({
    disableglobalhistory: "true", maychangeremoteness: "true", messagemanagergroup: "chatbot-browser",
    nodefaultsrc: "true", remote: "true", type: "content",
  })) browser.setAttribute(name, value);
  return byId("views").appendChild(browser);
}

function load(browser, url, options = {}) {
  browser.fixupAndLoadURIString(url, { triggeringPrincipal: nullPrincipal(), ...options });
}

/** Keep the page of a service for the next time the panel opens. */
function rememberPages() {
  if (isPrivate) return;
  for (const [url, browser] of browsers) {
    if (/^https?:/.test(browser.currentURI?.spec)) KuytuAI.lastPages.set(url, browser.currentURI.spec);
  }
}

const provider = () => Services.prefs.getStringPref(PROVIDER_PREF, "");

/** Show the service that the user chose; "" shows the list. */
function show(url) {
  current = url;
  const isWeb = url && url !== KuytuAI.LOCAL;
  if (isWeb && !browsers.has(url)) {
    const browser = createBrowser();
    browsers.set(url, browser);
    load(browser, (!isPrivate && KuytuAI.lastPages.get(url)) || url);
  }
  for (const [address, browser] of browsers) {
    browser.hidden = address !== url;
    browser.docShellIsActive = address === url;
  }
  byId("start").hidden = !!url;
  byId("local").hidden = url !== KuytuAI.LOCAL;
  byId("reload").disabled = !url;
  byId("give-page").hidden = !isWeb || !Services.prefs.getBoolPref("kuytu.ai.givePage", true);
  byId("give-status").textContent = "";
  if (url === KuytuAI.LOCAL) openLocal();
  if (!url) showList();
  showTabs();
  // The permission icons of the engine belong to the visible service.
  browserWindow.dispatchEvent(new browserWindow.CustomEvent("sidebarbrowserchanged"));
}

function choose(url) {
  if (provider() === url) show(url);
  else Services.prefs.setStringPref(PROVIDER_PREF, url);
  chosen.resolve();
}

function showTabs() {
  byId("services").replaceChildren(...KuytuAI.services.map(([url, { name, iconUrl }]) => {
    const selected = url === current;
    const tab = element("button", { title: name, tabIndex: selected ? 0 : -1 }, element("img", { src: iconUrl, alt: "" }));
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-label", name);
    tab.setAttribute("aria-selected", selected);
    tab.addEventListener("click", () => choose(url));
    return tab;
  }));
  const tabs = byId("services");
  if (!tabs.querySelector("[tabindex='0']")) tabs.firstElementChild.tabIndex = 0;
}

byId("services").addEventListener("keydown", event => {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
  if (!step) return;
  const tabs = [...byId("services").children];
  tabs.at((tabs.indexOf(event.target) + step) % tabs.length).focus();
});

function showList() {
  byId("local-address").value = KuytuAI.address;
  byId("service-list").replaceChildren(...KuytuAI.services.map(([url, { name, iconUrl, own }]) => {
    const open = element("button", {}, element("img", { src: iconUrl, alt: "" }), name);
    open.addEventListener("click", () => choose(url));
    const row = element("li", {}, open);
    if (own) {
      const label = text(`${name} kaldır`, `Remove ${name}`);
      const remove = element("button", { className: "icon", title: label }, element("img", { src: "chrome://global/skin/icons/close.svg", alt: "" }));
      remove.setAttribute("aria-label", label);
      remove.addEventListener("click", () => {
        KuytuAI.remove(url);
        browsers.get(url)?.remove();
        browsers.delete(url);
        if (provider() === url) Services.prefs.clearUserPref(PROVIDER_PREF);
        show("");
      });
      row.append(remove);
    }
    return row;
  }));
}

byId("add").addEventListener("submit", event => {
  event.preventDefault();
  byId("start-status").textContent = "";
  try {
    const url = KuytuAI.add(byId("add-address").value);
    byId("add-address").value = "";
    choose(url);
  } catch {
    byId("start-status").textContent = text("Bu bir web adresi değil. Örnek: chat.deepseek.com", "This is not a web address. Example: chat.deepseek.com");
  }
});

byId("local-address-form").addEventListener("submit", event => {
  event.preventDefault();
  byId("start-status").textContent = "";
  try {
    KuytuAI.address = byId("local-address").value;
    models = [];
    choose(KuytuAI.LOCAL);
  } catch {
    byId("start-status").textContent = text("Bu adres geçerli değil. Örnek: 127.0.0.1:11434", "This address is not valid. Example: 127.0.0.1:11434");
  }
});

byId("manage").addEventListener("click", () => show(current ? "" : provider()));
byId("reload").addEventListener("click", () => {
  if (current === KuytuAI.LOCAL) {
    models = [];
    openLocal();
  } else {
    load(browsers.get(current), current);
  }
});
byId("close").addEventListener("click", () => browserWindow.SidebarController.hide());

// ---- The model on this computer --------------------------------------------------------

const conversation = isPrivate ? [] : KuytuAI.conversation;
let models = [];
let running = null;

/** Build the parts of one line: `code`, **bold** and web links. */
function inline(line) {
  return line.split(/(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/).filter(Boolean).map(part => {
    if (part.length > 2 && part.startsWith("`") && part.endsWith("`")) return element("code", { textContent: part.slice(1, -1) });
    if (part.length > 4 && part.startsWith("**") && part.endsWith("**")) return element("strong", {}, ...inline(part.slice(2, -2)));
    const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
    if (!link) return part;
    const node = element("a", { textContent: link[1], href: link[2], title: link[2] });
    node.addEventListener("click", event => {
      event.preventDefault();
      browserWindow.openLinkIn(link[2], "tabshifted", { triggeringPrincipal: nullPrincipal() });
    });
    return node;
  });
}

/** Show the simple Markdown of an answer. It is text of a model, so it never becomes HTML. */
function renderAnswer(answer) {
  const blocks = [];
  let list = null, code = null;
  for (const line of answer.replace(/^\s*<think>[\s\S]*?(?:<\/think>|$)/, "").trim().split("\n")) {
    if (/^\s*```/.test(line)) {
      if (code) code = null;
      else blocks.push(element("pre", {}, code = element("code")));
      list = null;
      continue;
    }
    if (code) {
      code.append(`${line}\n`);
      continue;
    }
    const item = line.match(/^\s*(?:[-*]|(\d+)[.)])\s+(.*)/);
    if (item) {
      const kind = item[1] ? "ol" : "ul";
      if (list?.localName !== kind) {
        list = element(kind);
        if (item[1]) list.start = Number(item[1]);
        blocks.push(list);
      }
      list.append(element("li", {}, ...inline(item[2])));
      continue;
    }
    list = null;
    const heading = line.match(/^#{1,6}\s+(.*)/);
    const quote = line.match(/^\s*>\s?(.*)/);
    if (heading) blocks.push(element("h3", {}, ...inline(heading[1])));
    else if (quote) blocks.push(element("blockquote", {}, ...inline(quote[1])));
    else if (line.trim()) blocks.push(element("p", {}, ...inline(line)));
  }
  return blocks;
}

function questionNode({ shown, page }) {
  const node = element("div", { className: "question" }, shown);
  if (page) node.prepend(element("small", { textContent: text(`Sayfa: ${page}`, `Page: ${page}`) }));
  return node;
}

function showConversation() {
  const log = byId("log");
  if (conversation.length) {
    log.replaceChildren(...conversation.map(message => (message.role === "user"
      ? questionNode(message)
      : element("div", { className: "answer" }, ...renderAnswer(message.content)))));
    log.scrollTop = log.scrollHeight;
    return;
  }
  const note = element("div", { className: "empty" }, models.length
    ? text("Sohbet bu bilgisayarda kalır; internete gitmez.", "The conversation stays on this computer and never goes online.")
    : text("Yerel model bulunamadı. Ollama, LM Studio veya llama.cpp açık olmalı ve en az bir model kurulu olmalı.",
      "No local model was found. Ollama, LM Studio or llama.cpp must be open and have at least one model."));
  if (!models.length) {
    const again = element("button", { textContent: text("Yeniden ara", "Search again") });
    again.addEventListener("click", openLocal);
    note.append(element("br"), again);
  }
  log.replaceChildren(note);
}

/** Find the models, then show the conversation. */
async function openLocal() {
  if (!models.length) models = await KuytuAI.findModels();
  const select = byId("model");
  const programs = Map.groupBy(models, ({ program }) => program);
  select.replaceChildren(...[...programs].map(([label, list]) => element("optgroup", { label }, ...list.map(({ id, name }) =>
    element("option", { value: id, title: name, textContent: name.replace(/^.*\//, "").replace(/(:latest|\.gguf)$/, ""), selected: id === KuytuAI.model })))));
  select.disabled = byId("send").disabled = !models.length;
  if (!running) showConversation();
}

byId("model").addEventListener("change", event => { KuytuAI.model = event.target.value; });

/** `getPage` returns the { title, text } that the question is about, or null when it has no text.
 *  `shown` stands in the chat instead of the question. */
async function ask(question, getPage = () => undefined, shown = question) {
  if (running) return;
  if (!models.length) await openLocal();
  if (!models.length) return;
  const { address, name } = models.find(({ id }) => id === byId("model").value);
  const stop = running = new AbortController();
  byId("send").hidden = true;
  byId("stop").hidden = false;
  const finish = () => {
    running = null;
    byId("send").hidden = false;
    byId("stop").hidden = true;
  };
  const fail = reason => element("div", { className: "answer failed", textContent: reason });
  const page = await getPage();
  if (page === null) {
    finish();
    byId("log").append(fail(text("Bu sayfada okunacak metin yok.", "This page has no text to read.")));
    return;
  }
  const message = { role: "user", shown, page: page?.title, content: page ? `${question}\n\n${asData(page)}` : question };
  if (!conversation.length) byId("log").replaceChildren();
  conversation.push(message);
  const node = element("div", { className: "answer waiting", textContent: text("Model hazırlanıyor…", "The model is getting ready…") });
  const log = byId("log");
  const asked = questionNode(message);
  log.append(asked, node);
  log.scrollTop = log.scrollHeight;
  let answer = "";
  try {
    const parts = KuytuAI.chat({
      address, model: name, signal: stop.signal,
      messages: conversation.map(({ role, content }) => ({ role, content })),
    });
    let drawn = 0;
    for await (const part of parts) {
      if (part.thinking) node.textContent = text("Düşünüyor…", "Thinking…");
      if (!part.text) continue;
      answer += part.text;
      // Drawing every word of a long answer again would keep the processor busy.
      if (Date.now() - drawn < 60) continue;
      drawn = Date.now();
      const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
      const blocks = renderAnswer(answer);
      if (blocks.length) {
        node.className = "answer";
        node.replaceChildren(...blocks);
      }
      if (atEnd) log.scrollTop = log.scrollHeight;
    }
    if (!answer) throw new Error(text("Model boş yanıt verdi.", "The model gave an empty answer."));
  } catch (error) {
    if (!stop.signal.aborted) {
      models = [];
      node.after(fail(text(`Yanıt alınamadı: ${error.message}`, `No answer: ${error.message}`)));
    }
  } finally {
    finish();
  }
  if (answer) {
    conversation.push({ role: "assistant", content: answer });
    node.className = "answer";
    node.replaceChildren(...renderAnswer(answer));
  } else {
    // Without an answer the question does not count, and the user can send it again.
    conversation.pop();
    asked.remove();
    node.remove();
    if (shown === question && !byId("question").value) byId("question").value = question;
  }
}

const readOpenPage = () => KuytuAI.readPage(browserWindow.gBrowser.selectedBrowser);
byId("ask").addEventListener("submit", event => {
  event.preventDefault();
  const question = byId("question").value.trim();
  if (!question || running || !models.length) return;
  byId("question").value = "";
  ask(question, byId("with-page").checked ? readOpenPage : undefined);
});
byId("question").addEventListener("keydown", event => {
  if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
  event.preventDefault();
  byId("ask").requestSubmit();
});
byId("stop").addEventListener("click", () => running?.abort());
byId("new-chat").addEventListener("click", () => {
  running?.abort();
  conversation.length = 0;
  showConversation();
  byId("question").focus();
});

// ---- What the engine expects -----------------------------------------------------------

/** Take a prompt of the menus for the local model; see guardPrompts() in KuytuAI.sys.mjs. */
window.askLocal = async ({ label, value }, { contentType, selection, tabTitle }, browser) => {
  await loaded;
  if (current !== KuytuAI.LOCAL) show(KuytuAI.LOCAL);
  if (contentType === "page") {
    // The engine names a page only by its address, which a local model cannot open.
    await ask(text("Bu sayfayı özetle.", "Summarize this page."), () => KuytuAI.readPage(browser));
    return;
  }
  // shortcut: a model on this computer reads about this much; let the user choose when it can read more.
  const part = selection.length > 9000 ? `${selection.slice(0, 9000)}…` : selection;
  const quote = selection.length > 200 ? `${selection.slice(0, 200)}…` : selection;
  await ask(value || label, () => ({ title: tabTitle, text: part }), `${label}\n“${quote}”`);
};

/** The engine waits for this when the user picks a prompt before a service. */
let chosen = Promise.withResolvers();
Object.defineProperties(window, {
  onboardingPromise: { get: () => (chosen = Promise.withResolvers()).promise },
  browserPromise: {
    get: () => loaded.then(() => {
      if (current !== provider()) show(provider());
      return browsers.get(current);
    }),
  },
});

const canSummarize = () => { byId("give-page").disabled = byId("summarize").disabled = !GenAI.getPageUrl(browserWindow.gBrowser.selectedBrowser); };
const pageListener = { onLocationChange: progress => { if (progress.isTopLevel) canSummarize(); } };
byId("give-page").addEventListener("click", async () => {
  const chat = browsers.get(current);
  const status = byId("give-status");
  status.textContent = "";
  byId("give-page").disabled = true;
  const result = await KuytuAI.givePage(browserWindow, browserWindow.gBrowser.selectedBrowser, chat, current).catch(error => {
    console.error("Kuytu: the page did not reach the chat.", error);
    return "no-field";
  });
  canSummarize();
  if (result === "done") chat.focus();
  status.textContent = {
    empty: text("Bu sayfada okunacak metin yok.", "This page has no text to read."),
    "no-field": text("Mesaj alanı bulunamadı. Önce oturum aç ya da bir sohbet aç.", "No message field found. Sign in or open a chat first."),
  }[result] ?? "";
});
byId("summarize").addEventListener("click", () => GenAI.summarizeCurrentPage(browserWindow, "footer"));

// A <browser> takes no address before the panel itself has loaded.
const loaded = new Promise(resolve => window.addEventListener("load", resolve, { once: true }));
const followPref = () => show(provider());
Services.prefs.addObserver(PROVIDER_PREF, followPref);
browserWindow.gBrowser.addProgressListener(pageListener);
window.addEventListener("SidebarFocused", () => {
  if (current === KuytuAI.LOCAL) byId("question").focus();
  else browsers.get(current)?.focus();
});
window.addEventListener("unload", () => {
  rememberPages();
  running?.abort();
  Services.prefs.removeObserver(PROVIDER_PREF, followPref);
  browserWindow.gBrowser.removeProgressListener(pageListener);
});
canSummarize();
loaded.then(followPref);
