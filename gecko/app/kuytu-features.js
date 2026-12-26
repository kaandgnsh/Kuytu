/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* The section "Özellikler" of about:kuytu: the modes as presets for this profile or as a window of
 * their own, and below them every feature of KuytuFeatures.sys.mjs. `text`, `byId`, `turkish` and
 * `browserWindow` come from kuytu-settings.js. */

const { FEATURES, GROUPS, KuytuFeatures, MODES, SECURITY_INSTALLED } = ChromeUtils.importESModule(
  "chrome://browser/content/kuytu-features.sys.mjs"
);
const { cleanSites } = ChromeUtils.importESModule("chrome://browser/content/kuytu-cookie-cleaner.sys.mjs");
const { cleanHosts } = ChromeUtils.importESModule("chrome://browser/content/kuytu-file-cleaner.sys.mjs");

const words = entry => (turkish ? entry.tr : entry.en);
const make = (name, content = "", properties = {}) => Object.assign(document.createElement(name), { textContent: content, ...properties });
const modeName = mode => byId("modes").querySelector(`[data-mode="${mode}"] b`).textContent;

function stateName(feature, state) {
  if (!state) return text("Elle ayarlı", "Set by hand");
  const own = feature.names?.[state];
  if (own) return own[turkish ? 0 : 1];
  return state === "on" ? text("Açık", "On") : text("Kapalı", "Off");
}

const controls = new Map();
const featureOf = id => FEATURES.find(feature => feature.id === id);
/** The first switch that must be on before this one does something, or undefined. */
const missing = ({ needs }) => needs && (states[needs] === "on" ? missing(featureOf(needs)) : featureOf(needs));
let states = {};
let needsRestart = false;

async function change(choice) {
  if (Object.keys(choice).some(id => featureOf(id).restart)) needsRestart = true;
  byId("features-status").textContent = byId("features-done").textContent = "";
  try {
    await KuytuFeatures.set(choice);
  } catch (error) {
    console.error(error);
    byId("features-status").textContent = error.code === "no-keyring"
      ? text("Hafıza kapalı kaldı: Sistemin anahtarlığı (KWallet ya da GNOME Anahtarlık) açılamadı.", "The memory stays off: the keyring of the system (KWallet or GNOME Keyring) did not open.")
      : error.code ? text("Bu özellik açılamadı.", "This feature did not turn on.")
      : text("uBlock Origin listeleri değiştiremedi. Kuytu bir sonraki açılışta yeniden dener.", "uBlock Origin could not change the lists. Kuytu tries again at the next start.");
  }
  await showFeatures();
}

function featureRow(feature) {
  const [name, description] = words(feature);
  const row = make("label", "", { className: "row" });
  row.dataset.words = [...feature.tr, ...feature.en].join(" ");
  const about = make("span");
  const note = make("small", "", { className: "note" });
  about.append(make("b", name), make("small", description), note);
  let control;
  if (feature.names) {
    control = make("select");
    // For a value from elsewhere that is none of the choices.
    control.append(...Object.keys(feature.names).map(state => new Option(stateName(feature, state), state)), new Option(stateName(feature, null), ""));
    control.lastChild.hidden = true;
    control.addEventListener("change", () => change({ [feature.id]: control.value }));
  } else {
    control = make("input", "", { type: "checkbox" });
    control.setAttribute("role", "switch");
    control.addEventListener("change", () => change({ [feature.id]: control.checked ? "on" : "off" }));
  }
  control.id = `feature-${feature.id}`;
  row.append(about, control);
  const rows = [row];
  if (feature.sites) rows.push(sitesRow(feature.sites));
  controls.set(feature.id, { control, note, sites: rows[1] });
  return rows;
}

function sitesRow({ pref, subdomains, ...entry }) {
  const [name, description] = words(entry);
  const row = make("label", "", { className: "row sites" });
  row.dataset.words = [...entry.tr, ...entry.en].join(" ");
  const about = make("span");
  about.append(make("b", name), make("small", description));
  const field = make("input", "", { type: "text", spellcheck: false, autocomplete: "off", placeholder: "example.com" });
  field.value = Services.prefs.getStringPref(pref, "");
  field.addEventListener("change", () => {
    field.value = (subdomains ? cleanHosts : cleanSites)(field.value).join(", ");
    Services.prefs.setStringPref(pref, field.value);
  });
  row.append(about, field);
  return row;
}

let round = 0;
async function showFeatures() {
  const own = ++round;
  const now = await KuytuFeatures.states();
  if (own !== round) return;
  states = now;
  for (const feature of FEATURES) {
    if (!controls.has(feature.id)) continue;
    const { control, note, sites } = controls.get(feature.id);
    const state = states[feature.id];
    const obstacle = KuytuFeatures.obstacle(feature);
    const base = missing(feature);
    control.disabled = Boolean(obstacle || base);
    if (feature.names) control.value = state ?? "";
    else control.checked = state === "on" && !base;
    note.textContent = obstacle ? text(...obstacle)
      : base ? text(`Önce “${words(base)[0]}” açılmalı.`, `Needs “${words(base)[0]}”.`)
      : state === null ? text("Elle ayarlı: parçalarının yalnızca bir kısmı açık.", "Set by hand: only some of its parts are on.") : "";
    if (sites) sites.hidden = state !== "on";
  }
  const mode = KuytuFeatures.current(states);
  byId("preset-now").textContent = mode ? modeName(mode) : text("Özel", "Custom");
  byId("preset-about").textContent = mode ? text("Bu pencerenin anahtarları bu kipin hazır ayarında.", "The switches of this window are the preset of this mode.") : customText();
  for (const row of byId("modes").querySelectorAll("[data-mode]")) {
    const button = row.querySelector(".use");
    if (!button) continue;
    button.hidden = row.dataset.mode === mode;
    row.querySelector(".fits").hidden = row.dataset.mode !== mode;
  }
  byId("restart-row").hidden = !needsRestart;
}

