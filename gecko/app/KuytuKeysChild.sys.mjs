/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Keyboard navigation inside of a page: "f" shows short letters on links and fields, "F" opens
 * the link in a new tab, "j k d u gg G" scroll. The letters are drawn where the page cannot
 * see them, and the page does not receive the keys while they are shown. */

// The letters under the fingers first. The Turkish keyboard has two kinds of "i".
const LETTERS = "asdfghjklqwertyuopzxcvbnm";
const SCROLL = {
  j: "cmd_scrollLineDown", k: "cmd_scrollLineUp", d: "cmd_scrollPageDown", u: "cmd_scrollPageUp", G: "cmd_scrollBottom",
};
const FIELDS = "input:not([type=button], [type=checkbox], [type=radio], [type=submit], [type=reset], [type=image], [type=file], [type=color], [type=range]), textarea, select";
const TARGETS = `a[href], button, input:not([type=hidden]), textarea, select, summary, audio[controls], video[controls], [onclick], [tabindex]:not([tabindex="-1"]), [contenteditable=""], [contenteditable=true],
  :is([role=button], [role=link], [role=tab], [role=checkbox], [role=radio], [role=switch], [role=option], [role=menuitem])`;
const MAX_TARGETS = LETTERS.length ** 2;

/** Return `count` different hints. No hint is the start of another one, so no key confirms. */
export function hintLabels(count) {
  const hints = [""];
  let next = 0;
  while (hints.length - next < count || next === 0) {
    const start = hints[next++];
    for (const letter of LETTERS) hints.push(start + letter);
  }
  return hints.slice(next, next + count);
}

