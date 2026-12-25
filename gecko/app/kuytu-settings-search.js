/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* The search box of about:kuytu. It runs before kuytu-settings.js, which replaces the Turkish
 * texts in an English browser, so both languages can be found. */
{
  // "gorunum", "Görünüm" and "GÖRÜNÜM" are the same search.
  const fold = value => value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("ı", "i");
  const words = (...nodes) => fold(nodes.flatMap(node => [node, ...node.querySelectorAll("*")])
    .flatMap(node => [node.dataset.en ?? "", node.dataset.words ?? "", ...[...node.childNodes].filter(child => child.nodeType === 3).map(child => child.data)])
    .join(" "));

  /** The heading of a group and the text between the two. */
  const headOf = group => {
    const nodes = [];
    for (let node = group.previousElementSibling; node && !node.matches(".group, h2"); node = node.previousElementSibling) {
      nodes.push(node);
      if (node.matches("h3")) return nodes;
    }
    return [];
  };

  // A group without rows is one thing, such as the list of site permissions.
  const unitsIn = root => [...root.querySelectorAll(".row, .group:not(:has(.row))")].map(node => {
    const section = node.closest("section");
    const heading = headOf(node.closest(".group")).at(-1);
    return { node, section, words: words(section.querySelector("h2"), node, ...(heading ? [heading] : [])) };
  });
  const units = [...document.querySelectorAll("section")].flatMap(unitsIn);
  /** Also search rows that another script made. Their data-words has both languages. */
  window.addToSearch = root => units.push(...unitsIn(root));

  const box = document.getElementById("search");
  const status = document.getElementById("search-status");
  const engine = document.getElementById("all-settings").closest(".group");
  const hide = (node, hidden) => node.toggleAttribute("data-filtered", hidden);
  // Some rows belong to one mode only and are hidden by other scripts.
  const isShown = ({ node }) => !node.hidden && !node.hasAttribute("data-filtered");

  const search = () => {
    const query = fold(box.value).split(/\s+/).filter(Boolean);
    for (const unit of units) {
      // Other scripts also write into the rows, for example the state of a setting.
      const now = `${unit.words} ${fold(unit.node.textContent)}`;
      hide(unit.node, !query.every(word => now.includes(word)));
    }
    const found = units.filter(isShown);
    for (const section of document.querySelectorAll("section")) {
      const hidden = !found.some(unit => unit.section === section);
      hide(section, hidden);
      hide(document.querySelector(`nav a[href="#${section.id}"]`), hidden);
      for (const group of section.querySelectorAll(".group")) {
        const empty = !found.some(unit => group.contains(unit.node));
        for (const node of [group, ...headOf(group)]) hide(node, empty);
      }
    }
    // Without a result, the settings of the engine are the next place to look.
    hide(engine, query.length > 0 && found.length > 0);
    status.textContent = !query.length ? "" : found.length
      ? text(`${found.length} ayar bulundu.`, found.length === 1 ? "1 setting found." : `${found.length} settings found.`)
      : text(`“${box.value.trim()}” için sonuç yok. Tüm tarayıcı ayarlarına da bakabilirsin.`,
        `No result for “${box.value.trim()}”. You can also look in all browser settings.`);
    markSection();
  };
  const clear = () => {
    box.value = "";
    search();
  };

  box.addEventListener("input", search);
  box.addEventListener("keydown", event => {
    if (event.key === "Escape" && box.value) {
      event.preventDefault();
      clear();
    } else if (box.value && (event.key === "Enter" || event.key === "ArrowDown")) {
      event.preventDefault();
      const CONTROL = ":is(input, select, button, [tabindex]):not(:disabled, [hidden])";
      const first = units.filter(isShown).map(({ node }) => node.querySelector(CONTROL)).find(Boolean);
      (first ?? engine.querySelector(CONTROL)).focus();
    }
  });
  document.addEventListener("keydown", event => {
    if (event.key.toLowerCase() !== "f" || !event.ctrlKey || event.altKey || event.shiftKey || event.metaKey) return;
    event.preventDefault();
    box.focus();
    box.select();
  });
  // A menu of the browser opens a section by its name.
  window.addEventListener("hashchange", () => {
    if (!box.value) return;
    clear();
    document.querySelector("section:target")?.scrollIntoView();
  });
  if (!location.hash) box.focus();
}
