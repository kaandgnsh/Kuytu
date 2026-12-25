/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Keeps the downloads of Tor, proxy and container tabs in the browser.
 * The Prism add-on hands a download to a program of its own. That program knows neither
 * the connection nor the container of the tab, so it would fetch the file directly and
 * show the site the real IP address. Everything Prism sends passes through NativeApp,
 * also the clicks on its video button and its menu. */

import { NativeApp } from "resource://gre/modules/NativeMessaging.sys.mjs";
import { KuytuPrism } from "chrome://browser/content/kuytu-prism.sys.mjs";

const PRISM_HOST = "dev.prism.host";
const TOPICS = ["http-on-examine-response", "http-on-examine-cached-response", "http-on-examine-merged-response"];
// shortcut: only the newest addresses are kept; the open tabs are always checked.
const MAX_URLS = 5000;

const withoutFragment = url => url.replace(/#.*$/s, "");

/** Return every web address in a message to the native program. */
export function messageUrls(text) {
  const found = new Set();
  JSON.parse(text, (_key, value) => {
    if (typeof value === "string" && /^(?:https?|ftp):/i.test(value)) found.add(withoutFragment(value));
    return value;
  });
  return found;
}

/** Remembers which addresses and tabs do not use the plain connection of the user. */
export class RouteMemory {
  #urls = new Set();
  #tabs = new Set();

  record({ url, tab, topLevel, isProtected }) {
    const key = withoutFragment(url);
    this.#urls.delete(key);
    if (isProtected) {
      this.#urls.add(key);
      if (this.#urls.size > MAX_URLS) this.#urls.delete(this.#urls.values().next().value);
      if (tab) this.#tabs.add(tab);
    } else if (topLevel) {
      // A page can load a part of itself from this computer, which never uses the proxy.
      // So only a new page frees the tab.
      this.#tabs.delete(tab);
    }
  }

  isProtectedUrl(url) {
    return this.#urls.has(url);
  }

  isProtectedTab(tab) {
    return this.#tabs.has(tab);
  }
}

const memory = new RouteMemory();
// The connection alone: a container can use the plain connection too.
const proxied = new RouteMemory();
// Names that lead to this computer or to the network at home.
const privateHosts = new Set();

function recordChannel(subject) {
  const channel = subject.QueryInterface(Ci.nsIHttpChannel);
  const { loadInfo } = channel;
  const proxy = channel instanceof Ci.nsIProxiedChannel ? channel.proxyInfo : null;
  const isProxied = !!proxy && proxy.type !== "direct";
  const request = {
    url: channel.URI.spec,
    // The id of the tab stays the same when a page moves to another process.
    tab: BrowsingContext.get(loadInfo.targetBrowsingContextID)?.browserId,
    topLevel: loadInfo.externalContentPolicyType === Ci.nsIContentPolicy.TYPE_DOCUMENT,
  };
  memory.record({ ...request, isProtected: loadInfo.originAttributes.userContextId !== 0 || isProxied });
  proxied.record({ ...request, isProtected: isProxied });
  if (!isProxied && [Ci.nsILoadInfo.Local, Ci.nsILoadInfo.Private].includes(loadInfo.ipAddressSpace)) privateHosts.add(channel.URI.host);
}

function comesFromProtectedTab(urls) {
  for (const { gBrowser } of Services.wm.getEnumerator("navigator:browser")) {
    for (const { linkedBrowser, userContextId } of gBrowser?.tabs ?? []) {
      if ((userContextId || memory.isProtectedTab(linkedBrowser.browserId)) &&
          urls.has(withoutFragment(linkedBrowser.currentURI.spec))) return true;
    }
  }
  return false;
}

/** Once Prism accepts a message, the browser shows what Prism downloads. */
function showInBrowser(app, { id, type }) {
  const answered = (_event, reply) => {
    if (reply?.id !== id) return;
    app.off("message", answered);
    const isNew = !["hello", "status", "open"].includes(type);
    if (reply.ok) KuytuPrism.follow(app.context, { isNew }).catch(console.error);
  };
  app.on("message", answered);
}

export const KuytuDownloadGuard = {
  /** Whether the page of a tab, or a part of it, came through Tor or a proxy. */
  isProxied: ({ browserId, currentURI }) => proxied.isProtectedTab(browserId) || proxied.isProtectedUrl(withoutFragment(currentURI.spec)),

  /** Whether a site answered from this computer or the local network. */
  isPrivateHost: host => privateHosts.has(host),

  /** Several windows call this; the module runs once. */
  start() {
    if (this.started) return;
    this.started = true;
    for (const topic of TOPICS) Services.obs.addObserver(recordChannel, topic);

    const { send } = NativeApp.prototype;
    NativeApp.prototype.send = function (holder) {
      if (this.name === PRISM_HOST) {
        const text = new TextDecoder().decode(holder.deserialize(globalThis, true));
        const urls = messageUrls(text);
        if (urls.values().some(url => memory.isProtectedUrl(url)) || comesFromProtectedTab(urls)) {
          // On an error the add-on leaves the download to the browser.
          const error = { code: "kuytu_route", message: "This tab uses its own connection or container." };
          Services.tm.dispatchToMainThread(() => this.emit("message", { id: JSON.parse(text).id, ok: false, error }));
          return;
        }
        showInBrowser(this, JSON.parse(text));
      }
      send.call(this, holder);
    };
  },
};
