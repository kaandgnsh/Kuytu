/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Content script for profile-local text expansion and reading aid (TOC + scroll progress). */
(function () {
  let expanderOn = false;
  let snippets = [];
  let readingOn = false;
  let highlightsOn = true;
  let wsOn = false;
  let wsHooked = false;
  let fpOn = false;
  let farblingOn = false;
  let pasteDlpOn = true;
  let clipHistoryOn = false;
  let selBubbleOn = true;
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
      kuytu_highlights_enabled: true,
      kuytu_ws_inspector_enabled: false,
      kuytu_zapper_enabled: true,
      kuytu_zapped_elements: {},
      kuytu_paste_dlp_enabled: true,
      kuytu_clipboard_history_enabled: false,
      kuytu_fp_monitor_enabled: false,
      kuytu_farbling_enabled: false,
      kuytu_site_css_enabled: true,
      kuytu_site_css_store: {},
      kuytu_selection_bubble_enabled: true,
    }).then(cfg => {
      expanderOn = Boolean(cfg.kuytu_text_expander_enabled);
      snippets = Array.isArray(cfg.kuytu_text_snippets) ? cfg.kuytu_text_snippets : [];
      const nextReading = Boolean(cfg.kuytu_reading_aid_enabled);
      if (nextReading && !readingOn) initReadingAid();
      readingOn = nextReading;
      highlightsOn = cfg.kuytu_highlights_enabled !== false;
      if (highlightsOn) restoreHighlights();
      wsOn = Boolean(cfg.kuytu_ws_inspector_enabled);
      fpOn = Boolean(cfg.kuytu_fp_monitor_enabled);
      farblingOn = Boolean(cfg.kuytu_farbling_enabled);
      if (document.documentElement) {
        if (farblingOn) {
          document.documentElement.dataset.kuytuFarbling = '1';
          if (!document.documentElement.dataset.kuytuFarbleSalt) {
            document.documentElement.dataset.kuytuFarbleSalt = Math.random().toString(36).slice(2, 10);
          }
        } else {
          delete document.documentElement.dataset.kuytuFarbling;
        }
      }
      if ((wsOn || fpOn || farblingOn) && !wsHooked) initWsObserver();
      pasteDlpOn = cfg.kuytu_paste_dlp_enabled !== false;
      clipHistoryOn = Boolean(cfg.kuytu_clipboard_history_enabled);
      applyZappedCss(cfg.kuytu_zapper_enabled !== false ? cfg.kuytu_zapped_elements : {});
      applySiteCss(cfg.kuytu_site_css_enabled !== false ? cfg.kuytu_site_css_store : {});
      selBubbleOn = cfg.kuytu_selection_bubble_enabled !== false;
    }).catch(() => {});
  }

  // Smart Selection Mini Bubble (Copy / Highlight / Search without right-click).
  function removeSelectionBubble() {
    document.getElementById('kuytu-sel-bubble')?.remove();
  }
  document.addEventListener('mouseup', () => {
    if (!selBubbleOn || window.top !== window) return;
    setTimeout(() => {
      const sel = window.getSelection();
      const text = sel ? sel.toString().trim() : '';
      if (text.length < 3 || text.length > 800 || !sel.rangeCount) {
        removeSelectionBubble();
        return;
      }
      const ae = document.activeElement;
      if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) return;
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      if (!rect || (!rect.width && !rect.height)) return;
      removeSelectionBubble();
      const bar = document.createElement('div');
      bar.id = 'kuytu-sel-bubble';
      bar.style.cssText = `position:fixed;left:${Math.max(8, Math.min(window.innerWidth - 230, rect.left))}px;top:${Math.max(8, rect.top - 38)}px;z-index:2147483646;display:flex;gap:4px;padding:4px 6px;border-radius:10px;background:rgba(22,22,25,0.92);color:#f5f5f6;border:1px solid rgba(255,255,255,0.16);backdrop-filter:blur(12px);font:600 12px/1.2 sans-serif;box-shadow:0 6px 20px rgba(0,0,0,0.4)`;
      const mkBtn = (label, fn) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.style.cssText = 'border:0;background:transparent;color:inherit;padding:4px 7px;border-radius:6px;cursor:pointer;font:inherit';
        b.onmouseenter = () => { b.style.background = 'rgba(255,255,255,0.14)'; };
        b.onmouseleave = () => { b.style.background = 'transparent'; };
        b.onmousedown = ev => { ev.preventDefault(); fn(); removeSelectionBubble(); };
        return b;
      };
      bar.append(
        mkBtn('Kopyala', () => { navigator.clipboard?.writeText(text).catch(() => {}); }),
        mkBtn('Vurgula', () => { browser.runtime.sendMessage({ type: 'kuytu_bubble_highlight', text }).catch(() => {}); }),
        mkBtn('Ara', () => { window.open(`https://duckduckgo.com/?q=${encodeURIComponent(text)}`, '_blank', 'noopener'); })
      );
      document.body?.append(bar);
    }, 30);
  });
  document.addEventListener('mousedown', e => {
    if (!e.target?.closest?.('#kuytu-sel-bubble')) removeSelectionBubble();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') removeSelectionBubble();
  });

  function applySiteCss(store) {
    const host = location.hostname.toLowerCase().replace(/^www\./, '');
    const css = store && typeof store[host] === 'string' ? store[host].trim() : '';
    let style = document.getElementById('kuytu-site-css');
    if (!css) { if (style) style.remove(); return; }
    if (!style) {
      style = document.createElement('style');
      style.id = 'kuytu-site-css';
      (document.head || document.documentElement).append(style);
    }
    style.textContent = css;
  }

  function applyZappedCss(store) {
    const host = location.hostname.toLowerCase().replace(/^www\./, '');
    const list = (store && Array.isArray(store[host]) ? store[host] : []).filter(s => s && !/[{}<>]/.test(s));
    let style = document.getElementById('kuytu-zapper-style');
    if (!list.length) { if (style) style.remove(); return; }
    if (!style) {
      style = document.createElement('style');
      style.id = 'kuytu-zapper-style';
      (document.head || document.documentElement).append(style);
    }
    style.textContent = `${list.join(', ')} { display: none !important; }`;
  }

  function restoreHighlights() {
    if (window.top !== window || !document.body) return;
    const pageKey = location.href.split('#')[0];
    if (!/^https?:\/\//i.test(pageKey)) return;
    browser.storage.local.get({ kuytu_highlights: {} }).then(({ kuytu_highlights: store }) => {
      const list = store && store[pageKey];
      if (!Array.isArray(list) || !list.length) return;
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const targets = list.map(h => h.text).filter(t => t && t.length >= 3);
      const nodes = [];
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (!node.parentElement || ['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'MARK'].includes(node.parentElement.tagName)) continue;
        nodes.push(node);
      }
      for (const snippet of targets.slice(0, 40)) {
        for (const node of nodes) {
          const idx = node.nodeValue ? node.nodeValue.indexOf(snippet) : -1;
          if (idx < 0) continue;
          const range = document.createRange();
          range.setStart(node, idx);
          range.setEnd(node, idx + snippet.length);
          const mark = document.createElement('mark');
          mark.className = 'kuytu-highlight';
          mark.style.background = 'rgba(250, 204, 21, 0.35)';
          mark.style.color = 'inherit';
          mark.style.borderRadius = '3px';
          try { range.surroundContents(mark); } catch { /* cross-node selection */ }
          break;
        }
      }
    }).catch(() => {});
  }

  function initWsObserver() {
    wsHooked = true;
    const tag = '__kuytu_ws_frame__';
    window.addEventListener('message', event => {
      if (event.source !== window || !event.data) return;
      if (event.data.type === tag && wsOn) {
        browser.runtime.sendMessage({ type: 'kuytu_ws_frame', frame: event.data.frame }).catch(() => {});
      } else if (event.data.type === '__kuytu_fp_hit__' && fpOn) {
        browser.runtime.sendMessage({ type: 'kuytu_fp_hit', api: event.data.api }).catch(() => {});
      }
    });
    const script = document.createElement('script');
    script.src = browser.runtime.getURL('content/ws-page-hook.js');
    script.onload = () => script.remove();
    (document.documentElement || document.head || document.body)?.append(script);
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

  document.addEventListener('paste', event => {
    if (!pasteDlpOn) return;
    const text = event.clipboardData ? event.clipboardData.getData('text/plain') : '';
    if (!text) return;
    const patterns = [
      ['AWS Anahtarı', /\bAKIA[0-9A-Z]{16}\b/],
      ['GitHub Token', /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{40,}\b/],
      ['Özel Anahtar', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
      ['Google API Anahtarı', /\bAIza[0-9A-Za-z_-]{35}\b/],
      ['Stripe Anahtarı', /\bsk_live_[0-9A-Za-z]{24,}\b/],
      ['.env Gizli Değeri', /(?:^|\n)\s*[A-Z0-9_]*(?:SECRET|PASSWORD|API_KEY|PRIVATE_KEY|TOKEN)[A-Z0-9_]*\s*=\s*\S{8,}/],
    ];
    const hits = patterns.filter(([, re]) => re.test(text)).map(([name]) => name);
    if (hits.length) {
      const ok = window.confirm(`Kuytu DLP Uyarısı: Yapıştırdığın metinde hassas veri algılandı (${hits.join(', ')}). Yine de bu siteye yapıştırmak istiyor musun?`);
      if (!ok) { event.preventDefault(); event.stopPropagation(); }
    }
  }, true);

  document.addEventListener('copy', () => {
    if (!clipHistoryOn) return;
    const text = (window.getSelection ? window.getSelection().toString() : '').trim();
    if (text) browser.runtime.sendMessage({ type: 'kuytu_clip_save', text, url: location.href }).catch(() => {});
  }, true);

  loadSettings();
  browser.storage.onChanged.addListener(() => loadSettings());
})();