/** Tell whether a site is in the list of the user, "example.org" also for its subdomains. */
export function isExcluded(host, list) {
  return list.split(/[\s,]+/).filter(Boolean).some(entry => {
    const name = entry.toLowerCase().replace(/^\w+:\/\//, "").replace(/\/.*$/, "").replace(/^\*?\./, "");
    return name && (host === name || host.endsWith(`.${name}`));
  });
}

// The tests load only the two functions above.
const Base = globalThis.JSWindowActorChild ?? class {};

export class KuytuKeysChild extends Base {
  #hints = null;
  #lastG = 0;

  handleEvent(event) {
    if (event.type !== "keydown") {
      // Only while hints are shown.
      if (event.type === "scroll" || event.type === "resize" || event.type === "blur" || event.type === "mousedown") this.#hide();
      else event.stopImmediatePropagation();
      return;
    }
    if (this.#hints) this.#type(event);
    else this.#command(event);
  }

  didDestroy() {
    this.#hints = null;
  }

  #command(event) {
    if (!event.isTrusted || event.defaultPrevented || event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return;
    const key = event.shiftKey ? event.key.toUpperCase() : event.key.toLowerCase();
    if (!Object.hasOwn(SCROLL, key) && !"fFg".includes(key)) return;
    const target = event.composedTarget;
    if (this.document.designMode === "on" || target.isContentEditable || target.closest?.(`${FIELDS}, [role=textbox], [role=combobox], [role=searchbox], [role=application], embed, object`)) return;
    // The frame of another site follows the choice for the page around it.
    const hosts = [this.document.documentURIObject, this.browsingContext.top.window?.document.documentURIObject].map(uri => {
      try {
        return uri.host;
      } catch {
        return "";
      }
    });
    const excluded = Services.cpmm.sharedData.get("kuytu-keys-excluded") ?? "";
    if (hosts.some(host => isExcluded(host, excluded))) return;

    if (key === "f" || key === "F") {
      this.#show(key === "F");
    } else if (key === "g") {
      const now = Date.now();
      if (now - this.#lastG < 1000) this.docShell.doCommand("cmd_scrollTop");
      this.#lastG = now;
    } else {
      this.docShell.doCommand(SCROLL[key]);
    }
    event.preventDefault();
  }

  /** The things in sight that can be used: [{ element, x, y, left, top }].
   * shortcut: only the frame with the focus; links of other frames need a click into them first. */
  #targets() {
    const { innerWidth: width, innerHeight: height } = this.contentWindow;
    const found = [];
    const visit = root => {
      for (const element of root.querySelectorAll("*")) {
        if (found.length === MAX_TARGETS) return;
        if (element.openOrClosedShadowRoot) visit(element.openOrClosedShadowRoot);
        if (!element.matches(TARGETS) || element.disabled || !element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
        // A link over two lines has two boxes, and its middle can be empty.
        for (const { left, top, right, bottom } of element.getClientRects()) {
          const box = { left: Math.max(left, 0), top: Math.max(top, 0), right: Math.min(right, width), bottom: Math.min(bottom, height) };
          if (box.right - box.left < 3 || box.bottom - box.top < 3) continue;
          const [x, y] = [(box.left + box.right) / 2, (box.top + box.bottom) / 2];
          const hit = root.elementFromPoint(x, y);
          // Something else lies above it, for example a cookie notice.
          if (!hit || !(element.contains(hit) || hit.contains(element) || hit.closest("label")?.control === element)) continue;
          if (!found.some(other => other.element.contains(element) && Math.abs(other.x - x) < 2 && Math.abs(other.y - y) < 2)) {
            found.push({ element, x, y, left: box.left, top: box.top });
          }
          break;
        }
      }
    };
    visit(this.document);
    return found;
  }

  #show(newTab) {
    const targets = this.#targets();
    if (!targets.length) return;
    const labels = hintLabels(targets.length);
    const overlay = this.document.insertAnonymousContent();
    const style = (node, rules) => Object.entries(rules).forEach(([name, value]) => node.style.setProperty(name, value));
    const items = targets.map((target, index) => {
      const badge = this.document.createElement("span");
      badge.textContent = labels[index].toUpperCase();
      style(badge, {
        position: "fixed", left: `${target.left}px`, top: `${target.top}px`, padding: "0 4px", border: "1px solid contrast-color(AccentColor)", "border-radius": "4px",
        background: "AccentColor", color: "contrast-color(AccentColor)", font: "700 12px/16px system-ui, sans-serif", "letter-spacing": ".5px", "pointer-events": "none", "z-index": "2147483647",
      });
      overlay.root.append(badge);
      return { ...target, label: labels[index], badge };
    });
    this.#hints = { newTab, overlay, items, typed: "" };
    this.#listen(true);
  }

  /** The page must not get the letters, so they are caught before it. */
  #listen(on) {
    const root = this.contentWindow?.windowRoot;
    const change = on ? "addEventListener" : "removeEventListener";
    for (const type of ["keydown", "keypress", "keyup"]) root?.[change](type, this, { capture: true });
    for (const type of ["scroll", "resize", "blur", "mousedown"]) this.contentWindow?.[change](type, this, { capture: true, mozSystemGroup: true });
  }

  #hide() {
    if (!this.#hints) return;
    const { overlay } = this.#hints;
    this.#hints = null;
    this.#listen(false);
    try {
      this.document.removeAnonymousContent(overlay);
    } catch {
      // The page is already gone.
    }
  }

  #type(event) {
    event.preventDefault();
    event.stopImmediatePropagation();
    const hints = this.#hints;
    const key = event.key.toLowerCase();
    if (["shift", "control", "alt", "meta", "capslock"].includes(key)) return;
    if (key === "backspace") hints.typed = hints.typed.slice(0, -1);
    else hints.typed += key;
    const left = hints.items.filter(({ label }) => label.startsWith(hints.typed));
    // Escape and every other key end it.
    if (!left.length) {
      this.#hide();
      return;
    }
    if (left[0].label === hints.typed) {
      this.#hide();
      this.#use(left[0], hints.newTab);
      return;
    }
    for (const { label, badge } of hints.items) {
      badge.style.setProperty("display", label.startsWith(hints.typed) ? "block" : "none");
    }
  }

  #use({ element, x, y }, newTab) {
    if (element.isContentEditable || element.matches(FIELDS)) {
      Services.focus.setFocus(element, Services.focus.FLAG_BYKEY);
      return;
    }
    // A real click, so the page and the browser treat it like one of the mouse: same container,
    // same connection, same pop-up rules.
    const modifiers = newTab ? Ci.nsIDOMWindowUtils.MODIFIER_CONTROL : 0;
    for (const type of ["mousemove", "mousedown", "mouseup"]) {
      this.contentWindow.synthesizeMouseEvent(type, x, y, { modifiers, clickCount: type === "mousemove" ? 0 : 1 }, { ignoreRootScrollFrame: true });
    }
  }
}
