/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Writes the dark form of each CSS declaration that has a color. KuytuLookPage.sys.mjs puts the result
 * after the style sheets of the page. All formulas change the lightness in Oklab, so a red
 * stays red. What is only known on the element, such as var(), is left to the CSS engine. */
const COLOR_FUNCTION = /^(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark)$/i;
// The element or the dark color scheme already gives these their value.
const AS_IS = /^(transparent|currentcolor|inherit|initial|unset|revert|revert-layer|none|auto|(active|visited|link|button|field|gray|highlight|selecteditem|accentcolor|canvas|mark)text|canvas|button(face|border)|field|highlight|selecteditem|mark|accentcolor|-moz-.+)$/i;
const KIND = new Map(Object.entries({
  text: ["color", "fill", "stroke", "caret-color", "text-decoration-color", "text-emphasis-color",
    "-webkit-text-fill-color", "-webkit-text-stroke-color"],
  back: ["background-color", "background-image", "box-shadow", "text-shadow", "scrollbar-color", "stop-color"],
  line: ["border-top-color", "border-right-color", "border-bottom-color", "border-left-color",
    "border-inline-start-color", "border-inline-end-color", "border-block-start-color", "border-block-end-color",
    "outline-color", "column-rule-color"],
}).flatMap(([kind, names]) => names.map((name) => [name, kind])));

const SHORTHAND = /^(all|background|border(-(top|right|bottom|left|block|inline)(-(start|end))?)?(-color)?|outline|column-rule|text-decoration)$/;

/* Per kind: the new lightness, the same in CSS, and how much of the color strength stays. */
const SHADES = {
  // White becomes nearly black. A strong color, such as that of a button, stays as it is.
  back: { light: (l, c) => Math.min(l, 1.2 - l + 0.8 * c), css: "min(l, 1.2 - l + .8 * hypot(a, b))", keep: 0.9 },
  text: { light: (l) => Math.max(l, Math.min(0.93, 1.26 - l)), css: "max(l, min(.93, 1.26 - l))", keep: 0.85 },
  // A white line on a white page is not meant to be seen, so white becomes the dark of the page.
  line: { light: (l) => Math.min(Math.max(0.34, 1.25 - l), 0.62, 0.2 + 40 * (1 - l)), css: "min(clamp(.34, 1.25 - l, .62), .2 + 40 * (1 - l))", keep: 0.9 },
};

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

