/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

const $ = id => document.getElementById(id);
const say = (msg, err = false) => { $('message').textContent = msg; $('message').classList.toggle('error', err); };

let activeTabId = null;
let activeTabUrl = '';
let lastStorage = null;
let foundDuplicates = [];
let foundDead = [];

async function resolveTargetTab() {
  const param = Number(new URLSearchParams(location.search).get('tabId'));
  if (Number.isInteger(param) && param > 0) {
    try {
      const tab = await browser.tabs.get(param);
      activeTabId = tab.id;
      activeTabUrl = tab.url || '';
      $('target-tab').textContent = `Hedef sekme: ${tab.title || tab.url}`;
      return;
    } catch { /* fall through */ }
  }
  const tabs = await browser.tabs.query({ currentWindow: true });
  const web = tabs.find(t => /^https?:\/\//i.test(t.url || '')) || tabs[0];
  if (web) {
    activeTabId = web.id;
    activeTabUrl = web.url || '';
    $('target-tab').textContent = `Hedef sekme: ${web.title || web.url}`;
  } else {
    $('target-tab').textContent = 'Açık web sekmesi bulunamadı.';
  }
}

async function bindSwitches() {
  const keys = {
    kuytu_secret_hunter_enabled: true,
    kuytu_request_rules_enabled: false,
    kuytu_matrix_enabled: false,
    kuytu_highlights_enabled: true,
    kuytu_email_mask_enabled: true,
    kuytu_email_mask_domain: '',
    kuytu_osint_vault_enabled: false,
    kuytu_osint_keywords: [],
    kuytu_text_expander_enabled: false,
    kuytu_ws_inspector_enabled: false,
    kuytu_cert_watch_enabled: false,
    kuytu_reading_aid_enabled: false,
    kuytu_vuln_monitor_enabled: true,
    kuytu_vuln_notify_level: 'high',
    kuytu_zapper_enabled: true,
    kuytu_paste_dlp_enabled: true,
    kuytu_clipboard_history_enabled: false,
    kuytu_fp_monitor_enabled: false,
    kuytu_aitm_enabled: true,
    kuytu_farbling_enabled: false,
    kuytu_webmcp_enabled: true,
    kuytu_research_space_enabled: true,
    kuytu_e2ee_sync_enabled: true,
    kuytu_api_mapper_enabled: true,
    kuytu_download_shield_enabled: true,
    kuytu_site_css_enabled: true,
    kuytu_vision_ocr_enabled: true,
    kuytu_lan_guard_enabled: true,
    kuytu_lan_guard_block: false,
    kuytu_auto_pip_enabled: false,
    kuytu_selection_bubble_enabled: true,
    kuytu_air_traffic_enabled: true,
    kuytu_download_shelf_enabled: true,
    kuytu_live_folders_enabled: true,
  };
  const cfg = await browser.storage.local.get(keys);
  const map = [
    ['sw-secrets', 'kuytu_secret_hunter_enabled'],
    ['sw-rules', 'kuytu_request_rules_enabled'],
    ['sw-matrix', 'kuytu_matrix_enabled'],
    ['sw-highlights', 'kuytu_highlights_enabled'],
    ['sw-email', 'kuytu_email_mask_enabled'],
    ['sw-osint', 'kuytu_osint_vault_enabled'],
    ['sw-expander', 'kuytu_text_expander_enabled'],
    ['sw-ws', 'kuytu_ws_inspector_enabled'],
    ['sw-cert', 'kuytu_cert_watch_enabled'],
    ['sw-reading', 'kuytu_reading_aid_enabled'],
    ['sw-vuln', 'kuytu_vuln_monitor_enabled'],
    ['sw-zapper', 'kuytu_zapper_enabled'],
    ['sw-paste-dlp', 'kuytu_paste_dlp_enabled'],
    ['sw-clip-history', 'kuytu_clipboard_history_enabled'],
    ['sw-fp', 'kuytu_fp_monitor_enabled'],
    ['sw-aitm', 'kuytu_aitm_enabled'],
    ['sw-farbling', 'kuytu_farbling_enabled'],
    ['sw-webmcp', 'kuytu_webmcp_enabled'],
    ['sw-research', 'kuytu_research_space_enabled'],
    ['sw-e2ee', 'kuytu_e2ee_sync_enabled'],
    ['sw-api-map', 'kuytu_api_mapper_enabled'],
    ['sw-dl-shield', 'kuytu_download_shield_enabled'],
    ['sw-site-css', 'kuytu_site_css_enabled'],
    ['sw-vision-ocr', 'kuytu_vision_ocr_enabled'],
    ['sw-lan-guard', 'kuytu_lan_guard_enabled'],
    ['sw-lan-block', 'kuytu_lan_guard_block'],
    ['sw-auto-pip', 'kuytu_auto_pip_enabled'],
    ['sw-sel-bubble', 'kuytu_selection_bubble_enabled'],
    ['sw-air-traffic', 'kuytu_air_traffic_enabled'],
    ['sw-dl-shelf', 'kuytu_download_shelf_enabled'],
    ['sw-live-folders', 'kuytu_live_folders_enabled'],
  ];
  for (const [id, key] of map) {
    $(id).checked = Boolean(cfg[key]);
    $(id).addEventListener('change', async () => {
      await browser.storage.local.set({ [key]: $(id).checked });
      say('Kaydedildi.');
    });
  }
  $('email-domain').value = cfg.kuytu_email_mask_domain || '';
  $('osint-keywords').value = (cfg.kuytu_osint_keywords || []).join(', ');
  $('vuln-notify-level').value = cfg.kuytu_vuln_notify_level || 'high';
  $('vuln-notify-level').addEventListener('change', async () => {
    await browser.storage.local.set({ kuytu_vuln_notify_level: $('vuln-notify-level').value });
    say('Bildirim eşiği kaydedildi.');
  });
}

async function renderRules() {
  const { kuytu_request_rules: rules } = await browser.storage.local.get({ kuytu_request_rules: [] });
  const root = $('list-rules');
  root.replaceChildren();
  rules.forEach((r, idx) => {
    const row = document.createElement('div');
    row.className = 'entry';
    const text = document.createElement('span');
    text.textContent = r.kind === 'redirect' ? `[Yönlendir] ${r.from} → ${r.to}` : `[Başlık] ${r.host} · ${r.name}: ${r.value}`;
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'small';
    del.textContent = 'Sil';
    del.onclick = async () => {
      rules.splice(idx, 1);
      await browser.storage.local.set({ kuytu_request_rules: rules });
      await renderRules();
    };
    row.append(text, del);
    root.append(row);
  });
}

async function renderMatrix() {
  if (!activeTabId) return;
  const [{ pageHost, rows }, { kuytu_matrix_rules: rules }] = await Promise.all([
    browser.runtime.sendMessage({ type: 'kuytu_power_matrix_get', tabId: activeTabId }),
    browser.storage.local.get({ kuytu_matrix_rules: {} }),
  ]);
  const root = $('list-matrix');
  root.replaceChildren();
  if (!rows.length) {
    const p = document.createElement('p');
    p.textContent = 'Bu sekmede kaydedilen 3. taraf isteği yok (sayfayı yenileyince dolar).';
    root.append(p);
    return;
  }
  for (const row of rows) {
    const card = document.createElement('div');
    card.className = 'entry';
    const title = document.createElement('b');
    title.textContent = row.host;
    card.append(title);
    for (const type of row.types) {
      const blocked = KuytuRequestMatrix.shouldBlock(rules, pageHost, row.host, type);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'small';
      btn.setAttribute('aria-pressed', String(blocked));
      btn.textContent = `${type}: ${blocked ? 'Engelli' : 'İzinli'}`;
      btn.onclick = async () => {
        const next = KuytuRequestMatrix.toggleCell(rules, pageHost, row.host, type);
        await browser.storage.local.set({ kuytu_matrix_rules: next });
        await renderMatrix();
      };
      card.append(' ', btn);
    }
    root.append(card);
  }
}

async function renderHighlights() {
  const { kuytu_highlights: store } = await browser.storage.local.get({ kuytu_highlights: {} });
  const root = $('list-highlights');
  root.replaceChildren();
  const pages = Object.entries(store);
  if (!pages.length) {
    const p = document.createElement('p');
    p.textContent = 'Henüz vurgu yok. Bir sayfada metin seçip sağ tıkla.';
    root.append(p);
    return;
  }
  for (const [url, list] of pages) {
    const card = document.createElement('div');
    card.className = 'entry';
    const head = document.createElement('b');
    head.textContent = `${list[0]?.title || url} (${list.length})`;
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'small';
    copy.textContent = 'Obsidian Markdown kopyala';
    copy.onclick = async () => {
      const md = KuytuHighlighter.toObsidianMarkdown({ url, title: list[0]?.title || url, highlights: list });
      await navigator.clipboard.writeText(md);
      say('Obsidian Markdown panoya kopyalandı.');
    };
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'small';
    del.textContent = 'Sil';
    del.onclick = async () => {
      delete store[url];
      await browser.storage.local.set({ kuytu_highlights: store });
      await renderHighlights();
    };
    card.append(head, ' ', copy, ' ', del);
    root.append(card);
  }
}

async function renderOsint() {
  const { kuytu_osint_vault: entries } = await browser.storage.local.get({ kuytu_osint_vault: [] });
  $('out-osint').textContent = entries.length
    ? KuytuOsintVault.exportTimelineMarkdown(entries.slice(0, 30), 'OSINT')
    : 'Henüz kayıt yok.';
}

document.addEventListener('DOMContentLoaded', async () => {
  await resolveTargetTab();
  await bindSwitches();
  let lastVulnReport = null;
  async function renderVulnReport(rescan = false) {
    if (!activeTabId) { $('vuln-summary').textContent = 'Web sekmesi bulunamadı.'; return; }
    lastVulnReport = await browser.runtime.sendMessage({ type: rescan ? 'kuytu_power_vuln_rescan' : 'kuytu_power_vuln_get', tabId: activeTabId }).catch(() => null);
    const root = $('list-vulns');
    root.replaceChildren();
    if (!lastVulnReport) { $('vuln-summary').textContent = 'Bu sayfa taranamadı (yalnız http/https).'; return; }
    const c = lastVulnReport.counts;
    $('vuln-summary').textContent = `Not: ${lastVulnReport.grade} (${lastVulnReport.score}/100) · Kritik ${c.critical} · Yüksek ${c.high} · Orta ${c.medium} · Düşük ${c.low} · Bilgi ${c.info}`;
    if (lastVulnReport.diff) {
      const d = lastVulnReport.diff;
      $('vuln-diff').textContent = `Önceki taramaya göre: ${d.added.length} yeni bulgu, ${d.resolved.length} kapanan, puan farkı ${d.scoreDelta >= 0 ? '+' : ''}${d.scoreDelta}`;
    } else {
      $('vuln-diff').textContent = 'Bu alan adı için ilk tarama kaydı oluşturuldu.';
    }
    if (!lastVulnReport.findings.length) {
      const p = document.createElement('p');
      p.textContent = 'Pasif taramada açık veya eksik başlık bulunmadı.';
      root.append(p);
      return;
    }
    for (const f of lastVulnReport.findings) {
      const card = document.createElement('div');
      card.className = 'entry';
      const head = document.createElement('div');
      head.className = 'finding-heading';
      const title = document.createElement('b');
      title.textContent = f.title;
      const badge = document.createElement('span');
      badge.className = `severity severity-${f.severity === 'critical' ? 'high' : f.severity}`;
      badge.textContent = f.severity.toUpperCase();
      head.append(title, badge);
      const detail = document.createElement('p');
      detail.textContent = f.detail + (f.evidence ? ` · Kanıt: ${f.evidence}` : '');
      const fix = document.createElement('small');
      fix.textContent = `Çözüm: ${f.fix}`;
      card.append(head, detail, fix);
      root.append(card);
    }
  }
  await renderVulnReport(false);
  $('btn-vuln-rescan').onclick = () => renderVulnReport(true);
  $('btn-vuln-copy').onclick = async () => {
    if (!lastVulnReport) return;
    await navigator.clipboard.writeText(KuytuVulnEngine.formatReportMarkdown(lastVulnReport));
    say('Güvenlik raporu Markdown olarak panoya kopyalandı.');
  };
  await renderRules();
  await renderMatrix();
  await renderHighlights();
  await renderOsint();

  $('btn-scan-secrets').onclick = async () => {
    if (!activeTabId) return;
    try {
      const res = await browser.runtime.sendMessage({ type: 'kuytu_power_scan_secrets', tabId: activeTabId });
      $('out-secrets').textContent = JSON.stringify(res, null, 2);
    } catch (e) {
      $('out-secrets').textContent = `Taranamadı: ${e.message || e}`;
    }
  };

  $('form-rule').onsubmit = async event => {
    event.preventDefault();
    const { kuytu_request_rules: rules } = await browser.storage.local.get({ kuytu_request_rules: [] });
    const kind = $('rule-kind').value;
    if (kind === 'redirect') {
      rules.push({ enabled: true, kind: 'redirect', from: $('rule-host').value.trim(), to: $('rule-value').value.trim() });
    } else {
      rules.push({ enabled: true, kind: 'header', host: $('rule-host').value.trim(), action: 'set', name: $('rule-name').value.trim(), value: $('rule-value').value });
    }
    await browser.storage.local.set({ kuytu_request_rules: rules });
    $('form-rule').reset();
    await renderRules();
    say('Kural eklendi.');
  };

  $('btn-refresh-matrix').onclick = renderMatrix;

  $('btn-load-storage').onclick = async () => {
    if (!activeTabId) return;
    lastStorage = await browser.runtime.sendMessage({ type: 'kuytu_power_storage_get', tabId: activeTabId });
    const root = $('list-storage');
    root.replaceChildren();
    const summary = document.createElement('p');
    summary.textContent = `Çerez: ${lastStorage.cookies.length} · localStorage: ${lastStorage.local.length} · sessionStorage: ${lastStorage.session.length}`;
    root.append(summary);
    for (const c of lastStorage.cookies.slice(0, 40)) {
      const row = document.createElement('div');
      row.className = 'entry';
      const label = document.createElement('span');
      label.textContent = `[Çerez] ${c.name} = ${String(c.value).slice(0, 40)}`;
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'small';
      del.textContent = 'Sil';
      del.onclick = async () => {
        await browser.cookies.remove({ url: lastStorage.url, name: c.name, storeId: lastStorage.storeId });
        row.remove();
      };
      row.append(label, ' ', del);
      root.append(row);
    }
  };

  $('btn-export-storage').onclick = async () => {
    if (!lastStorage) return;
    await navigator.clipboard.writeText(JSON.stringify(lastStorage, null, 2));
    say('Depolama JSON panoya kopyalandı.');
  };

  $('btn-save-domain').onclick = async () => {
    await browser.storage.local.set({ kuytu_email_mask_domain: $('email-domain').value.trim() });
    say('Alan adı kaydedildi.');
  };

  $('btn-gen-email').onclick = async () => {
    try {
      const alias = KuytuEmailMask.generateCatchAll($('email-domain').value.trim(), KuytuRequestMatrix.hostOf(activeTabUrl));
      await navigator.clipboard.writeText(alias);
      $('out-email').textContent = `Kopyalandı: ${alias}`;
    } catch (e) {
      $('out-email').textContent = e.message || String(e);
    }
  };

  $('btn-save-osint').onclick = async () => {
    const kws = $('osint-keywords').value.split(',').map(s => s.trim()).filter(Boolean);
    await browser.storage.local.set({ kuytu_osint_keywords: kws });
    say('Anahtar kelimeler kaydedildi.');
  };

  $('btn-export-osint').onclick = async () => {
    const { kuytu_osint_vault: entries } = await browser.storage.local.get({ kuytu_osint_vault: [] });
    await navigator.clipboard.writeText(KuytuOsintVault.exportTimelineMarkdown(entries, 'OSINT'));
    say('OSINT zaman çizelgesi panoya kopyalandı.');
  };

  $('btn-clear-osint').onclick = async () => {
    await browser.storage.local.set({ kuytu_osint_vault: [] });
    await renderOsint();
    say('OSINT kasası temizlendi.');
  };

  $('btn-scan-dups').onclick = async () => {
    const tree = await browser.bookmarks.getTree();
    const flat = [];
    const walk = nodes => {
      for (const n of nodes || []) {
        if (n.url) flat.push(n);
        if (n.children) walk(n.children);
      }
    };
    walk(tree);
    foundDuplicates = KuytuBookmarksClean.findDuplicates(flat);
    $('btn-remove-dups').disabled = foundDuplicates.length === 0;
    const root = $('list-bookmarks');
    root.replaceChildren();
    const p = document.createElement('p');
    p.textContent = foundDuplicates.length
      ? `${foundDuplicates.length} çift yer imi bulundu.`
      : 'Çift yer imi bulunmadı.';
    root.append(p);
    for (const d of foundDuplicates.slice(0, 50)) {
      const row = document.createElement('div');
      row.className = 'entry';
      row.textContent = `${d.title} — ${d.url}`;
      root.append(row);
    }
  };

  $('btn-remove-dups').onclick = async () => {
    for (const d of foundDuplicates) await browser.bookmarks.remove(d.id).catch(() => {});
    const count = foundDuplicates.length;
    foundDuplicates = [];
    $('btn-remove-dups').disabled = true;
    $('list-bookmarks').textContent = `${count} çift yer imi silindi.`;
    say(`${count} çift yer imi silindi.`);
  };

  $('btn-scan-dead').onclick = async () => {
    $('list-bookmarks').textContent = 'Ölü yer imleri taranıyor…';
    const tree = await browser.bookmarks.getTree();
    const flat = [];
    const walk = nodes => { for (const n of nodes || []) { if (n.url) flat.push(n); if (n.children) walk(n.children); } };
    walk(tree);
    foundDead = await KuytuBookmarksClean.checkDeadBookmarks(flat.slice(0, 150));
    $('btn-remove-dead').disabled = foundDead.length === 0;
    const root = $('list-bookmarks');
    root.replaceChildren();
    const p = document.createElement('p');
    p.textContent = foundDead.length ? `${foundDead.length} ölü/erişilemeyen yer imi bulundu.` : 'Ölü yer imi bulunmadı.';
    root.append(p);
    for (const d of foundDead.slice(0, 50)) {
      const row = document.createElement('div');
      row.className = 'entry';
      row.textContent = `[${d.status || d.kind}] ${d.title} — ${d.url}`;
      root.append(row);
    }
  };

  $('btn-remove-dead').onclick = async () => {
    for (const d of foundDead) await browser.bookmarks.remove(d.id).catch(() => {});
    const count = foundDead.length;
    foundDead = [];
    $('btn-remove-dead').disabled = true;
    $('list-bookmarks').textContent = `${count} ölü yer imi silindi.`;
    say(`${count} ölü yer imi silindi.`);
  };

  async function renderSessions() {
    const { kuytu_session_snapshots: snaps } = await browser.storage.local.get({ kuytu_session_snapshots: [] });
    const root = $('list-sessions');
    root.replaceChildren();
    snaps.forEach((snap, idx) => {
      const row = document.createElement('div');
      row.className = 'entry';
      const head = document.createElement('b');
      head.textContent = `${snap.name} (${snap.tabs.length} sekme)`;
      const open = document.createElement('button');
      open.type = 'button';
      open.className = 'small';
      open.textContent = 'Yeni pencerede aç';
      open.onclick = async () => {
        const urls = snap.tabs.map(t => t.url);
        if (urls.length) await browser.windows.create({ url: urls });
      };
      const diffBtn = document.createElement('button');
      diffBtn.type = 'button';
      diffBtn.className = 'small';
      diffBtn.textContent = 'Farkı gör';
      diffBtn.onclick = async () => {
        const curTabs = await browser.tabs.query({ currentWindow: true });
        const d = KuytuSessions.diffSnapshots(snap.tabs, curTabs.filter(t => /^https?:\/\//i.test(t.url || '')));
        $('out-session-diff').hidden = false;
        $('out-session-diff').textContent = `Aynı: ${d.unchangedCount}\n+ Yeni (${d.added.length}):\n${d.added.map(t => '  + ' + t.url).join('\n')}\n- Eksik (${d.removed.length}):\n${d.removed.map(t => '  - ' + t.url).join('\n')}`;
      };
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'small';
      del.textContent = 'Sil';
      del.onclick = async () => {
        snaps.splice(idx, 1);
        await browser.storage.local.set({ kuytu_session_snapshots: snaps });
        await renderSessions();
      };
      row.append(head, ' ', open, ' ', diffBtn, ' ', del);
      root.append(row);
    });
  }
  await renderSessions();

  $('form-session').onsubmit = async event => {
    event.preventDefault();
    const tabs = await browser.tabs.query({ currentWindow: true });
    const snap = KuytuSessions.createSnapshot($('session-name').value, tabs);
    const { kuytu_session_snapshots: snaps } = await browser.storage.local.get({ kuytu_session_snapshots: [] });
    snaps.unshift(snap);
    await browser.storage.local.set({ kuytu_session_snapshots: snaps.slice(0, 50) });
    $('form-session').reset();
    await renderSessions();
    say('Oturum kaydedildi.');
  };

  async function renderSnippets() {
    const { kuytu_text_snippets: list } = await browser.storage.local.get({ kuytu_text_snippets: KuytuTextExpander.DEFAULT_SNIPPETS });
    const root = $('list-snippets');
    root.replaceChildren();
    list.forEach((item, idx) => {
      const row = document.createElement('div');
      row.className = 'entry';
      const label = document.createElement('span');
      label.textContent = `${item.trigger} → ${item.replacement}`;
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'small';
      del.textContent = 'Sil';
      del.onclick = async () => {
        list.splice(idx, 1);
        await browser.storage.local.set({ kuytu_text_snippets: list });
        await renderSnippets();
      };
      row.append(label, ' ', del);
      root.append(row);
    });
  }
  await renderSnippets();

  $('form-snippet').onsubmit = async event => {
    event.preventDefault();
    const { kuytu_text_snippets: list } = await browser.storage.local.get({ kuytu_text_snippets: KuytuTextExpander.DEFAULT_SNIPPETS });
    list.push({ trigger: $('snip-trigger').value.trim(), replacement: $('snip-value').value });
    await browser.storage.local.set({ kuytu_text_snippets: list });
    $('form-snippet').reset();
    await renderSnippets();
    say('Kısaltma eklendi.');
  };

  $('btn-jwt-decode').onclick = () => {
    try {
      $('out-jwt').textContent = JSON.stringify(KuytuJwtInspector.decodeJwt($('jwt-input').value), null, 2);
    } catch (e) {
      $('out-jwt').textContent = e.message || String(e);
    }
  };

  $('btn-jwt-scan').onclick = async () => {
    if (!activeTabId) return;
    const st = await browser.runtime.sendMessage({ type: 'kuytu_power_storage_get', tabId: activeTabId });
    const tokens = KuytuJwtInspector.findJwts(JSON.stringify(st));
    if (!tokens.length) { $('out-jwt').textContent = 'Bu sekmede JWT bulunamadı.'; return; }
    $('jwt-input').value = tokens[0];
    $('out-jwt').textContent = JSON.stringify(tokens.map(t => KuytuJwtInspector.decodeJwt(t)), null, 2);
  };

  $('btn-ws-refresh').onclick = async () => {
    if (!activeTabId) return;
    const { frames } = await browser.runtime.sendMessage({ type: 'kuytu_power_ws_get', tabId: activeTabId });
    $('out-ws').textContent = frames.length ? JSON.stringify(frames.slice(0, 50), null, 2) : 'Henüz çerçeve yok.';
  };

  const { kuytu_cert_alerts: certAlerts } = await browser.storage.local.get({ kuytu_cert_alerts: [] });
  if (certAlerts.length) $('out-cert').textContent = JSON.stringify(certAlerts, null, 2);

  $('eq-gain').oninput = () => { $('eq-gain-label').textContent = `${$('eq-gain').value}%`; };
  $('btn-eq-apply').onclick = async () => {
    if (!activeTabId) return;
    const gain = Number($('eq-gain').value);
    const bands = KuytuAudioEq.PRESETS[$('eq-preset').value] || KuytuAudioEq.PRESETS.flat;
    const res = await browser.runtime.sendMessage({ type: 'kuytu_power_audio_eq', tabId: activeTabId, gain, bands });
    say(`Ses EQ uygulandı (${res?.count || 0} medya öğesi).`);
  };

  if (activeTabId) {
    const ar = await browser.runtime.sendMessage({ type: 'kuytu_power_autoreload_get', tabId: activeTabId }).catch(() => ({ seconds: 0 }));
    $('autoreload-sec').value = String(ar.seconds || 0);
  }
  $('btn-autoreload').onclick = async () => {
    if (!activeTabId) return;
    const seconds = Number($('autoreload-sec').value);
    const res = await browser.runtime.sendMessage({ type: 'kuytu_power_autoreload_set', tabId: activeTabId, seconds });
    say(res.seconds ? `Otomatik yenileme açıldı (${res.seconds} sn).` : 'Otomatik yenileme kapatıldı.');
  };

  const { kuytu_scratchpad: pad } = await browser.storage.local.get({ kuytu_scratchpad: '' });
  $('scratchpad').value = pad || '';
  $('scratchpad').addEventListener('input', () => {
    void browser.storage.local.set({ kuytu_scratchpad: $('scratchpad').value });
  });
  $('btn-scratch-copy').onclick = async () => {
    await navigator.clipboard.writeText($('scratchpad').value);
    say('Karalama defteri panoya kopyalandı.');
  };
  $('btn-scratch-clear').onclick = async () => {
    $('scratchpad').value = '';
    await browser.storage.local.set({ kuytu_scratchpad: '' });
    say('Karalama defteri temizlendi.');
  };

  $('btn-dev-json').onclick = () => {
    try { $('out-dev').textContent = KuytuDevUtils.formatJson($('dev-a').value); }
    catch (e) { $('out-dev').textContent = `JSON hatası: ${e.message || e}`; }
  };
  $('btn-dev-diff').onclick = () => {
    $('out-dev').textContent = KuytuDevUtils.diffLines($('dev-a').value, $('dev-b').value);
  };

  async function paintPomodoro() {
    const { kuytu_pomodoro: st } = await browser.storage.local.get({ kuytu_pomodoro: null });
    const rem = KuytuPomodoro.remainingMs(st);
    $('pomo-status').textContent = st && st.running && rem > 0
      ? `${st.phase === 'break' ? 'Mola' : 'Odak'}: ${KuytuPomodoro.formatRemaining(rem)} kaldı`
      : 'Durduruldu.';
  }
  await paintPomodoro();
  setInterval(() => void paintPomodoro(), 1000);
  $('btn-pomo-25').onclick = async () => { await browser.runtime.sendMessage({ type: 'kuytu_power_pomodoro_start', minutes: 25, phase: 'work' }); await paintPomodoro(); };
  $('btn-pomo-50').onclick = async () => { await browser.runtime.sendMessage({ type: 'kuytu_power_pomodoro_start', minutes: 50, phase: 'work' }); await paintPomodoro(); };
  $('btn-pomo-5').onclick = async () => { await browser.runtime.sendMessage({ type: 'kuytu_power_pomodoro_start', minutes: 5, phase: 'break' }); await paintPomodoro(); };
  $('btn-pomo-stop').onclick = async () => { await browser.runtime.sendMessage({ type: 'kuytu_power_pomodoro_stop' }); await paintPomodoro(); };

  $('btn-col-check').onclick = () => {
    try {
      const r = KuytuColorTools.contrastReport($('col-fg').value, $('col-bg').value);
      $('out-col').textContent = `Oran: ${r.ratio}:1\nAA Normal (>=4.5): ${r.aaNormal ? 'GEÇTİ' : 'KALDI'}\nAA Büyük (>=3.0): ${r.aaLarge ? 'GEÇTİ' : 'KALDI'}\nAAA (>=7.0): ${r.aaaNormal ? 'GEÇTİ' : 'KALDI'}\n${r.fgRgb} / ${r.bgRgb}`;
    } catch (e) {
      $('out-col').textContent = e.message || String(e);
    }
  };

  let extractedLinks = [];
  $('btn-extract-links').onclick = async () => {
    if (!activeTabId) return;
    const res = await browser.runtime.sendMessage({ type: 'kuytu_power_extract_links', tabId: activeTabId });
    extractedLinks = KuytuLinkExtractor.filterLinks([...(res.links || []), ...(res.media || [])], $('link-filter').value);
    $('out-links').textContent = extractedLinks.length
      ? `${extractedLinks.length} öğe:\n` + extractedLinks.slice(0, 60).map(i => `${i.text} — ${i.url}`).join('\n')
      : 'Eşleşen bağlantı bulunamadı.';
  };
  $('btn-copy-links').onclick = async () => {
    if (!extractedLinks.length) return;
    await navigator.clipboard.writeText(KuytuLinkExtractor.toMarkdownLinks(extractedLinks));
    say('Bağlantılar Markdown olarak panoya kopyalandı.');
  };

  $('btn-tech-detect').onclick = async () => {
    if (!activeTabId) return;
    const list = await browser.runtime.sendMessage({ type: 'kuytu_power_tech_detect', tabId: activeTabId });
    $('out-tech').textContent = list.length ? list.map(t => `[${t.category}] ${t.name}`).join('\n') : 'Belirgin teknoloji imzası bulunmadı.';
  };

  $('btn-addon-audit').onclick = async () => {
    const list = await browser.runtime.sendMessage({ type: 'kuytu_power_addon_audit' });
    $('out-addons').textContent = list.length
      ? list.map(a => `[${a.risk.toUpperCase()} · ${a.score}] ${a.name} (${a.enabled ? 'Açık' : 'Kapalı'})${a.reasons.length ? ' — ' + a.reasons.join(', ') : ''}`).join('\n')
      : 'Denetlenecek eklenti bulunamadı.';
  };

  $('btn-blur-toggle').onclick = async () => {
    if (!activeTabId) return;
    const res = await browser.runtime.sendMessage({ type: 'kuytu_power_blur_toggle', tabId: activeTabId });
    $('out-blur').textContent = res.blurred ? `${res.blurred} hassas alan bulanıklaştırıldı.` : 'Bulanıklaştırma kaldırıldı.';
  };

  $('form-stash').onsubmit = async event => {
    event.preventDefault();
    const tabs = await browser.tabs.query({ currentWindow: true });
    const stashable = KuytuTabStash.filterStashableTabs(tabs);
    if (!stashable.length) { $('out-stash').textContent = 'Zulasalanacak başka web sekmesi yok.'; return; }
    const folder = await browser.bookmarks.create({ title: KuytuTabStash.stashFolderTitle($('stash-name').value) });
    for (const t of stashable) await browser.bookmarks.create({ parentId: folder.id, title: t.title || t.url, url: t.url });
    await browser.tabs.remove(stashable.map(t => t.id));
    $('form-stash').reset();
    $('out-stash').textContent = `${stashable.length} sekme "${folder.title}" yer imi klasörüne zulasalandı ve kapatıldı.`;
  };

  $('btn-zapper-start').onclick = async () => {
    if (!activeTabId) return;
    await browser.runtime.sendMessage({ type: 'kuytu_power_zapper_start', tabId: activeTabId });
    await browser.tabs.update(activeTabId, { active: true });
  };

  $('btn-zapper-clear').onclick = async () => {
    const host = KuytuRequestMatrix.hostOf(activeTabUrl);
    if (!host) return;
    const { kuytu_zapped_elements: st } = await browser.storage.local.get({ kuytu_zapped_elements: {} });
    delete st[host];
    await browser.storage.local.set({ kuytu_zapped_elements: st });
    say(`${host} gizlenen öğeleri sıfırlandı.`);
  };

  $('tts-rate').oninput = () => { $('tts-rate-label').textContent = `${Number($('tts-rate').value).toFixed(1)}x`; };
  $('btn-ruler').onclick = async () => {
    if (!activeTabId) return;
    const r = await browser.runtime.sendMessage({ type: 'kuytu_power_ruler_toggle', tabId: activeTabId });
    say(r.active ? 'Okuma cetveli açıldı.' : 'Okuma cetveli kapatıldı.');
  };
  $('btn-tts-speak').onclick = async () => {
    if (!activeTabId) return;
    await browser.runtime.sendMessage({ type: 'kuytu_power_tts', tabId: activeTabId, action: 'speak', rate: Number($('tts-rate').value) });
    say('Sesli okuma başladı.');
  };
  $('btn-tts-stop').onclick = async () => {
    if (!activeTabId) return;
    await browser.runtime.sendMessage({ type: 'kuytu_power_tts', tabId: activeTabId, action: 'stop' });
    say('Sesli okuma durduruldu.');
  };

  $('form-chain').onsubmit = async event => {
    event.preventDefault();
    const steps = [...document.querySelectorAll('input[name="chain-step"]:checked')].map(i => i.value);
    if (!steps.length) { say('En az bir adım seç.', true); return; }
    const { kuytu_custom_chains: chains } = await browser.storage.local.get({ kuytu_custom_chains: [] });
    chains.push({ name: $('chain-name').value.trim(), steps });
    await browser.storage.local.set({ kuytu_custom_chains: chains });
    const json = JSON.stringify(chains);
    if (browser.kuytuLook?.setPaletteChains) {
      await browser.kuytuLook.setPaletteChains(json);
      say('Zincir doğrudan F2 / Ctrl+K komut paletine kaydedildi.');
    } else {
      await navigator.clipboard.writeText(json).catch(() => {});
      say('Zincir JSON panoya kopyalandı.');
    }
    $('out-chain').textContent = json;
    $('form-chain').reset();
  };

  let lastIocs = null;
  $('btn-ioc-extract').onclick = async () => {
    if (!activeTabId) return;
    lastIocs = await browser.runtime.sendMessage({ type: 'kuytu_power_ioc_extract', tabId: activeTabId });
    $('out-ioc').textContent = JSON.stringify(lastIocs, null, 2);
  };
  $('btn-ioc-defang').onclick = async () => {
    if (!lastIocs) return;
    const lines = [
      ...lastIocs.cves,
      ...lastIocs.ipv4.map(KuytuIocExtractor.defang),
      ...lastIocs.sha256,
      ...lastIocs.md5,
      ...lastIocs.urls.map(KuytuIocExtractor.defang),
    ];
    await navigator.clipboard.writeText(lines.join('\n'));
    say(`${lines.length} IoC defanged biçimde panoya kopyalandı.`);
  };

  $('btn-net-graph').onclick = async () => {
    if (!activeTabId) return;
    const [{ pageHost, rows }, { kuytu_matrix_rules: rules }] = await Promise.all([
      browser.runtime.sendMessage({ type: 'kuytu_power_matrix_get', tabId: activeTabId }),
      browser.storage.local.get({ kuytu_matrix_rules: {} }),
    ]);
    const enriched = rows.map(r => ({ ...r, blocked: r.types.some(t => KuytuRequestMatrix.shouldBlock(rules, pageHost, r.host, t)) }));
    const layout = KuytuNetGraph.buildGraphLayout(pageHost, enriched);
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${layout.width} ${layout.height}`);
    svg.style.width = '100%';
    svg.style.maxHeight = '320px';
    const mk = (tag, attrs, text) => {
      const el = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
      if (text) el.textContent = text;
      return el;
    };
    for (const n of layout.nodes) {
      svg.append(mk('line', { x1: layout.center.x, y1: layout.center.y, x2: n.x, y2: n.y, stroke: n.blocked ? '#ef4444' : '#64748b', 'stroke-width': 1.5, 'stroke-opacity': 0.7 }));
      svg.append(mk('circle', { cx: n.x, cy: n.y, r: 7, fill: n.blocked ? '#ef4444' : '#38bdf8' }));
      svg.append(mk('text', { x: n.x, y: n.y - 11, fill: 'currentColor', 'font-size': 10, 'text-anchor': 'middle' }, n.host.slice(0, 26)));
    }
    svg.append(mk('circle', { cx: layout.center.x, cy: layout.center.y, r: 14, fill: 'var(--accent)' }));
    svg.append(mk('text', { x: layout.center.x, y: layout.center.y + 26, fill: 'currentColor', 'font-size': 11, 'font-weight': 'bold', 'text-anchor': 'middle' }, layout.center.host));
    $('net-graph-box').replaceChildren(svg);
  };

  async function renderClips() {
    const { kuytu_clipboard_history: clips } = await browser.storage.local.get({ kuytu_clipboard_history: [] });
    const root = $('list-clips');
    root.replaceChildren();
    if (!clips.length) {
      const p = document.createElement('p');
      p.textContent = 'Pano geçmişi boş.';
      root.append(p);
      return;
    }
    for (const c of clips.slice(0, 30)) {
      const row = document.createElement('div');
      row.className = 'entry';
      const label = document.createElement('span');
      label.textContent = c.preview;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'small';
      btn.textContent = 'Kopyala';
      btn.onclick = async () => { await navigator.clipboard.writeText(c.text); say('Panoya kopyalandı.'); };
      row.append(label, ' ', btn);
      root.append(row);
    }
  }
  await renderClips();
  $('btn-clip-refresh').onclick = renderClips;
  $('btn-clip-clear').onclick = async () => {
    await browser.storage.local.set({ kuytu_clipboard_history: [] });
    await renderClips();
    say('Pano geçmişi temizlendi.');
  };

  $('btn-fp-refresh').onclick = async () => {
    if (!activeTabId) return;
    const sum = await browser.runtime.sendMessage({ type: 'kuytu_power_fp_get', tabId: activeTabId });
    $('out-fp').textContent = sum.total
      ? `Toplam ${sum.total} girişim:\n` + sum.entries.map(([k, n]) => `- ${k}: ${n}`).join('\n')
      : 'Bu sekmede parmak izi girişimi kaydedilmedi (izleme açıkken sayfayı yenile).';
  };

  let lastHdrText = '';
  $('btn-hdr-advise').onclick = async () => {
    if (!activeTabId) return;
    const res = await browser.runtime.sendMessage({ type: 'kuytu_power_header_advisor', tabId: activeTabId });
    lastHdrText = `# nginx\n${res.nginx}\n\n# Apache\n${res.apache}`;
    $('out-hdr').textContent = lastHdrText;
  };
  $('btn-hdr-copy').onclick = async () => {
    if (!lastHdrText) return;
    await navigator.clipboard.writeText(lastHdrText);
    say('Güvenlik başlığı yapılandırması panoya kopyalandı.');
  };

  $('btn-bulk-open').onclick = async () => {
    const urls = KuytuBulkUrls.extractBulkUrls($('bulk-urls-in').value, 30);
    if (!urls.length) { $('out-bulk').textContent = 'Geçerli URL bulunamadı.'; return; }
    for (const url of urls) await browser.tabs.create({ url, active: false });
    $('out-bulk').textContent = `${urls.length} URL arka planda yeni sekmelerde açıldı.`;
  };

  // 1) Engine Lockdown Mode (JIT/WASM/WebGL/remote fonts)
  async function syncLockdownUi() {
    if (!browser.kuytuLook?.getLockdown) {
      $('out-lockdown').textContent = 'Lockdown API yalnızca Kuytu Gecko derlemesinde etkin.';
      return;
    }
    const st = await browser.kuytuLook.getLockdown();
    $('sw-lockdown').checked = Boolean(st.enabled);
    $('out-lockdown').textContent = st.enabled
      ? 'LOCKDOWN ETKİN: JIT, WASM, WebGL ve uzak yazı tipleri kapalı.'
      : 'Lockdown kapalı (normal motor performansı).';
  }
  await syncLockdownUi();
  $('sw-lockdown').addEventListener('change', async () => {
    if (!browser.kuytuLook?.setLockdown) return;
    await browser.kuytuLook.setLockdown($('sw-lockdown').checked);
    await syncLockdownUi();
    say('Lockdown modu güncellendi.');
  });

  // 2) In-Browser EDR & AiTM Shield
  $('btn-aitm-scan').onclick = async () => {
    if (!activeTabId) return;
    const res = await browser.runtime.sendMessage({ type: 'kuytu_power_aitm_scan', tabId: activeTabId });
    const egressLines = (res.egress || []).slice(0, 15).map(e => `- ${e.host} (${e.count})`).join('\n') || 'Yok';
    $('out-aitm').textContent = (res.suspicious
      ? `⚠️ KRİTİK AiTM UYARISI (${res.brand}): ${res.reason}\n\n`
      : '✓ Bu sekmede marka taklidi / AiTM oltalama belirtisi görülmedi.\n\n')
      + `Çıkış hedefleri:\n${egressLines}`;
  };

  // 3) Local Agentic Browser & WebMCP Bridge
  let lastWebMcpJson = '';
  $('btn-webmcp-inspect').onclick = async () => {
    if (!activeTabId) return;
    const res = await browser.runtime.sendMessage({ type: 'kuytu_power_webmcp_inspect', tabId: activeTabId });
    if (res.blocked) {
      lastWebMcpJson = '';
      $('out-webmcp').textContent = `Engellendi: ${res.reason}`;
      return;
    }
    lastWebMcpJson = JSON.stringify(res, null, 2);
    $('out-webmcp').textContent = `Başlık: ${res.title}\nEtkileşimli A11y öğesi: ${res.tree.length}\nWebMCP aracı: ${res.tools.length}\nPrompt-injection filtresi: ${res.sanitized.injectionDetected ? 'TETİKLENDİ' : 'Temiz'}\n\n${lastWebMcpJson.slice(0, 2200)}`;
  };
  $('btn-webmcp-copy').onclick = async () => {
    if (!lastWebMcpJson) return;
    await navigator.clipboard.writeText(lastWebMcpJson);
    say('WebMCP & Accessibility Tree JSON panoya kopyalandı.');
  };

  // 4) Multi-Tab Local GPU Research Space (Ollama + Obsidian)
  async function loadOllamaModels() {
    const sel = $('research-model');
    try {
      const resp = await fetch('http://127.0.0.1:11434/api/tags');
      const data = await resp.json();
      const models = (data.models || []).map(m => m.name);
      sel.replaceChildren();
      if (!models.length) {
        const o = document.createElement('option');
        o.value = '';
        o.textContent = 'Ollama model bulunamadı';
        sel.append(o);
        return;
      }
      for (const name of models) {
        const o = document.createElement('option');
        o.value = name;
        o.textContent = name;
        sel.append(o);
      }
    } catch {
      sel.replaceChildren();
      const o = document.createElement('option');
      o.value = '';
      o.textContent = 'Ollama erişilemiyor (127.0.0.1:11434)';
      sel.append(o);
    }
  }
  void loadOllamaModels();
  $('btn-research-models').onclick = loadOllamaModels;

  let lastResearchMd = '';
  $('btn-research-run').onclick = async () => {
    const model = $('research-model').value;
    if (!model) { $('out-research').textContent = 'Önce yerel Ollama GPU servisini başlatıp model seç.'; return; }
    $('out-research').textContent = 'Açık sekmeler toplanıyor ve yerel GPU modeline gönderiliyor…';
    const { sources } = await browser.runtime.sendMessage({ type: 'kuytu_power_research_collect' });
    if (!sources || !sources.length) {
      $('out-research').textContent = 'Araştırılabilecek açık web sekmesi bulunamadı (hassas/gizli sekmeler hariç tutulur).';
      return;
    }
    const question = $('research-question').value.trim() || 'Bu sekmelerdeki temel bulguları karşılaştır ve özetle.';
    const prompt = KuytuResearchSpace.buildResearchPrompt(question, sources);
    try {
      const resp = await fetch('http://127.0.0.1:11434/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, prompt, stream: false }),
      });
      const json = await resp.json();
      const answer = json.response || '(Boş yanıt)';
      lastResearchMd = KuytuResearchSpace.toObsidianResearchNote({ question, model, answer, sources });
      $('out-research').textContent = `${sources.length} sekmeden sentez (${model}):\n\n${answer}`;
    } catch (err) {
      $('out-research').textContent = `Ollama hatası: ${err.message}`;
    }
  };
  $('btn-research-md').onclick = async () => {
    if (!lastResearchMd) return;
    await navigator.clipboard.writeText(lastResearchMd);
    say('Obsidian / SECOND-BRAIN Markdown notu panoya kopyalandı.');
  };

  // 5) Visual Mod & Theme Studio (Zen Mods style)
  async function syncStudioUi() {
    if (!browser.kuytuLook?.getThemeStudio) {
      $('out-studio').textContent = 'Tema Stüdyosu yalnızca Kuytu Gecko derlemesinde etkin.';
      return;
    }
    const st = await browser.kuytuLook.getThemeStudio();
    $('sw-studio').checked = Boolean(st.enabled);
    $('studio-tab-shape').value = st.config.tabShape;
    $('studio-density').value = st.config.density;
    $('studio-radius').value = st.config.radius;
    $('studio-blur').value = st.config.glassBlur;
    $('studio-accent').value = st.config.accentOverride || '';
    $('out-studio').textContent = JSON.stringify(st.config);
  }
  await syncStudioUi();
  const applyStudio = async () => {
    if (!browser.kuytuLook?.setThemeStudio) return;
    const next = await browser.kuytuLook.setThemeStudio({
      enabled: $('sw-studio').checked,
      config: {
        tabShape: $('studio-tab-shape').value,
        density: $('studio-density').value,
        radius: Number($('studio-radius').value),
        glassBlur: Number($('studio-blur').value),
        accentOverride: $('studio-accent').value.trim(),
      },
    });
    $('out-studio').textContent = JSON.stringify(next.config);
    say('Tema Stüdyosu canlı uygulandı.');
  };
  $('sw-studio').addEventListener('change', applyStudio);
  $('btn-studio-apply').onclick = applyStudio;
  $('btn-studio-export').onclick = async () => {
    await navigator.clipboard.writeText($('out-studio').textContent || '');
    say('Tema Stüdyosu preset JSON panoya kopyalandı.');
  };

  // 6) Cross-Device E2EE Sync Pack
  $('btn-e2ee-export').onclick = async () => {
    const pass = $('e2ee-pass').value;
    try {
      const [tabs, { kuytu_highlights: highlights }] = await Promise.all([
        browser.tabs.query({ currentWindow: true }),
        browser.storage.local.get({ kuytu_highlights: {} }),
      ]);
      const payload = {
        tabs: tabs.filter(t => !t.incognito && /^https?:\/\//i.test(t.url || '')).map(t => ({ title: t.title, url: t.url })),
        highlights,
      };
      const env = await KuytuE2eeSync.encryptBundle(payload, pass);
      const text = JSON.stringify(env);
      $('e2ee-box').value = text;
      await navigator.clipboard.writeText(text).catch(() => {});
      $('out-e2ee').textContent = `${payload.tabs.length} sekme AES-256-GCM ile şifrelendi ve panoya kopyalandı.`;
    } catch (err) {
      $('out-e2ee').textContent = `Hata: ${err.message}`;
    }
  };
  $('btn-e2ee-import').onclick = async () => {
    const pass = $('e2ee-pass').value;
    try {
      const payload = await KuytuE2eeSync.decryptBundle($('e2ee-box').value.trim(), pass);
      const tabs = Array.isArray(payload.tabs) ? payload.tabs : [];
      for (const t of tabs.slice(0, 30)) {
        if (/^https?:\/\//i.test(t.url || '')) await browser.tabs.create({ url: t.url, active: false });
      }
      if (payload.highlights && typeof payload.highlights === 'object') {
        const { kuytu_highlights: cur } = await browser.storage.local.get({ kuytu_highlights: {} });
        await browser.storage.local.set({ kuytu_highlights: { ...cur, ...payload.highlights } });
      }
      $('out-e2ee').textContent = `Paket çözüldü: ${tabs.length} sekme açıldı.`;
    } catch (err) {
      $('out-e2ee').textContent = `Çözme hatası (yanlış parola veya bozuk paket): ${err.message}`;
    }
  };

  // 7) Standalone Print-Ready HTML Security Report download
  $('btn-vuln-html').onclick = async () => {
    if (!activeTabId) return;
    const [report, tech, headersAdvice] = await Promise.all([
      browser.runtime.sendMessage({ type: 'kuytu_power_vuln_get', tabId: activeTabId }),
      browser.runtime.sendMessage({ type: 'kuytu_power_tech_detect', tabId: activeTabId }).catch(() => []),
      browser.runtime.sendMessage({ type: 'kuytu_power_header_advisor', tabId: activeTabId }).catch(() => null),
    ]);
    const html = KuytuReportExport.buildHtmlSecurityReport({
      url: activeTabUrl,
      title: activeTabUrl,
      report,
      tech,
      headersAdvice,
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kuytu-guvenlik-raporu-${Date.now()}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    say('Bağımsız HTML Güvenlik Raporu indirildi.');
  };

  // 8) Local File Hash (SHA-256 / SHA-1) & Extension Risk Inspector
  let lastFileSha256 = '';
  $('file-hash-in').addEventListener('change', async () => {
    const file = $('file-hash-in').files?.[0];
    if (!file) return;
    $('out-file-hash').textContent = 'Hesaplanıyor…';
    const risk = KuytuDownloadHash.assessFilenameRisk(file.name);
    const buf = new Uint8Array(await file.arrayBuffer());
    const [sha256, sha1] = await Promise.all([
      KuytuDownloadHash.hashBytes(buf, 'SHA-256'),
      KuytuDownloadHash.hashBytes(buf, 'SHA-1'),
    ]);
    lastFileSha256 = sha256;
    $('out-file-hash').textContent = `Dosya: ${file.name} (${file.size} bayt)\nRisk: ${risk.level.toUpperCase()} — ${risk.reason}\nSHA-256: ${sha256}\nSHA-1:   ${sha1}`;
  });
  $('btn-file-hash-copy').onclick = async () => {
    if (!lastFileSha256) return;
    await navigator.clipboard.writeText(lastFileSha256);
    say('SHA-256 panoya kopyalandı.');
  };

  // 9) Offline Codec & Hash Lab (CyberChef-lite)
  for (const btn of document.querySelectorAll('[data-codec]')) {
    btn.onclick = async () => {
      const inp = $('codec-in').value;
      const op = btn.dataset.codec;
      try {
        let out = '';
        if (op === 'b64e') out = KuytuCodecLab.base64Encode(inp);
        else if (op === 'b64d') out = KuytuCodecLab.base64Decode(inp);
        else if (op === 'urle') out = KuytuCodecLab.urlEncode(inp);
        else if (op === 'urld') out = KuytuCodecLab.urlDecode(inp);
        else if (op === 'hexe') out = KuytuCodecLab.hexEncode(inp);
        else if (op === 'hexd') out = KuytuCodecLab.hexDecode(inp);
        else if (op === 'rot13') out = KuytuCodecLab.rot13(inp);
        else if (op === 'ts') out = KuytuCodecLab.timestampToIso(inp);
        else if (op === 'sha256') out = await KuytuCodecLab.hashText(inp, 'SHA-256');
        else if (op === 'sha512') out = await KuytuCodecLab.hashText(inp, 'SHA-512');
        $('out-codec').textContent = out;
      } catch (err) {
        $('out-codec').textContent = `Hata: ${err.message}`;
      }
    };
  }

  // 10) Domain & Email Security Intel (RDAP + DoH)
  $('btn-domain-intel').onclick = async () => {
    if (!activeTabId) return;
    $('out-domain-intel').textContent = 'RDAP ve DoH kayıtları sorgulanıyor…';
    const res = await browser.runtime.sendMessage({ type: 'kuytu_power_domain_intel', tabId: activeTabId });
    if (res.error) { $('out-domain-intel').textContent = res.error; return; }
    const rdapLine = res.rdap
      ? `Kayıt: ${res.rdap.registeredAt || '—'} · Yaş: ${res.rdap.ageDays ?? '?'} gün${res.rdap.newlyRegistered ? ' ⚠️ YENİ ALAN ADI (<30 GÜN)' : ''}`
      : 'RDAP bilgisi alınamadı.';
    const emailLines = [
      `SPF: ${res.email.spf || 'YOK'}`,
      `DMARC (${res.email.dmarcPolicy}): ${res.email.dmarc || 'YOK'}`,
      `CAA kayıt sayısı: ${res.email.caaCount} · MX kayıt sayısı: ${res.email.mxCount}`,
      ...(res.email.findings || []).map(f => `[${f.severity.toUpperCase()}] ${f.text}`),
    ];
    $('out-domain-intel').textContent = `Alan adı: ${res.domain}\n${rdapLine}\n\n${emailLines.join('\n')}`;
  };

  // 11) Passive API & GraphQL Mapper
  let lastApiMd = '';
  const refreshApiMap = async () => {
    if (!activeTabId) return;
    const res = await browser.runtime.sendMessage({ type: 'kuytu_power_api_map_get', tabId: activeTabId });
    lastApiMd = res.markdown || '';
    $('out-api-map').textContent = lastApiMd;
  };
  $('btn-api-map-refresh').onclick = refreshApiMap;
  $('btn-api-map-copy').onclick = async () => {
    if (!lastApiMd) await refreshApiMap();
    if (!lastApiMd) return;
    await navigator.clipboard.writeText(lastApiMd);
    say('API envanteri Markdown olarak panoya kopyalandı.');
  };

  // 12) SRI & CDN Supply-Chain Audit
  $('btn-sri-audit').onclick = async () => {
    if (!activeTabId) return;
    const res = await browser.runtime.sendMessage({ type: 'kuytu_power_sri_audit', tabId: activeTabId });
    const lines = [
      `Harici kaynak: ${res.externalCount} · SRI korumalı: ${res.sriProtectedCount} · Bulgu: ${res.findings.length}`,
      ...res.findings.map(f => `[${f.severity.toUpperCase()}] <${f.tag}> ${f.url}\n  → ${f.reason}`),
    ];
    $('out-sri-audit').textContent = lines.join('\n');
  };

  // 13) Live Download Shield log
  const renderDlLog = async () => {
    const { kuytu_download_log: list } = await browser.storage.local.get({ kuytu_download_log: [] });
    $('out-dl-log').textContent = list.length
      ? list.slice(0, 25).map(e => `[${e.level.toUpperCase()}] ${e.filename} — ${e.reason}`).join('\n')
      : 'Henüz indirme kaydı yok.';
  };
  await renderDlLog();
  $('btn-dl-log-refresh').onclick = renderDlLog;
  $('btn-dl-log-clear').onclick = async () => {
    await browser.storage.local.set({ kuytu_download_log: [] });
    await renderDlLog();
    say('İndirme günlüğü temizlendi.');
  };

  // 14) Local GPU Vision OCR (Ollama)
  let lastOcrText = '';
  $('btn-ocr-file').onclick = async () => {
    const file = $('ocr-file').files?.[0];
    const model = $('ocr-model').value.trim();
    if (!file || !model) { $('out-ocr').textContent = 'Görsel ve yerel Ollama Vision modeli adı gir.'; return; }
    $('out-ocr').textContent = 'Yerel GPU vision modeline gönderiliyor…';
    const dataUrl = await new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result);
      fr.onerror = () => reject(fr.error);
      fr.readAsDataURL(file);
    });
    try {
      const resp = await fetch('http://127.0.0.1:11434/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(KuytuVisionOcr.buildOcrPayload({ model, base64Image: dataUrl })),
      });
      const json = await resp.json();
      lastOcrText = json.response || '(Metin bulunamadı)';
      $('out-ocr').textContent = lastOcrText;
    } catch (err) {
      $('out-ocr').textContent = `Ollama hatası: ${err.message}`;
    }
  };
  $('btn-ocr-copy').onclick = async () => {
    if (!lastOcrText) return;
    await navigator.clipboard.writeText(lastOcrText);
    say('OCR metni panoya kopyalandı.');
  };

  // 15) Per-Site Custom CSS (Mini Stylus)
  if (activeTabUrl) {
    const { kuytu_site_css_store: store } = await browser.storage.local.get({ kuytu_site_css_store: {} });
    $('site-css-text').value = KuytuSiteCss.cssForHost(store, activeTabUrl);
  }
  $('btn-site-css-save').onclick = async () => {
    if (!activeTabUrl) return;
    const { kuytu_site_css_store: store } = await browser.storage.local.get({ kuytu_site_css_store: {} });
    const next = KuytuSiteCss.setSiteCss(store, activeTabUrl, $('site-css-text').value);
    await browser.storage.local.set({ kuytu_site_css_store: next });
    say('Site özel CSS kaydedildi (sayfayı yenilemeden veya yenileyerek etkinleşir).');
  };
  $('btn-site-css-clear').onclick = async () => {
    if (!activeTabUrl) return;
    const { kuytu_site_css_store: store } = await browser.storage.local.get({ kuytu_site_css_store: {} });
    const next = KuytuSiteCss.setSiteCss(store, activeTabUrl, '');
    await browser.storage.local.set({ kuytu_site_css_store: next });
    $('site-css-text').value = '';
    say('Site özel CSS silindi.');
  };

  // 16) Live Tab Memory & Cleanup Board
  const renderTabMem = async () => {
    const tabs = await browser.tabs.query({ currentWindow: true });
    const groups = KuytuTabMemory.groupTabsByHost(tabs);
    const dups = KuytuTabMemory.findDuplicateTabIds(tabs);
    const disc = KuytuTabMemory.selectDiscardableTabIds(tabs);
    $('out-tabmem').textContent = [
      `Toplam sekme: ${tabs.length} · Uyutulabilir: ${disc.length} · Çift sekme: ${dups.length}`,
      '',
      ...groups.slice(0, 15).map(g => `- ${g.host}: ${g.total} sekme (${g.discarded} uyuyor)`),
    ].join('\n');
  };
  await renderTabMem();
  $('btn-tabmem-refresh').onclick = renderTabMem;
  $('btn-tabmem-discard').onclick = async () => {
    const tabs = await browser.tabs.query({ currentWindow: true });
    const ids = KuytuTabMemory.selectDiscardableTabIds(tabs);
    if (ids.length) await browser.tabs.discard(ids).catch(() => {});
    await renderTabMem();
    say(`${ids.length} arka plan sekmesi uyutuldu.`);
  };
  $('btn-tabmem-dedup').onclick = async () => {
    const tabs = await browser.tabs.query({ currentWindow: true });
    const ids = KuytuTabMemory.findDuplicateTabIds(tabs);
    if (ids.length) await browser.tabs.remove(ids);
    await renderTabMem();
    say(`${ids.length} çift sekme kapatıldı.`);
  };
  $('btn-tabmem-group').onclick = async () => {
    if (typeof browser.tabs.group !== 'function') { say('Sekme gruplama bu sürümde desteklenmiyor.', true); return; }
    const tabs = await browser.tabs.query({ currentWindow: true });
    const byHost = new Map();
    for (const t of tabs) {
      if (t.pinned || !/^https?:\/\//i.test(t.url || '')) continue;
      const h = KuytuRequestMatrix.hostOf(t.url);
      if (!h) continue;
      (byHost.get(h) || byHost.set(h, []).get(h)).push(t.id);
    }
    let grouped = 0;
    for (const [host, ids] of byHost.entries()) {
      if (ids.length < 2) continue;
      const gid = await browser.tabs.group({ tabIds: ids }).catch(() => null);
      if (gid != null && browser.tabGroups?.update) {
        await browser.tabGroups.update(gid, { title: host.slice(0, 22) }).catch(() => {});
      }
      grouped++;
    }
    say(grouped ? `${grouped} alan adı sekmeleri gruplandı.` : 'Gruplanacak 2+ sekmeli alan adı bulunamadı.');
  };

  // 17) Unified Full Cyber Audit (orchestrates all Kuytu passive security engines in parallel)
  let lastFullAudit = null;
  let lastFullAdvice = null;
  $('btn-full-audit').onclick = async () => {
    if (!activeTabId) return;
    $('out-full-audit').textContent = 'Tüm pasif siber motorlar paralel çalıştırılıyor (Web/DOM, SRI/CDN, AiTM, RDAP+DoH, Teknoloji, API)…';
    const [vuln, sri, aitm, domainIntel, tech, apiMap, headersAdvice] = await Promise.all([
      browser.runtime.sendMessage({ type: 'kuytu_power_vuln_rescan', tabId: activeTabId }).catch(() => null),
      browser.runtime.sendMessage({ type: 'kuytu_power_sri_audit', tabId: activeTabId }).catch(() => null),
      browser.runtime.sendMessage({ type: 'kuytu_power_aitm_scan', tabId: activeTabId }).catch(() => null),
      browser.runtime.sendMessage({ type: 'kuytu_power_domain_intel', tabId: activeTabId }).catch(() => null),
      browser.runtime.sendMessage({ type: 'kuytu_power_tech_detect', tabId: activeTabId }).catch(() => []),
      browser.runtime.sendMessage({ type: 'kuytu_power_api_map_get', tabId: activeTabId }).catch(() => ({ entries: [] })),
      browser.runtime.sendMessage({ type: 'kuytu_power_header_advisor', tabId: activeTabId }).catch(() => null),
    ]);
    lastFullAudit = KuytuCyberAudit.mergeAuditResults({
      url: activeTabUrl,
      vuln,
      sri,
      aitm,
      domainIntel,
      tech,
      apiEntries: apiMap?.entries || [],
    });
    lastFullAdvice = headersAdvice;
    $('out-full-audit').textContent = KuytuCyberAudit.formatAuditSummary(lastFullAudit);
  };
  $('btn-full-audit-html').onclick = () => {
    if (!lastFullAudit) return;
    const html = KuytuReportExport.buildHtmlSecurityReport({
      url: activeTabUrl,
      title: `Tam Siber Denetim — ${activeTabUrl}`,
      report: lastFullAudit,
      tech: lastFullAudit.tech,
      headersAdvice: lastFullAdvice,
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kuytu-tam-siber-denetim-${Date.now()}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    say('Birleşik Tam Siber Denetim HTML raporu indirildi.');
  };
  $('btn-full-audit-json').onclick = async () => {
    if (!lastFullAudit) return;
    await navigator.clipboard.writeText(JSON.stringify(lastFullAudit, null, 2));
    say('Tam Siber Denetim JSON panoya kopyalandı.');
  };

  // 18) Automatic Strict CSP Policy Builder
  let lastCspText = '';
  $('btn-csp-build').onclick = async () => {
    if (!activeTabId) return;
    const res = await browser.runtime.sendMessage({ type: 'kuytu_power_csp_draft', tabId: activeTabId });
    lastCspText = `# Header\n${res.header}\n\n# nginx\n${res.nginx}\n\n# Apache\n${res.apache}`;
    $('out-csp').textContent = lastCspText;
  };
  $('btn-csp-copy').onclick = async () => {
    if (!lastCspText) return;
    await navigator.clipboard.writeText(lastCspText);
    say('CSP taslağı panoya kopyalandı.');
  };

  // 19) security.txt (RFC 9116) & robots.txt Auditor
  $('btn-wellknown').onclick = async () => {
    if (!activeTabId) return;
    $('out-wellknown').textContent = 'Kontrol ediliyor…';
    const res = await browser.runtime.sendMessage({ type: 'kuytu_power_wellknown_audit', tabId: activeTabId });
    if (res.error) { $('out-wellknown').textContent = res.error; return; }
    const s = res.securityTxt;
    const r = res.robotsTxt;
    const lines = [
      `Hedef: ${res.origin}`,
      `security.txt: ${s.present ? (s.issues.length ? `VAR (uyarı: ${s.issues.join(' | ')})` : 'VAR ve RFC 9116 uyumlu') : 'YOK'}`,
      `robots.txt: ${r.present ? `VAR (${r.disallowCount} Disallow kuralı, ${r.sitemaps.length} Sitemap)` : 'YOK'}`,
      ...(r.sensitivePaths?.length ? ['', 'robots.txt içinde dikkat çeken hassas yollar:', ...r.sensitivePaths.map(p => `- ${p}`)] : []),
    ];
    $('out-wellknown').textContent = lines.join('\n');
  };

  // 20) Third-Party Tracker Classification & Privacy Score
  $('btn-tracker-score').onclick = async () => {
    if (!activeTabId) return;
    const res = await browser.runtime.sendMessage({ type: 'kuytu_power_tracker_score', tabId: activeTabId });
    const cats = Object.entries(res.byCategory || {}).map(([k, v]) => `- ${k}: ${v}`).join('\n') || '3. taraf istek yok';
    const top = (res.items || []).slice(0, 20).map(i => `- ${i.host} [${i.category}]`).join('\n');
    $('out-tracker-score').textContent = `Gizlilik Notu: ${res.grade} (${res.score}/100) · Toplam 3. taraf: ${res.total}\n\nKategoriler:\n${cats}${top ? `\n\nAlan adları:\n${top}` : ''}`;
  };

  // 21) Full TLS Certificate Chain Inspector
  $('btn-tls-inspect').onclick = async () => {
    if (!activeTabId) return;
    const res = await browser.runtime.sendMessage({ type: 'kuytu_power_tls_inspect', tabId: activeTabId });
    $('out-tls-inspect').textContent = res.text || 'TLS bilgisi yakalanmadı (sayfayı yenile).';
  };

  // 22) Passive DOM Intelligence
  $('btn-dom-intel').onclick = async () => {
    if (!activeTabId) return;
    const di = await browser.runtime.sendMessage({ type: 'kuytu_power_dom_intel', tabId: activeTabId });
    const lines = [
      `Gizli input: ${di.hiddenCount} · Toplam HTML yorumu: ${di.totalComments} (dikkat çeken: ${di.interestingComments.length}) · Meta: ${di.metas.length}`,
      ...(di.hydration?.length ? [`Hydration veri blokları: ${di.hydration.map(h => `${h.name} (${h.bytes}B)`).join(', ')}`] : []),
      '',
      'Gizli form alanları:',
      ...(di.hiddenInputs.slice(0, 20).map(i => `- ${i.name} = ${i.valuePreview}`) || ['Yok']),
      '',
      'Dikkat çeken HTML yorumları:',
      ...(di.interestingComments.slice(0, 15).map(c => `- ${c}`) || ['Yok']),
    ];
    $('out-dom-intel').textContent = lines.join('\n');
  };

  // 23) LAN / Localhost Rebinding Guard log
  const renderLanEvents = async () => {
    const { kuytu_lan_events: list } = await browser.storage.local.get({ kuytu_lan_events: [] });
    $('out-lan-events').textContent = list.length
      ? list.slice(0, 25).map(e => `[${e.blocked ? 'ENGELLENDİ' : 'İZLENDİ'}] ${e.pageHost} → ${e.targetUrl}`).join('\n')
      : 'Genel siteden yerel ağa erişim girişimi kaydedilmedi.';
  };
  await renderLanEvents();
  $('btn-lan-refresh').onclick = renderLanEvents;
  $('btn-lan-clear').onclick = async () => {
    await browser.storage.local.set({ kuytu_lan_events: [] });
    await renderLanEvents();
    say('LAN olay günlüğü temizlendi.');
  };

  // 24) Page Performance & Resource Weight Profiler
  $('btn-perf-audit').onclick = async () => {
    if (!activeTabId) return;
    const p = await browser.runtime.sendMessage({ type: 'kuytu_power_perf_audit', tabId: activeTabId });
    const lines = [
      `TTFB: ${p.ttfbMs ?? '—'} ms · DOM Hazır: ${p.domReadyMs ?? '—'} ms · Tam Yükleme: ${p.loadMs ?? '—'} ms`,
      `Kaynak: ${p.resourceCount} adet · Toplam: ${p.totalKb} KB · 3. Taraf oranı: %${p.thirdPartyPct}`,
      '',
      'En ağır kaynaklar:',
      ...(p.heaviest.map(h => `- [${h.type}] ${h.kb} KB — ${h.name.slice(0, 100)}`) || ['Yok']),
    ];
    $('out-perf-audit').textContent = lines.join('\n');
  };

  // 25) SingleFile Offline Page Archiver
  $('btn-singlefile').onclick = async () => {
    if (!activeTabId) return;
    $('out-singlefile').textContent = 'Sayfa ve stiller tek dosyada paketleniyor…';
    const res = await browser.runtime.sendMessage({ type: 'kuytu_power_singlefile_capture', tabId: activeTabId });
    const blob = new Blob([res.html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kuytu-arsiv-${Date.now()}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    $('out-singlefile').textContent = `İndirildi: ${res.title || res.url}\nBoyut: ${Math.round(res.html.length / 1024)} KB\nSHA-256: ${res.sha256}`;
    say('Tek dosya çevrimdışı arşiv indirildi.');
  };

  // 26) 100% Local GPU Page & Selection Translator (Ollama)
  let lastTranslation = '';
  $('btn-tr-grab').onclick = async () => {
    if (!activeTabId) return;
    const { text } = await browser.runtime.sendMessage({ type: 'kuytu_power_get_selection_or_text', tabId: activeTabId });
    $('tr-input').value = text || '';
  };
  $('btn-tr-run').onclick = async () => {
    const model = $('research-model').value;
    const text = $('tr-input').value.trim();
    if (!model) { $('out-tr').textContent = 'Önce Ollama GPU servisini başlat (Araştırma Alanı model listesi boş).'; return; }
    if (!text) { $('out-tr').textContent = 'Çevrilecek metin boş.'; return; }
    $('out-tr').textContent = `Yerel GPU (${model}) ile çevriliyor…`;
    try {
      const resp = await fetch('http://127.0.0.1:11434/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(KuytuLocalTranslate.buildTranslatePayload({ model, text, targetLang: $('tr-lang').value })),
      });
      const json = await resp.json();
      lastTranslation = json.response || '(Boş yanıt)';
      $('out-tr').textContent = lastTranslation;
    } catch (err) {
      $('out-tr').textContent = `Ollama hatası: ${err.message}`;
    }
  };
  $('btn-tr-copy').onclick = async () => {
    if (!lastTranslation) return;
    await navigator.clipboard.writeText(lastTranslation);
    say('Çeviri panoya kopyalandı.');
  };

  // 28) Pinned Side Web Panels
  const renderWebPanels = async () => {
    const root = $('list-web-panels');
    root.replaceChildren();
    if (!browser.kuytuLook?.getWebPanels) {
      const p = document.createElement('p');
      p.textContent = 'Yan web panelleri yalnızca Kuytu Gecko derlemesinde etkin.';
      root.append(p);
      return;
    }
    const list = await browser.kuytuLook.getWebPanels();
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      const row = document.createElement('div');
      row.className = 'entry';
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'small primary';
      openBtn.textContent = `Aç: ${item.name}`;
      openBtn.onclick = () => browser.kuytuLook.openWebPanel(item.url);
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'small secondary';
      delBtn.textContent = 'Sil';
      delBtn.onclick = async () => {
        const next = list.filter((_, idx) => idx !== i);
        await browser.kuytuLook.saveWebPanels(next);
        await renderWebPanels();
      };
      row.append(openBtn, ' ', delBtn);
      root.append(row);
    }
  };
  await renderWebPanels();
  $('btn-wp-add').onclick = async () => {
    if (!browser.kuytuLook?.getWebPanels) return;
    const url = $('wp-url').value.trim();
    const name = $('wp-name').value.trim() || url;
    if (!/^https?:\/\//i.test(url)) { say('Geçerli https:// URL gir.', true); return; }
    const cur = await browser.kuytuLook.getWebPanels();
    cur.push({ name, url });
    await browser.kuytuLook.saveWebPanels(cur);
    $('wp-name').value = '';
    $('wp-url').value = '';
    await renderWebPanels();
    say('Yan web paneli eklendi.');
  };
  $('btn-wp-open-cur').onclick = () => {
    if (browser.kuytuLook?.openWebPanel && /^https?:\/\//i.test(activeTabUrl || '')) {
      browser.kuytuLook.openWebPanel(activeTabUrl);
    }
  };

  // 29) Air Traffic Control + Per-Workspace Accent
  const renderAirTraffic = async () => {
    const { kuytu_air_traffic_rules: rules, kuytu_workspace_themes: themes } = await browser.storage.local.get({
      kuytu_air_traffic_rules: [],
      kuytu_workspace_themes: {},
    });
    const lines = [
      ...(rules.length ? rules.map(r => `- ${r.pattern} → ${r.workspaceId}`) : ['Yönlendirme kuralı yok.']),
      ...Object.entries(themes || {}).map(([ws, col]) => `[Tema] ${ws}: ${col}`),
    ];
    $('out-air-traffic').textContent = lines.join('\n');
  };
  await renderAirTraffic();
  $('btn-at-add').onclick = async () => {
    const pattern = $('at-pattern').value.trim();
    const workspaceId = $('at-ws').value.trim();
    if (!pattern || !workspaceId) return;
    const { kuytu_air_traffic_rules: rules } = await browser.storage.local.get({ kuytu_air_traffic_rules: [] });
    rules.push({ pattern, workspaceId });
    await browser.storage.local.set({ kuytu_air_traffic_rules: rules });
    $('at-pattern').value = '';
    await renderAirTraffic();
    say('Çalışma alanı yönlendirme kuralı eklendi.');
  };
  $('btn-ws-accent').onclick = async () => {
    const ws = $('at-ws').value.trim() || 'Genel';
    const hex = KuytuWorkspaceThemes.sanitizeColor($('ws-accent').value);
    const { kuytu_workspace_themes: cur } = await browser.storage.local.get({ kuytu_workspace_themes: {} });
    const next = KuytuWorkspaceThemes.setWorkspaceAccent(cur, ws, hex);
    await browser.storage.local.set({ kuytu_workspace_themes: next });
    if (browser.kuytuLook?.setThemeStudio) {
      await browser.kuytuLook.setThemeStudio({ accentOverride: hex });
    }
    await renderAirTraffic();
    say('Çalışma alanı vurgu rengi uygulandı.');
  };

  // 30) Smart Download Shelf
  const renderDlShelf = async () => {
    const root = $('list-dl-shelf');
    root.replaceChildren();
    const { items } = await browser.runtime.sendMessage({ type: 'kuytu_power_downloads_recent' });
    if (!items?.length) {
      const p = document.createElement('p');
      p.textContent = 'Son indirme yok.';
      root.append(p);
      return;
    }
    for (const d of items.slice(0, 10)) {
      const row = document.createElement('div');
      row.className = 'entry';
      const title = document.createElement('span');
      title.textContent = `${d.filename} (${Math.round((d.bytes || 0) / 1024)} KB) · Öneri: ${d.suggested}`;
      const showBtn = document.createElement('button');
      showBtn.type = 'button';
      showBtn.className = 'small secondary';
      showBtn.textContent = 'Klasörde göster';
      showBtn.onclick = () => browser.runtime.sendMessage({ type: 'kuytu_power_download_show', id: d.id });
      row.append(title, ' ', showBtn);
      root.append(row);
    }
  };
  await renderDlShelf();
  $('btn-dl-shelf-refresh').onclick = renderDlShelf;

  // 31) Live Folders (RSS / GitHub Atom)
  $('btn-lf-fetch').onclick = async () => {
    const url = $('lf-url').value.trim();
    if (!url) return;
    $('out-live-folders').textContent = 'Akış çekiliyor…';
    const res = await browser.runtime.sendMessage({ type: 'kuytu_power_live_feed_fetch', url });
    if (res.error) { $('out-live-folders').textContent = `Hata: ${res.error}`; return; }
    $('out-live-folders').textContent = res.items.length
      ? res.items.map((it, i) => `${i + 1}. ${it.title}\n   ${it.url}`).join('\n')
      : 'Akışta öğe bulunamadı.';
  };

  // 32) Keyboard Shortcut Studio & Collision Detector
  const renderShortcuts = async () => {
    const root = $('list-shortcuts');
    root.replaceChildren();
    if (!browser.commands?.getAll) {
      $('out-sc-conflicts').textContent = 'Kısayol API kullanılamıyor.';
      return;
    }
    const cmds = await browser.commands.getAll();
    const conflicts = KuytuShortcutStudio.findShortcutConflicts(cmds);
    $('out-sc-conflicts').textContent = conflicts.length
      ? `⚠️ Çakışmalar:\n${conflicts.map(c => `- ${c.shortcut}: ${c.commands.join(', ')}`).join('\n')}`
      : `✓ ${cmds.length} kısayol tarandı, çakışma yok.`;
    for (const c of cmds) {
      const row = document.createElement('div');
      row.className = 'entry';
      const label = document.createElement('span');
      label.textContent = `${c.description || c.name}: `;
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.value = c.shortcut || '';
      inp.placeholder = 'Alt+Shift+K';
      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'small secondary';
      saveBtn.textContent = 'Kaydet';
      saveBtn.onclick = async () => {
        try {
          await browser.commands.update({ name: c.name, shortcut: inp.value.trim() });
          say('Kısayol güncellendi.');
          await renderShortcuts();
        } catch (err) {
          say(`Geçersiz kısayol: ${err.message}`, true);
        }
      };
      row.append(label, inp, saveBtn);
      root.append(row);
    }
  };
  await renderShortcuts();
  $('btn-sc-refresh').onclick = renderShortcuts;

  // 27) EN/TR Language Toggle + Per-Card Favorites Pinning + Instant Search + Category Tabs
  const { kuytu_ui_lang: savedLang, kuytu_pinned_tools: savedPins } = await browser.storage.local.get({
    kuytu_ui_lang: 'tr',
    kuytu_pinned_tools: [],
  });
  let uiLang = savedLang === 'en' ? 'en' : 'tr';
  const pinnedSet = new Set(Array.isArray(savedPins) ? savedPins : []);
  const applyLang = () => {
    document.documentElement.lang = uiLang;
    $('pt-lang').textContent = uiLang === 'tr' ? 'EN' : 'TR';
    $('pt-title').textContent = uiLang === 'tr' ? 'Kuytu Gelişmiş Araçlar' : 'Kuytu Power Tools';
    $('tool-search').placeholder = uiLang === 'tr'
      ? 'Araç ara… (ör. açık, jwt, dlp, ioc, eq, zula, nginx, grafik, çeviri, arşiv)'
      : 'Search tools… (e.g. vuln, jwt, dlp, ioc, eq, stash, nginx, graph, translate)';
    const catLabels = uiLang === 'tr'
      ? { all: 'Tümü', fav: '★ Favoriler', cyber: 'Siber & Güvenlik', privacy: 'Gizlilik & Ağ', work: 'Verimlilik & Okuma' }
      : { all: 'All', fav: '★ Favorites', cyber: 'Cyber & Security', privacy: 'Privacy & Network', work: 'Productivity & Reading' };
    for (const b of document.querySelectorAll('#tool-cats button')) {
      if (catLabels[b.dataset.cat]) b.textContent = catLabels[b.dataset.cat];
    }
  };
  applyLang();
  $('pt-lang').onclick = async () => {
    uiLang = uiLang === 'tr' ? 'en' : 'tr';
    applyLang();
    await browser.storage.local.set({ kuytu_ui_lang: uiLang });
  };
  $('pt-check-update').onclick = async () => {
    if (!browser.kuytuLook?.checkAppUpdate) { say('Güncelleme API yalnızca Kuytu derlemesinde etkin.'); return; }
    say('GitHub sürümleri denetleniyor…');
    try {
      const info = await browser.kuytuLook.checkAppUpdate();
      if (info.newer) say(`Yeni Kuytu sürümü var: v${info.latest} (sende v${info.installed}).`);
      else say(`Kuytu güncel (v${info.installed}).`);
    } catch (err) {
      say(`Güncelleme denetlenemedi: ${err.message}`, true);
    }
  };

  // Instant search + category tabs + favorite pin button for all tool cards.
  const CYBER_RE = /açık|sır|jwt|ioc|osint|teknoloji|eklenti|websocket|başlık düzeltme|bulanık|lockdown|aitm|edr|hash|kodlama|alan adı|api|graphql|sri|cdn|indirme kalkanı|siber denetim|csp|security\.txt|tls sertifika zinciri|gizli form/i;
  const PRIVACY_RE = /matris|çerez|dlp|parmak izi|farbling|sertifika|e-posta|ağ ilişki|istek ve başlık|şifreli eşitleme|izleyici ve gizlilik|lan \/ localhost/i;
  let activeCat = 'all';
  const cards = [...document.querySelectorAll('main > section.card:not([data-pinned])')];
  for (const card of cards) {
    const h2 = card.querySelector('h2');
    const title = h2?.textContent || '';
    card.dataset.cat = CYBER_RE.test(title) ? 'cyber' : (PRIVACY_RE.test(title) ? 'privacy' : 'work');
    if (h2) {
      const pinBtn = document.createElement('button');
      pinBtn.type = 'button';
      pinBtn.className = 'small secondary card-pin-btn';
      const paintPin = () => {
        const pinned = pinnedSet.has(title);
        pinBtn.textContent = pinned ? '★' : '☆';
        pinBtn.title = pinned ? 'Favorilerden çıkar' : 'Favorilere sabitle';
        card.style.order = pinned ? '-1' : '0';
      };
      paintPin();
      pinBtn.onclick = async () => {
        if (pinnedSet.has(title)) pinnedSet.delete(title);
        else pinnedSet.add(title);
        paintPin();
        await browser.storage.local.set({ kuytu_pinned_tools: [...pinnedSet] });
        applyFilter();
      };
      h2.prepend(pinBtn);
    }
  }
  const applyFilter = () => {
    const q = ($('tool-search').value || '').trim().toLocaleLowerCase('tr-TR');
    for (const card of cards) {
      const title = card.querySelector('h2')?.textContent?.replace(/^[★☆]\s*/, '') || '';
      const catOk = activeCat === 'all'
        || (activeCat === 'fav' && pinnedSet.has(title))
        || card.dataset.cat === activeCat;
      const textOk = !q || card.textContent.toLocaleLowerCase('tr-TR').includes(q);
      card.hidden = !(catOk && textOk);
    }
  };
  $('tool-search').addEventListener('input', applyFilter);
  for (const btn of document.querySelectorAll('#tool-cats button')) {
    btn.onclick = () => {
      activeCat = btn.dataset.cat;
      document.querySelectorAll('#tool-cats button').forEach(b => b.classList.toggle('active', b === btn));
      applyFilter();
    };
  }
});