/** Name what differs from the mode that is closest. */
function customText() {
  const [mode, changes] = MODES.map(mode => [mode, KuytuFeatures.changes(states, mode)])
    .reduce((best, next) => (next[1].length < best[1].length ? next : best));
  const names = changes.slice(0, 3).map(({ feature }) => words(feature)[0]).join(", ");
  const more = changes.length > 3 ? text(` ve ${changes.length - 3} anahtar daha`, ` and ${changes.length - 3} more`) : "";
  return text(`${modeName(mode)} kipinden farkı: ${names}${more}.`, `Different from ${modeName(mode)}: ${names}${more}.`);
}

function closePreview() {
  const preview = byId("mode-preview");
  if (preview.hidden) return;
  preview.hidden = true;
  byId("modes").querySelector(`[data-mode="${preview.dataset.for}"] .use`).setAttribute("aria-expanded", "false");
}

function showPreview(row, button) {
  const { mode } = row.dataset;
  const preview = byId("mode-preview");
  const again = !preview.hidden && preview.dataset.for === mode;
  closePreview();
  if (again) return;
  preview.dataset.for = mode;
  byId("preview-title").textContent = text(`${modeName(mode)} şunları değiştirir`, `${modeName(mode)} changes this`);
  byId("preview-list").replaceChildren(...KuytuFeatures.changes(states, mode).map(({ feature, from, to }) => {
    const line = make("li");
    line.append(make("span", words(feature)[0]), make("span", `${stateName(feature, from)} → ${stateName(feature, to)}`));
    return line;
  }));
  button.setAttribute("aria-expanded", "true");
  row.after(preview);
  preview.hidden = false;
  byId("preview-apply").focus();
}

async function applyPreset() {
  const { for: mode } = byId("mode-preview").dataset;
  const choice = Object.fromEntries(KuytuFeatures.changes(states, mode).map(({ feature, to }) => [feature.id, to]));
  closePreview();
  await change(choice);
  if (byId("features-status").textContent) return;
  byId("features-done").textContent = text(`${modeName(mode)} ayarı uygulandı. Açık sayfaları yenileyince onlarda da geçerli olur.`,
    `The preset ${modeName(mode)} is set. Open pages follow when you reload them.`);
  byId("preset-now").closest(".row").focus();
}

function openWindow(mode) {
  const failed = () => {
    byId("features-status").textContent = text("Bu kip açılamadı. Uygulama menüsünden Kuytu'yu başlatıp yeniden dene.",
      "This mode did not open. Start Kuytu from the application menu and try again.");
  };
  byId("features-status").textContent = "";
  // Windows starts the script with Python.
  const script = Services.env.get("KUYTU_LAUNCHER_SCRIPT");
  const args = [...(script ? [script, "run"] : []), ...(mode === "private" ? ["--private"] : ["--mode", mode])];
  try {
    const program = Cc["@mozilla.org/file/local;1"].createInstance(Ci.nsIFile);
    program.initWithPath(Services.env.get("KUYTU_LAUNCHER"));
    const process = Cc["@mozilla.org/process/util;1"].createInstance(Ci.nsIProcess);
    process.init(program);
    const start = Date.now();
    // The program runs until the browser of that mode closes, so only an early end is a failure.
    process.runwAsync(args, args.length, (_subject, topic) => {
      if (topic === "process-failed" || (process.exitValue && Date.now() - start < 10000)) failed();
    });
  } catch (error) {
    console.error(error);
    failed();
  }
}

function bindModes() {
  if (!SECURITY_INSTALLED) byId("modes").querySelector('[data-mode="pentest"]').remove();
  const temporary = /[/\\]kuytu-private\.[^/\\]+$/.test(Services.env.get("KUYTU_PROFILE"));
  const current = temporary ? "private" : Services.env.get("KUYTU_MODE");
  for (const row of byId("modes").querySelectorAll("[data-mode]")) {
    const { mode } = row.dataset;
    const [use, open] = [row.querySelector(".use"), row.querySelector(".open")];
    for (const button of row.querySelectorAll("button")) button.setAttribute("aria-label", `${button.textContent}: ${modeName(mode)}`);
    open.hidden = !Services.env.get("KUYTU_LAUNCHER") || (mode === current && mode !== "private");
    open.addEventListener("click", () => openWindow(mode));
    use?.addEventListener("click", () => showPreview(row, use));
  }
  byId("preview-apply").addEventListener("click", applyPreset);
  byId("preview-cancel").addEventListener("click", () => {
    const { for: mode } = byId("mode-preview").dataset;
    closePreview();
    byId("modes").querySelector(`[data-mode="${mode}"] .use`).focus();
  });
  byId("restart").addEventListener("click", () => Services.startup.quit(Ci.nsIAppStartup.eAttemptQuit | Ci.nsIAppStartup.eRestart));
}

function buildFeatures() {
  byId("feature-groups").append(...GROUPS.filter(([group]) => group !== "tools" || SECURITY_INSTALLED).flatMap(([group, ...title]) => {
    const heading = make("h3", title[turkish ? 0 : 1], { id: `group-${group}` });
    const box = make("div", "", { className: "group", role: "group" });
    box.setAttribute("aria-labelledby", heading.id);
    box.append(...FEATURES.filter(feature => feature.group === group).flatMap(featureRow));
    return [heading, box];
  }));
}

buildFeatures();
addToSearch(byId("feature-groups"));
bindModes();
showFeatures().catch(console.error);
window.addEventListener("unload", KuytuFeatures.watch(() => showFeatures().catch(console.error)), { once: true });
