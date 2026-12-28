/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Live Folders: lightweight RSS / Atom / GitHub feed parser for live sidebar/panel items. */
(function (root) {
  function decodeEntities(str) {
    return String(str || '')
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/<[^>]+>/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function extractTag(block, tag) {
    const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
    return m ? decodeEntities(m[1]) : '';
  }

  function parseFeedItems(xmlText, maxItems = 15) {
    const raw = String(xmlText || '');
    const items = [];
    const blocks = [
      ...[...raw.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].map(m => m[1]),
      ...[...raw.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/gi)].map(m => m[1]),
    ];
    for (const block of blocks) {
      if (items.length >= maxItems) break;
      const title = extractTag(block, 'title');
      let link = extractTag(block, 'link');
      if (!link) {
        const href = block.match(/<link[^>]+href=["']([^"']+)["']/i);
        if (href) link = decodeEntities(href[1]);
      }
      const date = extractTag(block, 'pubDate') || extractTag(block, 'updated') || extractTag(block, 'published');
      if (title && /^https?:\/\//i.test(link)) {
        items.push({ title: title.slice(0, 140), url: link.slice(0, 400), date: date.slice(0, 40) });
      }
    }
    return items;
  }

  const api = { parseFeedItems };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuLiveFolders = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
