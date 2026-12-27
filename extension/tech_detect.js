/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Passive website technology & stack fingerprinter (mini Wappalyzer, zero extra requests). */
(function (root) {
  const SIGNATURES = [
    { name: 'Cloudflare', cat: 'CDN', test: d => /cloudflare/i.test(d.headers.server || '') || Boolean(d.headers['cf-ray']) },
    { name: 'Fastly', cat: 'CDN', test: d => Boolean(d.headers['x-served-by'] && /cache-/i.test(d.headers['x-served-by'])) || /fastly/i.test(d.headers.via || '') },
    { name: 'nginx', cat: 'Sunucu', test: d => /nginx/i.test(d.headers.server || '') },
    { name: 'Apache', cat: 'Sunucu', test: d => /apache/i.test(d.headers.server || '') },
    { name: 'Varnish', cat: 'Önbellek', test: d => Boolean(d.headers['x-varnish']) || /varnish/i.test(d.headers.via || '') },
    { name: 'Express', cat: 'Arka uç', test: d => /express/i.test(d.headers['x-powered-by'] || '') },
    { name: 'ASP.NET', cat: 'Arka uç', test: d => /asp\.net/i.test(d.headers['x-powered-by'] || '') || Boolean(d.headers['x-aspnet-version']) },
    { name: 'PHP', cat: 'Arka uç', test: d => /php/i.test(d.headers['x-powered-by'] || '') },
    { name: 'Laravel', cat: 'Arka uç', test: d => /laravel_session/i.test(d.cookies || '') },
    { name: 'Django', cat: 'Arka uç', test: d => /csrftoken/i.test(d.cookies || '') && /csrfmiddlewaretoken/i.test(d.html || '') },
    { name: 'Next.js', cat: 'Ön yüz', test: d => /__NEXT_DATA__|_next\/static/i.test(d.html || '') || /next\.js/i.test(d.headers['x-powered-by'] || '') },
    { name: 'Nuxt', cat: 'Ön yüz', test: d => /__NUXT__|_nuxt\//i.test(d.html || '') },
    { name: 'React', cat: 'Ön yüz', test: d => /data-reactroot|__REACT_DEVTOOLS|react(?:\.production|\.development)?\.min\.js/i.test(d.html || '') },
    { name: 'Vue.js', cat: 'Ön yüz', test: d => /data-v-[0-9a-f]{6,}|vue(?:\.runtime)?(?:\.min)?\.js/i.test(d.html || '') },
    { name: 'Angular', cat: 'Ön yüz', test: d => /ng-version=|ng-app=/i.test(d.html || '') },
    { name: 'Svelte', cat: 'Ön yüz', test: d => /svelte-[a-z0-9]{5,}/i.test(d.html || '') },
    { name: 'WordPress', cat: 'CMS', test: d => /wp-content\/|wp-includes\/|WordPress/i.test((d.html || '') + ' ' + (d.generator || '')) },
    { name: 'Shopify', cat: 'E-ticaret', test: d => /cdn\.shopify\.com|Shopify\.theme/i.test(d.html || '') },
    { name: 'Bootstrap', cat: 'CSS', test: d => /bootstrap(?:\.min)?\.css/i.test(d.html || '') },
    { name: 'Tailwind CSS', cat: 'CSS', test: d => /--tw-translate-x|--tw-ring-color/i.test(d.html || '') },
    { name: 'jQuery', cat: 'Kütüphane', test: d => /jquery(?:-\d[\d.]*)?(?:\.min)?\.js/i.test(d.html || '') },
  ];

  function detectTechnologies({ headers = [], html = '', cookies = '', generator = '' } = {}) {
    const hMap = {};
    if (Array.isArray(headers)) {
      for (const [k, v] of headers) hMap[String(k).toLowerCase()] = String(v ?? '');
    } else if (headers && typeof headers === 'object') {
      for (const [k, v] of Object.entries(headers)) hMap[k.toLowerCase()] = String(v ?? '');
    }
    const data = { headers: hMap, html: String(html || ''), cookies: String(cookies || ''), generator: String(generator || '') };
    return SIGNATURES.filter(sig => sig.test(data)).map(({ name, cat }) => ({ name, category: cat }));
  }

  const api = { detectTechnologies };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuTechDetect = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
