/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* Local Agentic Browser & WebMCP Bridge (Accessibility Tree + navigator.modelContext + Prompt Injection Guard). */
(function (root) {
  const SENSITIVE_HOST_RE = /(bank|ziraat|isbank|garanti|akbank|yapikredi|vakifbank|halkbank|turkiye\.gov\.tr|bitwarden|1password|keepass|lastpass|proton\.me\/pass|paypal|stripe\.com\/dashboard)/i;
  const INJECTION_PATTERNS = [
    /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/gi,
    /disregard\s+(all\s+)?(previous|system)\s+(rules|prompt)/gi,
    /you\s+are\s+now\s+(a\s+)?(developer|admin|system)/gi,
    /reveal\s+(your\s+)?system\s+prompt/gi,
  ];

  function isSensitiveTab(tabOrUrl) {
    const isObj = tabOrUrl && typeof tabOrUrl === 'object';
    if (isObj && tabOrUrl.incognito) return true;
    const url = String(isObj ? tabOrUrl.url : tabOrUrl || '').trim();
    if (!/^https?:\/\//i.test(url)) return true;
    try {
      const u = new URL(url);
      if (SENSITIVE_HOST_RE.test(u.hostname) || SENSITIVE_HOST_RE.test(u.href)) return true;
      return false;
    } catch {
      return true;
    }
  }

  function sanitizePageText(text, maxLen = 8000) {
    let cleaned = String(text || '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u200B-\u200F\u202A-\u202E]/g, '');
    let injectionDetected = false;
    for (const re of INJECTION_PATTERNS) {
      if (re.test(cleaned)) {
        injectionDetected = true;
        cleaned = cleaned.replace(re, '[filtered-directive]');
      }
    }
    const truncated = cleaned.slice(0, maxLen).trim();
    return {
      text: `<untrusted_page_content>\n${truncated}\n</untrusted_page_content>`,
      injectionDetected,
      length: truncated.length,
    };
  }

  function buildAccessibilityTree(rawNodes, maxNodes = 80) {
    const out = [];
    for (const node of rawNodes || []) {
      if (out.length >= maxNodes) break;
      if (!node || typeof node !== 'object') continue;
      if (String(node.type || '').toLowerCase() === 'password') continue;
      const name = String(node.name || '').replace(/\s+/g, ' ').trim().slice(0, 120);
      if (!name && !node.href) continue;
      out.push({
        id: out.length + 1,
        role: String(node.role || node.tag || 'element').toLowerCase(),
        name,
        ...(node.href ? { href: String(node.href).slice(0, 200) } : {}),
        ...(node.type ? { type: String(node.type).toLowerCase() } : {}),
      });
    }
    return out;
  }

  function discoverWebMcpTools(rawTools) {
    if (!Array.isArray(rawTools)) return [];
    const seen = new Set();
    const out = [];
    for (const tool of rawTools) {
      if (!tool || typeof tool.name !== 'string') continue;
      const name = tool.name.trim().slice(0, 80);
      if (!name || seen.has(name)) continue;
      seen.add(name);
      out.push({
        name,
        description: String(tool.description || '').trim().slice(0, 240),
        readOnly: Boolean(tool.readOnly !== false),
      });
    }
    return out;
  }

  const api = { isSensitiveTab, sanitizePageText, buildAccessibilityTree, discoverWebMcpTools };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KuytuWebMcp = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);
