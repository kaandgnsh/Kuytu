/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Turns the open page into one file. It is injected only when the user asks for
 * it, and it fetches from the page, so the tab's own container is used. */
(function (root) {
  const MAX_FILE = 25 * 1024 * 1024;
  const MAX_TOTAL = 200 * 1024 * 1024;

  function toBase64(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
  }

  const cssUrl = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^"')\s]+))\s*\)/g;
  const cssImport = /@import\s+(?:url\(\s*)?["']?([^"')\s;]+)["']?\s*\)?([^;]*);/g;

  async function replaceAsync(text, pattern, replacer) {
    const values = await Promise.all([...text.matchAll(pattern)].map((match) => replacer(...match)));
    return text.replace(pattern, () => values.shift());
  }

  function mhtml(url, title, html, parts) {
    const boundary = '----KuytuBoundary' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    const wrap = (text) => text.replace(/.{76}/g, '$&\r\n');
    const section = (type, location, body) =>
      `--${boundary}\r\nContent-Type: ${type}\r\nContent-Transfer-Encoding: base64\r\nContent-Location: ${location}\r\n\r\n${wrap(body)}\r\n`;
    const subject = `=?utf-8?B?${toBase64(new TextEncoder().encode(title.slice(0, 200)))}?=`;
    return `From: <Saved by Kuytu>\r\nSnapshot-Content-Location: ${url}\r\nSubject: ${subject}\r\nDate: ${new Date().toUTCString()}\r\n`
      + `MIME-Version: 1.0\r\nContent-Type: multipart/related; type="text/html"; boundary="${boundary}"\r\n\r\n`
      + section('text/html; charset=utf-8', url, toBase64(new TextEncoder().encode(html)))
      + parts.map((part) => section(part.type, part.url, part.data)).join('')
      + `--${boundary}--\r\n`;
  }

  async function capture(doc, format, fetchFile) {
    const base = doc.baseURI;
    const files = new Map();
    let total = 0;
    let skipped = 0;

    const absolute = (value, from) => {
      try {
        const url = new URL(value, from);
        return ['http:', 'https:'].includes(url.protocol) ? url.href.split('#')[0] : null;
      } catch (_error) {
        return null;
      }
    };
    const load = (url) => {
      if (!files.has(url)) {
        files.set(url, (async () => {
          try {
            const file = await fetchFile(url);
            if (file.bytes.length > MAX_FILE || total + file.bytes.length > MAX_TOTAL) throw new Error('too large');
            total += file.bytes.length;
            return { url, type: file.type.split(';')[0].trim() || 'application/octet-stream', bytes: file.bytes };
          } catch (_error) {
            skipped += 1;
            return null;
          }
        })());
      }
      return files.get(url);
    };
    const parts = new Map();
    // A single HTML file embeds each resource; MHTML keeps the address and adds a part.
    const reference = async (value, from) => {
      const url = absolute(value, from);
      const file = url && await load(url);
      if (!file) return url || value;
      const data = toBase64(file.bytes);
      if (format === 'html') return `data:${file.type};base64,${data}`;
      parts.set(url, { url, type: file.type, data });
      return url;
    };
    const inlineCss = async (text, from, depth = 0) => {
      const imported = await replaceAsync(text, cssImport, async (whole, value, media) => {
        const url = absolute(value, from);
        const file = url && depth < 5 && await load(url);
        if (!file) return '';
        const css = await inlineCss(new TextDecoder().decode(file.bytes), url, depth + 1);
        return media.trim() ? `@media ${media.trim()} {${css}}` : css;
      });
      return replaceAsync(imported, cssUrl, async (whole, a, b, c) => {
        const value = a ?? b ?? c ?? '';
        if (!value || /^(?:data:|#)/.test(value)) return whole;
        return `url("${await reference(value, from)}")`;
      });
    };

    const copy = doc.documentElement.cloneNode(true);
    // Form values and canvas pixels are not part of the cloned markup.
    const canvases = [...doc.querySelectorAll('canvas')];
    [...copy.querySelectorAll('canvas')].forEach((node, index) => {
      try {
        const image = doc.createElement('img');
        image.src = canvases[index].toDataURL();
        image.style.cssText = node.style.cssText;
        node.replaceWith(image);
      } catch (_error) {
        // A canvas with cross-origin pixels cannot be read.
      }
    });
    copy.querySelectorAll('script, noscript, base, meta[http-equiv="Content-Security-Policy" i], link[rel~="preload" i], link[rel~="modulepreload" i], link[rel~="prefetch" i]')
      .forEach((node) => node.remove());
    for (const node of copy.querySelectorAll('*')) {
      for (const { name } of [...node.attributes]) if (/^on/i.test(name)) node.removeAttribute(name);
    }

    const jobs = [];
    const each = (selector, job) => copy.querySelectorAll(selector).forEach((node) => jobs.push(job(node)));
    each('link[rel~="stylesheet" i][href]', async (node) => {
      const url = absolute(node.getAttribute('href'), base);
      const file = url && await load(url);
      if (!file) return;
      const style = doc.createElement('style');
      if (node.media) style.media = node.media;
      style.textContent = await inlineCss(new TextDecoder().decode(file.bytes), url);
      node.replaceWith(style);
    });
    each('style', async (node) => { node.textContent = await inlineCss(node.textContent, base); });
    each('[style*="url("]', async (node) => {
      node.setAttribute('style', await inlineCss(node.getAttribute('style'), base));
    });
    const pictures = [...doc.querySelectorAll('img')];
    copy.querySelectorAll('img').forEach((node, index) => {
      // Use the picture that is really shown, not every srcset candidate.
      const shown = pictures[index]?.currentSrc || node.getAttribute('src');
      node.removeAttribute('srcset');
      node.removeAttribute('loading');
      if (shown && !shown.startsWith('data:')) jobs.push((async () => { node.setAttribute('src', await reference(shown, base)); })());
    });
    each('picture > source', async (node) => { node.remove(); });
    each('link[rel~="icon" i][href]', async (node) => { node.setAttribute('href', await reference(node.getAttribute('href'), base)); });
    each('input[type="image" i][src], video[poster]', async (node) => {
      const name = node.hasAttribute('poster') ? 'poster' : 'src';
      node.setAttribute(name, await reference(node.getAttribute(name), base));
    });
    // Media stays on the site, but its address must not become relative to the saved file.
    each('video[src], audio[src], video > source[src], audio > source[src]', async (node) => {
      node.setAttribute('src', absolute(node.getAttribute('src'), base) || '');
    });
    each('a[href], area[href]', async (node) => {
      const value = node.getAttribute('href');
      if (!value.startsWith('#')) node.setAttribute('href', absolute(value, base) || '#');
    });
    await Promise.all(jobs);

    const charset = doc.createElement('meta');
    charset.setAttribute('charset', 'utf-8');
    copy.querySelectorAll('meta[charset], meta[http-equiv="Content-Type" i]').forEach((node) => node.remove());
    copy.querySelector('head')?.prepend(charset);
    const html = `<!DOCTYPE html>\n<!-- ${doc.URL.replace(/--/g, '%2D%2D')} -->\n${copy.outerHTML}`;
    return {
      skipped,
      title: doc.title || new URL(doc.URL).hostname,
      text: format === 'html' ? html : mhtml(doc.URL, doc.title, html, [...parts.values()]),
    };
  }

  root.KuytuCapture = { capture };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.KuytuCapture;
})(typeof globalThis !== 'undefined' ? globalThis : this);
