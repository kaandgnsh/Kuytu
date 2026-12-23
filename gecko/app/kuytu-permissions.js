/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

const { SitePermissions } = ChromeUtils.importESModule(
  "resource:///modules/SitePermissions.sys.mjs"
);
const { ContextualIdentityService } = ChromeUtils.importESModule(
  "resource://gre/modules/ContextualIdentityService.sys.mjs"
);

const { PASTE_GUARD_PERMISSION } = ChromeUtils.importESModule(
  "chrome://browser/content/kuytu-paste-guard.sys.mjs"
);

const turkish = Services.locale.appLocaleAsBCP47.startsWith("tr");
const text = (tr, en) => (turkish ? tr : en);

const STATES = [
  [Ci.nsIPermissionManager.ALLOW_ACTION, text("İzin ver", "Allow")],
  [Ci.nsIPermissionManager.DENY_ACTION, text("Engelle", "Block")],
  [Ci.nsIPermissionManager.PROMPT_ACTION, text("Her seferinde sor", "Always ask")],
];

// Types look like "camera", or "open-protocol-handler^mailto" with a detail part.
const baseType = type => type.split("^")[0];

function userPermissions() {
  // "install" holds only the built-in entries for the add-on site, which cannot be changed.
  const known = new Set(SitePermissions.listPermissions().filter(id => id !== "install"));
  known.add(PASTE_GUARD_PERMISSION);
  return Services.perms.all
    .filter(({ principal, type }) =>
      known.has(baseType(type)) && ["http", "https"].some(scheme => principal.schemeIs(scheme)))
    .sort((a, b) => a.principal.host.localeCompare(b.principal.host) || a.type.localeCompare(b.type));
}

function siteName({ principal }) {
  const { userContextId } = principal;
  const container = userContextId ? ContextualIdentityService.getUserContextLabel(userContextId) : "";
  return principal.siteOriginNoSuffix.replace(/^https:\/\//, "") + (container ? ` (${container})` : "");
}

function row(permission) {
  const { principal, type, capability, expireType, expireTime } = permission;
  const line = document.createElement("tr");
  const cell = content => line.appendChild(document.createElement("td")).append(content);
  const label = type === PASTE_GUARD_PERMISSION
    ? text("Komut kopyalama", "Copying commands")
    : SitePermissions.getPermissionLabel(type) || type;
  cell(siteName(permission));
  cell(label);

  const select = document.createElement("select");
  select.setAttribute("aria-label", `${label}: ${siteName(permission)}`);
  // Keep a state this list does not know, such as "cookies for this session".
  const states = STATES.some(([value]) => value === capability) ? STATES : [...STATES, [capability, text("Özel", "Custom")]];
  select.append(...states.map(([value, name]) => new Option(name, value, false, value === capability)));
  select.addEventListener("change", () => {
    Services.perms.addFromPrincipal(principal, type, Number(select.value), expireType, expireTime);
  });
  cell(select);
  cell({
    [Ci.nsIPermissionManager.EXPIRE_SESSION]: text("Kuytu kapanana dek", "Until Kuytu closes"),
    [Ci.nsIPermissionManager.EXPIRE_TIME]: new Date(expireTime).toLocaleString(),
  }[expireType] || text("Kalıcı", "Permanent"));

  const remove = document.createElement("button");
  remove.textContent = text("Kaldır", "Remove");
  remove.addEventListener("click", () => Services.perms.removePermission(permission));
  cell(remove);
  return line;
}

function render() {
  const query = document.getElementById("filter").value.trim().toLowerCase();
  const all = userPermissions();
  document.getElementById("rows").replaceChildren(
    ...all.filter(item => siteName(item).toLowerCase().includes(query)).map(row)
  );
  document.getElementById("table").hidden = !all.length;
  document.getElementById("empty").hidden = !!all.length;
}

window.addEventListener("load", () => {
  if (!turkish) {
    document.documentElement.lang = "en";
    document.title = "Site permissions";
    document.querySelectorAll("[data-en]").forEach(node => { node.textContent = node.dataset.en; });
    document.getElementById("filter").placeholder = "Search sites";
    document.getElementById("filter").setAttribute("aria-label", "Search sites");
  }
  document.getElementById("filter").addEventListener("input", render);
  Services.obs.addObserver(render, "perm-changed");
  window.addEventListener("unload", () => Services.obs.removeObserver(render, "perm-changed"), { once: true });
  render();
}, { once: true });
