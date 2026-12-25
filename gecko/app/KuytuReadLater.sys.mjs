/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Pages that the user saved for later. The article is kept as the reader view of the engine
 * needs it, so it opens without a connection.
 * shortcut: pictures are not saved; keep them too if the user reads much without a connection. */

import { AboutReaderParent } from "resource:///actors/AboutReaderParent.sys.mjs";
import { JSONFile } from "resource://gre/modules/JSONFile.sys.mjs";
import { PrivateBrowsingUtils } from "resource://gre/modules/PrivateBrowsingUtils.sys.mjs";
import { canKeep, CHANGED, cleanAddress, pageAddress } from "chrome://browser/content/kuytu-reading.sys.mjs";

const REMOVE_READ = "kuytu.readLater.removeRead";
// The article object of the engine, without what only its own window needs.
const ARTICLE_FIELDS = ["title", "byline", "dir", "lang", "content", "length", "excerpt", "siteName", "publishedTime", "url", "language", "detectedLanguage", "readingTimeMinsSlow", "readingTimeMinsFast"];
// Turkish and English readers manage about 200 words a minute.
const LETTERS_PER_MINUTE = 1300;

/** Return the reading time in whole minutes, or 0 when nobody knows. */
export function readingMinutes(article) {
  const { readingTimeMinsSlow: slow, readingTimeMinsFast: fast, length } = article ?? {};
  if (slow > 0 && fast > 0) return Math.max(1, Math.round((slow + fast) / 2));
  return length > 0 ? Math.max(1, Math.round(length / LETTERS_PER_MINUTE)) : 0;
}

export const KuytuReadLater = {
  file: null,

  get folder() {
    return PathUtils.join(PathUtils.profileDir, "kuytu-read-later");
  },

  get removeRead() {
    return Services.prefs.getBoolPref(REMOVE_READ, false);
  },

  set removeRead(on) {
    Services.prefs.setBoolPref(REMOVE_READ, on);
  },

  /** The list, newest first: [{ id, url, title, site, minutes, added, read, offline }]. */
  get items() {
    return this.file?.data.items ?? [];
  },

  get hasUnread() {
    return this.items.some(({ read }) => !read);
  },

  find(url) {
    return this.items.find(item => item.url === url);
  },

  articlePath(id) {
    return PathUtils.join(this.folder, `${id}.json`);
  },

  changed() {
    this.file.saveSoon();
    Services.obs.notifyObservers(null, CHANGED);
  },

  /** Save the page of a tab. Returns its entry, or null when this tab must leave no trace. */
  async save(browser) {
    const url = pageAddress(browser);
    if (!url || !(await canKeep(browser))) return null;
    const { contentTitle, innerWindowID } = browser;
    let article = null;
    try {
      article = await browser.browsingContext.currentWindowGlobal.getActor("KuytuPage").sendQuery("Article");
    } catch (error) {
      console.error("Kuytu: this page has no article to save.", error);
    }
    // The tab may show another page by now.
    if (browser.innerWindowID !== innerWindowID || article?.url && cleanAddress(article.url) !== url) article = null;
    return this.add({ url, title: contentTitle, article });
  },

  async add({ url, title, article = null }) {
    const old = this.find(url);
    const entry = {
      id: old?.id ?? Services.uuid.generateUUID().toString().slice(1, -1),
      url, title: article?.title || title || url, site: new URL(url).hostname.replace(/^www\./, ""),
      minutes: readingMinutes(article), added: Date.now(), read: false, offline: !!article?.content,
    };
    if (entry.offline) {
      await IOUtils.makeDirectory(this.folder, { permissions: 0o700 });
      const kept = Object.fromEntries(ARTICLE_FIELDS.filter(name => article[name] !== undefined).map(name => [name, article[name]]));
      const path = this.articlePath(entry.id);
      await IOUtils.writeJSON(path, kept, { tmpPath: `${path}.new` });
    } else if (old?.offline) {
      // The copy from the last time is better than none.
      Object.assign(entry, { offline: true, minutes: old.minutes });
    }
    this.file.data.items = [entry, ...this.items.filter(item => item.url !== url)];
    this.changed();
    return entry;
  },

  /** Return the saved article of an address, or null. */
  async articleOf(url) {
    const item = this.find(cleanAddress(url));
    if (!item?.offline) return null;
    return IOUtils.readJSON(this.articlePath(item.id)).catch(() => null);
  },

  /** The list with its saved articles, for the backup. */
  pack() {
    return Promise.all(this.items.map(async ({ url, title, added, read }) => ({ url, title, added, read, article: await this.articleOf(url) })));
  },

  /** Add pages of a backup. What is in the list stays as it is. */
  async unpack(saved) {
    for (const { url, title, added, read, article } of saved) {
      const address = cleanAddress(url);
      if (address && !this.find(address)) Object.assign(await this.add({ url: address, title, article }), { added, read });
    }
    this.file.data.items = this.items.toSorted((a, b) => b.added - a.added);
    this.changed();
  },

  async remove(id) {
    this.file.data.items = this.items.filter(item => item.id !== id);
    this.changed();
    await IOUtils.remove(this.articlePath(id), { ignoreAbsent: true });
  },

  async setRead(id, read) {
    const item = this.items.find(other => other.id === id);
    if (!item || item.read === read) return;
    if (read && this.removeRead) {
      await this.remove(id);
      return;
    }
    item.read = read;
    this.changed();
  },

  /** The address that opens an entry: the reader view when there is a copy. */
  addressOf({ url, offline }) {
    return offline ? `about:reader?url=${encodeURIComponent(url)}` : url;
  },

  /** Called while the user reads: a page of the list is read when its end was on the screen. */
  async checkEnd(browser, url) {
    const item = this.find(url);
    if (!item || item.read || PrivateBrowsingUtils.isBrowserPrivate(browser)) return;
    const atEnd = await browser.browsingContext.currentWindowGlobal.getActor("KuytuPage").sendQuery("AtEnd").catch(() => false);
    if (atEnd) await this.setRead(item.id, true);
  },

  async start() {
    const file = new JSONFile({
      path: `${this.folder}.json`,
      dataPostProcessor: data => ({ items: Array.isArray(data.items) ? data.items : [] }),
    });
    await file.load();
    this.file = file;

    // The reader view asks for the article before it asks the network.
    const { receiveMessage } = AboutReaderParent.prototype;
    AboutReaderParent.prototype.receiveMessage = async function (message) {
      const answer = await receiveMessage.call(this, message);
      if (answer || message.name !== "Reader:GetCachedArticle" || this.browsingContext.usePrivateBrowsing) return answer;
      return KuytuReadLater.articleOf(message.data.url);
    };
  },
};
