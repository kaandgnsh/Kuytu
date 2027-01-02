/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* What the AI bridge does inside a page. ai_bridge.js loads this file into the isolated world of
 * the extension, where the page can neither see nor change it. Each element gets a number (ref)
 * that stays valid until the page is left. */
(function (root) {
  const CONTROLS = 'a[href], button, input, select, textarea, summary, label[for], [contenteditable=""], [contenteditable="true"], [onclick], [tabindex]:not([tabindex="-1"]),' +
    ' [role="button"], [role="link"], [role="tab"], [role="menuitem"], [role="option"], [role="checkbox"], [role="radio"], [role="switch"], [role="combobox"], [role="textbox"]';
  // A search button or link often has the same name as the field beside it.
  const FIELDS = 'input:not([type="submit"], [type="button"], [type="reset"], [type="image"], [type="checkbox"], [type="radio"], [type="file"]), textarea, select, [contenteditable=""], [contenteditable="true"]';
  const CAPTCHA = 'iframe[src*="challenges.cloudflare.com"], iframe[src*="recaptcha/api2/anchor"], iframe[src*="recaptcha/enterprise/anchor"], iframe[src*="recaptcha/api2/bframe"], iframe[src*="hcaptcha.com"], .cf-turnstile, .g-recaptcha, .h-captcha';
  const SECRET_KINDS = /\b(?:cc-|current-password|new-password|one-time-code)/;
  const CARD_NAMES = /(?:card|kart|credit|kredi)(?:number|numara|num|no)|cvv|cvc|securitycode|guvenlikkod|iban/;

  const refs = new Map();
  const numbers = new WeakMap();
  let last = 0;

  function refOf(el) {
    let ref = numbers.get(el);
    if (!ref) {
      ref = ++last;
      numbers.set(el, ref);
      refs.set(ref, new WeakRef(el));
    }
    return ref;
  }

  /** Same rule as isSecretField() in gecko/app/KuytuPageChild.sys.mjs. */
  function isSecret({ type, autocomplete, name, id }) {
    return type === 'password' || SECRET_KINDS.test(String(autocomplete || '').toLowerCase()) ||
      CARD_NAMES.test(`${name || ''} ${id || ''}`.toLowerCase().replace(/[^a-z ]/g, ''));
  }

  /** All matches, also inside open shadow roots. */
  function* all(selector, from = document) {
    yield* from.querySelectorAll(selector);
    for (const el of from.querySelectorAll('*')) {
      if (el.shadowRoot) yield* all(selector, el.shadowRoot);
    }
  }

  function visible(el) {
    const box = el.getBoundingClientRect();
    if (box.width < 1 || box.height < 1) return false;
    return el.checkVisibility ? el.checkVisibility({ visibilityProperty: true, opacityProperty: false }) : true;
  }

  const clean = (text, limit = 120) => String(text || '').replace(/\s+/g, ' ').trim().slice(0, limit);

  function nameOf(el) {
    const labelled = (el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean)
      .map((id) => document.getElementById(id)?.textContent).filter(Boolean).join(' ');
    const button = el.localName === 'input' && /^(?:submit|button|reset)$/.test(el.type);
    return clean(el.getAttribute('aria-label') || labelled || (button && el.value) || (el.labels && el.labels[0]?.innerText) ||
      el.innerText || el.getAttribute('placeholder') || el.getAttribute('title') || el.querySelector?.('img[alt]')?.alt || el.getAttribute('name'));
  }

  const captcha = () => [...all(CAPTCHA)].some(visible);

  function tree({ max = 120, query = '', viewport = false } = {}) {
    const wanted = query.toLocaleLowerCase();
    const nodes = [];
    let more = 0;
    for (const el of all(CONTROLS)) {
      if (!visible(el) || (el.localName === 'label' && el.control && visible(el.control))) continue;
      const box = el.getBoundingClientRect();
      const inView = box.bottom > 0 && box.right > 0 && box.top < innerHeight && box.left < innerWidth;
      if (viewport && !inView) continue;
      const name = nameOf(el);
      const href = el.localName === 'a' ? el.href : '';
      const field = /^(?:input|textarea|select)$/.test(el.localName);
      if (!name && !href && !field && !el.isContentEditable) continue;
      if (wanted && !`${name} ${href}`.toLocaleLowerCase().includes(wanted)) continue;
      if (nodes.length >= max) {
        more++;
        continue;
      }
      const node = { ref: refOf(el), role: el.getAttribute('role') || el.localName, name };
      if (href) node.href = href.slice(0, 200);
      if (field && el.type) node.type = el.type;
      if (field && isSecret(el)) node.secret = true;
      else if (field && /^(?:checkbox|radio)$/.test(el.type)) node.checked = el.checked;
      else if (el.localName === 'select') {
        node.value = clean(el.selectedOptions[0]?.text, 80);
        node.options = [...el.options].slice(0, 40).map((option) => clean(option.text, 60));
      } else if (field && el.type !== 'file' && el.value && el.type !== 'submit') node.value = clean(el.value, 80);
      if (el.disabled || el.getAttribute('aria-disabled') === 'true') node.disabled = true;
      if (!inView) node.offscreen = true;
      nodes.push(node);
    }
    return { nodes, more, title: document.title, url: location.href, scroll: where(), captcha: captcha() };
  }

  function where() {
    const page = document.scrollingElement || document.documentElement;
    return { y: Math.round(scrollY), height: page.scrollHeight, view: innerHeight };
  }

  /** The text that is shown. innerText leaves out shadow roots, where many sites keep their content.
   *  shortcut: their text comes after that of the page, not at its place; merge them when the order matters. */
  function shownText() {
    const parts = [(document.body ? document.body.innerText : '') || ''];
    for (const host of all('*', document.body || document)) {
      for (const child of host.shadowRoot?.children || []) {
        const text = /^(?:style|script|link|template)$/.test(child.localName) || !visible(child) ? '' : (child.innerText || '').trim();
        if (text) parts.push(text);
      }
    }
    return parts.join('\n');
  }

  function read() {
    return {
      title: document.title || '', url: location.href || '', captcha: captcha(),
      htmlSample: (document.documentElement ? document.documentElement.innerHTML : '').slice(0, 20000),
      text: shownText(),
    };
  }

  function links(limit) {
    const seen = new Map();
    for (const a of all('a[href]')) {
      if (seen.size >= limit) break;
      if (/^https?:/i.test(a.href) && !seen.has(a.href)) seen.set(a.href, { url: a.href, text: clean(a.innerText || a.textContent, 140) });
    }
    return [...seen.values()];
  }

  /** Find the element that the caller means. Returns { el } or { error }. */
  function find({ ref, selector, text, x, y }, among = CONTROLS) {
    if (ref !== undefined && ref !== null) {
      const el = refs.get(Number(ref))?.deref();
      return el?.isConnected ? { el } : { error: `Element ${ref} is gone. Call tree again.` };
    }
    if (Number.isFinite(x) && Number.isFinite(y)) {
      let el = document.elementFromPoint(x, y);
      while (el?.shadowRoot?.elementFromPoint(x, y) && el.shadowRoot.elementFromPoint(x, y) !== el) el = el.shadowRoot.elementFromPoint(x, y);
      return el ? { el } : { error: 'No element at this point. Coordinates are those of the last screenshot.' };
    }
    if (selector) {
      try {
        const found = [...all(selector)];
        const el = found.find(visible) || found[0];
        if (el) return { el };
      } catch {
        return { error: 'The selector is not valid.' };
      }
    }
    if (text) {
      const wanted = clean(text).toLocaleLowerCase();
      const shown = [...all(among)].filter(visible).map((el) => ({ el, name: nameOf(el).toLocaleLowerCase() }));
      const hit = shown.find(({ name }) => name === wanted) || shown.find(({ name }) => name.includes(wanted));
      if (hit) return { el: hit.el };
      if (among === FIELDS) return { error: `No such field. Fields: ${shown.slice(0, 20).map(({ el, name }) => `${refOf(el)} ${name}`).join(' | ') || 'none'}` };
    }
    return { error: 'Target element not found.' };
  }

  // ---- The pointer that shows the user what the AI does ---------------------------------

  let pointer = null;
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  async function point(el, show, at) {
    const box = el.getBoundingClientRect();
    const spot = at || { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    if (!show || document.hidden) return spot;
    if (!pointer?.host.isConnected) {
      const host = document.createElement('div');
      host.setAttribute('aria-hidden', 'true');
      host.style.cssText = 'all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483647';
      const inner = host.attachShadow({ mode: 'closed' });
      const arrow = document.createElement('div');
      arrow.style.cssText = `position:fixed;left:0;top:0;width:22px;height:22px;margin:-11px;border-radius:50%;background:color-mix(in srgb,AccentColor 35%,transparent);border:2px solid AccentColor;box-shadow:0 2px 10px #0006;transform:translate(${innerWidth / 2}px,${innerHeight / 2}px)`;
      inner.append(arrow);
      document.documentElement.append(host);
      pointer = { host, arrow, x: innerWidth / 2, y: innerHeight / 2 };
    }
    const to = `translate(${spot.x}px,${spot.y}px)`;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const time = calm ? 0 : 260;
    pointer.arrow.animate([{ transform: `translate(${pointer.x}px,${pointer.y}px)` }, { transform: to }], { duration: time, easing: 'ease-out' });
    Object.assign(pointer, spot);
    pointer.arrow.style.transform = to;
    await pause(time);
    if (!calm) pointer.arrow.animate([{ transform: `${to} scale(1)` }, { transform: `${to} scale(.6)` }, { transform: `${to} scale(1)` }], { duration: 220 });
    clearTimeout(pointer.timer);
    const { host } = pointer;
    pointer.timer = setTimeout(() => host.remove(), 2500);
    return spot;
  }

  const gate = () => (captcha() ? { captcha: true } : null);
  const outline = (el) => ({ ref: refOf(el), tag: el.localName, text: isSecret(el) ? '' : nameOf(el).slice(0, 80) });

  async function click(target, { show = false, double = false } = {}) {
    if (captcha()) return gate();
    const { el, error } = find(target);
    if (error) return { error };
    if (el.disabled) return { error: 'The element is disabled.' };
    if (el.localName === 'input' && el.type === 'file') return { error: 'Files can only be chosen by the user.' };
    const at = Number.isFinite(target.x) && Number.isFinite(target.y) ? { x: target.x, y: target.y } : null;
    if (!at) el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    const { x, y } = await point(el, show, at);
    const done = { ...outline(el), at: { x: Math.round(x), y: Math.round(y) } }; // KCode draws the pointer there
    // The engine blocks a new tab that no real hand asked for, so the bridge opens it.
    const newTab = (event) => {
      const link = event.composedPath().find((node) => node.localName === 'a' && node.href);
      if (event.defaultPrevented || !link || !/^https?:/i.test(link.href) || !/^(?!_self$|_parent$|_top$)./i.test(link.target)) return;
      event.preventDefault();
      done.new_tab = link.href;
    };
    window.addEventListener('click', newTab);
    // Menus and lists of many sites open on pointerdown or mousedown and ignore a bare click().
    for (let round = 1; round <= (double ? 2 : 1); round++) {
      const mouse = { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, button: 0, detail: round };
      const touch = { ...mouse, pointerId: 1, pointerType: 'mouse', isPrimary: true };
      el.dispatchEvent(new PointerEvent('pointerover', touch));
      el.dispatchEvent(new MouseEvent('mouseover', mouse));
      el.dispatchEvent(new PointerEvent('pointerdown', { ...touch, buttons: 1 }));
      if (el.dispatchEvent(new MouseEvent('mousedown', { ...mouse, buttons: 1 }))) el.closest('a[href], button, input, select, textarea, [tabindex], [contenteditable]')?.focus({ preventScroll: true });
      el.dispatchEvent(new PointerEvent('pointerup', touch));
      el.dispatchEvent(new MouseEvent('mouseup', mouse));
      el.dispatchEvent(new MouseEvent('click', mouse));
      if (round === 2) el.dispatchEvent(new MouseEvent('dblclick', mouse));
    }
    window.removeEventListener('click', newTab);
    return { found: true, ...done };
  }

  const changed = (el) => {
    el.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertText' }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };

  function selectIn(el, value) {
    const wanted = clean(value).toLocaleLowerCase();
    const options = [...el.options];
    const option = options.find(({ text, value: own }) => clean(text).toLocaleLowerCase() === wanted || own === value) ||
      (wanted && options.find(({ text }) => clean(text).toLocaleLowerCase().includes(wanted)));
    if (!option) return { error: `No such option. Options: ${options.slice(0, 40).map(({ text }) => clean(text, 60)).join(' | ')}` };
    option.selected = true;
    changed(el);
    return null;
  }

  async function type(target, value, { show = false, append = false, enter = false, protect = true } = {}) {
    if (captcha()) return gate();
    const found = find(target, FIELDS);
    if (found.error) return { error: found.error };
    // A label or a wrapper stands for the field in it.
    const el = found.el.matches('input, textarea, select') || found.el.isContentEditable ? found.el
      : found.el.control || found.el.querySelector('input, textarea, select, [contenteditable=""], [contenteditable="true"]') || found.el;
    if (el.type === 'password') return { password: true };
    if (protect && /^(?:input|textarea)$/.test(el.localName) && isSecret(el)) return { secret: true };
    if (el.disabled || el.readOnly) return { error: 'The field cannot be edited.' };
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    const at = await point(el, show);
    el.focus({ preventScroll: true });
    if (el.localName === 'select') {
      const wrong = selectIn(el, value);
      if (wrong) return wrong;
    } else if (el.localName === 'input' && /^(?:checkbox|radio|file|submit|button|image|reset|hidden)$/.test(el.type)) {
      return { error: 'This is no text field. Use click.' };
    } else if (/^(?:input|textarea)$/.test(el.localName)) {
      // From here the setter is the one of the browser, so frameworks that watch `value` see the change.
      el.value = append ? el.value + value : value;
      changed(el);
    } else if (el.isContentEditable) {
      const range = document.createRange();
      range.selectNodeContents(el);
      if (append) range.collapse(false);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      if (!document.execCommand('insertText', false, value)) {
        el.textContent = append ? el.textContent + value : value;
        changed(el);
      }
    } else {
      return { error: 'This is no text field.' };
    }
    const done = { ...outline(el), at: { x: Math.round(at.x), y: Math.round(at.y) } };
    if (enter) press(el, 'Enter');
    return { found: true, ...done, value: clean(el.value ?? el.textContent, 120) };
  }

  const CODES = { Enter: 13, Escape: 27, Tab: 9, Backspace: 8, Delete: 46, ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, Home: 36, End: 35, PageUp: 33, PageDown: 34, ' ': 32 };

  function press(el, key) {
    const code = CODES[key] || key.toUpperCase().charCodeAt(0);
    const init = { key, code: key === ' ' ? 'Space' : key.length === 1 ? `Key${key.toUpperCase()}` : key, keyCode: code, which: code, bubbles: true, cancelable: true, composed: true };
    const go = el.dispatchEvent(new KeyboardEvent('keydown', init)) && (key !== 'Enter' || el.dispatchEvent(new KeyboardEvent('keypress', init)));
    // The browser itself does this only for real keys.
    if (go && key === 'Enter') {
      if (el.localName === 'input' && el.form) el.form.requestSubmit();
      else if (/^(?:a|button)$/.test(el.localName)) el.click();
    }
    el.dispatchEvent(new KeyboardEvent('keyup', init));
  }

  function key(target, name) {
    if (captcha()) return gate();
    if (!(name in CODES) && name.length !== 1) return { error: `Unknown key. Known: ${Object.keys(CODES).filter((k) => k !== ' ').join(', ')}, or one character.` };
    const given = ['ref', 'selector', 'text'].some((way) => target[way] !== undefined);
    const { el, error } = given ? find(target) : { el: document.activeElement || document.body };
    if (error) return { error };
    if (given) el.focus({ preventScroll: true });
    if (isSecret(el) && name === 'Enter') return { password: true };
    press(el, name);
    return { found: true, ...outline(el) };
  }

  function scroll(target, { to, by } = {}) {
    if (['ref', 'selector', 'text'].some((way) => target[way] !== undefined)) {
      const { el, error } = find(target);
      if (error) return { error };
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
    } else {
      const page = document.scrollingElement || document.documentElement;
      // Many web apps scroll an inner area and never the page itself.
      let area = page;
      if (page.scrollHeight <= innerHeight + 4) {
        for (let el = document.elementFromPoint(innerWidth / 2, innerHeight / 2); el; el = el.parentElement) {
          if (el.scrollHeight > el.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(el).overflowY)) { area = el; break; }
        }
      }
      if (to === 'top') area.scrollTo({ top: 0, behavior: 'instant' });
      else if (to === 'bottom') area.scrollTo({ top: area.scrollHeight, behavior: 'instant' });
      else area.scrollBy({ top: Number.isFinite(by) ? by : (to === 'up' ? -0.85 : 0.85) * innerHeight, behavior: 'instant' });
      if (area !== page) return { scroll: { y: Math.round(area.scrollTop), height: area.scrollHeight, view: area.clientHeight } };
    }
    return { scroll: where() };
  }

  /** Whether the page shows this text or this element now. */
  function has({ text, selector }) {
    if (selector) return [...all(selector)].some(visible);
    return shownText().toLocaleLowerCase().includes(String(text).toLocaleLowerCase());
  }

  const view = () => ({ width: innerWidth, height: innerHeight, secrets: [...all('input')].some((el) => visible(el) && isSecret(el) && el.value && el.type !== 'password') });

  root.kuytuAiPage ??= { tree, read, links, click, type, key, scroll, has, view, captcha };
  if (typeof module !== 'undefined' && module.exports) module.exports = { isSecret };
})(globalThis);
