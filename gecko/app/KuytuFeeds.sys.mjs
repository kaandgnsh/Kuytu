/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* RSS and Atom feeds. A feed is text of a stranger: its own small reader takes only titles,
 * links, dates and plain text from it. Markup, scripts, pictures and entity definitions are
 * dropped before anything reaches the panel. */

import { JSONFile } from "resource://gre/modules/JSONFile.sys.mjs";
import { clearTimeout, setInterval, setTimeout } from "resource://gre/modules/Timer.sys.mjs";
import { CHANGED, cleanAddress } from "chrome://browser/content/kuytu-reading.sys.mjs";

const MINUTES = "kuytu.feeds.minutes";
const MAX_BYTES = 5e6;
const MAX_ENTRIES = 100;
const MAX_FEEDS = 300;
const TIMEOUT = 20000;

const ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " ", hellip: "…", mdash: "—", ndash: "–", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”",
  laquo: "«", raquo: "»", bull: "•", middot: "·", copy: "©", reg: "®", trade: "™", euro: "€", deg: "°",
  Ccedil: "Ç", ccedil: "ç", Ouml: "Ö", ouml: "ö", Uuml: "Ü", uuml: "ü", Scedil: "Ş", scedil: "ş", Gbreve: "Ğ", gbreve: "ğ", Idot: "İ", imath: "ı",
  acirc: "â", icirc: "î", ucirc: "û", auml: "ä", szlig: "ß", eacute: "é", egrave: "è", aacute: "á", oacute: "ó", ntilde: "ñ",
};

/** Resolve the entities that HTML and XML know. Those that a feed defines itself stay as they are. */
export function decodeEntities(text) {
  return text.replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|(\w{2,8}));/g, (all, decimal, hex, name) => {
    if (name) return Object.hasOwn(ENTITIES, name) ? ENTITIES[name] : all;
    const code = decimal ? parseInt(decimal, 10) : parseInt(hex, 16);
    return code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff) ? String.fromCodePoint(code) : "";
  });
}

/** Where a tag that starts at `start` ends: ">" inside quotes does not count. */
function tagEnd(text, start) {
  let quote = "";
  // A tag is short. Without this limit many open quotes would make the search slow.
  const last = Math.min(text.length, start + 20000);
  for (let i = start + 1; i < last; i++) {
    const letter = text[i];
    if (quote) {
      if (letter === quote) quote = "";
    } else if (letter === "\"" || letter === "'") quote = letter;
    else if (letter === ">") return i;
  }
  return text.indexOf(">", start);
}

/** Turn HTML into one line of plain text. */
export function plainText(html, limit = 400) {
  let text = "";
  for (let at = 0; at < html.length && text.length < limit * 4;) {
    const open = html.indexOf("<", at);
    if (open < 0 || !/[a-zA-Z/!?]/.test(html[open + 1] ?? "")) {
      const next = open < 0 ? html.length : open + 1;
      text += html.slice(at, next);
      at = next;
      continue;
    }
    text += `${html.slice(at, open)} `;
    const hidden = html.slice(open + 1, open + 9).match(/^(?:script|style|title|svg)\b/i)?.[0];
    const comment = html.startsWith("<!--", open);
    const closing = comment ? "-->" : `</${hidden}`;
    if (hidden || comment) {
      const end = html.slice(open).search(new RegExp(closing, "i"));
      if (end < 0) break;
      at = open + end + (comment ? 3 : 0);
      if (comment) continue;
    }
    const end = tagEnd(html, hidden ? at : open);
    if (end < 0) break;
    at = end + 1;
  }
  return line(decodeEntities(text), limit);
}

/** One line without the signs that turn the direction of the text around. */
function line(text, limit) {
  const clean = text.replace(/[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff\s]+/g, " ").trim();
  return clean.length > limit ? `${clean.slice(0, limit - 1).trimEnd()}…` : clean;
}

