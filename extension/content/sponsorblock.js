/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.


 * SponsorBlock integration uses its recommended 4-character SHA-256 prefix
 * endpoint. The full video ID is not sent to SponsorBlock. */
(() => {
  'use strict';
  if (window.top !== window || !globalThis.browser || !browser.storage) return;

  const API = 'https://sponsor.ajay.app/api/skipSegments/';
  const TEXT = {
    tr: {
      found: (count) => count + ' SponsorBlock bölümü bulundu',
      skipped: (category, seconds) => 'SponsorBlock · ' + category + ' · ' + seconds + ' sn atlandı'
    },
    en: {
      found: (count) => count + ' SponsorBlock segments found',
      skipped: (category, seconds) => 'SponsorBlock · ' + category + ' · ' + seconds + 's skipped'
    }
  };
  let language = 'tr';
  const CATEGORY_LABELS = {
    tr: { sponsor: 'sponsor', selfpromo: 'kendi tanıtımı', intro: 'giriş', outro: 'çıkış',
      interaction: 'etkileşim', preview: 'ön izleme', music_offtopic: 'konu dışı müzik',
      filler: 'dolgu', hook: 'hook', poi_highlight: 'öne çıkan an', exclusive_access: 'özel erişim' },
    en: { sponsor: 'sponsor', selfpromo: 'self promotion', intro: 'intro', outro: 'outro',
      interaction: 'interaction', preview: 'preview', music_offtopic: 'off-topic music',
      filler: 'filler', hook: 'hook', poi_highlight: 'highlight', exclusive_access: 'exclusive access' }
  };
  let settings = {
    enabled: false,
    categories: ['sponsor', 'selfpromo', 'interaction']
  };
  let currentSegments = [];
  let loadedVideoId = '';
  let loadedSettingsSignature = '';
  let currentVideo = null;
  let skipped = new Set();
  let requestController = null;
  let observer = null;
  let toast = null;
  let navigationTimer = 0;

  function videoIdFromLocation() {
    try {
      const url = new URL(location.href);
      if (url.hostname.endsWith('youtube.com')) {
        return url.searchParams.get('v')
          || url.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]{11})/)?.[1]
          || '';
      }
      if (url.hostname.endsWith('youtube-nocookie.com')) {
        return url.pathname.match(/^\/(?:embed)\/([\w-]{11})/)?.[1] || '';
      }
    } catch (_error) {
      return '';
    }
    return '';
  }

  async function hashPrefix(videoId) {
    const input = new TextEncoder().encode(videoId);
    const digest = await crypto.subtle.digest('SHA-256', input);
    return Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 4);
  }

  function validSegment(segment) {
    if (!segment || !Array.isArray(segment.segment) || segment.segment.length !== 2) return false;
    const start = Number(segment.segment[0]);
    const end = Number(segment.segment[1]);
    return Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end > start;
  }

  async function fetchSegments(videoId) {
    if (!settings.enabled || !videoId || !settings.categories.length) return [];
    if (requestController) requestController.abort();
    requestController = new AbortController();

    const prefix = await hashPrefix(videoId);
    const params = new URLSearchParams({
      categories: JSON.stringify(settings.categories),
      actionTypes: JSON.stringify(['skip']),
      service: 'YouTube'
    });
    // Firefox MV2's content.fetch keeps the request in the page's
    // network context so Kuytu's per-tab/container Tor route still applies.
    const requestFetch = globalThis.content && typeof globalThis.content.fetch === 'function'
      ? globalThis.content.fetch.bind(globalThis.content)
      : window.fetch.bind(window);
    const response = await requestFetch(API + prefix + '?' + params.toString(), {
      method: 'GET',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      signal: requestController.signal
    });
    if (response.status === 404) return [];
    if (!response.ok) throw new Error('SponsorBlock API returned HTTP ' + response.status);
    const rows = await response.json();
    if (!Array.isArray(rows)) return [];
    const record = rows.find((row) => row && row.videoID === videoId);
    if (!record || !Array.isArray(record.segments)) return [];

    const allowed = new Set(settings.categories);
    return record.segments.filter((item) => {
      if (!validSegment(item) || !allowed.has(item.category)) return false;
      if (item.actionType && item.actionType !== 'skip') return false;
      return true;
    }).map((item) => ({
      start: Number(item.segment[0]),
      end: Number(item.segment[1]),
      videoDuration: Number(item.videoDuration) || null,
      category: String(item.category),
      uuid: String(item.UUID || '')
    })).sort((a, b) => a.start - b.start);
  }

  function showToast(message) {
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'kuytu-sponsorblock-toast';
      Object.assign(toast.style, {
        position: 'fixed',
        zIndex: '2147483647',
        right: '24px',
        bottom: '24px',
        padding: '9px 12px',
        borderRadius: '9px',
        background: 'rgba(12,18,15,.94)',
        border: '1px solid rgba(126,190,146,.55)',
        color: '#e7f5eb',
        font: '12px/1.4 system-ui,sans-serif',
        pointerEvents: 'none'
      });
      document.documentElement.appendChild(toast);
    }
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toast._hideTimer);
    toast._hideTimer = setTimeout(() => { if (toast) toast.hidden = true; }, 1800);
  }

  function attachVideo(videoId) {
    const video = document.querySelector('video.html5-main-video') || document.querySelector('video');
    if (!video) return;
    if (currentVideo === video) return;
    if (currentVideo) currentVideo.removeEventListener('timeupdate', onTimeUpdate);
    currentVideo = video;
    currentVideo.addEventListener('timeupdate', onTimeUpdate);
    loadedVideoId = videoId;
  }

  function onTimeUpdate() {
    if (!settings.enabled || !currentVideo || !currentSegments.length) return;
    const duration = Number(currentVideo.duration);
    if (Number.isFinite(duration) && duration > 0) {
      currentSegments = currentSegments.filter((segment) => {
        if (segment.start >= duration || segment.end > duration + 5) return false;
        if (!segment.videoDuration || segment.videoDuration <= 0) return true;
        const difference = Math.abs(duration - segment.videoDuration);
        const segmentLength = Math.max(segment.end - segment.start, 1);
        return difference < 1 || (difference < 5 && (difference / segmentLength) < 0.05);
      });
    }
    const now = Number(currentVideo.currentTime);
    const found = currentSegments.find((segment) =>
      now >= segment.start && now < segment.end - 0.15
      && !skipped.has(segment.uuid || (segment.start + ':' + segment.end))
    );
    if (!found) return;

    const key = found.uuid || (found.start + ':' + found.end);
    skipped.add(key);
    currentVideo.currentTime = Math.min(found.end + 0.05, Number.isFinite(duration) ? duration : found.end);
    const category = (CATEGORY_LABELS[language] || CATEGORY_LABELS.tr)[found.category] || found.category;
    showToast(TEXT[language].skipped(category, (found.end - found.start).toFixed(1)));
  }

  async function refreshForCurrentPage() {
    const videoId = videoIdFromLocation();
    if (!videoId) {
      if (requestController) requestController.abort();
      loadedVideoId = '';
      loadedSettingsSignature = '';
      currentSegments = [];
      return;
    }

    const signature = settings.enabled
      ? settings.categories.slice().sort().join('|')
      : 'disabled';
    if (videoId === loadedVideoId && signature === loadedSettingsSignature) {
      if (!currentVideo || !currentVideo.isConnected) attachVideo(videoId);
      return;
    }

    loadedVideoId = videoId;
    loadedSettingsSignature = signature;
    currentSegments = [];
    skipped = new Set();
    if (requestController) requestController.abort();
    if (!settings.enabled || settings.categories.length === 0) return;

    try {
      const segments = await fetchSegments(videoId);
      if (videoIdFromLocation() !== videoId
        || !settings.enabled
        || settings.categories.slice().sort().join('|') !== signature) {
        return;
      }
      currentSegments = segments;
      attachVideo(videoId);
      if (segments.length) {
        showToast(TEXT[language].found(segments.length));
      }
    } catch (error) {
      if (error && error.name !== 'AbortError') {
        // Network/API errors do not interfere with video playback.
        // A later YouTube navigation/update event can retry this same video.
        if (loadedVideoId === videoId && loadedSettingsSignature === signature) {
          loadedSettingsSignature = '';
        }
        console.debug('[Kuytu SponsorBlock]', error);
      }
    }
  }

  function scheduleRefresh() {
    clearTimeout(navigationTimer);
    navigationTimer = setTimeout(() => { void refreshForCurrentPage(); }, 350);
  }

  async function loadSettings() {
    try {
      const stored = await browser.storage.local.get({
        kuytu_sponsorblock_enabled: false,
        kuytu_sponsorblock_categories: ['sponsor', 'selfpromo', 'interaction'],
        kuytu_ui_lang: 'tr'
      });
      language = stored.kuytu_ui_lang === 'en' ? 'en' : 'tr';
      settings.enabled = Boolean(stored.kuytu_sponsorblock_enabled);
      settings.categories = Array.isArray(stored.kuytu_sponsorblock_categories)
        ? stored.kuytu_sponsorblock_categories.filter((item) => typeof item === 'string')
        : ['sponsor'];
      if (!settings.enabled) {
        if (requestController) requestController.abort();
        currentSegments = [];
      }
      scheduleRefresh();
    } catch (_error) {
      settings.enabled = false;
    }
  }

  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.kuytu_sponsorblock_enabled || changes.kuytu_sponsorblock_categories || changes.kuytu_ui_lang) {
      void loadSettings();
    }
  });

  document.addEventListener('yt-navigate-finish', scheduleRefresh);
  document.addEventListener('yt-page-data-updated', scheduleRefresh);
  window.addEventListener('popstate', scheduleRefresh);
  observer = new MutationObserver(() => {
    if (!currentVideo || !currentVideo.isConnected) {
      if (currentVideo) currentVideo.removeEventListener('timeupdate', onTimeUpdate);
      currentVideo = null;
      scheduleRefresh();
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  void loadSettings();
})();
