/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* The part of KuytuLook.sys.mjs in the page: dark pages, a font, an own style sheet and the
 * video speed. It runs as an actor of the browser, so it can read the style sheets of all hosts.
 *
 * Dark pages: the page keeps its style sheets and its markup. For each sheet with colors there is a
 * second, constructed sheet with the same selectors and dark colors, after all sheets of the page.
 * The work is done once per sheet and before the next frame is drawn, so nothing flashes and
 * scrolling costs nothing. No filter is used, so pictures, videos, maps and canvases stay as they are. */
import { create, parts as valueParts, toOklab } from "chrome://browser/content/kuytu-dark-colors.sys.mjs";

const SHARED = "kuytu:look";
const { cpmm } = Services;

/** The settings for a page. They belong to the site in the address bar, also in frames of other sites. */
function settingsFor(window) {
  const { mode = "off", accent, sites, temporary } = cpmm.sharedData.get(SHARED) ?? {};
  const isPrivate = window.browsingContext.usePrivateBrowsing;
  const frames = window.location.ancestorOrigins;
  const host = URL.parse(frames?.length ? frames[frames.length - 1] : window.location.href)?.hostname.replace(/^www\./, "");
  return { mode, accent: isPrivate ? null : accent, site: { ...(isPrivate ? temporary : sites)?.[host] } };
}

const parsed = new Map();

/** [red, green, blue, alpha] of a color with a fixed value, or null. */
function parse(text) {
  if (!parsed.has(text)) {
    const color = InspectorUtils.colorToRGBA(text);
    if (parsed.size > 5000) parsed.clear();
    parsed.set(text, color && [color.r, color.g, color.b, color.a]);
  }
  return parsed.get(text);
}

const lightness = color => toOklab(color.slice(0, 3))[0];
const quote = text => `"${text.replace(/["\\]/g, "\\$&").replace(/\n/g, "\\a ")}"`;

