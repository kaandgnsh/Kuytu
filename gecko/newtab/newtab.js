const DEFAULT_SHORTCUTS = [
  { name: "GitHub", url: "https://github.com/", mark: "GH" },
  { name: "YouTube", url: "https://www.youtube.com/", mark: "YT" },
  { name: "ChatGPT", url: "https://chatgpt.com/", mark: "AI" },
  { name: "MDN", url: "https://developer.mozilla.org/", mark: "M" },
  { name: "Wikipedia", url: "https://www.wikipedia.org/", mark: "W" },
  { name: "Reddit", url: "https://www.reddit.com/", mark: "r" }
];
const $ = (id) => document.getElementById(id);
let shortcuts = [];

function safeUrl(value) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function renderShortcuts() {
  const root = $("shortcuts");
  root.replaceChildren();
  $("shortcut-count").textContent = shortcuts.length ? String(shortcuts.length) : "";
  $("empty").hidden = shortcuts.length !== 0;
  for (const item of shortcuts) {
    const url = safeUrl(item.url);
    if (!url) continue;
    const link = document.createElement("a");
    link.className = "shortcut";
    link.href = url;
    const icon = document.createElement("span");
    icon.className = "shortcut-icon";
    icon.textContent = (item.mark || item.name.slice(0, 2)).slice(0, 2).toUpperCase();
    const label = document.createElement("span");
    label.className = "shortcut-label";
    label.textContent = item.name;
    link.append(icon, label);
    root.append(link);
  }
  renderManageList();
}

function renderManageList() {
  const list = $("manage-list");
  list.replaceChildren();
  shortcuts.forEach((item, index) => {
    const row = document.createElement("li");
    const label = document.createElement("span");
    label.textContent = item.name + " · " + item.url;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Kaldır";
    remove.setAttribute("aria-label", item.name + " kısayolunu kaldır");
    remove.addEventListener("click", async () => {
      shortcuts.splice(index, 1);
      await browser.storage.local.set({ shortcuts });
      renderShortcuts();
    });
    row.append(label, remove);
    list.append(row);
  });
}

async function init() {
  const stored = await browser.storage.local.get("shortcuts");
  shortcuts = Array.isArray(stored.shortcuts) ? stored.shortcuts : DEFAULT_SHORTCUTS;
  shortcuts = shortcuts.filter(item => item && typeof item.name === "string" && safeUrl(item.url)).slice(0, 12);
  if (!Array.isArray(stored.shortcuts)) await browser.storage.local.set({ shortcuts });
  renderShortcuts();

  const now = new Date();
  $("date").textContent = new Intl.DateTimeFormat("tr-TR", { weekday: "long", day: "numeric", month: "long" }).format(now);
  const hour = now.getHours();
  $("greeting").textContent = hour < 6 ? "Geceye sakin bir başlangıç." : hour < 12 ? "Güne sakin bir başlangıç." : hour < 18 ? "İyi çalışmalar." : "Günün temposunu geride bırak.";

  $("search").addEventListener("submit", event => {
    event.preventDefault();
    const query = $("query").value.trim();
    if (query) location.href = "https://www.google.com/search?q=" + encodeURIComponent(query);
  });
  $("manage").addEventListener("click", () => {
    const open = $("editor").hidden;
    $("editor").hidden = !open;
    $("manage").setAttribute("aria-expanded", String(open));
    if (open) $("shortcut-name").focus();
  });
  $("close-editor").addEventListener("click", () => {
    $("editor").hidden = true;
    $("manage").setAttribute("aria-expanded", "false");
    $("manage").focus();
  });
  $("shortcut-form").addEventListener("submit", async event => {
    event.preventDefault();
    const name = $("shortcut-name").value.trim();
    const url = safeUrl($("shortcut-url").value.trim());
    if (!name || !url || shortcuts.length >= 12) return;
    shortcuts.push({ name, url, mark: name.slice(0, 2) });
    await browser.storage.local.set({ shortcuts });
    $("shortcut-form").reset();
    renderShortcuts();
    $("shortcut-name").focus();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
      event.preventDefault();
      $("query").focus();
    }
  });
  $("query").focus({ preventScroll: true });
}

init().catch(error => {
  console.error("Kuytu new tab initialization failed", error);
  $("greeting").textContent = "Yeni sekme hazır değil.";
});