function attributesOf(tag) {
  const found = {};
  for (const [, name, double, single] of tag.matchAll(/([\w:-]{1,40})\s{0,20}=\s{0,20}(?:"([^"]*)"|'([^']*)')/g)) found[name.toLowerCase()] ??= decodeEntities(double ?? single);
  return found;
}

/** Yield the parts of an XML text: { open, attributes }, { close } or { text }. Never throws. */
function* partsOf(xml) {
  for (let at = 0; at < xml.length;) {
    const open = xml.indexOf("<", at);
    if (open !== at) yield { text: decodeEntities(xml.slice(at, open < 0 ? xml.length : open)) };
    if (open < 0) return;
    const jump = (start, end) => { const found = xml.indexOf(end, open + start.length); return found < 0 ? xml.length : found + end.length; };
    if (xml.startsWith("<![CDATA[", open)) {
      at = jump("<![CDATA[", "]]>");
      yield { text: xml.slice(open + 9, at - 3) };
    } else if (xml.startsWith("<!--", open)) {
      at = jump("<!--", "-->");
    } else if (xml.startsWith("<?", open)) {
      at = jump("<?", "?>");
    } else if (xml.startsWith("<!", open)) {
      // A document type can define entities in brackets. None of them is ever used.
      let end = xml.indexOf(">", open);
      const bracket = end < 0 ? -1 : xml.slice(open, end).indexOf("[");
      if (bracket > 0) {
        const close = xml.indexOf("]", open + bracket);
        end = close < 0 ? -1 : xml.indexOf(">", close);
      }
      if (end < 0) return;
      at = end + 1;
    } else if (!/[\w/]/.test(xml[open + 1] ?? "")) {
      // A lone "<" that should have been written as an entity.
      at = open + 1;
      yield { text: "<" };
    } else {
      const end = tagEnd(xml, open);
      if (end < 0) return;
      const tag = xml.slice(open + 1, end);
      const name = tag.match(/^\/?([\w:.-]{1,60})/)?.[1].toLowerCase();
      at = end + 1;
      if (!name) yield { text: " " };
      else if (tag[0] === "/") yield { close: name };
      else {
        yield { open: name, attributes: attributesOf(tag) };
        if (tag.endsWith("/")) yield { close: name };
      }
    }
  }
}

const FIELDS = {
  title: "title", link: "link", guid: "guid", id: "guid", pubdate: "date", published: "date", "dc:date": "date", updated: "updated",
  description: "text", summary: "text", content: "body", "content:encoded": "body",
};

const webAddress = (link, base) => { const url = link && URL.parse(link.trim(), base); return url ? cleanAddress(url.href) : null; };

/** Read a feed: { title, entries: [{ id, title, url, text, time }] }, or null when it is none.
 *  Broken feeds are common, so what can be read is taken. */
export function parseFeed(xml, base, now = Date.now()) {
  const feed = { title: "", entries: [] };
  let isFeed = false;
  let entry = null;
  // The open field: its text is everything until the field closes again.
  let field = null;
  const finish = () => {
    if (!field) return;
    const target = entry ?? feed;
    if (field.key === "link") {
      const url = webAddress(field.text, base);
      if (url) target.link ??= url;
    } else target[field.key] ||= field.text;
    field = null;
  };
  const close = () => {
    finish();
    if (!entry) return;
    // An entry with nothing to show is left out.
    const { title = "", link, guid = "", permanent, date, updated, text, body } = entry;
    entry = null;
    const url = link ?? (permanent ? webAddress(guid, "about:blank") : null);
    const words = plainText(text || body || "");
    if (!title.trim() && !words && !url) return;
    const time = Date.parse((date || updated || "").trim());
    feed.entries.push({
      id: line(guid || url || title, 500), title: plainText(title, 200) || words.slice(0, 80) || url, url, text: words,
      // Dates from the future would stay on top for ever.
      time: time > 0 && time <= now ? time : null,
    });
  };
  for (const part of partsOf(xml)) {
    if (part.text !== undefined) {
      if (field && field.text.length < MAX_BYTES / 50) field.text += part.text;
    } else if (part.open) {
      const name = part.open.replace(/^(?:atom|rss|rdf|a):/, "");
      if (!isFeed) {
        if (!["rss", "feed", "rdf"].includes(name)) return null;
        isFeed = true;
      } else if (name === "item" || name === "entry") {
        close();
        if (feed.entries.length >= MAX_ENTRIES) break;
        entry = {};
      } else if (field) {
        // Markup inside of a field: Atom may contain real HTML.
        if (name === field.name) field.depth++;
        field.text += " ";
      } else if (name === "image" || name === "textinput" || name === "author" || name === "source") {
        // These have titles and links of their own.
        field = { name, key: "ignored", text: "", depth: 1 };
      } else if (Object.hasOwn(FIELDS, name)) {
        const { href, rel, ispermalink } = part.attributes;
        if (name === "link" && href !== undefined) {
          const url = !rel || rel === "alternate" ? webAddress(href, base) : null;
          if (url) (entry ?? feed).link ??= url;
        }
        if (name === "guid" && entry) entry.permanent = ispermalink?.toLowerCase() !== "false";
        field = { name, key: FIELDS[name], text: "", depth: 1 };
      }
    } else {
      const name = part.close.replace(/^(?:atom|rss|rdf|a):/, "");
      if (name === "item" || name === "entry") close();
      else if (field && name === field.name && --field.depth === 0) finish();
    }
  }
  close();
  if (!isFeed) return null;
  return { title: plainText(feed.title, 120), link: feed.link ?? null, entries: feed.entries };
}

/** Decode the bytes of a feed with the letters that its server or its first line names. */
export function decodeFeed(bytes, contentType = "") {
  const start = String.fromCharCode(...bytes.subarray(0, 200));
  const names = [contentType.match(/charset="?([\w-]+)/i)?.[1], start.match(/^[^<]{0,10}<\?xml[^>]*encoding=["']([\w-]+)/)?.[1], "utf-8"];
  for (const name of names.filter(Boolean)) {
    try {
      return new TextDecoder(name).decode(bytes);
    } catch {
      // The server names letters that do not exist.
    }
  }
  return "";
}

/** Join what a feed says now with what is stored: read entries stay read. */
export function mergeEntries(old, fresh, now = Date.now()) {
  const known = new Map(old.map(entry => [entry.id, entry]));
  const entries = new Map(old.map(entry => [entry.id, entry]));
  for (const entry of fresh) {
    const before = known.get(entry.id);
    entries.set(entry.id, { ...entry, time: entry.time ?? before?.time ?? now, read: before?.read ?? false });
  }
  return [...entries.values()].sort((a, b) => b.time - a.time).slice(0, MAX_ENTRIES);
}

async function load(url) {
  // Without the add-on nobody chooses the connection of the profile.
  if (!WebExtensionPolicy.getByID("kuytu@kuytu.local")?.active) throw new Error("route");
  const secure = Services.prefs.getBoolPref("dom.security.https_only_mode", false) ? url.replace(/^http:/, "https:") : url;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), TIMEOUT);
  try {
    const response = await fetch(secure, {
      credentials: "omit", referrerPolicy: "no-referrer", cache: "no-cache", signal: stop.signal,
      headers: { Accept: "application/atom+xml, application/rss+xml, application/xml;q=0.9, */*;q=0.5" },
    });
    if (!response.ok) throw new Error(`http ${response.status}`);
    const parts = [];
    let size = 0;
    const reader = response.body.getReader();
    for (let part; !(part = await reader.read()).done;) {
      size += part.value.length;
      if (size > MAX_BYTES) {
        stop.abort();
        throw new Error("too-large");
      }
      parts.push(part.value);
    }
    const bytes = new Uint8Array(await new Blob(parts).arrayBuffer());
    const feed = parseFeed(decodeFeed(bytes, response.headers.get("content-type") ?? ""), response.url || secure);
    if (!feed) throw new Error("no-feed");
    return feed;
  } catch (error) {
    if (error.name === "AbortError") throw new Error("timeout");
    // The text of a network error names only the engine.
    throw error instanceof TypeError ? new Error("network") : error;
  } finally {
    clearTimeout(timer);
  }
}

/** The feeds that a page names, for the panel and the symbol in the address bar. */
const offered = new WeakMap();

export class KuytuPageParent extends JSWindowActorParent {
  receiveMessage({ name, data }) {
    const browser = this.browsingContext.top.embedderElement;
    if (name !== "Feeds" || !browser || this.browsingContext.parent) return;
    const feeds = data.slice(0, 10).map(({ url, title }) => ({ url: cleanAddress(url), title: line(String(title ?? ""), 120) })).filter(({ url }) => url);
    offered.set(browser, { id: this.manager.innerWindowId, feeds });
    Services.obs.notifyObservers(browser, "kuytu-feeds-found");
  }
}

export const KuytuFeeds = {
  file: null,

  get feeds() {
    return this.file?.data.feeds ?? [];
  },

  /** How often the feeds are asked, in minutes. 0 means only when the user clicks. */
  get minutes() {
    return Math.max(0, Services.prefs.getIntPref(MINUTES, 60));
  },

  set minutes(value) {
    Services.prefs.setIntPref(MINUTES, Math.min(1440, Math.max(0, Math.round(value) || 0)));
  },

  /** The feeds that the page of a tab names. */
  offeredBy(browser) {
    const found = offered.get(browser);
    return found?.id === browser.innerWindowID ? found.feeds : [];
  },

  isFollowed(url) {
    return this.feeds.some(feed => feed.url === url);
  },

  changed() {
    this.file.saveSoon();
    Services.obs.notifyObservers(null, CHANGED);
  },

  /** Follow a feed. Throws when there is none at the address. */
  async follow(typed) {
    const text = typed.trim();
    const url = cleanAddress(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text.replace(/^feed:(?=https?:)/i, "").replace(/^feed:/i, "https:") : `https://${text}`);
    if (!url) throw new Error("address");
    if (this.isFollowed(url)) return;
    if (this.feeds.length >= MAX_FEEDS) throw new Error("too-many");
    const { title, link, entries } = await load(url);
    if (this.isFollowed(url)) return;
    const feed = { url, title: title || new URL(url).hostname, link, checked: Date.now(), error: null, entries: mergeEntries([], entries) };
    this.file.data.feeds = [...this.feeds, feed].sort((a, b) => a.title.localeCompare(b.title));
    this.changed();
  },

  /** The feeds with what was read, for the backup. */
  pack() {
    return this.feeds.map(({ url, title, link, entries }) => ({ url, title, link, entries }));
  },

  /** Follow the feeds of a backup without asking them now. Those that are followed stay as they are. */
  unpack(saved) {
    const clean = address => address && cleanAddress(address);
    const added = saved.filter(({ url }) => cleanAddress(url) === url && !this.isFollowed(url)).slice(0, MAX_FEEDS - this.feeds.length)
      .map(({ url, title, link, entries }) => ({
        url, title, link: clean(link), checked: 0, error: null, entries: entries.map(entry => ({ ...entry, url: clean(entry.url) })),
      }));
    this.file.data.feeds = [...this.feeds, ...added].sort((a, b) => a.title.localeCompare(b.title));
    this.changed();
  },

  unfollow(url) {
    this.file.data.feeds = this.feeds.filter(feed => feed.url !== url);
    this.changed();
  },

  /** Mark one entry of a feed, or all of them. */
  setRead(url, id, read) {
    for (const entry of this.feeds.find(feed => feed.url === url)?.entries ?? []) if (id === null || entry.id === id) entry.read = read;
    this.changed();
  },

  async refresh(feed) {
    try {
      const { title, link, entries } = await load(feed.url);
      Object.assign(feed, { title: title || feed.title, link, error: null, entries: mergeEntries(feed.entries, entries) });
    } catch (error) {
      feed.error = error.message;
    }
    feed.checked = Date.now();
    this.changed();
  },

  /** Ask one feed after the other, so that nothing notices it. */
  async refreshAll(feeds = this.feeds) {
    if (this.refreshing) return;
    this.refreshing = true;
    try {
      for (const feed of [...feeds]) if (this.isFollowed(feed.url)) await this.refresh(feed);
    } finally {
      this.refreshing = false;
      Services.obs.notifyObservers(null, CHANGED);
    }
  },

  async start() {
    const file = new JSONFile({
      path: PathUtils.join(PathUtils.profileDir, "kuytu-feeds.json"),
      dataPostProcessor: data => ({ feeds: Array.isArray(data.feeds) ? data.feeds : [] }),
    });
    await file.load();
    this.file = file;
    // In the strict and pentest profiles nothing goes out without a click.
    if (Services.env.get("KUYTU_MODE") !== "normal") return;
    const refreshDue = () => {
      if (!this.minutes || Services.io.offline) return;
      const due = this.feeds.filter(({ checked }) => checked + this.minutes * 60000 <= Date.now());
      if (due.length) this.refreshAll(due).catch(console.error);
    };
    // Not in the first minute, when the browser and its add-ons still start.
    setTimeout(refreshDue, 60000);
    setInterval(refreshDue, 300000);
  },
};