/** Look after one document. Returns what the actor calls later. */
function follow(window) {
  const { document } = window;
  let settings = settingsFor(window);

  function newSheet(text) {
    const sheet = new window.CSSStyleSheet({ media: "screen" });
    if (text) sheet.replaceSync(text);
    return sheet;
  }

  /* ---- Dark form of style rules ---- */

  const variables = new Set();
  const references = new Map();
  let colors;
  // It grows when all dark texts must be written again.
  let generation = 0;

  const COLORFUL = /color|background|border|fill|stroke|shadow|outline|rule|decoration|--|\ball:/;
  const LONGHAND = /color$|^fill$|^stroke$|shadow$|^background-image$/;

  /* [name, value, important] of a declaration block; a semicolon can also be inside brackets or quotes. */
  const declarationPairs = (text) => [...text.matchAll(/([\w-]+):\s*((?:[^;"'(]|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\((?:[^()"]|"(?:\\.|[^"\\])*"|\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))*\))+)/g)]
    .map(([, name, value]) => [name, value.replace(/\s*!important\s*$/, "").trim(), /!important\s*$/.test(value)]);

  function darkDeclarations(pairs, selector, important = false) {
    let out = "";
    // The background of an icon that is cut out with a mask is the color of the icon.
    const isIcon = pairs.some(([name, value]) => /^mask(-image)?$/.test(name) && value.includes("url("));
    for (const [name, value, strong] of pairs) {
      const one = isIcon && /^background(-color)?$/.test(name) && colors.isColor(value) ? `background-color:${colors.shade("text", value)}` : name.startsWith("--") ? colors.custom(name, value) : LONGHAND.test(name) && colors.longhand(name, value, selector);
      for (const dark of one ? [one] : colors.shorthand(name, value)) out += `${dark}${strong || important ? " !important" : ""};`;
    }
    return out;
  }

  const readStyle = (style, base, text = style.cssText) => {
    if (!COLORFUL.test(text)) return [];
    // A constructed sheet has no address of its own.
    return declarationPairs(base && text.includes("url(")
      ? text.replace(/url\("((?!data:)[^"]+)"\)/g, (all, url) => `url("${URL.parse(url, base)?.href ?? url}")`) : text);
  };

  /* What the text of a rule does not hold must be measured on an element of the page. "lost": a shorthand
   * with a variable loses its value when a later line sets one part of it. "mask": the color of an icon
   * that is cut out with a mask can be in another rule. */
  const questionOf = (text) => /background-(color|image): *(;|$)/.test(text) ? "lost"
    : /\bmask(-image)?: *(;|$|[^;]*(url|var)\()/.test(text) && !/background(-color)?: *[^; ]/.test(text) ? "mask" : "";
  const SELECTORS = /(?:[^,()]|\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))+/g;
  const PSEUDO = /::?(before|after)\s*$/;

  /* What a rule of the page says. It is read once, because each look at a rule from here is slow. */
  const known = new WeakMap();
  function read(rule, base) {
    let node = known.get(rule);
    if (node) return node;
    const { type, cssRules, selectorText: selector } = rule;
    node = { type, selector, pairs: [], children: null, head: selector, learned: false, dark: "", generation: -1 };
    known.set(rule, node);
    if (type === 5 || (type === 4 && /^\s*print\s*$/.test(rule.media.mediaText))) return node;
    if (type === 7) {
      node.head = `@keyframes ${window.CSS.escape(rule.name)}`;
      // Later keyframes with the same name replace the earlier ones, so all of them are needed.
      node.frames = [...cssRules].map(({ keyText, style }) => ({ keyText, text: style.cssText, pairs: readStyle(style, base) }));
      return node;
    }
    if (rule.style) {
      const text = rule.style.cssText;
      node.pairs = readStyle(rule.style, base, text);
      node.question = questionOf(text);
    }
    if (cssRules?.length) node.children = [...cssRules].map((child) => read(child, base));
    // Declarations after a nested rule have no selector and no brackets of their own.
    if (selector === undefined && cssRules) node.head = type === 4 ? `@media ${rule.media.mediaText}` : rule.cssText.split("{", 1)[0];
    return node;
  }

  /* Learn which custom properties are one color. */
  function learn(node) {
    if (node.learned) return;
    node.learned = true;
    for (const [name, value] of node.pairs) {
      if (!name.startsWith("--") || variables.has(name)) continue;
      const other = value.match(/^var\((--[\w-]+)/)?.[1];
      if (other) references.set(name, other);
      else if (valueParts(value).length === 1 && colors.isColor(value)) variables.add(name);
    }
    node.children?.forEach(learn);
  }

  function darkText(node) {
    if (node.generation === generation) return node.dark;
    node.generation = generation;
    if (node.frames) {
      node.dark = node.frames.some(({ pairs }) => pairs.length)
        ? `${node.head}{${node.frames.map(({ keyText, text, pairs }) => `${keyText}{${text};${darkDeclarations(pairs, "")}}`).join("")}}` : "";
      return node.dark;
    }
    const inner = darkDeclarations(node.pairs, node.selector ?? "") + (node.children?.map(darkText).join("") ?? "");
    node.dark = inner && node.head ? `${node.head}{${inner}}` : inner;
    return node.dark;
  }

  /* [{ rules, base, conditions }] of a sheet and its imports, or null while it loads. */
  function sheetParts(sheet, conditions = []) {
    let rules;
    try {
      rules = sheet.cssRules;
    } catch (error) {
      return null;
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
      this.rules = [];
      this.pictures = [];
      this.questions = [];
      this.open = [];
      this.pause = 500;
      this.measured = newSheet();
      this.inlineCount = 0;
      ours.add(this.inline).add(this.attributes).add(this.measured);
      this.added = [node];
      for (const element of node.querySelectorAll("*")) if (element.openOrClosedShadowRoot) hosts.add(element);
      this.observer = new window.MutationObserver((records) => {
        for (const { type, target, addedNodes } of records) {
          if (type === "attributes") this.added.push(target);
          else for (const child of addedNodes) if (child.nodeType === 1) this.added.push(child);
        }
        schedule();
      });
      this.observer.observe(node, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "bgcolor", "media", "disabled", "src"] });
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
        const media = sheet.media?.mediaText ?? "";
        const key = `${media}|${parts.map((part) => part.rules.length)}|${generation}`;
        const old = this.mirrors.get(sheet);
        if (old?.key !== key) work.push([sheet, parts.map(({ rules, base, conditions }) => ({ conditions, nodes: [...rules].map((rule) => read(rule, base)) })), media, key]);
        wanted.push(sheet);
      }
      const before = variables.size;
      for (const [, parts] of work) for (const { nodes } of parts) nodes.forEach(learn);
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
        sharedMirrors.clear();
        generation += 1;
        schedule();
      }
      for (const [sheet, parts, media, key] of work) {
        let text = "";
        for (const { nodes, conditions } of parts) {
          for (const node of nodes) this.ask(node);
          const inner = nodes.map(darkText).join("");
          if (inner) text += `${conditions.map((condition) => `${condition}{`).join("")}${inner}${"}".repeat(conditions.length)}`;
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
        ...wanted.map((sheet) => this.mirrors.get(sheet).mirror), this.measured, ...(this.node === document ? [ownSheet] : [])];
      if (next.length !== adopted.length || next.some((sheet, i) => sheet !== adopted[i])) this.node.adoptedStyleSheets = next;
    }

    ask(node) {
      if (node.question && node.selector && !this.seen.has(node)) {
        this.seen.add(node);
        for (const one of node.selector.match(SELECTORS) ?? []) {
          const pseudo = one.match(PSEUDO)?.[1];
          const base = one.replace(PSEUDO, (all, name, at) => (/(^|[\s>+~])$/.test(one.slice(0, at)) ? "*" : ""));
          this.questions.push({ kind: node.question, selector: one.trim(), base, pseudo: pseudo && `::${pseudo}` });
        }
      }
      // A nested rule has a selector that is valid only inside its parent.
      if (!node.selector) node.children?.forEach((child) => this.ask(child));
    }

    /* The dark declaration that the elements of a rule need, or null if there is no such element yet, and whether all of them need it. */
    answer({ kind, base, pseudo }) {
      let found;
      try {
        found = this.node.querySelectorAll(base);
      } catch (error) {
        return ["", false];
      }
      const votes = new Map();
      for (let i = 0; i < Math.min(found.length, 12); i++) {
        const style = window.getComputedStyle(found[i], pseudo);
        const color = style.backgroundColor;
        const image = style.backgroundImage;
        const rgb = parse(color);
        let dark = "";
        if (kind === "mask") {
          if (rgb?.[3] && style.maskImage.includes("url(")) dark = `background-color:${colors.shade("text", color)}`;
        } else {
          if (rgb?.[3] > 0.5) dark = colors.longhand("background-color", color);
          if (image.includes("gradient(")) dark += `;${colors.longhand("background-image", image)}`;
        }
        votes.set(dark, (votes.get(dark) ?? 0) + 1);
      }
      if (!found.length) return [null, false];
      // A stronger rule sets the color of a special icon. Different backgrounds come from a variable of each element.
      if (kind === "lost") return [votes.size === 1 ? [...votes.keys()][0] : "", false];
      return [[...votes].sort((a, b) => b[1] - a[1])[0][0], votes.size === 1];
    }

    updateMeasured(end, grown) {
      while (this.questions.length && ChromeUtils.now() < end) {
        const question = this.questions.shift();
        const [dark, all] = this.answer(question);
        if (dark === null) this.open.push(question);
        // The color of an icon can be in a rule with a stronger selector than the one of its mask.
        else this.addOnce(this.measured, all && question.kind === "mask" ? `${question.base.trim()}:not(#_)${question.pseudo ?? ""}` : question.selector, dark);
      }
      if (this.questions.length) schedule();
      if (!grown || this.timer || !(this.open.length + this.questions.length)) return;
      // A menu can enter the page later. To ask again takes time, so the pauses become longer.
      this.timer = window.setTimeout(() => {
        this.timer = 0;
        this.pause = Math.min(this.pause * 2, 8000);
        this.questions.push(...this.open.splice(0));
        schedule();
      }, this.pause);
    }

    /* Each selector names a tag outside :where(). Without one, the engine computes the style of the whole page again. */
    addOnce(sheet, selector, body) {
      const text = body && `${selector}{${body}}`;
      if (!text || this.seen.has(text)) return;
      this.seen.add(text);
      this.rules.push([sheet, text]);
    }

    /* Colors that are not in a style sheet: style and color attributes, and drawings in the page. */
    updateElements() {
      const added = new Set(this.added.splice(0));
      // The parser reports each element, so one look at everything is less work.
      const starts = added.size > (document.readyState === "loading" ? 40 : 1000) ? [this.node] : added;
      for (const start of starts) {
        if (!start.isConnected) continue;
        if (start.nodeType === 1) this.updateElement(start);
        for (const element of start.querySelectorAll("[style], [bgcolor], font[color], body[text], svg, img")) this.updateElement(element);
      }
      // Measuring and reading pictures take time, so a part of it per frame.
      const end = ChromeUtils.now() + 6;
      this.updateMeasured(end, added.size > 0);
      while (this.pictures.length && ChromeUtils.now() < end) checkPicture(this, this.pictures.shift());
      if (this.pictures.length) schedule();
      // A new rule makes the next measurement of an element slow, so all rules come last.
      for (const [sheet, text] of this.rules.splice(0)) sheet.insertRule(text, sheet.cssRules.length);
    }

    updateElement(element) {
      const tag = window.CSS.escape(element.localName);
      const style = element.getAttribute("style");
      const key = `${tag} ${style}`;
      if (style && COLORFUL.test(style) && !this.seen.has(key)) {
        if (this.inlineCount > MAX_INLINE) {
          // An animation writes a new value in each frame; only what is in use counts.
          this.inline.replaceSync("");
          this.seen.clear();
          this.inlineCount = 0;
          this.added.push(this.node);
        }
        this.seen.add(key);
        this.inlineCount += 1;
        // Weaker than each !important of the page, stronger than all other rules, like a style attribute.
        this.addOnce(this.inline, `${tag}:where([style=${quote(style)}])`, darkDeclarations(readStyle(element.style), element.localName, true));
      }
      for (const [name, property, only] of [["bgcolor", "background-color", tag], ["color", "color", "font"], ["text", "color", "body"]]) {
        const value = tag === only && element.getAttribute(name);
        const color = value && parse(/^[\da-f]{6}$/i.test(value) ? `#${value}` : value.toLowerCase());
        if (color) this.addOnce(this.attributes, `${tag}:where([${name}=${quote(value)}])`, colors.longhand(property, `rgba(${color.join(", ")})`));
      }
      if (element.localName === "svg") this.updateDrawing(element);
      else if (element.localName === "img") this.pictures.push(element);
    }

    /* A small drawing is an icon with the color of the text. A large one is a picture. */
    updateDrawing(svg) {
      if (svg.ownerSVGElement) return;
      const box = svg.getAttribute("viewBox");
      const [, , width, height] = (box ?? "").split(/[\s,]+/).map(Number);
      const size = svg.getBoundingClientRect();
      if (!(size.width ? size.height <= 64 && size.width <= 320 : height <= 64 && width <= 320)) return;
      const mark = box ? `[viewBox=${quote(box)}]` : svg.hasAttribute("width") ? `[width=${quote(svg.getAttribute("width"))}]` : "";
      if (!mark) return;
      this.addOnce(this.attributes, `svg:where(${mark})`, `fill:${colors.shade("text", "#000")}`);
      for (const part of [svg, ...svg.querySelectorAll("[fill], [stroke]")]) {
        for (const name of ["fill", "stroke"]) {
          const value = part.getAttribute(name);
          if (value && parse(value.toLowerCase())) this.addOnce(this.attributes, `${window.CSS.escape(part.localName)}:where(svg${mark}, svg${mark} *):where([${name}=${quote(value)}])`, `${name}:${colors.shade("text", value.toLowerCase())}`);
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
    const selector = `img:where([src=${quote(image.getAttribute("src") ?? "")}])`;
    if (root.seen.has(selector)) return;
    root.seen.add(selector);
    pictureChecks += 1;
    const SIZE = 48;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    const context = canvas.getContext("2d", { willReadFrequently: true });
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
    let black = 0;
    // A drawing has a few flat colors. A photo with round corners has many and must stay as it is.
    const tones = new Set();
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 40) clear += 1;
      else if (data[i + 3] > 120) {
        solid += 1;
        tones.add((data[i] >> 5 << 6) | (data[i + 1] >> 5 << 3) | (data[i + 2] >> 5));
        const light = (0.2126 * data[i] ** 2 + 0.7152 * data[i + 1] ** 2 + 0.0722 * data[i + 2] ** 2) / 65025;
        if (light < 0.125) dark += 1;
        if (light < 0.05) black += 1;
      }
    }
    if (clear > SIZE * SIZE * 0.15 && (dark > solid * 0.6 || black > solid * 0.3) && tones.size <= 16) root.addOnce(root.attributes, selector, "filter:invert(1) hue-rotate(180deg)");
  }

  /* ---- When to work ---- */

  const scheme = window.matchMedia("(prefers-color-scheme: dark)");
  const isPage = /^(text\/html|application\/xhtml\+xml)$/.test(document.contentType);
  const baseSheet = newSheet(":root{color-scheme:dark !important}");
  const ownSheet = newSheet();
  ours.add(baseSheet).add(ownSheet);
  const hosts = new Set();
  let running = false;
  let ownTheme = false;
  let decided = false;
  let planned = 0;
  let waiting = false;

  // A timer can end after the user has left the page.
  const isShown = () => window.windowGlobalChild?.isCurrentGlobal;
  const wanted = () => isPage && (settings.site.dark ?? (settings.mode !== "off" && scheme.matches));

  /* Whether the page itself is dark, measured without the dark sheets. */
  function isDarkPage() {
    const sheets = [...document.adoptedStyleSheets].filter((sheet) => ours.has(sheet) && sheet !== ownSheet);
    for (const sheet of sheets) sheet.disabled = true;
    try {
      const background = (element) => {
        const color = parse(window.getComputedStyle(element).backgroundColor);
        return color && color[3] > 0.5 ? lightness(color) : null;
      };
      const page = background(document.body) ?? background(document.documentElement);
      const samples = [];
      for (const [x, y] of [[0.5, 0.1], [0.15, 0.5], [0.5, 0.5], [0.85, 0.5], [0.5, 0.9]]) {
        for (const element of document.elementsFromPoint(window.innerWidth * x, window.innerHeight * y)) {
          if (/^(img|video|canvas|iframe|picture|svg|object|embed)$/i.test(element.localName)) break;
          const value = background(element);
          if (value === null) continue;
          samples.push(value);
          break;
        }
      }
      // If visible content sections are mostly light (e.g. a light landing page over a dark body), darken it.
      if (samples.length) {
        const darkSamples = samples.filter((value) => value < 0.45).length;
        if (darkSamples <= samples.length / 2) return false;
      }
      const votes = page === null ? samples : [page, page, ...samples];
      if (votes.length) return votes.filter((value) => value < 0.45).length > votes.length / 2;
      // Without a background the color of the text tells what the page expects behind it,
      // but only when the page itself actually opted into a dark color-scheme.
      const pageScheme = window.getComputedStyle(document.documentElement).colorScheme || "";
      if (!/\bdark\b/i.test(pageScheme)) return false;
      const text = parse(window.getComputedStyle(document.body).color);
      return Boolean(text) && lightness(text) > 0.65;
    } finally {
      for (const sheet of sheets) sheet.disabled = false;
    }
  }

  /* A measurement before all style sheets are there would draw the page without them.
   * Some links wait for a script or for another medium, and a blocked one never comes. */
  const failed = new WeakSet();
  const sheetsMissing = () => document.readyState !== "complete"
    && [...document.querySelectorAll('link[rel~="stylesheet" i][href]')].some((link) => !link.sheet && !link.disabled
      && !failed.has(link) && (!link.media || window.matchMedia(link.media).matches));

  function decide() {
    if (!document.body || !isShown()) return;
    decided = true;
    // Explicit per-site dark=true always darkens, even if the page declares a partial dark body/hero.
    const own = settings.site.dark === true ? false : isDarkPage();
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
    if (!running || !isShown()) return;
    if (ownTheme) return;
    waiting = sheetsMissing();
    // First, because a page with its own dark theme needs no dark sheets.
    if (!waiting && !decided && document.body?.firstElementChild) decide();
    if (ownTheme) return;
    if (!roots.has(document)) roots.set(document, new Root(document));
    for (const [node, root] of roots) {
      if (node !== document && !node.host.isConnected) {
        root.stop();
        roots.delete(node);
        continue;
      }
      root.updateSheets();
    }
    if (!waiting) for (const root of roots.values()) root.updateElements();
    for (const host of hosts) {
      // A component can be built before it enters the page.
      if (!host.isConnected) continue;
      hosts.delete(host);
      const shadow = host.openOrClosedShadowRoot;
      if (!shadow || shadow.isUAWidget() || roots.has(shadow)) continue;
      const root = new Root(shadow);
      roots.set(shadow, root);
      root.updateSheets();
      if (waiting) schedule();
      else root.updateElements();
    }
    // Until the page is complete, look again before each frame: a sheet can arrive at any time.
    if (waiting || document.readyState !== "complete") schedule();
  }

  function schedule() {
    if (running && !planned) planned = window.requestAnimationFrame(work);
  }

  function start() {
    if (running) return;
    running = true;
    decided = false;
    ownTheme = false;
    pictureChecks = 0;
    generation += 1;
    sharedMirrors.clear();
    // The engine then reports each new shadow root to the actor.
    document.devToolsAnonymousAndShadowEventsEnabled = true;
    colors = create({ parse, variables, accent: settings.accent });
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, baseSheet];
    if (document.documentElement) work();
    else schedule();
  }

  function stop() {
    if (!running) return;
    running = false;
    window.cancelAnimationFrame(planned);
    planned = 0;
    stopRoots();
    document.adoptedStyleSheets = [...document.adoptedStyleSheets].filter((sheet) => sheet !== baseSheet);
  }

  // A page can change to its own dark theme with a class or an attribute of its root.
  const THEME = /dark|light|night|day|theme|mode|scheme|color/i;
  let themeTimer = 0;
  const themeObserver = new window.MutationObserver((records) => {
    const changed = records.some(({ target, attributeName, oldValue }) => {
      if (attributeName !== "class") return THEME.test(attributeName) || THEME.test(`${oldValue}${target.getAttribute(attributeName)}`);
      const now = new Set(target.className.split?.(/\s+/));
      const before = new Set((oldValue ?? "").split(/\s+/));
      return [...now.symmetricDifference(before)].some((name) => THEME.test(name));
    });
    if (!changed || !running || !decided) return;
    window.clearTimeout(themeTimer);
    themeTimer = window.setTimeout(() => running && decide(), 50);
  });
  const watchTheme = () => {
    themeObserver.disconnect();
    for (const element of [document.documentElement, document.body]) {
      if (element) themeObserver.observe(element, { attributes: true, attributeOldValue: true });
    }
  };

  /* ---- Font and own style sheet ---- */

  const ICONS = `pre, pre *, code, code *, kbd, samp, tt, i, svg, svg *, [aria-hidden="true"], ${
    ["icon", "symbol", "fa-", "glyph", "math", "katex"].map(name => `[class*="${name}" i]`).join(", ")}, [class*="katex" i] *`;

  function applyOwnSheet() {
    const { font, css } = settings.site;
    const family = font && (/^(serif|sans-serif|monospace|system-ui)$/.test(font) ? font : quote(font));
    ownSheet.replaceSync(`${family ? `body, body :not(${ICONS}){font-family:${family} !important}` : ""}\n${css ?? ""}`);
    const used = [...document.adoptedStyleSheets];
    const needed = Boolean(font || css);
    if (needed === used.includes(ownSheet)) return;
    document.adoptedStyleSheets = needed ? [...used, ownSheet] : used.filter((sheet) => sheet !== ownSheet);
  }

  /* ---- Video speed ---- */

  // The user can choose another speed in the player of the page; that choice counts for the page.
  let chosen = null;
  let changing = false;

  function setSpeed(video, speed) {
    if (video.playbackRate === speed) return;
    changing = true;
    video.playbackRate = speed;
    // The event of this change comes later.
    window.setTimeout(() => { changing = false; }, 100);
  }

  function onMedia({ type, target }) {
    const { speed } = settings.site;
    if (target.localName !== "video" || !speed) return;
    if (type !== "ratechange") setSpeed(target, chosen ?? speed);
    else if (!changing && target.currentTime > 0.5 && !target.paused) chosen = target.playbackRate;
  }
  // Media events do not bubble, but the capture phase sees them.
  for (const type of ["loadedmetadata", "play", "ratechange"]) document.addEventListener(type, onMedia, true);

  /* ---- Start and changes ---- */

  function update() {
    const before = settings;
    settings = settingsFor(window);
    if (before.site.speed !== settings.site.speed) {
      chosen = null;
      for (const video of document.querySelectorAll("video")) setSpeed(video, settings.site.speed ?? 1);
    }
    applyOwnSheet();
    if (String(before.accent) !== String(settings.accent)) stop();
    if (wanted()) start();
    else stop();
  }

  scheme.addEventListener("change", update);
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    update();
    schedule();
  });
  document.addEventListener("DOMContentLoaded", () => {
    watchTheme();
    if (running && isPage && !sheetsMissing()) decide();
  });
  window.addEventListener("load", () => {
    if (!running) return;
    schedule();
    window.setTimeout(() => running && decide(), 300);
    window.setTimeout(() => { if (running && ownTheme) decide(); }, 1500);
  });
  // A late style sheet or picture.
  document.addEventListener("load", ({ target }) => {
    if (!running || ownTheme) return;
    if (target.localName === "img") roots.get(document)?.added.push(target);
    if (/^(img|link|style)$/.test(target.localName)) schedule();
  }, true);

  document.addEventListener("error", ({ target }) => {
    if (target.localName !== "link") return;
    failed.add(target);
    schedule();
  }, true);

  if (settings.site.font || settings.site.css) applyOwnSheet();
  if (wanted()) start();
  return {
    update,
    addHost(element) {
      if (!running || ownTheme) return;
      hosts.add(element);
      schedule();
    },
    state: () => ({ own: running && ownTheme, dark: running && !ownTheme }),
  };
}

const pages = new Set();
cpmm.sharedData.addEventListener("change", ({ changedKeys }) => {
  if (changedKeys.includes(SHARED)) for (const page of pages) page.update();
});

export class KuytuLookChild extends JSWindowActorChild {
  handleEvent({ type, composedTarget }) {
    if (type === "shadowrootattached") {
      this.page?.addHost(composedTarget);
      return;
    }
    const { document, contentWindow: window } = this;
    // Pages of the browser and of add-ons have their own look.
    if (this.page || !/^(https?|file)$/.test(document.nodePrincipal.scheme ?? "")) return;
    this.page = follow(window);
    pages.add(this.page);
  }

  receiveMessage() {
    return this.page?.state();
  }

  didDestroy() {
    pages.delete(this.page);
  }
}
