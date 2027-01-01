/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* What the reading panel asks a page, in the process of that page. */

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  ReaderMode: "moz-src:///toolkit/components/reader/ReaderMode.sys.mjs",
});

const SECRET_KINDS = /\b(?:cc-|current-password|new-password|one-time-code)/;
const CARD_NAMES = /(?:card|kart|credit|kredi)(?:number|numara|num|no)|cvv|cvc|securitycode|guvenlikkod|iban/;

/** Whether a form field takes a password or the number of a card or an account. */
export function isSecretField({ type, autocomplete, name, id }) {
  return type === "password" || SECRET_KINDS.test(String(autocomplete).toLowerCase()) ||
    CARD_NAMES.test(`${name} ${id}`.toLowerCase().replace(/[^a-z ]/g, ""));
}

function* fieldsOf(root) {
  yield* root.querySelectorAll("input");
  for (const { openOrClosedShadowRoot } of root.querySelectorAll("*")) {
    if (openOrClosedShadowRoot) yield* fieldsOf(openOrClosedShadowRoot);
  }
}

/** Runs in every frame, because a shop shows the card form of its bank in a frame. */
export class KuytuFieldsChild extends JSWindowActorChild {
  receiveMessage() {
    return [...fieldsOf(this.document)].some(isSecretField);
  }
}

const FEED_TYPE = /^application\/(?:rss|atom|rdf)\+xml\b/i;

/** Writes the page of the user into the message field of a chat in the AI panel. */
export class KuytuChatChild extends JSWindowActorChild {
  receiveMessage({ data }) {
    const { document } = this;
    const room = field => {
      const { width, height } = field.getBoundingClientRect();
      return !field.disabled && !field.readOnly && field.checkVisibility({ visibilityProperty: true }) ? width * height : 0;
    };
    const field = [...document.querySelectorAll("textarea, [contenteditable='true'], [contenteditable='plaintext-only']")]
      .map(node => ({ node, size: room(node) })).filter(({ size }) => size).sort((a, b) => b.size - a.size)[0]?.node;
    if (!field) return false;
    field.focus();
    if (field.localName === "textarea") field.setSelectionRange(0, 0);
    else document.defaultView.getSelection().collapse(field, 0);
    // The editor of the site sees this like a paste, and the user can undo it.
    return document.execCommand("insertText", false, data);
  }
}

export class KuytuPageChild extends JSWindowActorChild {
  handleEvent({ target, type, persisted }) {
    // A page that comes back from the cache of the tab sends no DOMContentLoaded.
    if (target !== this.document || (type === "pageshow" && !persisted)) return;
    const feeds = [...target.querySelectorAll("link[rel~='alternate'][href][type]")].filter(link => FEED_TYPE.test(link.type))
      .slice(0, 10).map(({ href, title }) => ({ url: href, title }));
    if (feeds.length) this.sendAsyncMessage("Feeds", feeds);
  }

  async receiveMessage({ name }) {
    const { document, contentWindow } = this;
    if (name === "AtEnd") {
      const { scrollHeight } = document.scrollingElement ?? document.documentElement;
      return contentWindow.scrollY + contentWindow.innerHeight >= scrollHeight * 0.95 - 100;
    }
    if (name === "Article") {
      // In the reader view the engine has the article already.
      if (document.documentURI.startsWith("about:reader")) return contentWindow.windowGlobalChild.getActor("AboutReader")._reader?._article;
      return lazy.ReaderMode.parseDocument(document);
    }
    return null;
  }
}
