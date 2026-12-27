/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* The panel that lists the open tabs, to make a group or a split view of them. */
{
  const SEARCH_FROM = 8;
  const { nameOf } = ChromeUtils.importESModule("chrome://browser/content/kuytu-quiet.sys.mjs");
  const { canChoose, toggle } = ChromeUtils.importESModule("chrome://browser/content/kuytu-menu-layout.sys.mjs");
  const turkish = Services.locale.appLocaleAsBCP47.startsWith("tr");
  const text = (tr, en) => (turkish ? tr : en);
  const lower = value => value.toLocaleLowerCase(turkish ? "tr" : "en");
  const { KuytuSplitView } = window;

  const KINDS = {
    group: {
      title: text("Sekmelerden grup oluştur", "Group open tabs"),
      hint: text("En az iki sekme seç.", "Choose two tabs or more."),
      action: text("Grup oluştur", "Create group"),
      together: true,
    },
    split: {
      title: text("Sekmeleri yan yana aç", "Open tabs side by side"),
      hint: text("İki, üç ya da dört sekme seç. Sıra, seçme sırasıdır.", "Choose two, three or four tabs. The order is the order of your clicks."),
      action: text("Yan yana aç", "Open side by side"),
      max: KuytuSplitView.MAX_PANES,
    },
  };

  const make = (type, properties = {}, ...children) => {
    const node = Object.assign(document.createElement(type), properties);
    node.append(...children);
    return node;
  };

  const choices = () => gBrowser.tabs.filter(canChoose);

  /** Makes a group. `ask` opens the small window of Firefox for the name and the color. */
  const group = (tabs, { ask = false, label = "", color = null } = {}) => {
    const members = [...new Set(tabs.toSorted((a, b) => a._tPos - b._tPos).map(tab => tab.splitview ?? tab))];
    let place = members[0];
    if (place.pinned) {
      const next = gBrowser.tabs[gBrowser.pinnedTabCount];
      place = next?.splitview ?? next ?? null;
    }
    const made = gBrowser.addTabGroup(members, { insertBefore: place, label, color, isUserTriggered: ask, telemetryUserCreateSource: "tab_menu" });
    // Otherwise the window for the name could belong to a tab that is out of sight.
    if (ask && !tabs.includes(gBrowser.selectedTab) && tabs.length > 1) gBrowser.selectedTab = tabs[0];
    return made;
  };

  const panel = document.createXULElement("panel");
  panel.id = "kuytu-tab-picker";
  // The class of the group editor brings its field for the name and its colors.
  panel.className = "panel-no-padding tab-group-editor-panel tab-group-editor-mode-create";
  for (const [name, value] of Object.entries({
    type: "arrow", orient: "vertical", role: "dialog", ignorekeys: "true", "aria-labelledby": "kuytu-picker-title", "aria-describedby": "kuytu-picker-hint",
  })) panel.setAttribute(name, value);

  let current = null;

  const rowOf = tab => {
    const box = make("input", { type: "checkbox" });
    const details = [
      tab.pinned && text("Sabit", "Pinned"),
      tab.group && (tab.group.label.replace("\u200b", "") || text("Adsız grup", "Unnamed group")),
      nameOf(tab),
      tab.hasAttribute("pending") && text("Uykuda", "Asleep"),
    ].filter(Boolean).join(" · ");
    const icon = make("img", { src: tab.getAttribute("image") || "chrome://global/skin/icons/defaultFavicon.svg", alt: "" });
    icon.addEventListener("error", () => { icon.src = "chrome://global/skin/icons/defaultFavicon.svg"; }, { once: true });
    const place = make("span", { className: "place" });
    place.setAttribute("aria-hidden", "true");
    const row = make("label", { className: "row", title: tab.label }, box, icon, make("span", { className: "name", textContent: tab.label }),
      make("small", { textContent: details }), place);
    box.addEventListener("change", () => {
      current.chosen = toggle(current.chosen, tab, current.kind);
      show();
    });
    return { tab, row, box, place, words: lower(`${tab.label} ${tab.linkedBrowser.currentURI.spec}`) };
  };

  /** Brings the panel in line with the choice. */
  const show = () => {
    const { rows, chosen, kind, submit, count, note } = current;
    for (const { tab, row, box, place } of rows) {
      const at = chosen.indexOf(tab);
      box.checked = at >= 0;
      box.disabled = at < 0 && chosen.length >= (kind.max ?? Infinity);
      row.classList.toggle("off", box.disabled);
      place.textContent = kind.max && at >= 0 ? at + 1 : "";
      if (kind.max && at >= 0) box.setAttribute("aria-description", text(`${at + 1}. sırada`, `Place ${at + 1}`));
      else box.removeAttribute("aria-description");
    }
    submit.disabled = chosen.length < 2;
    count.textContent = chosen.length ? text(`${chosen.length} seçili`, `${chosen.length} selected`) : "";
    note.textContent = chosen.some(tab => tab.pinned) ? text("Sabit sekmelerin sabitlemesi kalkar.", "Pinned tabs lose their pin.") : "";
  };

  const finish = () => {
    if (current.submit.disabled) return;
    const { chosen, name, kindName, form } = current;
    const color = form.elements["tab-group-color"]?.value;
    panel.hidePopup();
    if (kindName === "group") group(chosen, { label: name.value.trim(), color });
    else KuytuSplitView.open(chosen);
  };

  const colorField = () => {
    const { COLORS, MESSAGE_IDS } = gBrowser.tabGroupMenu.constructor;
    const next = gBrowser.tabGroupMenu.nextUnusedColor;
    const field = make("div", { className: "tab-group-editor-swatches" });
    field.setAttribute("role", "radiogroup");
    field.setAttribute("aria-label", text("Renk", "Color"));
    for (const color of COLORS) {
      const id = `kuytu-picker-color-${color}`;
      const label = make("label", { className: "tab-group-editor-swatch", htmlFor: id });
      document.l10n.setAttributes(label, MESSAGE_IDS[color]);
      label.style.setProperty("--tabgroup-swatch-color", `var(--tab-group-color-${color})`);
      label.style.setProperty("--tabgroup-swatch-color-invert", `var(--tab-group-color-${color}-invert)`);
      field.append(make("input", { type: "radio", name: "tab-group-color", id, value: color, checked: color === next }), label);
    }
    return field;
  };

  const open = (kindName, { chosen = [], anchor }) => {
    const kind = KINDS[kindName];
    const tabs = choices();
    const start = chosen.filter(tab => tabs.includes(tab)).slice(0, kind.max ?? Infinity);
    const rows = tabs.map(rowOf);
    const search = make("input", { type: "search", placeholder: text("Sekmelerde ara", "Search the tabs"), hidden: tabs.length < SEARCH_FROM });
    search.setAttribute("aria-label", search.placeholder);
    const list = make("div", { className: "list" }, ...rows.map(({ row }) => row));
    list.setAttribute("role", "group");
    list.setAttribute("aria-labelledby", "kuytu-picker-title");
    const empty = make("p", { className: "empty", textContent: text("Eşleşen sekme yok.", "No tab matches."), hidden: true });
    search.addEventListener("input", () => {
      const wanted = lower(search.value.trim());
      for (const { row, words } of rows) row.hidden = !words.includes(wanted);
      empty.hidden = rows.some(({ row }) => !row.hidden);
    });
    const name = make("input", { type: "text", placeholder: text("Grubun adı (istersen)", "Name of the group (optional)") });
    name.setAttribute("aria-label", text("Grubun adı", "Name of the group"));
    const note = make("p", { className: "note" });
    note.setAttribute("role", "status");
    const count = make("span", { className: "count" });
    count.setAttribute("role", "status");
    const cancel = make("button", { type: "button", textContent: text("Vazgeç", "Cancel") });
    cancel.addEventListener("click", () => panel.hidePopup());
    const submit = make("button", { type: "submit", className: "primary", textContent: kind.action });
    const form = make("form", {}, make("h1", { id: "kuytu-picker-title", textContent: kind.title }), make("p", { id: "kuytu-picker-hint", textContent: kind.hint }),
      search, list, empty, note, ...(kindName === "group" ? [make("div", { className: "tab-group-editor-name" }, name), colorField()] : []),
      make("footer", {}, count, cancel, submit));
    form.addEventListener("submit", event => {
      event.preventDefault();
      finish();
    });
    current = { kindName, kind, form, rows, name, count, note, submit, chosen: [] };
    // Through `toggle`, so that the partners of a split view come along.
    for (const tab of start) if (!current.chosen.includes(tab)) current.chosen = toggle(current.chosen, tab, kind);
    show();
    panel.replaceChildren(form);
    if (!panel.isConnected) document.getElementById("mainPopupSet").append(panel);
    panel.addEventListener("popupshown", () => {
      (search.hidden ? rows[0]?.box : search)?.focus();
      rows.find(({ box }) => box.checked)?.row.scrollIntoView({ block: "nearest" });
    }, { once: true });
    const { width } = anchor.getBoundingClientRect();
    const side = gBrowser.tabContainer.verticalMode && anchor.id !== "alltabs-button";
    panel.openPopup(width ? anchor : gBrowser.tabContainer, { position: side ? "topleft topright" : "bottomleft topleft" });
  };

  panel.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      panel.hidePopup();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const boxes = current.rows.filter(({ row, box }) => !row.hidden && !box.disabled).map(({ box }) => box);
      const at = boxes.indexOf(event.target);
      if (at < 0 && event.target.type !== "search") return;
      boxes[at + (event.key === "ArrowDown" ? 1 : -1)]?.focus();
    } else if (event.key === "Enter" && event.target.type === "checkbox") {
      finish();
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  });
  panel.addEventListener("popuphidden", event => {
    if (event.target === panel) panel.replaceChildren();
  });

  // A workspace can lock itself while the panel is open.
  const drop = ({ target: tab }) => {
    if (panel.state === "closed" || !current) return;
    current.rows = current.rows.filter(entry => {
      if (entry.tab === tab) entry.row.remove();
      return entry.tab !== tab;
    });
    current.chosen = current.chosen.filter(other => other !== tab);
    show();
  };

  window.addEventListener("load", () => {
    for (const type of ["TabHide", "TabClose"]) gBrowser.tabContainer.addEventListener(type, drop);
  }, { once: true });

  window.KuytuTabPicker = { choices, group, open };
}
