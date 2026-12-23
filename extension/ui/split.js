'use strict';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
let currentTabId = null;

function normalizeUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) throw new Error('Adres girmen gerekiyor.');
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : 'https://' + raw;
  const parsed = new URL(candidate);
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('Yalnızca HTTP ve HTTPS adresleri kullanılabilir.');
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
  if (!result || result.ok !== true) throw new Error(result && result.error ? result.error : 'Sekme açılamadı.');
}

function initialisePane(pane) {
  const input = $('input', pane);
  const frame = $('iframe', pane);
  const showStatus = (message) => { $('#status').textContent = message; };

  $('button.go', pane).addEventListener('click', () => {
    try {
      const url = normalizeUrl(input.value);
      frame.src = url;
      showStatus('Panel yüklendi: ' + url);
    } catch (error) {
      showStatus(error.message || String(error));
    }
  });

  $('button.open-tab', pane).addEventListener('click', async () => {
    try {
      const url = normalizeUrl(input.value || frame.src);
      await openInTab(url);
      showStatus('Adres yeni sekmede açıldı.');
    } catch (error) {
      showStatus(error.message || String(error));
    }
  });

  frame.addEventListener('load', () => {
    if (frame.src !== 'about:blank') showStatus('Panel yanıt verdi. Gömme engeli varsa yeni sekme simgesini kullan.');
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  const tab = await browser.tabs.getCurrent().catch(() => null);
  currentTabId = tab ? tab.id : null;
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
