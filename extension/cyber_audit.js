/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Unified Full Cyber Audit Orchestrator: merges all Kuytu passive security engines into one report. */
(function (root) {
  const RANK = { critical: 4, high: 3, medium: 2, low: 1, info: 0 };
  const WEIGHT = { critical: 25, high: 15, medium: 7, low: 3, info: 0 };

  function mergeAuditResults({ url = '', vuln = null, sri = null, aitm = null, domainIntel = null, tech = [], apiEntries = [] } = {}) {
    const findings = [];
    const push = (category, severity, title, evidence, fix) => {
      findings.push({
        category,
        severity: severity || 'info',
        title: String(title || ''),
        evidence: String(evidence || '').slice(0, 220),
        fix: String(fix || ''),
      });
    };

    for (const f of vuln?.findings || []) {
      push('Web / Başlık / DOM', f.severity, f.title, f.evidence, f.fix);
    }
    for (const f of sri?.findings || []) {
      push('CDN / SRI Tedarik Zinciri', f.severity, f.reason, f.url, 'Güvenilir HTTPS CDN ve integrity="sha384-..." kullan.');
    }
    if (aitm?.suspicious) {
      push('AiTM / Oltalama', aitm.severity || 'critical', `Marka taklidi şüphesi: ${aitm.brand}`, aitm.host, aitm.reason);
    }
    if (domainIntel?.rdap?.newlyRegistered) {
      push('Alan Adı İstihbaratı', 'high', `Yeni kayıtlı alan adı (${domainIntel.rdap.ageDays} gün)`, domainIntel.domain, 'Yeni açılmış alan adlarına parola veya hassas veri girme.');
    }
    for (const f of domainIntel?.email?.findings || []) {
      push('DNS / E-posta Güvenliği', f.severity, f.text, domainIntel.domain, 'SPF, DMARC (p=quarantine/reject) ve CAA kayıtlarını tanımla.');
    }
    for (const api of apiEntries || []) {
      if (api.sensitiveParams?.length) {
        push('API / URL Sızıntısı', 'medium', `URL sorgusunda hassas parametre: ${api.sensitiveParams.join(', ')}`, `${api.method} ${api.origin}${api.path}`, 'Token/anahtarları URL yerine Authorization başlığında taşı.');
      }
    }

    findings.sort((a, b) => (RANK[b.severity] ?? 0) - (RANK[a.severity] ?? 0));
    const counts = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
    let penalty = 0;
    for (const f of findings) {
      counts[f.severity] = (counts[f.severity] || 0) + 1;
      penalty += WEIGHT[f.severity] || 0;
    }
    const score = Math.max(0, 100 - penalty);
    const grade = score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 55 ? 'C' : score >= 35 ? 'D' : 'F';
    const topFixes = [...new Set(findings.filter(f => f.fix).map(f => `[${f.severity.toUpperCase()}] ${f.fix}`))].slice(0, 6);

    return {
      url,
      score,
      grade,
      counts,
      total: findings.length,
      tech: Array.isArray(tech) ? tech : [],
      apiCount: (apiEntries || []).length,
      findings,
      topFixes,
    };
  }

  function formatAuditSummary(audit) {
    if (!audit) return 'Denetim sonucu yok.';
    const c = audit.counts || {};
    const lines = [
      `=== KUYTU TAM SİBER DENETİM RAPORU ===`,
      `Hedef: ${audit.url}`,
      `Genel Not: ${audit.grade} (${audit.score}/100)`,
      `Bulgular: ${audit.total} (Kritik: ${c.critical || 0}, Yüksek: ${c.high || 0}, Orta: ${c.medium || 0}, Düşük: ${c.low || 0}, Bilgi: ${c.info || 0})`,
      `Teknolojiler: ${(audit.tech || []).map(t => t.name).join(', ') || 'Belirlenmedi'} · Yakalanan API ucu: ${audit.apiCount || 0}`,
      '',
      'Öncelikli Düzeltmeler:',
      ...(audit.topFixes?.length ? audit.topFixes.map((x, i) => `${i + 1}. ${x}`) : ['Kritik/yüksek düzeltme gerekmiyor.']),
      '',
      'Tüm Bulgular:',
      ...(audit.findings.length
        ? audit.findings.map(f => `- [${f.severity.toUpperCase()}] (${f.category}) ${f.title}${f.evidence ? ` — ${f.evidence}` : ''}`)
        : ['Bulgu saptanmadı.']),
    ];
    return lines.join('\n');
  }

  const api = { mergeAuditResults, formatAuditSummary };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuCyberAudit = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
