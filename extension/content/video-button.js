/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Shows a download button over videos that are one plain file. Streams built by
 * the page (blob:) and DRM video get no button, because the button could not work.
 * Off by default: the preinstalled Prism add-on shows a button of its own. */
(() => {
  const SETTING = 'kuytu_video_button_enabled';
  let enabled = false;
  let english = false;
  let host = null;
  let button = null;
  let current = null;
  let hideTimer = 0;

  const source = (video) => {
    const url = video.currentSrc || video.src;
    return !video.mediaKeys && /^https?:/i.test(url) ? url : null;
  };

  function build() {
    host = document.createElement('kuytu-video-button');
    host.style.cssText = 'all:initial;position:fixed;z-index:2147483647;display:none';
    const shadow = host.attachShadow({ mode: 'closed' });
    button = document.createElement('button');
    button.type = 'button';
    button.style.cssText = 'all:initial;box-sizing:border-box;padding:6px 12px;border:1px solid rgb(255 255 255/.25);'
      + 'border-radius:8px;background:rgb(22 22 23/.85);color:#f5f5f6;font:600 13px/1.4 "Spline Sans Mono","KaOS Sans","Inter Variable",Inter,system-ui,sans-serif;cursor:pointer';
    button.addEventListener('click', (event) => {
      // Only a real click may start a download; the page cannot script one.
      if (!event.isTrusted || !current) return;
      const url = source(current);
      if (url) void browser.runtime.sendMessage({ type: 'kuytu_download_video', url });
      hide();
    });
    shadow.append(button);
  }

  function hide() {
    clearTimeout(hideTimer);
    current = null;
    if (host) host.remove();
  }

  function show(video) {
    if (!host) build();
    button.textContent = english ? 'Download video' : 'Videoyu indir';
    current = video;
    // In full screen only the full-screen element's children are painted.
    const parent = document.fullscreenElement && document.fullscreenElement !== video
      ? document.fullscreenElement : document.documentElement;
    if (host.parentNode !== parent) parent.append(host);
    const box = video.getBoundingClientRect();
    host.style.display = 'block';
    host.style.top = `${Math.max(8, box.top + 8)}px`;
    host.style.left = `${Math.min(innerWidth, box.right) - host.offsetWidth - 8}px`;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hide, 2500);
  }

  document.addEventListener('mousemove', (event) => {
    if (!enabled) return;
    if (event.target === host) {
      clearTimeout(hideTimer);
      return;
    }
    // Players cover the video with their own layers, so look through them.
    const video = document.elementsFromPoint(event.clientX, event.clientY).find((node) => node.localName === 'video');
    if (video && video.clientWidth >= 200 && video.clientHeight >= 110 && source(video)) show(video);
  }, { capture: true, passive: true });
  document.addEventListener('scroll', hide, { capture: true, passive: true });

  const apply = (values) => {
    if (SETTING in values) enabled = values[SETTING] === true;
    if ('kuytu_ui_lang' in values) english = values.kuytu_ui_lang === 'en';
    if (!enabled) hide();
  };
  browser.storage.local.get({ [SETTING]: false, kuytu_ui_lang: 'tr' }).then(apply, () => {});
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === 'local') apply(Object.fromEntries(Object.entries(changes).map(([key, value]) => [key, value.newValue])));
  });
})();
