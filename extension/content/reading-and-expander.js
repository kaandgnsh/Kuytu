/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Content script for profile-local text expansion and reading aid (TOC + scroll progress). */
(function () {
  let expanderOn = false;
  let snippets = [];
  let readingOn = false;
  let saveTimer = null;

  function loadSettings() {
    browser.storage.local.get({
      kuytu_text_expander_enabled: false,
      kuytu_text_snippets: [
        { trigger: ';tarih', replacement: '{{date}}' },
        { trigger: ';saat', replacement: '{{time}}' },
        { trigger: ';iso', replacement: '{{iso}}' },
      ],
      kuytu_reading_aid_enabled: false,
    }).then(cfg => {
      expanderOn = Boolean(cfg.kuytu_text_expander_enabled);
      snippets = Array.isArray(cfg.kuytu_text_snippets) ? cfg.kuytu_text_snippets : [];
      const nextReading = Boolean(cfg.kuytu_reading_aid_enabled);
      if (nextReading && !readingOn) initReadingAid();
      readingOn = nextReading;
    }).catch(() => {});
  }

  function resolveTokens(template) {
    const d = new Date();
    const pad = n => String(n).padStart(2, '0');
    return String(template || '')
      .replace(/\{\{date\}\}/g, `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`)
      .replace(/\{\{time\}\}/g, `${pad(d.getHours())}:${pad(d.getMinutes())}`)
      .replace(/\{\{iso\}\}/g, d.toISOString());
  }

  document.addEventListener('input', event => {
    if (!expanderOn || !snippets.length) return;
    const el = event.target;
    if (!el || (el.tagName !== 'TEXTAREA' && !(el.tagName === 'INPUT' && ['text', 'search', 'email', 'url'].includes(el.type)))) return;
    const pos = el.selectionStart;
    if (typeof pos !== 'number') return;
    const before = el.value.slice(0, pos);
    for (const s of snippets) {
      const trig = String(s?.trigger || '').trim();
      if (!trig || !before.endsWith(trig)) continue;
      const rep = resolveTokens(s.replacement);
      el.value = before.slice(0, before.length - trig.length) + rep + el.value.slice(pos);
      const nextPos = pos - trig.length + rep.length;
      el.setSelectionRange(nextPos, nextPos);
      break;
    }
  }, true);

  function initReadingAid() {
    if (window.top !== window) return;
    const pageKey = location.href.split('#')[0];
    if (!/^https?:\/\//i.test(pageKey)) return;

    // Restore saved reading progress on long pages.
    browser.storage.local.get({ kuytu_reading_progress: {} }).then(({ kuytu_reading_progress: map }) => {
      const entry = map && map[pageKey];
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      if (entry && entry.ratio > 0.05 && maxScroll > window.innerHeight * 1.5 && window.scrollY < 40) {
        window.scrollTo({ top: Math.round(maxScroll * entry.ratio), behavior: 'auto' });
      }
    }).catch(() => {});

    window.addEventListener('scroll', () => {
      if (!readingOn) return;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
        if (maxScroll < window.innerHeight * 1.5) return;
        const ratio = Math.max(0, Math.min(1, window.scrollY / maxScroll));
        browser.runtime.sendMessage({ type: 'kuytu_reading_progress_save', url: pageKey, ratio }).catch(() => {});
      }, 900);
    }, { passive: true });

    // Floating TOC toggle when the page has >= 4 headings.
    const headings = [...document.querySelectorAll('h1, h2, h3')]
      .map((el, i) => ({ el, level: Number(el.tagName[1]), text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 90), idx: i }))
      .filter(h => h.text.length > 0);
    if (headings.length < 4 || document.getElementById('kuytu-toc-btn')) return;

    const btn = document.createElement('button');
    btn.id = 'kuytu-toc-btn';
    btn.type = 'button';
    btn.textContent = 'İçindekiler';
    Object.assign(btn.style, {
      position: 'fixed', right: '14px', bottom: '14px', zIndex: '2147483640',
      padding: '6px 10px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.2)',
      background: 'rgba(24,24,27,0.86)', color: '#f4f4f5', font: '12px/1.2 system-ui,sans-serif', cursor: 'pointer',
    });
    const box = document.createElement('nav');
    box.id = 'kuytu-toc-box';
    box.hidden = true;
    Object.assign(box.style, {
      position: 'fixed', right: '14px', bottom: '50px', zIndex: '2147483640',
      width: '260px', maxHeight: '55vh', overflowY: 'auto', padding: '8px',
      borderRadius: '10px', border: '1px solid rgba(255,255,255,0.2)',
      background: 'rgba(24,24,27,0.92)', color: '#f4f4f5', font: '12px/1.4 system-ui,sans-serif',
    });
    for (const h of headings.slice(0, 60)) {
      const a = document.createElement('button');
      a.type = 'button';
      a.textContent = h.text;
      Object.assign(a.style, {
        display: 'block', width: '100%', textAlign: 'left', border: '0', background: 'transparent',
        color: '#f4f4f5', padding: `4px 6px 4px ${(h.level - 1) * 10 + 6}px`, cursor: 'pointer', font: 'inherit',
      });
      a.onclick = () => { h.el.scrollIntoView({ behavior: 'smooth', block: 'start' }); box.hidden = true; };
      box.append(a);
    }
    btn.onclick = () => { box.hidden = !box.hidden; };
    document.documentElement.append(btn, box);
  }

  loadSettings();
  browser.storage.onChanged.addListener(() => loadSettings());
})();
