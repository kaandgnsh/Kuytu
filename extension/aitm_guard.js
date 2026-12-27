/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* In-Browser EDR & AiTM (Adversary-in-the-Middle) Phishing Shield. */
(function (root) {
  const BRANDS = [
    { name: 'Google', keywords: ['sign in - google', 'google hesap', 'accounts.google', 'gmail'], domains: ['google.com', 'google.com.tr', 'youtube.com', 'googleapis.com'] },
    { name: 'Microsoft', keywords: ['sign in to your account', 'microsoft account', 'office 365', 'outlook live'], domains: ['microsoft.com', 'live.com', 'office.com', 'microsoftonline.com', 'outlook.com'] },
    { name: 'GitHub', keywords: ['sign in to github', 'github'], domains: ['github.com', 'github.io'] },
    { name: 'Apple', keywords: ['apple id', 'icloud sign in', 'sign in with apple'], domains: ['apple.com', 'icloud.com'] },
    { name: 'e-Devlet', keywords: ['e-devlet kapısı', 'türkiye.gov.tr', 'turkiye.gov.tr', 'kimlik doğrulama sistemi'], domains: ['turkiye.gov.tr', 'gov.tr'] },
    { name: 'Ziraat Bankası', keywords: ['ziraat bankası', 'ziraat internet şube', 'ziraat mobil'], domains: ['ziraatbank.com.tr'] },
    { name: 'İş Bankası', keywords: ['iş bankası', 'isbank', 'işcep', 'internet şubesi iş'], domains: ['isbank.com.tr'] },
    { name: 'Garanti BBVA', keywords: ['garanti bbva', 'garanti internet'], domains: ['garantibbva.com.tr'] },
    { name: 'Akbank', keywords: ['akbank direkt', 'akbank internet'], domains: ['akbank.com', 'akbank.com.tr'] },
    { name: 'Yapı Kredi', keywords: ['yapı kredi', 'yapikredi internet'], domains: ['yapikredi.com.tr'] },
    { name: 'VakıfBank', keywords: ['vakıfbank', 'vakifbank internet'], domains: ['vakifbank.com.tr'] },
    { name: 'PayPal', keywords: ['log in to your paypal', 'paypal'], domains: ['paypal.com'] },
    { name: 'Discord', keywords: ['discord', 'welcome back! discord'], domains: ['discord.com', 'discordapp.com'] },
    { name: 'Steam', keywords: ['steam community', 'sign in to steam'], domains: ['steampowered.com', 'steamcommunity.com'] },
  ];

  function hostOf(url) {
    try {
      return new URL(String(url || '')).hostname.toLowerCase();
    } catch {
      return '';
    }
  }

  function isLocalHost(host) {
    return !host || host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.local');
  }

  function matchesDomain(host, domains) {
    return domains.some(d => host === d || host.endsWith(`.${d}`));
  }

  function inspectLoginPage({ url, title, hasPasswordInput, textSample, formAction } = {}) {
    const host = hostOf(url);
    if (!host || isLocalHost(host)) {
      return { suspicious: false, host, reason: '' };
    }
    const hay = `${String(title || '')} ${String(textSample || '').slice(0, 1500)}`.toLowerCase();
    const actionHost = formAction ? hostOf(formAction) : '';

    for (const brand of BRANDS) {
      if (matchesDomain(host, brand.domains)) continue;
      const matchedKw = brand.keywords.find(kw => hay.includes(kw));
      if (!matchedKw) continue;
      if (hasPasswordInput) {
        return {
          suspicious: true,
          severity: 'critical',
          brand: brand.name,
          host,
          officialDomains: brand.domains,
          matchedKeyword: matchedKw,
          reason: `Sayfa "${brand.name}" giriş ekranını taklit ediyor ancak alan adı (${host}) resmi alan adlarıyla (${brand.domains.join(', ')}) eşleşmiyor.`,
        };
      }
      if (actionHost && actionHost !== host && !matchesDomain(actionHost, brand.domains)) {
        return {
          suspicious: true,
          severity: 'high',
          brand: brand.name,
          host,
          officialDomains: brand.domains,
          matchedKeyword: matchedKw,
          reason: `"${brand.name}" form verisi tanınmayan harici alan adına (${actionHost}) gönderiliyor.`,
        };
      }
    }
    return { suspicious: false, host, reason: '' };
  }

  function summarizeEgress(entries) {
    const counts = new Map();
    for (const e of entries || []) {
      const h = hostOf(e.url || e);
      if (!h) continue;
      counts.set(h, (counts.get(h) || 0) + 1);
    }
    return [...counts.entries()]
      .map(([host, count]) => ({ host, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 50);
  }

  const api = { BRANDS, hostOf, inspectLoginPage, summarizeEgress };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuAitmGuard = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
