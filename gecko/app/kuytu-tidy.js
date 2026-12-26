/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* about:kuytu-topla: shows the suggested groups; the user changes them and applies them. */

const { bySite, KuytuTidy } = ChromeUtils.importESModule("chrome://browser/content/kuytu-tidy.sys.mjs");

const make = (type, properties = {}, ...children) => {
  const node = Object.assign(document.createElement(type), properties);
  node.append(...children);
  return node;
};
const PROBLEMS = {
  battery: text("Pil kipi açık, model yüklenmedi.", "The battery mode is on, so no model was loaded."),
  game: text("Oyun açık, model yüklenmedi.", "A game is running, so no model was loaded."),
  card: text("Model ekran kartına tamamen sığmadı, bu yüzden kullanılmadı.", "The model did not fit completely on the graphics card, so it was not used."),
  "no-model": text("Ollama'da model bulunamadı. Siteye göre toplayabilirsin.", "No model was found in Ollama. You can sort by site."),
};
let rows = [];

/** The tabs that can go into a group, without the ones that have one. */
function readTabs() {
  const { gBrowser, KuytuTabPicker } = browserWindow();
  const own = gBrowser.getTabForBrowser(window.browsingContext.embedderElement);
  return KuytuTabPicker.choices().filter(tab => tab !== own && !tab.group && !tab.pinned && !tab.splitview).slice(0, KuytuTidy.MAX_TABS).map(tab => {
    const uri = tab.linkedBrowser.currentURI;
    const isWeb = uri.schemeIs("https") || uri.schemeIs("http");
    let site = isWeb ? uri.host : "";
    try {
      site &&= Services.eTLD.getBaseDomainFromHost(site);
    } catch {
      // A number or a name of the home network stays as it is.
    }
    return { tab, title: tab.label, site };
  });
}

function show(tabs, groups) {
  rows = groups.map(({ name, tabs: members }) => ({
    name: make("input", { type: "text", value: name, ariaLabel: text("Grubun adı", "Name of the group") }),
    boxes: members.map(index => ({ tab: tabs[index].tab, box: make("input", { type: "checkbox", checked: true }), index })),
  }));
  byId("groups").replaceChildren(...rows.map(({ name, boxes }) => make("section", { className: "group" },
    make("div", { className: "row" }, name),
    ...boxes.map(({ box, index }) => make("label", { className: "row" },
      make("span", {}, make("b", { textContent: tabs[index].title }), make("small", { textContent: tabs[index].site })), box)))));
  byId("apply").hidden = !rows.length;
  byId("result").textContent = rows.length ? "" : text("Bir araya gelecek sekme bulunamadı.", "No tabs belong together.");
}

async function suggest(find) {
  const buttons = [byId("by-site"), byId("by-topic")];
  buttons.forEach(button => { button.disabled = true; });
  byId("result").classList.remove("bad");
  try {
    const tabs = readTabs();
    show(tabs, tabs.length > 1 ? await find(tabs) : []);
  } catch (error) {
    console.error(error);
    byId("result").classList.add("bad");
    byId("result").textContent = PROBLEMS[error.code] ?? text("Ollama yanıt vermedi ya da model yüklenmedi.", "Ollama did not answer or the model did not load.");
  } finally {
    buttons.forEach(button => { button.disabled = false; });
  }
}

const stop = new AbortController();
window.addEventListener("unload", () => stop.abort(), { once: true });
byId("by-site").addEventListener("click", () => suggest(async tabs => bySite(tabs)));
byId("by-topic").addEventListener("click", () => suggest(async tabs => {
  byId("result").textContent = text("Model sekmelere bakıyor…", "The model looks at the tabs…");
  return (await KuytuTidy.suggest(tabs, turkish, stop.signal)).groups;
}));
byId("apply").addEventListener("click", () => {
  let made = 0;
  for (const { name, boxes } of rows) {
    const tabs = boxes.filter(({ tab, box }) => box.checked && tab.isConnected && !tab.closing && !tab.group).map(({ tab }) => tab);
    if (tabs.length < 2) continue;
    browserWindow().KuytuTabPicker.group(tabs, { label: name.value.trim() });
    made++;
  }
  show([], []);
  byId("result").textContent = text(`${made} grup kuruldu.`, `${made} groups were made.`);
});
