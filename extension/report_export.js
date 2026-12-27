/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Standalone Print-Ready HTML Security Report Generator (XSS-safe). */
(function (root) {
  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function buildHtmlSecurityReport({ url, title, report, tech, headersAdvice, createdAt } = {}) {
    const dateStr = new Date(createdAt || Date.now()).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
    const r = report || { grade: '?', score: 0, findings: [] };
    const findings = Array.isArray(r.findings) ? r.findings : [];
    const techList = Array.isArray(tech) ? tech : [];

    const rows = findings.length
      ? findings.map(f => `<tr>
          <td><span class="sev sev-${esc(f.severity || 'info')}">${esc((f.severity || 'info').toUpperCase())}</span></td>
          <td><strong>${esc(f.title)}</strong><div class="muted">${esc(f.category || '')}</div></td>
          <td><code>${esc(f.evidence || '—')}</code></td>
          <td>${esc(f.fix || '—')}</td>
        </tr>`).join('\n')
      : '<tr><td colspan="4">Pasif taramada bulgu saptanmadı.</td></tr>';

    const techHtml = techList.length
      ? techList.map(t => `<span class="pill">${esc(t.name)}${t.version ? ' ' + esc(t.version) : ''}</span>`).join(' ')
      : '<span class="muted">Belirlenmedi</span>';

    const adviceHtml = headersAdvice && (headersAdvice.nginx || headersAdvice.apache)
      ? `<h2>Önerilen Sunucu Güvenlik Başlıkları</h2>
         <h3>nginx</h3><pre>${esc(headersAdvice.nginx || '')}</pre>
         <h3>Apache</h3><pre>${esc(headersAdvice.apache || '')}</pre>`
      : '';

    return `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<title>Kuytu Güvenlik Raporu — ${esc(title || url || '')}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #111827; background: #fff; max-width: 980px; margin: 28px auto; padding: 0 20px; line-height: 1.5; }
  header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #e5e7eb; padding-bottom: 14px; margin-bottom: 20px; }
  .grade { font-size: 32px; font-weight: 800; padding: 8px 18px; border-radius: 10px; background: #111827; color: #fff; }
  .muted { color: #6b7280; font-size: 13px; }
  .pill { display: inline-block; background: #f3f4f6; border: 1px solid #d1d5db; border-radius: 999px; padding: 2px 10px; font-size: 12px; margin: 2px; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13px; }
  th, td { border: 1px solid #e5e7eb; padding: 8px 10px; text-align: left; vertical-align: top; }
  th { background: #f9fafb; }
  .sev { font-weight: 700; padding: 2px 7px; border-radius: 6px; font-size: 11px; color: #fff; }
  .sev-critical { background: #991b1b; } .sev-high { background: #dc2626; } .sev-medium { background: #d97706; } .sev-low { background: #2563eb; } .sev-info { background: #4b5563; }
  pre, code { font-family: ui-monospace, monospace; font-size: 12px; }
  pre { background: #f9fafb; border: 1px solid #e5e7eb; padding: 12px; border-radius: 8px; overflow-x: auto; }
</style>
</head>
<body>
  <header>
    <div>
      <h1>Kuytu Pasif Güvenlik Raporu</h1>
      <div><strong>Hedef:</strong> ${esc(url || '')}</div>
      <div class="muted">Tarih: ${esc(dateStr)} · Toplam bulgu: ${findings.length}</div>
    </div>
    <div class="grade">${esc(r.grade)} (${esc(r.score)}/100)</div>
  </header>
  <h2>Tespit Edilen Teknolojiler</h2>
  <div>${techHtml}</div>
  <h2>Bulgular</h2>
  <table>
    <thead><tr><th>Seviye</th><th>Bulgu</th><th>Kanıt</th><th>Önerilen Düzeltme</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  ${adviceHtml}
</body>
</html>`;
  }

  const api = { esc, buildHtmlSecurityReport };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuReportExport = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
