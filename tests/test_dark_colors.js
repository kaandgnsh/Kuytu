'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

(async () => {
const source = fs.readFileSync(path.join(__dirname, '../gecko/app/KuytuDarkColors.sys.mjs'), 'utf8');
const { create, parts, toOklab } = await import(`data:text/javascript,${encodeURIComponent(source)}`);

const NAMES = { white: '#ffffff', black: '#000000', red: '#ff0000' };
/* The browser reads colors with a canvas; this is enough for the test. */
function parse(text) {
  const hex = NAMES[text] || text;
  if (/^#[\da-f]{6}$/i.test(hex)) return [...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), 1];
  const rgb = hex.match(/^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/);
  return rgb && [+rgb[1], +rgb[2], +rgb[3], rgb[4] === undefined ? 1 : +rgb[4]];
}
const dark = create({ parse, variables: new Set(['--ink', '--paper']) });

const luminance = (color) => parse(color).slice(0, 3)
  .map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// Text that can be read on a light page can be read on its dark form.
for (const back of ['#ffffff', '#f5f5f5', '#eeeeee', '#fff8c5', '#e8f0fe', '#f6f6ef']) {
  for (const text of ['#000000', '#333333', '#595959', '#6b6b6b', '#0000ee', '#0a58ca', '#b00020', '#116329']) {
    if (contrast(back, text) < 4.5) continue;
    const pair = [dark.shade('back', back), dark.shade('text', text)];
    assert.ok(luminance(pair[0]) < 0.12, `${back} stays light: ${pair[0]}`);
    assert.ok(contrast(...pair) >= 4.5, `${text} on ${back}: ${pair} ${contrast(...pair)}`);
  }
}
// A colored button keeps its color, and its white text stays white.
const [l, a, b] = toOklab(parse(dark.shade('back', '#1a73e8')).slice(0, 3));
assert.ok(l > 0.5 && b < -0.1 && Math.abs(a) < 0.1);
assert.equal(dark.shade('text', '#ffffff'), 'rgb(255, 255, 255)');

// Values that the element or the color scheme decides are not touched.
for (const word of ['transparent', 'inherit', 'currentcolor', 'CanvasText', 'ButtonFace']) assert.equal(dark.shade('back', word), word);
assert.equal(dark.longhand('display', 'none'), '');
assert.equal(dark.longhand('color', 'initial'), 'color:CanvasText');

// The CSS engine works out variables; pictures and lengths stay as they are.
assert.match(dark.longhand('color', 'var(--any, #ffffff)'), /^color:oklab\(from var\(--any, #ffffff\) max\(/);
const picture = dark.longhand('background-image', 'linear-gradient(to right, white 0%, var(--paper), var(--stops)), url("a white (1).png")');
assert.match(picture, /^background-image:linear-gradient\(to right, rgb\(\d+, \d+, \d+\) 0%, oklab\(from var\(--paper\) .*\), var\(--stops\)\), url\("a white \(1\)\.png"\)$/);
assert.equal(dark.longhand('box-shadow', '0 1px 2px rgba(0, 0, 0, 0.3)'), 'box-shadow:0 1px 2px rgba(0, 0, 0, 0.3)');
assert.equal(dark.longhand('background-color', 'rgba(0, 0, 0, 0.05)'), 'background-color:rgba(255, 255, 255, 0.05)');
assert.match(dark.shorthand('background', 'var(--x)').join(), /^background-color:oklab\(from var\(--x\)[^;]*$/);
assert.match(dark.shorthand('border', '1px solid var(--ink)').join(), /^border-color:oklab\(from var\(--ink\)/);
assert.deepEqual(dark.shorthand('border', 'var(--width) solid'), []);
assert.deepEqual(dark.shorthand('padding', 'var(--ink)'), []);
// What a shorthand resets is reset in the dark form too, or a weaker rule would win.
assert.deepEqual(dark.shorthand('background', 'none'), ['background-color:transparent', 'background-image:none']);
assert.deepEqual(dark.shorthand('background', 'inherit'), ['background-color:inherit', 'background-image:inherit']);
assert.deepEqual(dark.shorthand('border', '0px'), ['border-color:currentcolor']);
// A line that cannot be seen on the light page cannot be seen on the dark one.
assert.deepEqual(dark.shorthand('outline', 'transparent solid 1px'), ['outline-color:transparent']);
assert.ok(contrast(dark.shade('line', '#ffffff'), dark.shade('back', '#ffffff')) < 1.1);
assert.ok(contrast(dark.shade('line', '#dddddd'), dark.shade('back', '#ffffff')) > 1.4);
assert.deepEqual(dark.shorthand('background', 'rgba(0, 0, 0, 0.05) url("data:image/png;base64,AA==") no-repeat'),
  ['background-color:rgba(255, 255, 255, 0.05)', 'background-image:url("data:image/png;base64,AA==")']);
assert.equal(dark.custom('--paper', '#ffffff'), '');
assert.match(dark.custom('--shade', '0 0 2px var(--ink)'), /^--shade:0 0 2px oklab\(from var\(--ink\)/);
assert.deepEqual(parts('1px solid rgb(from var(--x) r g b / .5)'), ['1px', 'solid', 'rgb(from var(--x) r g b / .5)']);

// An icon of one dark color inside the style sheet becomes light; other drawings stay as they are.
const svg = (body) => `url("data:image/svg+xml,${body}")`;
const icon = (value) => decodeURIComponent(dark.longhand('background-image', value));
const lightBlack = dark.shade('text', '#000000');
assert.equal(icon(svg(`<svg fill='%23000000'><path d='M1 (2)'/></svg>`)), `background-image:${svg(`<svg fill='${lightBlack}'><path d='M1 (2)'/></svg>`)}`);
assert.equal(icon(svg('<svg viewBox=\\"0 0 9 9\\"><path/></svg>')), `background-image:${svg(`<svg fill="${lightBlack}" viewBox="0 0 9 9"><path/></svg>`)}`);
assert.ok(icon(svg(`<svg fill='none' stroke='currentColor'/>`)).includes(`fill='none' stroke='${lightBlack}'`));
const packed = dark.longhand('background-image', `url("data:image/svg+xml;base64,${btoa('<svg fill="#222222"/>')}")`);
assert.equal(atob(packed.match(/base64,([^"]+)/)[1]), `<svg fill="${dark.shade('text', '#222222')}"/>`);
for (const same of [`<svg fill='%23ffffff'/>`, `<svg fill='%23000000'><path fill='%233366cc'/></svg>`, `<svg><style>a{}</style></svg>`, '%zz']) {
  assert.equal(dark.longhand('background-image', svg(same)), `background-image:${svg(same)}`);
}

// The accent color of the desktop gives dark areas a weak tint and leaves the text alone.
const tinted = create({ parse, accent: [255, 0, 0] });
const [red, green] = parse(tinted.shade('back', '#ffffff'));
assert.ok(red > green && red - green < 16);
assert.equal(tinted.shade('text', '#333333'), dark.shade('text', '#333333'));

// Nested Material 3 var(--undef, var(--paper, #ffffff)) fallbacks are recognized as colors.
assert.equal(dark.isColor('var(--gm3-undef, var(--paper, #ffffff))'), true);
assert.equal(dark.isColor('var(--gm3-undef, #ffffff)'), true);
assert.equal(dark.isColor('var(--gm3-undef, 16px)'), false);
assert.match(dark.shorthand('background', 'var(--gm3-undef, var(--paper, #ffffff))').join(), /^background-color:oklab\(/);

console.log('dark colors: ok');
})().catch((error) => { console.error(error); process.exit(1); });
