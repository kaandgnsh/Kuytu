/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Applies the look of a site: dark pages, a font, an own style sheet and the video speed.
 *
 * Dark pages: the page keeps its style sheets and its markup. For each sheet with colors there is a
 * second, constructed sheet with the same selectors and dark colors, after all sheets of the page.
 * The work is done once per sheet and before the next frame is drawn, so nothing flashes and
 * scrolling costs nothing. No filter is used, so pictures, videos, maps and canvases stay as they are. */
(() => {
  const read = () => JSON.parse(browser.kuytuLook.settings());
  let settings = read();

  /* ---- Colors ---- */

  const colorProbe = document.createElementNS('http://www.w3.org/1999/xhtml', 'canvas').getContext('2d');
  const parsed = new Map();

  /* [red, green, blue, alpha] of a color with a fixed value, or null. */
  function parse(text) {
    if (parsed.has(text)) return parsed.get(text);
    let result = null;
    if (/^(#|rgb|hsl|hwb|[a-z]+$)/i.test(text)) {
      // An invalid color leaves the old one in place, so two different ones tell them apart.
      const tries = ['#010203', '#030201'].map((start) => {
        colorProbe.fillStyle = start;
        colorProbe.fillStyle = text;
        return colorProbe.fillStyle;
      });
      if (tries[0] === tries[1]) {
        const hex = tries[0].match(/^#(..)(..)(..)$/);
        const rgba = tries[0].match(/^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/);
        result = hex ? [...hex.slice(1).map((part) => parseInt(part, 16)), 1] : rgba && rgba.slice(1).map(Number);
      }
    }
    parsed.set(text, result);
    return result;
  }

  const lightness = (color) => KuytuDarkColors.toOklab(color.slice(0, 3))[0];
  const quote = (text) => `"${text.replace(/["\\]/g, '\\$&').replace(/\n/g, '\\a ')}"`;

  function newSheet(text) {
    const sheet = new CSSStyleSheet({ media: 'screen' });
    if (text) sheet.replaceSync(text);
    return sheet;
  }

  /* ---- Dark form of style rules ---- */

  const variables = new Set();
  const references = new Map();
  let colors;
  // The dark text of a rule; a rule of the page is read once.
  let ruleTexts = new WeakMap();

  const COLORFUL = /color|background|border|fill|stroke|shadow|outline|rule|decoration|--/;
  const HANDLED = /^--|color$|^fill$|^stroke$|shadow$|^background-image$/;

  /* [name, value] pairs of a declaration block; a semicolon can also be inside brackets or quotes. */
  const declarationPairs = (text) => [...text.matchAll(/([\w-]+):\s*((?:[^;"'(]|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\((?:[^()"]|"(?:\\.|[^"\\])*"|\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))*\))+)/g)]
    .map(([, name, value]) => [name, value.replace(/\s*!important\s*$/, '').trim(), /!important\s*$/.test(value)]);

  function declarations(style, selector, base, important = false) {
    const text = style.cssText;
    if (!COLORFUL.test(text)) return '';
    let out = '';
    const add = (declaration, strong) => {
      if (declaration) out += `${declaration}${strong || important ? ' !important' : ''};`;
    };
    if (text.includes('var(')) {
      for (const [name, value, strong] of declarationPairs(text)) {
        if (value.includes('var(')) add(colors.shorthand(name, value), strong);
      }
    }
    for (let i = 0; i < style.length; i += 1) {
      const name = style[i];
      if (!HANDLED.test(name)) continue;
      let value = style.getPropertyValue(name).trim();
      if (!value) continue;
      // A constructed sheet has no address of its own.
      if (base && value.includes('url(')) value = value.replace(/url\("((?!data:)[^"]+)"\)/g, (all, url) => `url("${URL.parse(url, base)?.href ?? url}")`);
      add(name.startsWith('--') ? colors.custom(name, value) : colors.longhand(name, value, selector), style.getPropertyPriority(name));
    }
    return out;
  }

  /* Learn which custom properties are one color. */
  function learn(rules) {
    for (const rule of rules) {
      if (ruleTexts.has(rule)) continue;
      if (rule.style?.cssText.includes('--')) {
        for (const [name, value] of declarationPairs(rule.style.cssText)) {
          if (!name.startsWith('--') || variables.has(name)) continue;
          const other = value.match(/^var\((--[\w-]+)/)?.[1];
          if (other) references.set(name, other);
          else if (KuytuDarkColors.parts(value).length === 1 && colors.isColor(value)) variables.add(name);
        }
      }
      if (rule.cssRules) learn(rule.cssRules);
    }
  }

  function ruleText(rule, base) {
    const known = ruleTexts.get(rule);
    if (known !== undefined) return known;
    let out = '';
    if (rule.type === 7) {
      // Later keyframes with the same name replace the earlier ones, so all of them are needed.
      const frames = [...rule.cssRules].map((frame) => `${frame.keyText}{${frame.style.cssText};${declarations(frame.style, '', base)}}`);
      if (COLORFUL.test(rule.cssText)) out = `@keyframes ${CSS.escape(rule.name)}{${frames.join('')}}`;
    } else if (rule.type === 4 && /^\s*print\s*$/.test(rule.media.mediaText)) {
      out = '';
    } else if (rule.cssRules || rule.style) {
      const inner = (rule.type !== 5 && rule.style ? declarations(rule.style, rule.selectorText ?? '', base) : '')
        + (rule.cssRules ? [...rule.cssRules].map((child) => ruleText(child, base)).join('') : '');
      if (inner && rule.type !== 5) {
        const head = rule.selectorText ?? (rule.type === 4 ? `@media ${rule.media.mediaText}` : rule.cssText.slice(0, Math.max(0, rule.cssText.indexOf('{'))));
        // Declarations after a nested rule have no selector and no brackets of their own.
        out = rule.selectorText === undefined && !rule.cssRules ? inner : `${head}{${inner}}`;
      }
    }
    ruleTexts.set(rule, out);
    return out;
  }

  /* The style sheets of other hosts, read once through the browser. */
  const foreign = new WeakMap();

  /* [{ rules, base, conditions }] of a sheet and its imports, or null while it loads. */
  function sheetParts(sheet, conditions = []) {
    let rules;
    try {
      rules = sheet.cssRules;
    } catch (error) {
      if (!foreign.has(sheet)) {
        const text = browser.kuytuLook.sheetText(sheet);
        if (!text) return null;
        foreign.set(sheet, JSON.parse(text).map((part) => ({ ...part, sheet: newSheet(part.text) })));
      }
      return foreign.get(sheet).map((part) => ({ rules: part.sheet.cssRules, base: part.base, conditions: [...conditions, ...part.conditions] }));
    }
    const list = [];
    for (const rule of rules) {
      if (rule.type !== 3) {
        // Imports come first.
        if (rule.type === 0) continue;
        break;
      }
      if (!rule.styleSheet) continue;
      const around = [...conditions];
      if (rule.media.mediaText) around.push(`@media ${rule.media.mediaText}`);
      if (rule.supportsText) around.push(`@supports ${rule.supportsText}`);
      if (rule.layerName !== null) around.push(`@layer ${rule.layerName}`);
      const parts = sheetParts(rule.styleSheet, around);
      if (!parts) return null;
      list.push(...parts);
    }
    list.push({ rules, base: sheet.href, conditions });
    return list;
  }

  /* ---- One document or shadow root ---- */

  const roots = new Map();
  const ours = new WeakSet();
  const sharedMirrors = new Map();
  const MAX_INLINE = 1500;

  class Root {
    constructor(node) {
      this.node = node;
      this.mirrors = new Map();
      this.inline = newSheet();
      this.attributes = newSheet();
      this.seen = new Set();
      this.inlineCount = 0;
      ours.add(this.inline).add(this.attributes);
      this.added = [node];
      this.observer = new MutationObserver((records) => {
        for (const { type, target, addedNodes } of records) {
          if (type === 'attributes') this.added.push(target);
          else if (type === 'characterData') { if (target.parentNode?.localName !== 'style') continue; }
          else for (const child of addedNodes) if (child.nodeType === 1) this.added.push(child);
        }
        schedule();
      });
      this.observer.observe(node, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'bgcolor', 'media', 'disabled', 'src'] });
    }

    stop() {
      this.observer.disconnect();
      const rest = [...this.node.adoptedStyleSheets].filter((sheet) => !ours.has(sheet));
      if (rest.length !== this.node.adoptedStyleSheets.length) this.node.adoptedStyleSheets = rest;
    }

    /* Bring the dark sheets up to date with the sheets of the page. */
    updateSheets() {
      const adopted = [...this.node.adoptedStyleSheets];
      const pageAdopted = adopted.filter((sheet) => !ours.has(sheet));
      const wanted = [];
      const work = [];
      for (const sheet of [...this.node.styleSheets, ...pageAdopted]) {
        if (sheet.disabled) continue;
        const parts = sheetParts(sheet);
        if (!parts) {
          waiting = true;
          continue;
        }
        const media = sheet.media?.mediaText ?? '';
        const key = `${media}|${parts.map((part) => part.rules.length)}|${generation}`;
        const old = this.mirrors.get(sheet);
        if (old?.key !== key) work.push([sheet, parts, media, key]);
        wanted.push(sheet);
      }
      const before = variables.size;
      for (const [, parts] of work) for (const { rules } of parts) learn(rules);
      for (let more = true; more;) {
        more = false;
        for (const [name, other] of references) {
          if (!variables.has(other)) continue;
          variables.add(name);
          references.delete(name);
          more = true;
        }
      }
      if (variables.size > before && before) {
        // Rules that were read before can use the new names.
        ruleTexts = new WeakMap();
        sharedMirrors.clear();
        generation += 1;
        schedule();
      }
      for (const [sheet, parts, media, key] of work) {
        let text = '';
        for (const { rules, base, conditions } of parts) {
          const inner = [...rules].map((rule) => ruleText(rule, base)).join('');
          if (inner) text += `${conditions.map((condition) => `${condition}{`).join('')}${inner}${'}'.repeat(conditions.length)}`;
        }
        if (text && media) text = `@media ${media}{${text}}`;
        // Components repeat the same sheet in each of their shadow roots.
        let mirror = this.node === document ? this.mirrors.get(sheet)?.mirror : sharedMirrors.get(text);
        if (!mirror) ours.add(mirror = newSheet());
        if (this.node !== document) sharedMirrors.set(text, mirror);
        mirror.replaceSync(text);
        this.mirrors.set(sheet, { key, mirror });
      }
      const next = [...pageAdopted, ...(this.node === document ? [baseSheet] : []), this.attributes, this.inline,
        ...wanted.map((sheet) => this.mirrors.get(sheet).mirror), ...(this.node === document ? [ownSheet] : [])];
      if (next.length !== adopted.length || next.some((sheet, i) => sheet !== adopted[i])) this.node.adoptedStyleSheets = next;
    }

    addOnce(sheet, selector, body) {
      const text = body && `${selector}{${body}}`;
      if (!text || this.seen.has(text)) return;
      this.seen.add(text);
      sheet.insertRule(text, sheet.cssRules.length);
    }

    /* Colors that are not in a style sheet: style and color attributes, and drawings in the page. */
    updateElements() {
      const added = this.added.splice(0);
      const starts = added.length > 40 ? [this.node] : new Set(added);
      for (const start of starts) {
        if (!start.isConnected) continue;
        const found = [...start.querySelectorAll('[style], [bgcolor], font[color], body[text], svg, img')];
        if (start.nodeType === 1) found.push(start);
        for (const element of found) this.updateElement(element);
        const custom = document.evaluate("descendant-or-self::*[contains(local-name(), '-')]", start, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
        for (let i = 0; i < custom.snapshotLength; i += 1) hosts.add(custom.snapshotItem(i));
      }
    }

    updateElement(element) {
      const style = element.getAttribute('style');
      if (style && COLORFUL.test(style) && !this.seen.has(style)) {
        if (this.inlineCount > MAX_INLINE) {
          // An animation writes a new value in each frame; only what is in use counts.
          this.inline.replaceSync('');
          this.seen.clear();
          this.inlineCount = 0;
          this.added.push(this.node);
        }
        this.seen.add(style);
        this.inlineCount += 1;
        // Weaker than each !important of the page, stronger than all other rules, like a style attribute.
        this.addOnce(this.inline, `:where([style=${quote(style)}])`, declarations(element.style, element.localName, null, true));
      }
      for (const [name, property] of [['bgcolor', 'background-color'], ['color', 'color'], ['text', 'color']]) {
        const value = element.getAttribute(name);
        const color = value && parse(/^[\da-f]{6}$/i.test(value) ? `#${value}` : value.toLowerCase());
        if (color) this.addOnce(this.attributes, `:where([${name}=${quote(value)}])`, colors.longhand(property, `rgba(${color.join(', ')})`));
      }
      if (element.localName === 'svg') this.updateDrawing(element);
      else if (element.localName === 'img') checkPicture(this, element);
    }

    /* A small drawing is an icon with the color of the text. A large one is a picture. */
    updateDrawing(svg) {
      if (svg.ownerSVGElement) return;
      const box = svg.getAttribute('viewBox');
      const [, , width, height] = (box ?? '').split(/[\s,]+/).map(Number);
      const size = svg.getBoundingClientRect();
      if (!(size.width ? size.height <= 64 && size.width <= 320 : height <= 64 && width <= 320)) return;
      const selector = box ? `svg[viewBox=${quote(box)}]` : svg.hasAttribute('width') ? `svg[width=${quote(svg.getAttribute('width'))}]` : '';
      if (!selector) return;
      this.addOnce(this.attributes, `:where(${selector})`, `fill:${colors.shade('text', '#000')}`);
      for (const part of [svg, ...svg.querySelectorAll('[fill], [stroke]')]) {
        for (const name of ['fill', 'stroke']) {
          const value = part.getAttribute(name);
          if (value && parse(value.toLowerCase())) this.addOnce(this.attributes, `:where(${selector}[${name}=${quote(value)}], ${selector} [${name}=${quote(value)}])`, `${name}:${colors.shade('text', value.toLowerCase())}`);
        }
      }
    }
  }

  /* A dark logo with a clear background was made for a white page. */
  let pictureChecks = 0;
  function checkPicture(root, image) {
    const { width, height } = image;
    if (!image.complete || !image.naturalWidth || !width || height > 120 || width > 400 || width * height < 120
      || image.src.length > 4000 || /\.jpe?g($|\?)/i.test(image.src) || pictureChecks > 80) return;
    const selector = `:where(img[src=${quote(image.getAttribute('src') ?? '')}])`;
    if (root.seen.has(selector)) return;
    root.seen.add(selector);
    pictureChecks += 1;
    const SIZE = 24;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    let data;
    try {
      context.drawImage(image, 0, 0, SIZE, SIZE);
      ({ data } = context.getImageData(0, 0, SIZE, SIZE));
    } catch (error) {
      return;
    }
    let clear = 0;
    let solid = 0;
    let dark = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 40) clear += 1;
      else if (data[i + 3] > 120) {
        solid += 1;
        const [l, a, b] = KuytuDarkColors.toOklab([data[i], data[i + 1], data[i + 2]]);
        if (l < 0.45 && Math.hypot(a, b) < 0.06) dark += 1;
      }
    }
    if (clear > SIZE * SIZE * 0.15 && solid && dark / solid > 0.75) root.addOnce(root.attributes, selector, 'filter:invert(1) hue-rotate(180deg)');
  }

  /* ---- When to work ---- */

  const scheme = matchMedia('(prefers-color-scheme: dark)');
  const isPage = /^(text\/html|application\/xhtml\+xml)$/.test(document.contentType);
  const baseSheet = newSheet(':root{color-scheme:dark !important}');
  const ownSheet = newSheet();
  ours.add(baseSheet).add(ownSheet);
  const hosts = new Set();
  let running = false;
  let ownTheme = false;
  let decided = false;
  let planned = 0;
  let waiting = false;
  let generation = 0;

  const wanted = () => isPage && (settings.site.dark ?? (settings.mode !== 'off' && scheme.matches));

  /* Whether the page itself is dark, measured without the dark sheets. */
  function isDarkPage() {
    const sheets = [...document.adoptedStyleSheets].filter((sheet) => ours.has(sheet) && sheet !== ownSheet);
    for (const sheet of sheets) sheet.disabled = true;
    try {
      const background = (element) => {
        const color = parse(getComputedStyle(element).backgroundColor);
        return color && color[3] > 0.5 ? lightness(color) : null;
      };
      const page = background(document.body) ?? background(document.documentElement);
      const votes = page === null ? [] : [page, page];
      for (const [x, y] of [[0.5, 0.1], [0.15, 0.5], [0.5, 0.5], [0.85, 0.5], [0.5, 0.9]]) {
        for (const element of document.elementsFromPoint(innerWidth * x, innerHeight * y)) {
          if (/^(img|video|canvas|iframe|picture|svg|object|embed)$/i.test(element.localName)) break;
          const value = background(element);
          if (value === null) continue;
          votes.push(value);
          break;
        }
      }
      if (votes.length) return votes.filter((value) => value < 0.45).length > votes.length / 2;
      // Without a background the color of the text tells what the page expects behind it.
      const text = parse(getComputedStyle(document.body).color);
      return Boolean(text) && lightness(text) > 0.65;
    } finally {
      for (const sheet of sheets) sheet.disabled = false;
    }
  }

  function decide() {
    if (!document.body) return;
    decided = true;
    const own = isDarkPage();
    if (own === ownTheme) return;
    ownTheme = own;
    if (own) stopRoots();
    else schedule();
  }

  function stopRoots() {
    for (const root of roots.values()) root.stop();
    roots.clear();
    hosts.clear();
    applyOwnSheet();
  }

  function work() {
    planned = 0;
    if (!running) return;
    if (!decided && document.body?.firstElementChild) decide();
    if (ownTheme) return;
    waiting = false;
    if (!roots.has(document)) roots.set(document, new Root(document));
    for (const [node, root] of roots) {
      if (node !== document && !node.host.isConnected) {
        root.stop();
        roots.delete(node);
        continue;
      }
      root.updateSheets();
      root.updateElements();
    }
    for (const host of hosts) {
      const shadow = host.openOrClosedShadowRoot;
      if (!host.isConnected) hosts.delete(host);
      else if (shadow && !roots.has(shadow)) {
        // shortcut: only custom elements are searched for a shadow root; search all elements when a site needs it.
        hosts.delete(host);
        const root = new Root(shadow);
        roots.set(shadow, root);
        root.updateSheets();
        root.updateElements();
      }
    }
    // Until the page is complete, look again before each frame: a sheet can arrive at any time.
    if (waiting || document.readyState !== 'complete') schedule();
  }

  function schedule() {
    if (running && !planned) planned = requestAnimationFrame(work);
  }

  function start() {
    if (running) return;
    running = true;
    decided = false;
    ownTheme = false;
    pictureChecks = 0;
    ruleTexts = new WeakMap();
    sharedMirrors.clear();
    colors = KuytuDarkColors.create({ parse, variables, accent: settings.accent });
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, baseSheet];
    if (document.documentElement) work();
    else schedule();
  }

  function stop() {
    if (!running) return;
    running = false;
    cancelAnimationFrame(planned);
    planned = 0;
    stopRoots();
    document.adoptedStyleSheets = [...document.adoptedStyleSheets].filter((sheet) => sheet !== baseSheet);
  }

  // A page can change to its own dark theme with a class or an attribute of its root.
  const THEME = /dark|light|night|day|theme|mode|scheme|color/i;
  let themeTimer = 0;
  const themeObserver = new MutationObserver((records) => {
    const changed = records.some(({ target, attributeName, oldValue }) => {
      if (attributeName !== 'class') return THEME.test(attributeName) || THEME.test(`${oldValue}${target.getAttribute(attributeName)}`);
      const now = new Set(target.className.split?.(/\s+/));
      const before = new Set((oldValue ?? '').split(/\s+/));
      return [...now.symmetricDifference(before)].some((name) => THEME.test(name));
    });
    if (!changed || !running || !decided) return;
    clearTimeout(themeTimer);
    themeTimer = setTimeout(() => running && decide(), 50);
  });
  const watchTheme = () => {
    themeObserver.disconnect();
    for (const element of [document.documentElement, document.body]) {
      if (element) themeObserver.observe(element, { attributes: true, attributeOldValue: true });
    }
  };

  /* ---- Font and own style sheet ---- */

  const ICONS = ['pre', 'code', 'kbd', 'samp', 'tt', 'i', 'svg', 'svg *', 'pre *', 'code *', '[aria-hidden="true"]', '[class*="icon" i]', '[class*="symbol" i]',
    '[class*="fa-" i]', '[class*="glyph" i]', '[class*="math" i]', '[class*="katex" i]', '[class*="katex" i] *'].join(', ');

  function applyOwnSheet() {
    const { font, css } = settings.site;
    const family = font && (/^(serif|sans-serif|monospace|system-ui)$/.test(font) ? font : quote(font));
    ownSheet.replaceSync(`${family ? `body, body :not(${ICONS}){font-family:${family} !important}` : ''}\n${css ?? ''}`);
    const used = [...document.adoptedStyleSheets];
    const needed = Boolean(font || css);
    if (needed === used.includes(ownSheet)) return;
    document.adoptedStyleSheets = needed ? [...used, ownSheet] : used.filter((sheet) => sheet !== ownSheet);
  }

  /* ---- Video speed ---- */

  // The user can choose another speed in the player of the page; that choice counts for the page.
  let chosen = null;
  let changing = false;
  const speed = () => chosen ?? settings.site.speed ?? 1;

  function applySpeed(media) {
    if (media.localName !== 'video' || (chosen ?? settings.site.speed) === undefined || media.playbackRate === speed()) return;
    changing = true;
    media.playbackRate = speed();
    // The event of this change comes later.
    setTimeout(() => { changing = false; }, 100);
  }

  function onMedia({ type, target }) {
    if (target.localName !== 'video') return;
    if (type !== 'ratechange') applySpeed(target);
    else if (!changing && settings.site.speed && target.currentTime > 0.5 && !target.paused) chosen = target.playbackRate;
  }
  // Media events do not bubble, but the capture phase sees them.
  for (const type of ['loadedmetadata', 'play', 'ratechange']) document.addEventListener(type, onMedia, true);

  /* ---- Start and changes ---- */

  function update() {
    const before = settings;
    settings = read();
    if (before.site.speed !== settings.site.speed) {
      chosen = null;
      for (const video of document.querySelectorAll('video')) {
        if (settings.site.speed || before.site.speed) {
          settings.site.speed ??= 1;
          applySpeed(video);
        }
      }
    }
    applyOwnSheet();
    if (String(before.accent) !== String(settings.accent)) stop();
    if (wanted()) start();
    else stop();
  }

  scheme.addEventListener('change', update);
  browser.kuytuLook.onChanged.addListener(update);
  window.addEventListener('pageshow', (event) => event.persisted && update());
  document.addEventListener('DOMContentLoaded', () => {
    watchTheme();
    if (running && isPage) decide();
  });
  window.addEventListener('load', () => {
    if (!running) return;
    schedule();
    setTimeout(() => running && decide(), 300);
  });
  // A late style sheet or picture.
  document.addEventListener('load', ({ target }) => {
    if (!running || ownTheme) return;
    if (target.localName === 'img') roots.get(document)?.added.push(target);
    if (/^(img|link|style)$/.test(target.localName)) schedule();
  }, true);

  // The panel asks what this page is like.
  browser.runtime.onMessage.addListener((message) => {
    if (message?.type !== 'kuytu-look-state' || window !== window.top) return undefined;
    return Promise.resolve({ own: running && ownTheme, dark: running && !ownTheme });
  });

  if (settings.site.font || settings.site.css) applyOwnSheet();
  if (wanted()) start();
})();
