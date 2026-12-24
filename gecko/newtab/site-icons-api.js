/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* global clearTimeout, ExtensionAPI, PlacesUtils, Services, setTimeout, TippyTopProvider, XPCOMUtils */

// Finds the logo of a page for the new tab page. It runs in the browser, so the add-on needs
// no permission for all sites: it gets pictures from here and never the text of a page.
ChromeUtils.defineESModuleGetters(this, {
  clearTimeout: "resource://gre/modules/Timer.sys.mjs",
  PlacesUtils: "resource://gre/modules/PlacesUtils.sys.mjs",
  setTimeout: "resource://gre/modules/Timer.sys.mjs",
  TippyTopProvider: "resource:///modules/topsites/TippyTopProvider.sys.mjs",
});
XPCOMUtils.defineLazyGlobalGetters(this, ["AbortController", "Blob", "fetch", "URL"]);

const MAX_BYTES = 1024 * 1024;
const hostOf = url => new URL(url).hostname.replace(/^www\./, "");

/** Read at most MAX_BYTES. The site gets no cookies and no referrer. */
async function read(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(url, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-store",
      signal: controller.signal,
    });
    const parts = [];
    let size = 0;
    for await (const part of response.body ?? []) {
      parts.push(part);
      size += part.length;
      if (size > MAX_BYTES) break;
    }
    return {
      ok: response.ok,
      url: response.url,
      type: (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase(),
      blob: new Blob(parts),
      complete: size <= MAX_BYTES,
    };
  } finally {
    clearTimeout(timer);
  }
}

/** The icon addresses in a page, best first. A pattern is enough and keeps web markup out of the browser's parser. */
function iconLinks(html, base) {
  const links = [];
  for (const [tag] of html.matchAll(/<link\s[^>]*>/gi)) {
    const attribute = name =>
      (tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i")) ?? [])
        .slice(1).find(value => value !== undefined)?.trim().replaceAll("&amp;", "&") ?? "";
    const rel = attribute("rel").toLowerCase().split(/\s+/);
    const touch = rel.some(name => name.startsWith("apple-touch-icon"));
    const url = attribute("href") && URL.parse(attribute("href"), base);
    if ((!touch && !rel.includes("icon")) || !url || !["https:", "http:", "data:"].includes(url.protocol)) continue;
    const vector = attribute("type").includes("svg") || url.pathname.endsWith(".svg");
    // A touch icon is drawn for a home screen tile, which is what the shortcut looks like.
    const rank = touch ? 3000 : vector ? 2000 : 0;
    links.push({ url: url.href, rank: rank + (parseInt(attribute("sizes"), 10) || 0) });
  }
  return links.sort((a, b) => b.rank - a.rank).map(link => link.url);
}

const sources = {
  // Logos that are part of the application, so the first run needs no network.
  async app(url, extension) {
    const own = {
      "github.com": extension.rootURI.resolve("github.svg"),
      "chatgpt.com": "chrome://browser/content/genai/assets/brands/chatgpt.svg",
      "developer.mozilla.org": "chrome://global/skin/icons/mdn.svg",
    }[hostOf(url)];
    const provider = new TippyTopProvider();
    if (!own) await provider.init();
    const address = own ?? provider.processSite({ url }).tippyTopIcon;
    if (!address) return [];
    const { blob, type } = await read(address);
    if (!address.endsWith(".svg")) return [{ blob, type }];
    // Browser artwork takes its color from the toolbar around it, which a picture does not have.
    const drawing = (await blob.text()).replaceAll("context-fill", "#000");
    return [{ blob: new Blob([drawing]), type: "image/svg+xml" }];
  },

  // The icon the browser keeps since the last visit.
  async browser(url) {
    const icon = await PlacesUtils.favicons.getFaviconForPage(Services.io.newURI(url), 192);
    return icon ? [{ blob: new Blob([new Uint8Array(icon.rawData)]), type: icon.mimeType }] : [];
  },

  async site(url) {
    const page = await read(url);
    const links = page.ok && page.type.includes("html") ? iconLinks(await page.blob.text(), page.url) : [];
    const usual = ["/apple-touch-icon.png", "/favicon.ico"].map(path => new URL(path, url).href);
    // After a redirect to another host, such as a sign-in page, the links show the logo of that host.
    const addresses = hostOf(page.url) === hostOf(url) ? [...links, ...usual] : [...usual, ...links];
    const pictures = [];
    for (const address of [...new Set(addresses)].slice(0, 6)) {
      const file = await read(address).catch(() => null);
      if (!file?.ok || !file.complete || !/^(image\/|application\/octet-stream$|$)/.test(file.type)) continue;
      pictures.push(file);
      if (pictures.length === 3) break;
    }
    return pictures;
  },
};

this.kuytuSiteIcons = class extends ExtensionAPI {
  getAPI({ extension }) {
    return {
      kuytuSiteIcons: {
        async find(url, source) {
          if (!/^https?:/.test(url)) return [];
          const pictures = await sources[source](url, extension);
          return Promise.all(pictures.map(async ({ blob, type }) => ({ type, data: await blob.arrayBuffer() })));
        },
      },
    };
  }
};
