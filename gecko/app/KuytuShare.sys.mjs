/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Shares a link as a QR code, with the full link to copy directly below it.
 * The engine builds the QR code locally in a worker (browser/components/qrcode).
 * gecko-prepare-migration.py registers initWindow on browser-window-delayed-startup. */

export const ENABLED_PREF = "kuytu.share.enabled";
const STYLES = "chrome://browser/content/kuytu-share.css";
const COPY_FEEDBACK_MS = 2000;

const lazy = {};
// Node reads this file for the tests.
if (globalThis.ChromeUtils) {
  ChromeUtils.defineESModuleGetters(lazy, {
    BrowserUtils: "resource://gre/modules/BrowserUtils.sys.mjs",
    PrivateBrowsingUtils: "resource://gre/modules/PrivateBrowsingUtils.sys.mjs",
    QRCodeGenerator: "moz-src:///browser/components/qrcode/QRCodeGenerator.sys.mjs",
  });
  ChromeUtils.defineLazyGetter(lazy, "ClipboardHelper", () =>
    Cc["@mozilla.org/widget/clipboardhelper;1"].getService(Ci.nsIClipboardHelper)
  );
  ChromeUtils.defineLazyGetter(lazy, "IDNService", () =>
    Cc["@mozilla.org/network/idn-service;1"].getService(Ci.nsIIDNService)
  );
}

const text = (tr, en) => (Services.locale.appLocaleAsBCP47.startsWith("tr") ? tr : en);
const isEnabled = () => Services.prefs.getBoolPref(ENABLED_PREF, true);

/** Return a shareable, credential-free URL string, or null when it cannot be shared. */
export function shareableURL(
  uri,
  { httpOnly = false, browserUtils = lazy.BrowserUtils, io = Services.io } = {}
) {
  if (!uri) return null;
  let parsed = uri;
  if (typeof parsed === "string") {
    try {
      parsed = io.newURI(parsed);
    } catch {
      return null;
    }
  }
  let shareable;
  try {
    shareable = browserUtils.getShareableURL(parsed);
  } catch {
    return null;
  }
  if (!shareable) return null;
  if (httpOnly && shareable.scheme !== "http" && shareable.scheme !== "https") return null;
  try {
    return io.createExposableURI(shareable).spec;
  } catch {
    return null;
  }
}

/** Generate a PNG data URI for `url`, or flag when the link does not fit a QR code. */
export async function buildQRCode(url, generator = lazy.QRCodeGenerator) {
  try {
    const dataURI = await generator.generateQRCode(url);
    return { dataURI, tooLong: false };
  } catch (error) {
    const tooLong = /too large|too long|overflow|length/i.test(error?.message ?? "") || url.length > 2000;
    if (!tooLong) console.error("Kuytu: QR code generation failed.", error);
    return { dataURI: null, tooLong };
  }
}

/** Copy `url` via the engine clipboard helper, marking private windows as sensitive. */
export function copyLinkText(
  url,
  window,
  {
    clipboard = lazy.ClipboardHelper,
    privateBrowsing = lazy.PrivateBrowsingUtils,
    sensitive = globalThis.Ci?.nsIClipboardHelper?.Sensitive ?? 1,
    notSensitive = globalThis.Ci?.nsIClipboardHelper?.NotSensitive ?? 0,
  } = {}
) {
  const isPrivate = !!privateBrowsing?.isWindowPrivate(window);
  clipboard.copyString(url, null, isPrivate ? sensitive : notSensitive);
}

/** Decode a base64 PNG data URI into raw bytes. */
export function decodeDataURI(dataURI) {
  const prefix = "data:image/png;base64,";
  if (typeof dataURI !== "string" || !dataURI.startsWith(prefix)) {
    throw new Error("Invalid QR code image data");
  }
  const encoded = dataURI.slice(prefix.length);
  return typeof Uint8Array.fromBase64 === "function"
    ? Uint8Array.fromBase64(encoded)
    : Uint8Array.from(Buffer.from(encoded, "base64"));
}

