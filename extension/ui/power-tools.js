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
    $('out-chain').textContent = json;
    await navigator.clipboard.writeText(json).catch(() => {});
    $('form-chain').reset();
    say('Zincir JSON panoya kopyalandı (about:config → kuytu.palette.chains).');
  };
});
