/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Finds the part of a page that the user watches, and reads its text. */

import { ContentDOMReference } from "resource://gre/modules/ContentDOMReference.sys.mjs";

const MAX_TEXT = 5000;

export const cleanText = text => text.replace(/\s+/g, " ").trim().slice(0, MAX_TEXT);

/** Describe a place in a document so that it is found again after the page was loaded anew. */
export function selectorOf(element) {
  const { ownerDocument: document } = element;
  const parts = [];
  for (let node = element; node && node !== document.documentElement; node = node.parentElement) {
    // Names with numbers are often made anew with each load.
    if (node.id && !/\d{3}/.test(node.id) && document.querySelectorAll(`#${CSS.escape(node.id)}`).length === 1) {
      parts.unshift(`#${CSS.escape(node.id)}`);
      break;
    }
    const same = [...node.parentElement.children].filter(({ localName }) => localName === node.localName);
    parts.unshift(CSS.escape(node.localName) + (same.length > 1 ? `:nth-of-type(${same.indexOf(node) + 1})` : ""));
  }
  return parts.join(" > ") || ":root";
}

export class KuytuWatchChild extends JSWindowActorChild {
  receiveMessage({ name, data }) {
    const { document } = this;
    if (name === "Read") {
      const element = document.querySelector(data);
      return element && document.readyState !== "loading" ? cleanText(element.innerText ?? element.textContent) : null;
    }
    if (name === "Pick") return this.#describe(ContentDOMReference.resolve(data));
    if (name === "Wider") return this.#describe(document.querySelector(data)?.parentElement);
    return null;
  }

  #describe(element) {
    if (!element || element.ownerDocument !== this.document || element.getRootNode() !== this.document) return null;
    // A click between two words of a table can hit something without text.
    while (element.parentElement && !cleanText(element.innerText ?? "")) element = element.parentElement;
    const text = cleanText(element.innerText ?? "");
    if (!text) return null;
    element.animate([{ outline: "3px solid Highlight", outlineOffset: "2px" }, { outline: "3px solid transparent", outlineOffset: "2px" }], { duration: 2500, easing: "ease-in" });
    return { selector: selectorOf(element), text, isWhole: !element.parentElement || element === this.document.body };
  }
}
