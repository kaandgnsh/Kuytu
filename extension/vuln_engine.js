/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Deep passive vulnerability analyzer for Kuytu:
 * Evaluates HTTP headers, cookies, TLS info, DOM signals, forms, scripts, comments,
 * open-redirect params, and exposed secrets with zero extra network requests. */
(function (root) {
  const SEVERITY_WEIGHT = { critical: 25, high: 15, medium: 7, low: 3, info: 0 };
  const SEVERITY_RANK = { critical: 4, high: 3, medium: 2, low: 1, info: 0 };

  const REDIRECT_PARAMS = new Set([
    'next', 'url', 'redirect', 'redirect_uri', 'redirect_url', 'return', 'returnto',
    'return_to', 'continue', 'dest', 'destination', 'goto', 'target', 'rurl', 'out',
  ]);

  const VERSION_HEADERS = ['server', 'x-powered-by', 'x-aspnet-version', 'x-aspnetmvc-version', 'x-generator'];

  const DEBUG_PATTERNS = [
    { label: 'SQL hata izi', re: /\b(?:SQL syntax|mysql_fetch|ORA-\d{5}|PG::SyntaxError|SQLite3::SQLException|Unclosed quotation mark)\b/i },
    { label: 'Stack trace / hata dökümü', re: /(?:Traceback \(most recent call last\):|Fatal error:.*on line \d+|System\.NullReferenceException|at [A-Za-z0-9_.]+\([A-Za-z0-9_]+\.java:\d+\))/i },
  ];

  const DOM_XSS_PATTERNS = [
    /\b(?:document\.write|eval|Function)\s*\([^)]*(?:location\.(?:search|hash|href)|document\.referrer)/i,
    /\.innerHTML\s*=\s*[^;\n]*(?:location\.(?:search|hash|href)|document\.referrer)/i,
  ];

  function toHeaderMap(headers) {
    const map = {};
    if (Array.isArray(headers)) {
      for (const pair of headers) {
        if (!Array.isArray(pair) || pair.length < 2) continue;
        const k = String(pair[0]).toLowerCase();
        const v = String(pair[1] ?? '');
        if (k === 'set-cookie') (map[k] ??= []).push(v);
        else map[k] = v;
      }
    } else if (headers && typeof headers === 'object') {
      for (const [k, v] of Object.entries(headers)) map[k.toLowerCase()] = v;
    }
    return map;
  }

  function analyzePage({
    url = '',
    headers = [],
    security = null,
    dom = {},
    secrets = null,
  } = {}) {
    const findings = [];
    const add = (id, severity, title, detail, fix, evidence = '') => {
      findings.push({ id, severity, title, detail, fix, evidence: String(evidence || '').slice(0, 220) });
    };

    let parsed = null;
    try { parsed = new URL(url); } catch { /* ignore */ }
    const isHttps = parsed?.protocol === 'https:';
    const isHttp = parsed?.protocol === 'http:';
    const h = toHeaderMap(headers);

    // 1. Cleartext transport & password forms
    if (isHttp && dom.hasPasswordInput) {
      add('KUYTU-CLEARTEXT-LOGIN', 'critical', 'Şifresiz (HTTP) sayfada parola formu',
        'Parola alanı HTTPS olmadan gönderiliyor; aynı ağdaki biri parolayı düz metin okuyabilir.',
        'Siteyi HTTPS üzerinden aç ve HSTS etkinleştir.', url);
    } else if (isHttp) {
      add('KUYTU-NO-HTTPS', 'high', 'Sayfa şifresiz HTTP üzerinden açıldı',
        'Bağlantı şifrelenmiyor; trafik izlenebilir veya değiştirilebilir.',
        'HTTPS sürümünü kullan.', url);
    }

    if (isHttps && Array.isArray(dom.insecureFormActions) && dom.insecureFormActions.length) {
      add('KUYTU-INSECURE-FORM-ACTION', 'critical', 'HTTPS sayfasında HTTP hedefleyen form',
        'Form verileri şifresiz bir HTTP adresine gönderiliyor.',
        'Form action adresini https:// yap.', dom.insecureFormActions.slice(0, 3).join(', '));
    }

    // 2. TLS certificate issues
    if (security) {
      if (security.selfSigned) {
        add('KUYTU-TLS-UNTRUSTED', 'critical', 'Güvenilmeyen veya kendinden imzalı TLS sertifikası',
          'Sertifika güvenilir bir otorite tarafından imzalanmamış (MITM veya yanlış yapılandırma riski).',
          'Sertifikayı ve ağı doğrula; hassas veri girme.', security.issuer || '');
      }
      if (security.weak) {
        add('KUYTU-TLS-WEAK', 'high', 'Zayıf TLS protokolü veya şifreleme paketi',
          `Bağlantı zayıf şifreleme kullanıyor (${security.version || ''} ${security.cipher || ''}).`,
          'Sunucuda TLS 1.2/1.3 ve modern AEAD şifrelerini zorunlu kıl.', `${security.version} ${security.cipher}`);
      }
      if (security.validTo && security.validTo - Date.now() < 14 * 86400 * 1000) {
        add('KUYTU-TLS-EXPIRING', 'medium', 'TLS sertifikasının süresi dolmak üzere',
          'Sertifika 14 günden kısa sürede geçersiz olacak.',
          'Sertifikayı yenile.', new Date(security.validTo).toISOString().slice(0, 10));
      }
    }

    // 3. CORS misconfigurations
    const acao = String(h['access-control-allow-origin'] || '').trim();
    const acac = String(h['access-control-allow-credentials'] || '').trim().toLowerCase();
    if (acao === '*' && acac === 'true') {
      add('KUYTU-CORS-WILDCARD-CREDS', 'critical', 'Tehlikeli CORS: wildcard (*) ile kimlik bilgisi izni',
        'Herhangi bir site oturum çerezleriyle bu uç noktadan veri okuyabilir.',
        'Access-Control-Allow-Origin değerini güvenilir tek alan adıyla sınırla.', `ACAO: ${acao}, ACAC: ${acac}`);
    } else if (acao === '*') {
      add('KUYTU-CORS-WILDCARD', 'low', 'CORS tüm kökenlere açık (*)',
        'Herkese açık API değilse başka sitelerden istek kabul eder.',
        'Gerekmiyorsa belirli kökenlerle sınırla.', `ACAO: ${acao}`);
    }

    // 4. Security headers
    const csp = String(h['content-security-policy'] || '');
    if (!csp) {
      add('KUYTU-NO-CSP', 'medium', 'Content-Security-Policy (CSP) başlığı yok',
        'XSS ve yetkisiz betik enjeksiyonuna karşı tarayıcı katmanı koruması eksik.',
        'En azından default-src \'self\' içeren bir CSP tanımla.');
    } else {
      if (/'unsafe-eval'/i.test(csp)) {
        add('KUYTU-CSP-EVAL', 'medium', 'CSP unsafe-eval izni veriyor',
          'Dinamik kod değerlendirme XSS etkisini büyütür.',
          'unsafe-eval değerini CSP\'den kaldır.', csp.slice(0, 160));
      }
      if (/'unsafe-inline'/i.test(csp) && !/'(?:nonce|sha256|sha384|sha512)-/i.test(csp)) {
        add('KUYTU-CSP-INLINE', 'medium', 'CSP nonce/hash olmadan unsafe-inline izni veriyor',
          'Satır içi betikler serbestçe çalışabilir.',
          'Nonce veya hash tabanlı CSP kullan.', csp.slice(0, 160));
      }
      if (/(?:default-src|script-src)[^;]*\s\*(?:[\s;]|$)/i.test(csp)) {
        add('KUYTU-CSP-WILDCARD', 'high', 'CSP script/default-src için joker (*) izni veriyor',
          'Herhangi bir harici alandan betik yüklenmesine izin verir.',
          'Joker (*) yerine açık güvenilir alan adları yaz.', csp.slice(0, 160));
      }
      if (!/object-src\s+'none'/i.test(csp) && !/default-src\s+'none'/i.test(csp)) {
        add('KUYTU-CSP-NO-OBJECT-SRC', 'low', 'CSP içinde object-src \'none\' kısıtlaması yok',
          'Eklenti/nesne gömme saldırı yüzeyi açık kalabilir.',
          'CSP politikasına object-src \'none\'; base-uri \'self\' ekle.');
      }
    }

    if (isHttps && !h['strict-transport-security']) {
      add('KUYTU-NO-HSTS', 'medium', 'HSTS (Strict-Transport-Security) başlığı yok',
        'İlk bağlantıda HTTP düşürme (downgrade) saldırısına açık olabilir.',
        'Strict-Transport-Security: max-age=31536000; includeSubDomains ekle.');
    } else if (isHttps && h['strict-transport-security']) {
      const m = String(h['strict-transport-security']).match(/max-age=(\d+)/i);
      if (m && Number(m[1]) < 15552000) {
        add('KUYTU-HSTS-SHORT', 'low', 'HSTS max-age süresi 6 aydan kısa',
          'Kısa HSTS süresi düşürme saldırılarına karşı korumayı zayıflatır.',
          'max-age değerini en az 31536000 (1 yıl) yap.', h['strict-transport-security']);
      }
    }
    if (!h['x-frame-options'] && !/frame-ancestors/i.test(csp)) {
      add('KUYTU-CLICKJACKING', 'low', 'Clickjacking koruması yok (X-Frame-Options / frame-ancestors)',
        'Sayfa başka bir sitede görünmez iframe içine gömülebilir.',
        'CSP frame-ancestors \'self\' veya X-Frame-Options: DENY ekle.');
    }
    if (String(h['x-content-type-options'] || '').toLowerCase() !== 'nosniff') {
      add('KUYTU-NO-NOSNIFF', 'low', 'X-Content-Type-Options: nosniff eksik',
        'Tarayıcı MIME türü tahminiyle dosya türünü yanlış yorumlayabilir.',
        'X-Content-Type-Options: nosniff başlığını ekle.');
    }
    if (!h['referrer-policy'] || /unsafe-url|no-referrer-when-downgrade/i.test(String(h['referrer-policy']))) {
      add('KUYTU-NO-REFERRER-POLICY', 'low', 'Güvenli Referrer-Policy başlığı eksik veya gevşek',
        'URL yolları ve sorgu parametreleri 3. taraf sitelere sızabilir.',
        'Referrer-Policy: strict-origin-when-cross-origin veya no-referrer ekle.', h['referrer-policy'] || '');
    }
    if (!h['permissions-policy']) {
      add('KUYTU-NO-PERMISSIONS-POLICY', 'info', 'Permissions-Policy başlığı tanımlı değil',
        'Kamera, mikrofon ve konum API erişimleri başlık düzeyinde kısıtlanmamış.',
        'Permissions-Policy: camera=(), microphone=(), geolocation=() ekle.');
    }
    if (isHttps && !h['cross-origin-opener-policy']) {
      add('KUYTU-NO-COOP', 'info', 'Cross-Origin-Opener-Policy (COOP) başlığı yok',
        'Pencere/sekme süreç izolasyonu başlık düzeyinde zorlanmıyor.',
        'Cross-Origin-Opener-Policy: same-origin ekle.');
    }

    // 5. Server / stack version disclosure
    for (const key of VERSION_HEADERS) {
      const val = String(h[key] || '').trim();
      if (val && /\d+\.\d+/.test(val)) {
        add('KUYTU-VERSION-LEAK', 'low', `Sunucu/çatı sürüm sızıntısı (${key})`,
          'Tam sürüm bilgisi bilinen CVE eşleştirmesini kolaylaştırır.',
          `${key} başlığından sürüm numarasını kaldır.`, `${key}: ${val}`);
      }
    }

    // 6. Insecure Set-Cookie flags
    const setCookies = Array.isArray(h['set-cookie']) ? h['set-cookie'] : (h['set-cookie'] ? [h['set-cookie']] : []);
    for (const raw of setCookies.slice(0, 20)) {
      const name = String(raw).split('=')[0].trim();
      const lower = String(raw).toLowerCase();
      const sensitive = /(?:sess|token|auth|jwt|sid|id|csrf|login)/i.test(name);
      const missing = [];
      if (isHttps && !lower.includes('secure')) missing.push('Secure');
      if (sensitive && !lower.includes('httponly')) missing.push('HttpOnly');
      if (!lower.includes('samesite=')) missing.push('SameSite');
      if (missing.length) {
        add('KUYTU-COOKIE-FLAGS', sensitive ? 'high' : 'low',
          `Güvensiz çerez bayrakları: ${name}`,
          `Eksik bayraklar: ${missing.join(', ')}.`,
          'Oturum çerezlerinde Secure, HttpOnly ve SameSite=Lax/Strict kullan.', `${name}: eksik ${missing.join(', ')}`);
      }
      if (sensitive && /;\s*domain=\./i.test(lower)) {
        add('KUYTU-COOKIE-DOMAIN-WIDE', 'medium', `Geniş kapsamlı oturum çerezi: ${name}`,
          'Çerez tüm alt alan adlarına gönderiliyor; zayıf bir alt alan adı oturumu okuyabilir.',
          'Oturum çerezinden Domain özniteliğini kaldırarak host-only yap.', name);
      }
    }

    // 7. Exposed secrets, endpoints, source maps
    if (secrets) {
      for (const s of (secrets.secrets || []).slice(0, 15)) {
        const sev = s.kind === 'JWT' ? 'medium' : 'critical';
        add('KUYTU-SECRET-EXPOSED', sev, `Sayfada açık anahtar/sır: ${s.kind}`,
          'İstemci tarafı kaynak kodunda kimlik bilgisi veya API anahtarı tespit edildi.',
          'Anahtarı derhal iptal et ve sunucu tarafına taşı.', s.preview || '');
      }
      if (Array.isArray(secrets.sourceMaps) && secrets.sourceMaps.length) {
        add('KUYTU-SOURCEMAP', 'info', `Açık kaynak haritası (.map): ${secrets.sourceMaps.length} adet`,
          'Kaynak haritaları derlenmemiş ön yüz kodunu açığa çıkarır.',
          'Üretim ortamında .map dosyalarını kapat.', secrets.sourceMaps.slice(0, 3).join(', '));
      }
    }

    // 8. DOM signals: mixed content, missing SRI, DOM XSS sinks, debug traces, tabnabbing
    if (isHttps && Array.isArray(dom.mixedContent) && dom.mixedContent.length) {
      add('KUYTU-MIXED-CONTENT', 'high', `Karma içerik (HTTPS içinde HTTP): ${dom.mixedContent.length} kaynak`,
        'Şifresiz alt kaynaklar sayfa bütünlüğünü bozabilir.',
        'Tüm alt kaynakları https:// yap.', dom.mixedContent.slice(0, 3).join(', '));
    }
    if (Array.isArray(dom.thirdPartyScriptsNoSri) && dom.thirdPartyScriptsNoSri.length) {
      add('KUYTU-NO-SRI', 'low', `SRI (integrity) olmayan 3. taraf betik: ${dom.thirdPartyScriptsNoSri.length}`,
        'CDN ele geçirilirse betik fark edilmeden değişebilir.',
        'Harici script etiketlerine integrity ve crossorigin ekle.', dom.thirdPartyScriptsNoSri.slice(0, 2).join(', '));
    }
    if (Array.isArray(dom.inlineScripts)) {
      for (const code of dom.inlineScripts) {
        if (DOM_XSS_PATTERNS.some(re => re.test(code))) {
          add('KUYTU-DOM-XSS-SINK', 'high', 'Olası DOM XSS kalıbı tespit edildi',
            'URL/referrer verisi doğrudan tehlikeli bir sink (innerHTML/eval/document.write) içine akıyor olabilir.',
            'textContent kullan ve kullanıcı girdisini doğrula.', code.slice(0, 140));
          break;
        }
      }
      for (const code of dom.inlineScripts) {
        if (isHttps && /\bws:\/\//i.test(code)) {
          add('KUYTU-INSECURE-WS', 'high', 'HTTPS sayfasında şifresiz WebSocket (ws://) kullanımı',
            'WebSocket trafiği şifrelenmeden iletiliyor.',
            'ws:// yerine wss:// kullan.', (code.match(/ws:\/\/[^\s'"`]+/i) || ['ws://'])[0]);
          break;
        }
      }
      for (const code of dom.inlineScripts) {
        if (/\.postMessage\s*\([^,]+,\s*['"]\*['"]\s*\)/i.test(code)) {
          add('KUYTU-POSTMESSAGE-WILDCARD', 'medium', 'postMessage("*") joker hedef kullanımı',
            'Pencere mesajı herhangi bir kökene açık gönderiliyor.',
            'Hedef kökeni "*" yerine açık origin ile sınırla.', code.slice(0, 140));
          break;
        }
      }
    }
    if (typeof dom.textSample === 'string' && dom.textSample) {
      for (const { label, re } of DEBUG_PATTERNS) {
        const m = dom.textSample.match(re);
        if (m) {
          add('KUYTU-DEBUG-LEAK', 'high', `Sayfada hata/debug dökümü: ${label}`,
            'Sunucu hata ayrıntıları veritabanı veya kod yapısını sızdırıyor.',
            'Üretimde ayrıntılı hata çıktısını kapat.', m[0]);
        }
      }
    }
    if (dom.tabnabbingCount > 0) {
      add('KUYTU-TABNABBING', 'info', `noopener olmayan dış bağlantılar: ${dom.tabnabbingCount}`,
        'target="_blank" bağlantılarında rel="noopener" eksik.',
        'Dış bağlantılara rel="noopener noreferrer" ekle.');
    }

    // 9. Open-redirect query parameter indicator
    if (parsed) {
      for (const [k, v] of parsed.searchParams.entries()) {
        if (REDIRECT_PARAMS.has(k.toLowerCase()) && /^(?:https?:\/\/|\/\/)/i.test(v)) {
          add('KUYTU-OPEN-REDIRECT-PARAM', 'medium', `Açık yönlendirme parametresi şüphesi: ${k}`,
            'URL dış bir adrese yönlendirme parametresi taşıyor.',
            'Sunucu tarafında yalnızca izinli yönlendirme hedeflerini kabul et.', `${k}=${v.slice(0, 100)}`);
          break;
        }
      }
    }

    findings.sort((a, b) => (SEVERITY_RANK[b.severity] ?? 0) - (SEVERITY_RANK[a.severity] ?? 0));
    const counts = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
    let penalty = 0;
    for (const f of findings) {
      counts[f.severity] = (counts[f.severity] || 0) + 1;
      penalty += SEVERITY_WEIGHT[f.severity] || 0;
    }
    const score = Math.max(0, 100 - penalty);
    const grade = score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 55 ? 'C' : score >= 35 ? 'D' : 'F';
    const maxSeverity = findings[0]?.severity || 'none';
    return { url, score, grade, maxSeverity, counts, findings, scannedAt: Date.now() };
  }

  function shouldNotify(report, threshold = 'high') {
    if (!report || threshold === 'off') return false;
    const minRank = SEVERITY_RANK[threshold] ?? SEVERITY_RANK.high;
    return (SEVERITY_RANK[report.maxSeverity] ?? -1) >= minRank;
  }

  function formatReportMarkdown(report) {
    const lines = [
      `# Kuytu Güvenlik Raporu — ${report.url}`,
      `- **Not:** ${report.grade} (${report.score}/100)`,
      `- **Özet:** Kritik ${report.counts.critical} · Yüksek ${report.counts.high} · Orta ${report.counts.medium} · Düşük ${report.counts.low} · Bilgi ${report.counts.info}`,
      '',
    ];
    for (const f of report.findings) {
      lines.push(`### [${f.severity.toUpperCase()}] ${f.title}`);
      lines.push(f.detail);
      if (f.evidence) lines.push(`- **Kanıt:** \`${f.evidence}\``);
      if (f.fix) lines.push(`- **Çözüm:** ${f.fix}`);
      lines.push('');
    }
    return lines.join('\n');
  }

  const api = { analyzePage, shouldNotify, formatReportMarkdown, SEVERITY_RANK };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KuytuVulnEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
