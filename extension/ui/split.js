'use strict';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const TXT = {
  tr: {
    title: 'Çoklu çalışma alanı',
    subtitle: 'Çoklu çalışma alanı',
    panels: 'Panel sayısı',
    apply: 'Uygula',
    limitations: 'Bazı siteler X-Frame-Options veya CSP nedeniyle gömülmeyi engeller. Böyle sayfaları ilgili panelden yeni sekmede aç.',
    go: 'Git',
    openTab: 'Yeni sekmede aç',
    address: 'Panel {n} adresi',
    frame: 'Çalışma paneli {n}',
    badUrl: 'Yalnızca HTTP ve HTTPS adresleri kullanılabilir.',
    missingUrl: 'Adres girmen gerekiyor.',
    tabFailed: 'Sekme açılamadı.',
    loaded: 'Panel yüklendi: {url}',
    opened: 'Adres yeni sekmede açıldı.',
    loadNotice: 'Panel yanıt verdi. Gömme engeli varsa yeni sekme simgesini kullan.'
  },
  en: {
    title: 'Multi-pane workspace',
    subtitle: 'Multi-pane workspace',
    panels: 'Pane count',
    apply: 'Apply',
    limitations: 'Some sites block framing through X-Frame-Options or CSP. Open those pages in a new tab from the relevant pane.',
    go: 'Go',
    openTab: 'Open in new tab',
    address: 'Pane {n} URL',
    frame: 'Workspace pane {n}',
    badUrl: 'Only HTTP and HTTPS URLs are supported.',
    missingUrl: 'Enter a URL first.',
    tabFailed: 'Could not open the tab.',
    loaded: 'Pane loaded: {url}',
    opened: 'URL opened in a new tab.',
    loadNotice: 'Pane responded. Use the open-in-new-tab icon if embedding is blocked.'
  }
};

let language = 'tr';
const t = (key, values = {}) => (TXT[language][key] || key)
  .replace(/\{(\w+)\}/g, (_match, name) => String(values[name] ?? ''));

function applyLocale() {
  document.documentElement.lang = language;
  document.title = 'Kuytu • ' + t('title');
  document.querySelectorAll('[data-i18n]').forEach((node) => {
    node.textContent = t(node.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-title]').forEach((node) => {
    node.title = t(node.dataset.i18nTitle);
  });
  document.querySelectorAll('[data-i18n-aria]').forEach((node) => {
    const pane = Number(node.closest('.pane')?.dataset.pane || 0) + 1;
    node.setAttribute('aria-label', t(node.dataset.i18nAria, { n: pane }));
  });
  document.querySelectorAll('[data-pane-title]').forEach((node) => {
    node.title = t('frame', { n: Number(node.dataset.paneTitle) });
  });
}

function normalizeUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) throw new Error(t('missingUrl'));
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : 'https://' + raw;
  const parsed = new URL(candidate);
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error(t('badUrl'));
  }
  return parsed.href;
}

function setLayout(count) {
  const selected = Math.max(2, Math.min(4, Number(count) || 4));
  $('#panes').dataset.layout = String(selected);
  $('#layout-count').value = String(selected);
}

async function openInTab(url) {
  const result = await browser.runtime.sendMessage({
    type: 'kuytu_open_routed_url',
    url,
    source: 'split-workspace'
  });
  if (!result || result.ok !== true) throw new Error(result && result.error ? result.error : t('tabFailed'));
}

function initialisePane(pane) {
  const input = $('input', pane);
  const frame = $('iframe', pane);
  const showStatus = (message) => { $('#status').textContent = message; };

  $('button.go', pane).addEventListener('click', () => {
    try {
      const url = normalizeUrl(input.value);
      frame.src = url;
      showStatus(t('loaded', { url }));
    } catch (error) {
      showStatus(error.message || String(error));
    }
  });

  $('button.open-tab', pane).addEventListener('click', async () => {
    try {
      const url = normalizeUrl(input.value || frame.src);
      await openInTab(url);
      showStatus(t('opened'));
    } catch (error) {
      showStatus(error.message || String(error));
    }
  });

  frame.addEventListener('load', () => {
    if (frame.src !== 'about:blank') showStatus(t('loadNotice'));
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  const stored = await browser.storage.local.get('kuytu_ui_lang').catch(() => ({}));
  language = stored.kuytu_ui_lang === 'en' ? 'en' : 'tr';
  applyLocale();
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.kuytu_ui_lang) {
      language = changes.kuytu_ui_lang.newValue === 'en' ? 'en' : 'tr';
      applyLocale();
    }
  });

  $$('.pane').forEach(initialisePane);
  $('#apply-layout').addEventListener('click', () => setLayout($('#layout-count').value));
  setLayout(4);

  const seed = new URLSearchParams(location.search).get('seed');
  if (seed) {
    const pane = $('.pane[data-pane="0"]');
    $('input', pane).value = seed;
    $('button.go', pane).click();
  }
});
