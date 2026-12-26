/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* The section of about:kuytu that lists the installed sites. `text` and `byId` come from kuytu-settings.js. */

const { KuytuApps } = ChromeUtils.importESModule("chrome://browser/content/kuytu-apps.sys.mjs");

const OBSTACLES = {
  temporary: text("Bu pencere kapanınca silinecek geçici bir profil kullanıyor. Siteler yalnızca kalıcı profilde uygulama olarak kurulur.",
    "This window uses a temporary profile that is deleted when it closes. Sites are installed as apps only in a lasting profile."),
  flatpak: text("Flatpak sürümü uygulama menüsüne giriş ekleyemiyor. Siteleri uygulama olarak kurmak için Kuytu’nun Arch, deb veya AppImage paketini kullan.",
    "The Flatpak cannot add entries to the application menu. Use the Arch, deb or AppImage package of Kuytu to install sites as apps."),
  launcher: text("Kuytu kendi komutuyla başlatılmadı. Siteleri uygulama olarak kurmak için Kuytu’yu uygulama menüsünden aç.",
    "Kuytu was not started with its own command. Open Kuytu from the application menu to install sites as apps."),
  windows: text("Siteleri uygulama olarak kurma özelliği şu anda yalnızca Linux'ta destekleniyor.",
    "Installing sites as apps is currently supported only on Linux."),
};

// The rules of this page allow images from the browser only, and the icon is a file of the profile.
async function drawIcon(canvas, path) {
  const image = await createImageBitmap(new Blob([await IOUtils.read(path)]));
  canvas.width = canvas.height = 64;
  canvas.getContext("2d").drawImage(image, 0, 0, 64, 64);
}

function appRow({ id, name, startUrl, container, icon }) {
  const line = document.createElement("li");
  line.className = "row";
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  drawIcon(canvas, icon).catch(console.error);

  const label = document.createElement("div");
  const title = document.createElement("b");
  title.textContent = name;
  const detail = document.createElement("small");
  detail.textContent = new URL(startUrl).host + (container ? ` (${container})` : "");
  label.append(title, detail);

  const button = (caption, action) => {
    const node = document.createElement("button");
    node.textContent = caption;
    node.setAttribute("aria-label", `${caption}: ${name}`);
    node.addEventListener("click", async () => {
      byId("apps-status").textContent = "";
      try {
        await action();
      } catch (error) {
        console.error(error);
        byId("apps-status").textContent = text("Bu işlem yapılamadı: ", "This did not work: ") + error.message;
      }
      await renderApps();
    });
    return node;
  };
  line.append(canvas, label,
    button(text("Aç", "Open"), () => KuytuApps.open(id)),
    button(text("Yeniden adlandır", "Rename"), async () => {
      const answer = await Services.prompt.asyncPrompt(window.browsingContext, Services.prompt.MODAL_TYPE_CONTENT,
        text("Uygulamayı yeniden adlandır", "Rename the app"), text("Yeni ad:", "New name:"), name, null, false);
      if (answer.get("ok")) await KuytuApps.rename(id, answer.get("value"));
    }),
    button(text("Kaldır", "Remove"), () => KuytuApps.remove(id)));
  return line;
}

async function renderApps() {
  const apps = KuytuApps.obstacle ? [] : await KuytuApps.list();
  byId("app-list").replaceChildren(...apps.map(appRow));
  byId("apps-empty").hidden = !!apps.length;
  if (KuytuApps.obstacle) byId("apps-empty").textContent = OBSTACLES[KuytuApps.obstacle];
}

window.addEventListener("load", () => {
  renderApps().catch(console.error);
  // An app can be installed in another tab meanwhile.
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) renderApps().catch(console.error);
  });
}, { once: true });