export function toOklab(rgb) {
  const [r, g, b] = rgb.map((value) => toLinear(value / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

function fromOklab([lightness, a, b]) {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
    .map((c) => Math.round(255 * toGamma(Math.min(1, Math.max(0, c)))));
}

/* Split a value at the spaces, commas and slashes that are outside brackets. */
export function parts(value) {
  return value.match(/(?:[^\s,/()"']|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\((?:[^()]|\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))*\))+/g) || [];
}

/* `parse(text)` returns [red, green, blue, alpha] of a fixed color, or null.
 * `variables` holds the names of the custom properties that are one color.
 * `accent` is the accent color of the desktop as [red, green, blue], or null. */
export function create({ parse, variables = new Set(), accent = null }) {
  const known = new Map();
  const [, accentA, accentB] = accent ? toOklab(accent) : [0, 0, 0];
  const strength = Math.hypot(accentA, accentB);
  const tint = strength > 0.02 ? [accentA * 0.012 / strength, accentB * 0.012 / strength] : [0, 0];

  function isColor(part) {
    const trimmed = String(part || "").trim();
    const name = trimmed.match(/^([\w-]+)\(/)?.[1];
    if (!name) return AS_IS.test(trimmed) ? /text$|color$|canvas|button|field|^transparent$/i.test(trimmed) : Boolean(parse(trimmed));
    if (name === "var") {
      const varName = trimmed.match(/--[^\s,)]+/)?.[0];
      if (variables.has(varName)) return true;
      const comma = trimmed.indexOf(",");
      if (comma > 0 && trimmed.endsWith(")")) {
        return isColor(trimmed.slice(comma + 1, -1).trim());
      }
      return false;
    }
    return COLOR_FUNCTION.test(name);
  }

  function shade(kind, color) {
    if (AS_IS.test(color) || /currentcolor/i.test(color)) return color;
    const key = `${kind} ${color}`;
    if (known.has(key)) return known.get(key);
    const { light, css, keep } = SHADES[kind];
    const [tintA, tintB] = kind === "back" ? tint : [0, 0];
    const fixed = /var\(|light-dark\(/i.test(color) ? null : parse(color);
    let result;
    if (fixed) {
      const [l, a, b] = toOklab(fixed.slice(0, 3));
      const rgb = fromOklab([light(l, Math.hypot(a, b)), a * keep + tintA * l, b * keep + tintB * l]);
      result = fixed[3] === 1 ? `rgb(${rgb.join(", ")})` : `rgba(${rgb.join(", ")}, ${fixed[3]})`;
    } else {
      const axis = (name, add) => `calc(${name} * ${keep}${add ? ` + l * ${add.toFixed(4)}` : ""})`;
      result = `oklab(from ${color} ${css} ${axis("a", tintA)} ${axis("b", tintB)} / alpha)`;
    }
    known.set(key, result);
    return result;
  }

  /* A drawing of one dark color inside the style sheet is an icon for a white page. */
  function drawing(url) {
    const [, head, body] = url.match(/^url\("(data:image\/svg\+xml[^,]*,)([\s\S]{1,20000})"\)$/i) ?? [];
    if (!head) return url;
    const packed = /;base64/i.test(head);
    let svg;
    try {
      svg = packed ? atob(body) : decodeURIComponent(body.replace(/\\(["'\\])/g, "$1"));
    } catch (error) {
      return url;
    }
    const [root] = svg.match(/<svg\b[^>]*>/i) ?? [];
    if (!root || /<(image|style|linearGradient|radialGradient|filter)\b/i.test(svg)) return url;
    const PAINT = /\b(fill|stroke)(\s*=\s*["']\s*|\s*:\s*)(#[\da-f]+|[a-z]+(?:\([^)]*\))?)/gi;
    const NOTHING = /^(none|transparent|inherit|url\(.*)$/i;
    const rgb = (color) => (/^currentcolor$/i.test(color) ? [0, 0, 0, 1] : parse(color.toLowerCase()));
    const used = [...svg.matchAll(PAINT)].map(([, , , color]) => color).filter((color) => !NOTHING.test(color)).map(rgb);
    // Without a color it is black.
    const [color = [0, 0, 0, 1]] = used;
    if (used.some((other) => String(other) !== String(color)) || !color || toOklab(color.slice(0, 3))[0] > 0.6) return url;
    const light = shade("text", `rgb(${color.slice(0, 3).join(", ")})`);
    svg = svg.replace(PAINT, (all, name, between, value) => (NOTHING.test(value) ? all : `${name}${between}${light}`));
    if (!/\bfill\s*[=:]/i.test(root)) svg = svg.replace(/<svg\b/i, `$& fill="${light}"`);
    return `url("${head}${packed ? btoa(svg) : encodeURIComponent(svg)}")`;
  }

  /* Change each color inside a longer value, such as a gradient or a shadow. */
  function shadeAll(kind, value) {
    let out = "";
    let at = 0;
    for (const part of parts(value)) {
      const start = value.indexOf(part, at);
      const inner = part.match(/^([\w-]*)\(([\s\S]*)\)$/);
      let next = part;
      if (isColor(part)) next = shade(kind, part);
      else if (part.startsWith("url(")) next = drawing(part);
      else if (inner && !/^(url|calc|var|image-set|element)$/i.test(inner[1])) next = `${inner[1]}(${shadeAll(kind, inner[2])})`;
      out += value.slice(at, start) + next;
      at = start + part.length;
    }
    return out + value.slice(at);
  }

  /* The dark declaration for one longhand, or an empty text if it has no color. */
  function longhand(name, value, selector = "") {
    let kind = KIND.get(name);
    if (!kind || !value) return "";
    if (name === "color" && value === "initial") return "color:CanvasText";
    // The background of a drawing is a shape with a fill.
    if (name === "fill" && /rect|back|bg/i.test(selector)) kind = "back";
    if (/^(background-image|box-shadow|text-shadow|scrollbar-color)$/.test(name)) return `${name}:${shadeAll(kind, value)}`;
    if (/^url\(|^context-/.test(value)) return `${name}:${value}`;
    if (name === "background-color") {
      // A weak dark layer marks a row or a button on white; on black it must be light.
      const fixed = AS_IS.test(value) || /var\(/.test(value) ? null : parse(value);
      if (fixed && fixed[3] > 0 && fixed[3] <= 0.2 && toOklab(fixed.slice(0, 3))[0] < 0.4) return `${name}:rgba(255, 255, 255, ${fixed[3]})`;
    }
    return `${name}:${shade(kind, value)}`;
  }

  /* The dark declarations for a shorthand, as a list. What it resets without naming it must be reset here too:
   * the dark form of a weaker rule comes after the style sheets of the page. */
  function shorthand(name, value) {
    if (!SHORTHAND.test(name)) return [];
    const same = /^(inherit|initial|unset|revert|revert-layer)$/.test(value);
    if (name === "all") return ["color", "background-color", "background-image", "border-color"].map((part) => `${part}:${value}`);
    // A variable can hold what seems to be missing.
    const open = value.includes("var(");
    const pieces = parts(value);
    if (name === "background") {
      if (same) return [`background-color:${value}`, `background-image:${value}`];
      const color = /^var\([^()]*\)$/.test(value) ? value : pieces.find(isColor);
      const images = pieces.filter((part) => /^(url|image-set|[\w-]*gradient)\(/i.test(part)).map((part) => shadeAll("back", part));
      return [
        color ? longhand("background-color", color) : open ? "" : "background-color:transparent",
        images.length ? `background-image:${images.join(", ")}` : open ? "" : "background-image:none",
      ].filter(Boolean);
    }
    if (name.endsWith("-color")) return [`${name}:${pieces.map((part) => shade("line", part)).join(" ")}`];
    const color = same ? value : pieces.find(isColor);
    if (!color) return open ? [] : [`${name}-color:currentcolor`];
    return [`${name}-color:${shade(name === "text-decoration" ? "text" : "line", color)}`];
  }

  /* A custom property that is more than a color holds a gradient, a shadow or a border. */
  function custom(name, value) {
    if (parts(value).length === 1 && isColor(value.trim())) return "";
    const next = shadeAll("back", value);
    return next === value ? "" : `${name}:${next}`;
  }

  return { custom, isColor, longhand, shade, shadeAll, shorthand };
}
