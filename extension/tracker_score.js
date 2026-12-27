/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Third-Party Tracker Classification & Page Privacy Score (A-F). */
(function (root) {
  const RULES = [
    { category: 'Oturum Kaydedici / Heatmap', weight: 18, re: /(hotjar|fullstory|mouseflow|clarity\.ms|logrocket|smartlook|luckyorange|inspectlet)/i },
    { category: 'Reklam / Pazarlama', weight: 12, re: /(doubleclick|googlesyndication|googleadservices|adnxs|criteo|taboola|outbrain|ads\.|adsystem|pubmatic|rubiconproject|facebook\.net|connect\.facebook|tiktok\.com|snapchat|bing\.com\/bat)/i },
    { category: 'Analitik / Telemetri', weight: 8, re: /(google-analytics|googletagmanager|segment\.io|mixpanel|amplitude|plausible|matomo|newrelic|datadoghq|sentry\.io|stats\.|analytics\.)/i },
    { category: 'Sosyal Medya Gömme', weight: 6, re: /(platform\.twitter|syndication\.twitter|instagram\.com|linkedin\.com|youtube-nocookie|disqus)/i },
    { category: 'CDN / Yazı Tipi', weight: 1, re: /(cloudflare|jsdelivr|unpkg|cdnjs|fonts\.googleapis|fonts\.gstatic|akamai|fastly|cloudfront|bootstrapcdn)/i },
  ];

  function classifyHost(host) {
    const h = String(host || '').toLowerCase();
    for (const r of RULES) {
      if (r.re.test(h)) return { category: r.category, weight: r.weight };
    }
    return { category: 'Diğer 3. Taraf', weight: 3 };
  }

  function scoreThirdPartyHosts(hosts) {
    const items = [];
    const byCategory = {};
    let penalty = 0;
    for (const host of hosts || []) {
      const { category, weight } = classifyHost(host);
      items.push({ host, category, weight });
      byCategory[category] = (byCategory[category] || 0) + 1;
      penalty += weight;
    }
    const score = Math.max(0, 100 - penalty);
    const grade = score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 55 ? 'C' : score >= 35 ? 'D' : 'F';
    return { score, grade, total: items.length, byCategory, items };
  }

  const api = { classifyHost, scoreThirdPartyHosts };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuTrackerScore = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
