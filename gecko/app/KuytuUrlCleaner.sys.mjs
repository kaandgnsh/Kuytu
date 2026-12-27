/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Strips known tracking query parameters and unwraps redirect wrapper URLs
 * on top-level HTTP(S) navigations. */

const PREF = "kuytu.urlCleaner.enabled";

const TRACKING_PARAMS = new Set([
  "fbclid", "gclid", "gbraid", "wbraid", "dclid", "msclkid", "yclid", "ymclid",
  "mc_cid", "mc_eid", "igshid", "igsh", "_hsenc", "_hsmi", "hsctatracking",
  "mkt_tok", "oly_enc_id", "oly_anon_id", "vero_id", "vero_conv", "s_cid",
  "ref_src", "ref_url", "wickedid", "rb_clickid", "twclid", "ttclid", "li_fat_id",
  "spm", "scm", "pvid", "algo_pvid", "algo_exp_id", "btsid", "ws_ab_test",
]);

const HOST_TRACKING_PARAMS = {
  "youtube.com": new Set(["si", "pp", "feature"]),
  "youtu.be": new Set(["si", "feature"]),
  "open.spotify.com": new Set(["si", "nd"]),
  "x.com": new Set(["s", "t"]),
  "twitter.com": new Set(["s", "t"]),
  "instagram.com": new Set(["igsh", "igshid"]),
  "amazon.com": new Set(["ref", "ref_", "psc", "pd_rd_r", "pd_rd_w", "pd_rd_wg", "pf_rd_p", "pf_rd_r", "qid", "sr"]),
  "amazon.com.tr": new Set(["ref", "ref_", "psc", "pd_rd_r", "pd_rd_w", "pd_rd_wg", "pf_rd_p", "pf_rd_r", "qid", "sr"]),
};

const REDIRECTORS = [
  { host: /(^|\.)google\.[a-z.]+$/i, path: /^\/url$/i, params: ["q", "url"] },
  { host: /^l(m)?\.facebook\.com$/i, path: /^\/l\.php$/i, params: ["u"] },
  { host: /^l\.instagram\.com$/i, path: /^\/?$/i, params: ["u"] },
  { host: /^out\.reddit\.com$/i, path: /^\/?$/i, params: ["url"] },
  { host: /(^|\.)youtube\.com$/i, path: /^\/redirect$/i, params: ["q"] },
  { host: /\.safelinks\.protection\.outlook\.com$/i, path: /^\/?$/i, params: ["url"] },
];

function unwrapRedirect(url) {
  for (const rule of REDIRECTORS) {
    if (!rule.host.test(url.hostname) || !rule.path.test(url.pathname)) continue;
    for (const key of rule.params) {
      const target = url.searchParams.get(key);
      if (!target) continue;
      try {
        const parsed = new URL(target);
        if (parsed.protocol === "http:" || parsed.protocol === "https:") return parsed;
      } catch {
        // Ignore malformed redirect parameter.
      }
    }
  }
  return url;
}

/** Return a cleaned HTTP(S) URL string, or the original string if unchanged/invalid. */
export function cleanUrl(raw) {
  if (typeof raw !== "string") return raw;
  let url;
  try {
    url = new URL(raw);
  } catch {
    return raw;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return raw;

  // Unwrap at most twice to avoid loops.
  for (let i = 0; i < 2; i += 1) {
    const next = unwrapRedirect(url);
    if (next === url) break;
    url = next;
  }

  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const hostParams = HOST_TRACKING_PARAMS[host];
  let changed = url.href !== raw;
  for (const key of [...url.searchParams.keys()]) {
    const lower = key.toLowerCase();
    if (lower.startsWith("utm_") || TRACKING_PARAMS.has(lower) || hostParams?.has(lower)) {
      url.searchParams.delete(key);
      changed = true;
    }
  }
  return changed ? url.href : raw;
}

let started = false;

export const KuytuUrlCleaner = {
  cleanUrl,

  start() {
    if (started) return;
    started = true;
    const observer = {
      observe(subject) {
        if (!Services.prefs.getBoolPref(PREF, true)) return;
        let channel;
        try {
          channel = subject.QueryInterface(Ci.nsIHttpChannel);
        } catch {
          return;
        }
        if (channel.requestMethod !== "GET") return;
        const loadInfo = channel.loadInfo;
        if (!loadInfo || loadInfo.externalContentPolicyType !== Ci.nsIContentPolicy.TYPE_DOCUMENT) return;
        const spec = channel.URI?.spec;
        if (!spec) return;
        const cleaned = cleanUrl(spec);
        if (cleaned !== spec) {
          try {
            channel.redirectTo(Services.io.newURI(cleaned));
          } catch (error) {
            console.error("KuytuUrlCleaner: redirect failed", error);
          }
        }
      },
    };
    Services.obs.addObserver(observer, "http-on-modify-request");
  },
};
