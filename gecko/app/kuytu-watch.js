/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* about:kuytu-izlenen: the watched parts, the ones with news first. */

const { CHANGED, changedPart, EVERY, KuytuWatch } = ChromeUtils.importESModule("chrome://browser/content/kuytu-watch.sys.mjs");

const make = (type, properties = {}, ...children) => {
  const node = Object.assign(document.createElement(type), properties);
  node.append(...children);
  return node;
};
const NAMES = { 15: text("15 dakikada bir", "Every 15 minutes"), 60: text("Saatte bir", "Every hour"), 360: text("6 saatte bir", "Every 6 hours"), 1440: text("Günde bir", "Once a day") };

function stateOf({ misses, changed, checked }) {
  if (misses) return text(`Son ${misses} bakışta bulunamadı · ${formatDate(checked)}`, `Not found in the last ${misses} looks · ${formatDate(checked)}`);
  const looked = text(`Son bakış ${formatDate(checked)}`, `Last look ${formatDate(checked)}`);
  return changed ? text(`Son değişiklik ${formatDate(changed)} · ${looked}`, `Last change ${formatDate(changed)} · ${looked}`) : looked;
}

function describe(watch) {
  const { id, url, title, previous, every, unseen } = watch;
  const link = make("a", { href: url, textContent: title, title: url });
  link.addEventListener("click", event => {
    event.preventDefault();
    KuytuWatch.open(id).catch(console.error);
  });
  const choice = make("select", { onchange: ({ target }) => KuytuWatch.setEvery(id, Number(target.value)) },
    ...EVERY.map(minutes => make("option", { value: minutes, textContent: NAMES[minutes], selected: minutes === every })));
  choice.setAttribute("aria-label", text("Ne sıklıkta", "How often"));
  return make("li", { className: "row" },
    make("div", {},
      make("b", {}, link, unseen ? text(" · yeni", " · new") : ""),
      previous === undefined ? "" : make("small", { textContent: `${text("Önce:", "Before:")} ${changedPart(watch.text, previous)}` }),
      make("small", { textContent: `${text("Şimdi:", "Now:")} ${changedPart(previous ?? "", watch.text)}` }),
      make("small", { textContent: stateOf(watch) })),
    make("div", { className: "actions" }, choice,
      make("button", { textContent: text("Şimdi bak", "Look now"), disabled: KuytuWatch.running, onclick: () => KuytuWatch.checkAll([watch]).catch(console.error) }),
      make("button", { textContent: text("Sil", "Delete"), onclick: () => KuytuWatch.remove(id) })));
}

function show() {
  const watches = KuytuWatch.watches.toSorted((a, b) => !!b.unseen - !!a.unseen || (b.changed ?? 0) - (a.changed ?? 0));
  byId("watches").replaceChildren(...watches.map(describe));
  byId("watches").hidden = !watches.length;
  byId("empty").hidden = watches.length > 0;
  byId("off").hidden = KuytuWatch.enabled;
  byId("check-all").disabled = !watches.length || KuytuWatch.running;
  byId("check-all").textContent = KuytuWatch.running ? text("Bakılıyor…", "Looking…") : text("Hepsine şimdi bak", "Look at all now");
}

byId("open-settings").addEventListener("click", () => openPage("about:kuytu#features"));
byId("check-all").addEventListener("click", () => KuytuWatch.checkAll(KuytuWatch.watches).catch(console.error));
Services.obs.addObserver(show, CHANGED);
window.addEventListener("unload", () => Services.obs.removeObserver(show, CHANGED), { once: true });
show();
