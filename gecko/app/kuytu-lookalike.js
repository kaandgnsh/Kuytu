/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* about:kuytu-lookalike, shown by KuytuLookalike.sys.mjs instead of a page. */

const { KuytuLookalike } = ChromeUtils.importESModule("chrome://browser/content/kuytu-lookalike.sys.mjs");

const turkish = Services.locale.appLocaleAsBCP47.startsWith("tr");
const text = (tr, en) => (turkish ? tr : en);
const byId = id => document.getElementById(id);

if (!turkish) {
  document.documentElement.lang = "en";
  document.title = "Look-alike site";
  document.querySelectorAll("[data-en]").forEach(node => { node.textContent = node.dataset.en; });
}

const query = new URLSearchParams(document.documentURI.split("?")[1]);
const url = query.get("url");
const like = query.get("like");
const { site, label } = KuytuLookalike.siteOf(Services.io.newURI(url).asciiHost);
const shown = label + site.slice(site.indexOf("."));

if (!like) byId("reason").textContent = text("Sitenin adında iki farklı alfabenin birbirine benzeyen harfleri karışık kullanılmış.", "The name of the site mixes look-alike letters of two alphabets.");
else if (site !== shown) byId("reason").textContent = text(`Bu adreste ${like} adındaki harflere benzeyen başka harfler var. İkisi aynı site değil.`, `This address uses other letters that look like those of ${like}. They are not the same site.`);
else byId("reason").textContent = text(`${shown} adı ${like} adına çok benziyor, ama bu ikisi aynı site değil.`, `The name ${shown} looks very much like ${like}, but they are not the same site.`);

// The letters that a reader would not notice stand out.
byId("site").append(...[...shown].map(char => {
  if (char.charCodeAt(0) < 128) return char;
  const mark = document.createElement("mark");
  mark.textContent = char;
  return mark;
}));
byId("like").textContent = like;
byId("like-row").hidden = !like;
byId("ascii").textContent = site;
byId("ascii-row").hidden = site === shown;

const browser = window.browsingContext.embedderElement;
byId("go-back").addEventListener("click", () => KuytuLookalike.goBack(browser));
byId("go-on").addEventListener("click", () => KuytuLookalike.accept(browser, url));
byId("go-back").focus();
