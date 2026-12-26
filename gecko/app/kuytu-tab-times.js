/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* about:kuytu-sekmeler: the records of the open tabs, newest first. */

const { KuytuTabTimes } = ChromeUtils.importESModule("chrome://browser/content/kuytu-tab-times.sys.mjs");
const language = turkish ? "tr" : "en";

const make = (type, properties = {}, ...children) => {
  const node = Object.assign(document.createElement(type), properties);
  node.append(...children);
  return node;
};
const clock = time => new Date(time).toLocaleTimeString(language, { hour: "2-digit", minute: "2-digit" });
const dayName = time => {
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(time).setHours(0, 0, 0, 0)) / 86400000);
  if (days === 0) return text("Bugün", "Today");
  if (days === 1) return text("Dün", "Yesterday");
  return new Date(time).toLocaleDateString(language, { weekday: "long", day: "numeric", month: "long" });
};

async function open(record) {
  const count = await KuytuTabTimes.reopen(record);
  const missing = record.tabs.length - count;
  byId("result").textContent = missing
    ? text(`${missing} sekme açılmadı: konteyneri artık yok.`, `${missing} tabs were not opened: their container is gone.`) : "";
}

function describe(record) {
  const { start, time, tabs } = record;
  const sites = [...new Set(tabs.map(({ url }) => new URL(url).hostname.replace(/^www\./, "")))];
  const details = make("details", {}, make("summary", { textContent: text(`${tabs.length} sekme`, `${tabs.length} tabs`) }));
  // Many records with many tabs: make a list only when somebody looks at it.
  details.addEventListener("toggle", () => {
    if (details.children.length > 1) return;
    details.append(make("ul", {}, ...tabs.map(tab => {
      const link = make("a", { href: tab.url, textContent: tab.title || tab.url, title: tab.url });
      link.addEventListener("click", event => {
        event.preventDefault();
        open({ tabs: [tab], groups: {} }).catch(console.error);
      });
      return make("li", {}, link);
    })));
  });
  const row = make("li", { className: "row" },
    make("div", {}, make("b", { textContent: clock(time) }), make("small", { textContent: sites.slice(0, 6).join(", ") + (sites.length > 6 ? "…" : "") }), details),
    make("div", { className: "actions" },
      make("button", { textContent: text("Hepsini aç", "Open all"), onclick: () => open(record).catch(console.error) }),
      make("button", { textContent: text("Sil", "Delete"), onclick: () => KuytuTabTimes.remove(start).then(show) })));
  row.dataset.time = time;
  return row;
}

function show() {
  const { records } = KuytuTabTimes;
  const days = Map.groupBy(records.toReversed(), ({ time }) => dayName(time));
  byId("days").replaceChildren(...[...days].map(([day, list]) =>
    make("section", {}, make("h2", { textContent: day }), make("ul", { className: "group" }, ...list.map(describe)))));
  byId("off").hidden = KuytuTabTimes.enabled;
  byId("empty").hidden = !KuytuTabTimes.enabled || records.length > 0;
  byId("remove-all").disabled = byId("moment").disabled = !records.length;
}

/** The record that shows what was open at a moment: the last one before it, else the first one. */
byId("moment").addEventListener("change", ({ target }) => {
  const wanted = new Date(target.value).getTime();
  const rows = [...document.querySelectorAll("#days .row")];
  // The field knows no seconds.
  const row = rows.find(({ dataset }) => Number(dataset.time) < wanted + 60000) ?? rows.at(-1);
  if (!row || !wanted) return;
  row.scrollIntoView({ block: "center" });
  row.querySelector("button").focus();
});
byId("open-settings").addEventListener("click", () => openPage("about:kuytu#features"));
byId("remove-all").addEventListener("click", () => {
  const { prompt } = Services;
  if (prompt.confirmBC(window.browsingContext, prompt.MODAL_TYPE_TAB, document.title, text("Bütün kayıtlar silinsin mi? Geri alınamaz.", "Delete all records? This cannot be undone."))) KuytuTabTimes.removeAll().then(show);
});
show();