/** Suggest a safe PNG filename for the QR image of `url`. */
export function qrFilename(url, { idn = lazy.IDNService, eTLD = Services.eTLD, io = Services.io } = {}) {
  let domain = "";
  let uri;
  try {
    uri = io.newURI(url);
    domain = idn.domainToDisplay(eTLD.getSchemelessSite(uri));
  } catch {
    if (uri) {
      try {
        domain = uri.host;
      } catch {
        domain = "";
      }
    }
  }
  const safe = String(domain ?? "").replace(/[^A-Za-z0-9._-]/g, "");
  return safe ? `qrcode-${safe}.png` : "qrcode.png";
}

function defaultAnchor(window) {
  const { document } = window;
  const button = document.getElementById("kuytu-share-button");
  return button?.checkVisibility() ? button : document.getElementById("PanelUI-menu-button");
}

export const KuytuShare = {
  _seq: 0,

  /** Open the share panel for `url` anchored near `anchor`. */
  async open(window, url, anchor = null) {
    if (!url || !isEnabled() || window.closed) return;
    const seq = ++this._seq;
    const { dataURI, tooLong } = await buildQRCode(url);
    if (seq !== this._seq || window.closed || !isEnabled()) return;

    const { document } = window;
    document.getElementById("kuytu-share-panel")?.remove();
    const panel = window.MozXULElement.parseXULToFragment(`
      <panel id="kuytu-share-panel" type="arrow" orient="vertical" role="dialog" aria-labelledby="kuytu-share-title">
        <html:div class="kuytu-share-body">
          <html:h2 id="kuytu-share-title"/>
          <html:div id="kuytu-share-stage">
            <html:img id="kuytu-share-qr" width="220" height="220"/>
            <html:p id="kuytu-share-error" role="alert"/>
          </html:div>
          <html:div id="kuytu-share-link-row">
            <html:input id="kuytu-share-url" type="text" readonly="readonly"/>
            <html:button id="kuytu-share-copy" type="button" class="primary"/>
          </html:div>
          <html:div id="kuytu-share-actions">
            <html:button id="kuytu-share-copy-image" type="button"/>
            <html:button id="kuytu-share-save-image" type="button"/>
          </html:div>
          <html:p id="kuytu-share-feedback" role="alert"/>
          <html:span id="kuytu-share-live" role="status" aria-live="polite"/>
        </html:div>
      </panel>`).firstElementChild;

    const part = selector => panel.querySelector(selector);
    const qrImage = part("#kuytu-share-qr");
    const errorNote = part("#kuytu-share-error");
    const urlInput = part("#kuytu-share-url");
    const copyButton = part("#kuytu-share-copy");
    const actions = part("#kuytu-share-actions");
    const copyImageButton = part("#kuytu-share-copy-image");
    const saveImageButton = part("#kuytu-share-save-image");
    const feedback = part("#kuytu-share-feedback");
    const live = part("#kuytu-share-live");

    const copyLabel = text("Kopyala", "Copy");
    const copiedLabel = text("Kopyalandı", "Copied");
    const copyImageLabel = text("Resmi kopyala", "Copy image");

    part("#kuytu-share-title").textContent = text("Bağlantıyı paylaş", "Share this link");
    qrImage.alt = text("Bu bağlantının QR kodu", "QR code for this link");
    urlInput.value = url;
    urlInput.setAttribute("aria-label", text("Paylaşılacak bağlantı", "Link to share"));
    copyButton.textContent = copyLabel;
    copyImageButton.textContent = copyImageLabel;
    saveImageButton.textContent = text("Resmi kaydet", "Save image");

    if (dataURI) {
      qrImage.src = dataURI;
      errorNote.hidden = true;
    } else {
      qrImage.hidden = true;
      actions.hidden = true;
      errorNote.hidden = false;
      errorNote.textContent = tooLong
        ? text(
            "Bu bağlantı QR kodu için çok uzun; aşağıdan kopyalayabilirsin.",
            "This link is too long for a QR code; you can copy it below."
          )
        : text(
            "Bu bağlantı için QR kodu oluşturulamadı; aşağıdan kopyalayabilirsin.",
            "A QR code could not be made for this link; you can copy it below."
          );
    }

    const timers = new Map();
    const flashButton = (button, original, announcement) => {
      if (timers.has(button)) window.clearTimeout(timers.get(button));
      button.textContent = copiedLabel;
      live.textContent = "";
      window.requestAnimationFrame(() => { live.textContent = announcement; });
      timers.set(button, window.setTimeout(() => {
        button.textContent = original;
        timers.delete(button);
      }, COPY_FEEDBACK_MS));
    };

    const selectLink = () => {
      urlInput.setSelectionRange(0, urlInput.value.length, "backward");
      urlInput.scrollLeft = 0;
    };
    let selectOnMouseUp = false;
    urlInput.addEventListener("focus", () => {
      selectLink();
      selectOnMouseUp = true;
    });
    urlInput.addEventListener("mouseup", event => {
      if (!selectOnMouseUp) return;
      selectOnMouseUp = false;
      event.preventDefault();
    });

    copyButton.addEventListener("click", () => {
      feedback.textContent = "";
      copyLinkText(url, window);
      flashButton(copyButton, copyLabel, text("Bağlantı kopyalandı.", "Link copied."));
    });

    copyImageButton.addEventListener("click", async () => {
      feedback.textContent = "";
      try {
        const bytes = decodeDataURI(dataURI);
        const item = new window.ClipboardItem({
          "image/png": new window.Blob([bytes], { type: "image/png" }),
        });
        await window.navigator.clipboard.write([item]);
        flashButton(copyImageButton, copyImageLabel, text("QR kodu resmi kopyalandı.", "QR code image copied."));
      } catch (error) {
        console.error("Kuytu: failed to copy QR code image.", error);
        feedback.textContent = text("Resim kopyalanamadı.", "The image could not be copied.");
      }
    });

    saveImageButton.addEventListener("click", () => {
      feedback.textContent = "";
      panel.hidePopup();
      window.internalSave(
        dataURI,
        null,
        null,
        qrFilename(url),
        null,
        "image/png",
        true,
        "SaveImageTitle",
        null,
        null,
        null,
        null,
        false,
        null,
        lazy.PrivateBrowsingUtils.isWindowPrivate(window),
        Services.scriptSecurityManager.getSystemPrincipal()
      );
    });

    panel.addEventListener("keydown", event => {
      if (event.key === "Escape") {
        event.preventDefault();
        panel.hidePopup();
      }
    });

    const target = anchor?.checkVisibility() ? anchor : defaultAnchor(window);
    const barButton = document.getElementById("kuytu-share-button");
    const position = target?.classList?.contains("tabbrowser-tab")
      ? "bottomleft topleft"
      : "bottomright topright";

    panel.addEventListener("popupshown", event => {
      if (event.target !== panel) return;
      if (target === barButton) barButton?.toggleAttribute("open", true);
      urlInput.focus();
      selectLink();
    });
    panel.addEventListener("popuphidden", event => {
      if (event.target !== panel) return;
      for (const id of timers.values()) window.clearTimeout(id);
      timers.clear();
      barButton?.removeAttribute("open");
      panel.remove();
    });

    document.getElementById("mainPopupSet").append(panel);
    panel.openPopup(target, position);
  },

  /** Attach the address bar button and menu entries to a browser window. */
  initWindow(window) {
    if (!window.toolbar.visible) return;
    const { document, gBrowser } = window;
    if (document.getElementById("kuytu-share-button")) return;

    window.windowUtils.loadSheetUsingURIString(STYLES, window.windowUtils.AUTHOR_SHEET);

    const barLabel = text("QR ile paylaş", "Share as QR code");
    const button = document.createXULElement("hbox");
    button.id = "kuytu-share-button";
    button.className = "urlbar-page-action";
    button.setAttribute("role", "button");
    button.setAttribute("hidden", "true");
    button.setAttribute("tooltiptext", barLabel);
    button.setAttribute("aria-label", barLabel);
    const icon = document.createXULElement("image");
    icon.className = "urlbar-icon";
    button.append(icon);

    const starBox = document.getElementById("star-button-box");
    const pageActions = document.getElementById("page-action-buttons");
    if (starBox) starBox.before(button);
    else pageActions?.append(button);

    const openCurrent = anchor => {
      const url = shareableURL(gBrowser.selectedBrowser?.currentURI);
      if (url) this.open(window, url, anchor).catch(console.error);
    };
    button.addEventListener("click", event => {
      if (event.button === 0) openCurrent(button);
    });
    button.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openCurrent(button);
      }
    });

    const makeItem = (tag, id, label, className, command) => {
      const item = document.createXULElement(tag);
      item.id = id;
      if (className) item.className = className;
      item.setAttribute("label", label);
      item.addEventListener("command", command);
      return item;
    };

    const savePage = document.getElementById("context-savepage");
    const inPage = makeItem(
      "menuitem",
      "kuytu-context-share",
      text("Bu sayfayı QR ile paylaş", "Share this page as QR code"),
      "",
      () => openCurrent(null)
    );
    savePage?.after(inPage);

    let contextLinkUrl = null;
    const copyLink = document.getElementById("context-copylink");
    const inLink = makeItem(
      "menuitem",
      "kuytu-context-share-link",
      text("Bağlantıyı QR ile paylaş", "Share link as QR code"),
      "",
      () => {
        if (contextLinkUrl) this.open(window, contextLinkUrl, null).catch(console.error);
      }
    );
    copyLink?.after(inLink);

    let contextTab = null;
    let contextTabUrl = null;
    const inTab = makeItem(
      "menuitem",
      "kuytu-tab-share",
      text("QR ile paylaş", "Share as QR code"),
      "",
      () => {
        if (contextTabUrl) this.open(window, contextTabUrl, contextTab).catch(console.error);
      }
    );
    const tabAnchor = document.getElementById("context_moveTabOptions") || document.getElementById("context_bookmarkTab");
    tabAnchor?.after(inTab);

    const appMenuAnchor =
      window.PanelMultiView.getViewNode(document, "kuytu-appmenu-app") ||
      window.PanelMultiView.getViewNode(document, "appMenu-save-file-button2");
    const inMenu = makeItem(
      "toolbarbutton",
      "kuytu-appmenu-share",
      barLabel,
      "subviewbutton",
      () => openCurrent(null)
    );
    appMenuAnchor?.after(inMenu);

    const updateButton = () => {
      const url = isEnabled() ? shareableURL(gBrowser.selectedBrowser?.currentURI) : null;
      button.hidden = !url;
    };

    const pageMenu = document.getElementById("contentAreaContextMenu");
    pageMenu?.addEventListener("popupshowing", event => {
      if (event.target !== pageMenu) return;
      const on = isEnabled();
      const pageUrl = on ? shareableURL(gBrowser.selectedBrowser?.currentURI) : null;
      inPage.hidden = !on || !pageUrl || !!savePage?.hidden;

      contextLinkUrl =
        on && window.gContextMenu?.onLink && !copyLink?.hidden
          ? shareableURL(window.gContextMenu.linkURL, { httpOnly: true })
          : null;
      inLink.hidden = !contextLinkUrl;
    });

    const tabMenu = document.getElementById("tabContextMenu");
    tabMenu?.addEventListener("popupshowing", event => {
      if (event.target !== tabMenu) return;
      const on = isEnabled();
      contextTab = on ? window.TabContextMenu?.contextTab ?? null : null;
      contextTabUrl = contextTab ? shareableURL(contextTab.linkedBrowser?.currentURI) : null;
      inTab.hidden = !contextTabUrl;
    });

    const appMenu = document.getElementById("appMenu-popup");
    appMenu?.addEventListener("popupshowing", event => {
      if (event.target !== appMenu) return;
      inMenu.hidden = !isEnabled() || !shareableURL(gBrowser.selectedBrowser?.currentURI);
    });

    const progressListener = {
      onLocationChange(webProgress) {
        if (webProgress.isTopLevel) updateButton();
      },
    };
    gBrowser.addProgressListener(progressListener);

    const onPrefChange = () => {
      updateButton();
      if (!isEnabled()) {
        for (const item of [inPage, inLink, inTab, inMenu]) item.hidden = true;
        document.getElementById("kuytu-share-panel")?.hidePopup();
      }
    };
    Services.prefs.addObserver(ENABLED_PREF, onPrefChange);
    window.addEventListener("unload", () => {
      Services.prefs.removeObserver(ENABLED_PREF, onPrefChange);
      gBrowser.removeProgressListener(progressListener);
    }, { once: true });

    updateButton();
  },
};
