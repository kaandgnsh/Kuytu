/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* The panel for the look of one site. The browser keeps the values (KuytuLook.sys.mjs). */
const $ = (id) => document.getElementById(id);
const STEPS = {
  size: [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.5, 1.7, 2, 2.4, 3],
  speed: [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 3.5, 4],
};

document.addEventListener('DOMContentLoaded', async () => {
  const english = (await browser.storage.local.get({ kuytu_ui_lang: 'tr' })).kuytu_ui_lang === 'en';
  const say = (tr, en) => (english ? en : tr);
  document.documentElement.lang = english ? 'en' : 'tr';
  for (const node of document.querySelectorAll('[data-tr]')) node.textContent = english ? node.dataset.en : node.dataset.tr;
  for (const node of document.querySelectorAll('[data-label-tr]')) {
    node.setAttribute(node.localName === 'optgroup' ? 'label' : 'aria-label', english ? node.dataset.labelEn : node.dataset.labelTr);
  }

  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  let state = await browser.kuytuLook.get(tab.id);

  const isDark = () => state.site.dark ?? (state.mode === 'always' || (state.mode === 'system' && matchMedia('(prefers-color-scheme: dark)').matches));

  function render() {
    const { host, site } = state;
    $('host').textContent = host || say('Bu sayfanın görünümü değiştirilemez.', 'The look of this page cannot be changed.');
    $('fields').disabled = !host;
    $('dark').checked = Boolean(host) && isDark();
    $('dark-note').textContent = isDark() && state.page?.own
      ? say('Sitenin kendi koyu teması kullanılıyor.', 'The dark theme of the site itself is used.')
      : say('Kapatırsan bu site hep açık renk kalır.', 'When off, this site always stays light.');
    $('size').textContent = new Intl.NumberFormat(english ? 'en' : 'tr', { style: 'percent' }).format(site.size ?? 1);
    $('speed').textContent = `${new Intl.NumberFormat(english ? 'en' : 'tr').format(site.speed ?? 1)}×`;
    for (const button of document.querySelectorAll('[data-step]')) {
      const steps = STEPS[button.dataset.step];
      button.disabled = (site[button.dataset.step] ?? 1) === steps.at(Number(button.dataset.by) < 0 ? 0 : -1);
    }
    const { font = '' } = site;
    if (![...$('font').options].some((option) => option.value === font)) $('fonts').append(new Option(font, font));
    $('font').value = font;
    if (document.activeElement !== $('css')) $('css').value = site.css ?? '';
    $('reset').disabled = !Object.keys(site).length;
  }

  async function change(values) {
    $('message').textContent = '';
    try {
      state = await browser.kuytuLook.set(tab.id, values);
      render();
    } catch (error) {
      console.error(error);
      $('message').textContent = say('Seçimin kaydedilemedi. Sayfayı yenileyip yeniden dene.', 'Your choice was not saved. Reload the page and try again.');
    }
  }
  const refresh = async () => {
    state = await browser.kuytuLook.get(tab.id);
    render();
  };

  $('dark').addEventListener('change', async () => {
    const on = $('dark').checked;
    // Going back to what all sites do needs no record for this site.
    await change({ dark: null });
    if (isDark() !== on) await change({ dark: on });
    setTimeout(refresh, 400);
  });
  for (const button of document.querySelectorAll('[data-step]')) {
    button.addEventListener('click', () => {
      const { step, by } = button.dataset;
      const at = STEPS[step].indexOf(state.site[step] ?? 1);
      void change({ [step]: STEPS[step][at + Number(by)] ?? null });
    });
  }
  $('font').addEventListener('change', () => change({ font: $('font').value || null }));
  let timer = 0;
  const saveCss = () => {
    clearTimeout(timer);
    if ($('css').value !== (state.site.css ?? '')) return change({ css: $('css').value || null });
    return undefined;
  };
  $('css').addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(saveCss, 400);
  });
  // The panel can close before the timer ends.
  $('css').addEventListener('change', saveCss);
  window.addEventListener('pagehide', saveCss);
  $('reset').addEventListener('click', async () => {
    await change({ dark: null, font: null, size: null, css: null, speed: null });
    $('css').value = '';
    setTimeout(refresh, 400);
  });
  $('controls').addEventListener('click', () => { location.href = 'popup.html'; });

  $('private').hidden = !tab.incognito;
  $('own').open = Boolean(state.site.css);
  render();
  if (!state.host) return;
  const names = await browser.kuytuLook.fonts().catch(() => []);
  $('fonts').replaceChildren(...[...new Set([...names, ...(state.site.font ? [state.site.font] : [])])]
    .filter((name) => ![...$('font').options].some((option) => option.parentNode !== $('fonts') && option.value === name))
    .map((name) => new Option(name, name)));
  render();
});
