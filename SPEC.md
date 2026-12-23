# Kuytu — Browser Specification (draft)

> **Authority notice (2026-12-23):** The current approved architecture is a Firefox ESR source fork using Gecko. [docs/PRODUCT_DECISIONS.md](docs/PRODUCT_DECISIONS.md) is the canonical record of current user decisions, defaults, optional settings and technical analysis. This older draft contains historical proposals and superseded QtWebEngine/Chromium assumptions; where it conflicts with the canonical decision document, the canonical document wins. Do not implement historical/proposed rows without user approval.

Status: **implementation in progress** (architecture updated 2026-12-23; core shell exists, security and CachyOS runtime gates remain open).
Name: **Kuytu** (approved 2026-12-20). Icon: an **Akhal-Teke horse** (Turkic/Turkmen breed) — a sleek head/neck silhouette in profile, in the accent colour, emerging from shadow to fit the "kuytu" (secluded) theme; a distinct breed from the KaOS horse so the two don't clash. Icon artwork still to be drawn; colour follows the wallpaper accent (vurgu-senkron).

Labels used in this document:
- **Declared** — the user asked for it. Keep it; do not drop or reinterpret it.
- **Proposed** — Claude's suggestion. The user decides: keep, drop or change.
- **Verify** — a technical claim not yet checked on this machine.

---

## 1. Decisions already made

| # | Decision | Source |
|---|---|---|
| D1 | **Standalone Firefox ESR source fork using Gecko.** Kuytu is an independent desktop browser, not a Firefox extension. | User decision 2026-12-23 |
| D2 | Kuytu maintains its own branding, UI, settings, packaging and release cadence while tracking Firefox ESR as its base. | User decision 2026-12-23 |
| D3 | It must be **fully my own**: own name, own look, and safe to share publicly later without license or trademark complaints. | Declared |
| D6 | **Repo:** `kaandgnsh/Kuytu`; local development checkout plus Linux packaging. | Updated 2026-12-23 |
| D7 | **Default mode on launch:** whichever mode was last used (normal / strict / pentest). | Declared |
| D8 | **Local-AI features are deferred:** build the browser core first; add AI helpers (page summary, "explain this" Z5, daily digest W50, local-AI helpers N18) later. They are marked AI-deferred in the spec. | Declared |
| D9 | **License:** MPL-2.0 (same as LibreWolf/Firefox, least friction with derived files). | Declared |
| D4 | Visual design is secondary to speed, privacy and features ("görüntüyü atla" for the Brave-look question). Theme items in §3.5 are still wanted. | Declared |
| D5 | **Audience includes security professionals.** Sensible automatic defaults for everyone, plus full manual control for experts ("otomatik ama işini bilen için elle ayarlanır"). Applies to Tor, bridges, search, import and every privacy setting. | Declared |

Architecture update: the currently approved target is a **Firefox ESR source fork using Gecko**. This decision supersedes the earlier QtWebEngine/Chromium direction. The current QtWebEngine shell is only a transition-era prototype and does not satisfy the approved architecture. The complete, current user-approved feature set and defaults are recorded in [docs/PRODUCT_DECISIONS.md](docs/PRODUCT_DECISIONS.md), which takes precedence over older conflicting proposals and historical notes in this draft.

---

## 1a. Legacy LibreWolf research (2026-12-20; not part of the QtWebEngine runtime)

| Item | Result |
|---|---|
| RFP only in private windows | `privacy.resistFingerprinting.pbmode` and `privacy.fingerprintingProtection.pbmode` exist in LibreWolf 162's `libxul.so`. **Note:** LibreWolf turns RFP on **globally** by default (`librewolf.cfg`), so the normal profile must switch it off and use `pbmode` instead. Letterboxing is off by default; strict mode turns it on. |
| Containers without add-on (C2) | Already on in LibreWolf: `privacy.userContext.enabled` and `privacy.userContext.ui.enabled` are `true`. |
| Tab groups (C1) | Native: `browser.tabs.groups.enabled=true`. LibreWolf only disables the AI "smart" grouping. |
| Vertical tabs (C4) | Native: `sidebar.revamp=true`, `sidebar.verticalTabs` available (off by default). |
| Transparent window (L1) | `browser.tabs.allow_transparent_browser` exists (default `false`). |
| Tab unloading (C5) | `browser.tabs.unloadOnLowMemory` exists (default `false` on Linux). |
| Our own extensions (O6) | `xpinstall.signatures.required` is present; LibreWolf documents unsigned add-ons as allowed when it is `false`. **Still to test** by loading a real unsigned add-on in M0. |
| Overlay paths (G3) | Package-owned, overwritten on update: `/usr/lib/librewolf/librewolf.cfg`, `/usr/lib/librewolf/distribution/policies.json`. Safe places: the profile under `~/.config/librewolf/` (`user.js`, `chrome/userChrome.css`) and `librewolf.overrides.cfg`. System-wide policies need an update hook or `/etc` policies (**test** which path LibreWolf 162 reads). |
| Prism (P1) | Better than expected: Prism ships `prism-native-host`, registers `dev.prism.host` in `~/.mozilla/native-messaging-hosts/`, and ships a **Firefox extension** (`/usr/lib/Prism/extension/firefox`, id `prism@prismdl.site`). LibreWolf looks in its own native-messaging path, so we link the host manifest there and install Prism's extension via policy. No custom bridge needed. |
| Plasma integration (L3) | Host manifest already present: `/usr/lib/librewolf/native-messaging-hosts/org.kde.plasma.browser_integration.json`. Only the extension is needed. |
| Brave Origin translucency (L1) | No KWin rule, Kvantum entry or Brave flag makes Brave translucent; Brave uses the system theme (`system_theme: 1`), vertical tabs off. The look probably comes from system theme colours, not real alpha. **Ask the user to show it** before matching. |
| Name "Kuytu" | A quick web search found no browser or app with this name. This is not a trademark-registry search; repeat before public release. |

---

## 1b. Legacy Firefox capture architecture (superseded 2026-12-23)

Six AI reviewers (Codex, and API workers on GPT-4.1, Gemini, Qwen, OpenRouter; Antigravity was out of quota) agreed on one blocking point, confirmed against current Mozilla docs:

**A WebExtension alone cannot do most of the pentest work.** Specifically:
- `webRequest` sees request/response **headers**, timing and status, but **cannot read response bodies** by itself. Firefox has `filterResponseData` (Firefox-only, needs blocking + broad host permissions) but it is unreliable for streamed, cached, large or service-worker responses.
- **No raw TCP/UDP sockets.** nmap, sqlmap, testssl, hydra, Docker orchestration **cannot run inside the browser**.
- **TLS chain / cipher details** (X8) are not exposed to any WebExtension API.
- Per-container **DNS / host overrides** (X5) and exact **Tor circuits** are not extension features.
- Content scripts miss redirects, cross-origin subframes and HttpOnly cookies that request-capture (TB5) needs.

**Decision:** Kuytu has two privileged pieces besides the WebExtension, and both are proven in **M0**, not deferred:

1. **Companion daemon** (our own small local program, reached over native messaging). It runs the Docker tools, resolves per-container DNS/host overrides, manages the `tor` daemon and circuits, and holds API keys. It is a separate privileged process with its own install, threat model and on/off switch. Nothing network-facing; listens only to Kuytu.
2. **Embedded interception proxy** (mitmproxy-style engine) used by the **pentest profile**. Full request/response bodies, TLS details, capture and WARC/HAR all come from this proxy, **not** from the extension. The daemon starts it; the pentest profile trusts its CA; daily profiles never do.

So: passive scanning (SC1-SC3), request capture and response diff (TB2-TB5), WARC/HAR (X19-X20) and the TLS panel (X8) are **proxy features**, and the active tools are **daemon features**. The WebExtension only drives the UI, routing decisions (`proxy.onRequest`) and page-DOM work (forms, dark mode, panels). **M0 must prove this pipeline before any of §3.11-3.13 is promised.**

Also flagged, to verify in M0: that `cookieStoreId` is always present on every request (subresources, redirects, startup, private windows) — if missing, routing must **fail closed** (block), or Tor could silently fall back to direct.

---

## 1c. Standalone engine decision (2026-12-23)

This section supersedes the earlier LibreWolf overlay direction in D1/D2 and the Firefox-specific implementation assumptions in §1a/§1b.

- Kuytu is a separate desktop browser application. It has its own launchers, icon, window chrome, settings and isolated profile data.
- Rendering uses Qt 6 WebEngine. The application must not launch or depend on the user's LibreWolf/Firefox executable or profile.
- QtWebEngine is an embedded Chromium-based engine supplied by Qt; Kuytu does not fork or redistribute a Chromium source tree.
- QtWebEngine security updates are a release responsibility: pin a supported PySide6/QtWebEngine range, monitor Qt security releases and ship tested updates promptly.
- The old `extension/` tree and Firefox Native Messaging host are a legacy prototype. Firefox WebExtensions cannot run inside QtWebEngine. Reusable algorithms may be ported into native browser modules.
- The companion daemon and interception proxy remain separate security-sensitive components. They must be connected through an explicitly documented local process/IPC contract; Firefox Native Messaging is not the browser integration mechanism.
- Firefox-only capabilities such as `proxy.onRequest`, Gecko containers and RFP preferences are not available. Per-tab Tor/proxy routing is a separate design problem and must remain marked incomplete until an isolation-safe implementation is proven.
- Normal and pentest profiles persist independently. Strict and private contexts use off-the-record profiles; strict mode denies site permission requests by default.
- Background-tab freezing uses QtWebEngine's `QWebEnginePage.lifecycleState` and `recommendedState`. Automatic discard remains opt-in and may only occur when the engine recommends it.

## 2. Ownership, branding and shareability (D3)

Goal: if the project is published later, nobody can object.

- **Own name and own icon.** Never use the names or logos *Firefox, Mozilla, LibreWolf, Tor, Tor Browser, Brave* as our branding. Descriptive engine/technology references are fine. The current SVG is only a placeholder; the original Akhal-Teke mark is still to be drawn.
- **Distribution model: standalone application, not an engine fork.** We ship Kuytu's own desktop shell, profile/settings code, native browser modules and install scripts. QtWebEngine is consumed as a Qt dependency; Kuytu does not redistribute a modified browser-engine binary. Package and security updates must follow supported Qt/PySide6 releases.
- **Licenses:**
  - Our own code: **MPL-2.0** (D9).
  - QtWebEngine and PySide6 retain their upstream Qt licensing; Kuytu must not imply that Qt is part of our code.
  - Any third-party native module or filter list must retain its own license and notices.
  - Legacy Mozilla-derived files keep their existing MPL-2.0 headers while they remain in the repository.
- **Personal vs shareable split.** Personal integrations (KaOS module, `vurgu-senkron` accent and Plasma hooks) are **optional modules** that detect their dependency and stay off if it is missing. Prism's Firefox extension integration is legacy and is not available in QtWebEngine.
- **No personal data in the repo:** no home paths, usernames, emails, accent values, bookmarks or Wi-Fi details. Paths come from XDG variables.
- **English-first** (README.md + README.tr.md, UI strings English with Turkish option), per the user's global project rule.
- No AI attribution anywhere in commits or files.

---

## 3. Features

The feature rows below remain product goals, but their original Gecko/WebExtension implementation notes are not automatically valid after the §1c engine change. Rebuild each feature as a QtWebEngine-native module or a separately isolated helper; keep it unchecked until its acceptance tests pass. In particular, Tor per-tab routing, Gecko RFP, Firefox containers, Prism's Firefox extension and `proxy.onRequest` are not currently available.

### 3.1 Modes and profiles

| ID | Feature | Label | Notes |
|---|---|---|---|
| M1 | **Strict mode** ("çok katı mod") | Declared | Separate profile. RFP on, letterboxing, WebGL off, no disk history, cookies and site data cleared on exit, HTTPS-only, strict tracking protection, WebRTC disabled or proxy-only. |
| M2 | **Normal mode** | Declared | Separate profile. Daily use: logins kept, RFP off (correct timezone, sites work), tracking protection strict, dark mode on. |
| M3 | Mode switch in one click (launcher entries + in-browser button showing the current mode) | Proposed | Profiles via `-P`/`--profile`; two `.desktop` entries. |
| M4 | Clear visual mode indicator (e.g. strict mode gets a distinct toolbar tint) | Proposed | Avoids using the wrong mode by accident. |

### 3.2 Tor (free, optional)

| ID | Feature | Label | Notes |
|---|---|---|---|
| T1 | Optional Tor connection in **normal tabs** | Declared | Per tab or per container toggle. |
| T2 | Optional Tor connection in **private tabs** | Declared | Can default to on for private windows (decision O3). |
| T3 | **Private tabs look like Tor Browser to sites**, or ideally are not detectable at all | Declared | RFP in private windows (`privacy.resistFingerprinting.pbmode`) plus letterboxing. See limits in §4. |
| T4 | Uses the system `tor` daemon (installed: 0.4.9.18), free, no account | Declared (free) / Proposed (how) | SOCKS5 on 127.0.0.1:9050, remote DNS through the proxy. |
| T5 | **Kill switch:** if Tor is down while Tor mode is on, block the request; never fall back to a direct connection | Proposed | Most important safety rule of the Tor feature. |
| T6 | **Stream isolation:** each container or private window gets its own Tor circuit (SOCKS auth per context, `IsolateSOCKSAuth`) | Proposed | Stops sites linking your contexts through a shared exit. |
| T7 | "New identity" button: new circuit plus clearing that context's data | Proposed | Same idea as Tor Browser's button. |
| T8 | Bridges (obfs4, Snowflake) selectable, for networks that block Tor | Proposed | Relevant on restricted networks (dorm portal, ISP blocks). |
| T9 | `.onion` support and Onion-Location auto-redirect offer | Proposed | |
| T10 | WebRTC and other leak paths blocked in Tor contexts | Proposed | Leak test is part of §6. |

Legacy Firefox-only note (superseded by §1c): the `proxy.onRequest` and `cookieStoreId` design cannot be used in QtWebEngine. Per-context routing requires a separate, proven native design.

### 3.3 Tabs and containers

| ID | Feature | Label | Notes |
|---|---|---|---|
| C1 | **Tab groups like Brave** | Declared | Firefox has native tab groups now. **Verify** their state in LibreWolf 162 and how close they feel to Brave. |
| C2 | **Containers without an add-on**, created freely as I want | Declared | Native contextual identities: `privacy.userContext.enabled=true` plus `privacy.userContext.ui.enabled=true`. Create, rename, colour and delete from the built-in UI. |
| C3 | Per-container options: Tor on/off, clear on close, default sites | Proposed | Handled by our own extension; the containers themselves stay native. |
| C4 | Native vertical tabs / sidebar option | Proposed | **Verify** in 162. |
| C5 | Tab unloading for idle tabs (RAM) | Proposed | `browser.tabs.unloadOnLowMemory` and related prefs. |

### 3.4 Automatic dark mode

| ID | Feature | Label | Notes |
|---|---|---|---|
| K1 | **Sites turn dark automatically if they have no dark theme of their own** (Dark Reader-like) | Declared | Our own engine (O5), shipped as a built-in Kuytu component. |
| K2 | **Turn it off per site**, remembered | Declared | Toolbar toggle; only that site is affected. |
| K3 | **Dark colours follow my theme / accent colour** | Declared | Accent drives background, text, selection and link colours. |
| K4 | Sites with a native dark theme use it (`prefers-color-scheme: dark`) instead of being re-coloured | Proposed | Avoids double inversion. |

Decided (O5): our own engine, with a per-site off switch.

### 3.5 Look and desktop integration

| ID | Feature | Label | Notes |
|---|---|---|---|
| L1 | **Translucent top area (tab strip), like my current Brave Origin setting** | Declared | Done inside the app (`userChrome.css` plus transparent-window prefs), not with a broad KWin rule: the user's rule is that only chosen apps are translucent. **Verify** how the current Brave Origin translucency is achieved, so the level and blur match. |
| L2 | **Colours follow my theme / wallpaper accent** | Declared | Optional `vurgu-senkron` hook writes the accent into our CSS variables. Without it, use the KDE colour scheme. |
| L3 | **Plasma integration** | Declared | `plasma-browser-integration`: media controls over MPRIS (also feeds the Ada widget), KRunner tab search, KDE Connect "send to phone". |
| L4 | Native KDE file dialogs through xdg-desktop-portal | Proposed | `widget.use-xdg-desktop-portal.file-picker=1`. |
| L5 | Own New Tab page in accent colours, no tracking, no sponsored tiles | Proposed | |
| L6 | Hardware video decode on the Intel iGPU (VA-API), matching the current Brave Origin setup | Proposed | Keeps the RTX asleep while watching video. **Verify** with `about:support`. |

### 3.6 Downloads

| ID | Feature | Label | Notes |
|---|---|---|---|
| P1 | **Prism Download Manager handles downloads** | Declared | Use Prism's own Firefox extension and native host (see §1a). Cookies and referrer must pass through so logged-in downloads work. |
| P2 | Fallback to the built-in downloader if Prism is not installed or not running | Proposed | Needed for the shareable core (§2). |
| P3 | Exceptions: small files or blob/data URLs stay in the browser | Proposed | |

### 3.7 Web archives (built in)

| ID | Feature | Label | Notes |
|---|---|---|---|
| A1 | **Web archive as a built-in feature** | Declared | |
| A2 | When a page is dead (404, 410, DNS failure, timeout), offer the Wayback Machine copy | Partial | HTTP 404/410, DNS and selected connection failures now trigger a browser notification; click opens Wayback history. |
| A3 | One-click "Save to archive" (Wayback Save Page Now; archive.today as an alternative) | Partial | Context-menu action opens Wayback Save Page Now. archive.today fallback is not yet wired. |
| A4 | Save a local single-file copy (HTML with resources) to a chosen folder | Proposed | Not implemented; do not confuse with captured-session WARC export. |
| A5 | "View archived versions" for the current page (calendar of snapshots) | Partial | Opens the Wayback snapshot timeline; a native calendar picker remains future work. |
| A6 | Archive lookups use Tor when the current context is in Tor mode | Implemented | Archive tabs inherit the source tab's container and per-tab Tor override; tab creation fails rather than silently falling back to another container. |

### 3.8 Speed and RAM

| ID | Feature | Label | Notes |
|---|---|---|---|
| S1 | **Faster and lighter on RAM than stock** | Partial | Automatic Linux power-state detection, low-motion styling and 30-minute idle-tab discard are implemented. Performance claims and Gecko preference tuning require measured comparison; Fission remains on. |
| S2 | Keep Fission (site isolation) **on** | Proposed | Turning it off saves RAM but weakens security. Not worth it. |
| S3 | Measured comparison against Brave Origin with the same tab set (RAM with `smem`, Speedometer 3) | Proposed | No speed claims without numbers. |

### 3.9 Privacy and blocking

| ID | Feature | Label | Notes |
|---|---|---|---|
| B1 | uBlock Origin (full MV2 build) installed via policy | Proposed | LibreWolf already ships it. Keep it. |
| B2 | URL tracking-parameter stripping (native query stripping) | Proposed | |
| B3 | DNS: use the system resolver (siper's DNS) in normal mode, not the browser's own DoH, to avoid two filters fighting | Proposed | In Tor mode DNS goes through Tor. |
| B4 | Per-site JavaScript toggle in strict mode (through uBO) | Proposed | |
| B5 | YouTube SponsorBlock integration for community-marked segments | Partial | Explicit opt-in; queries the public API with the recommended four-character SHA-256 video-ID prefix and only auto-skips segments whose action type is `skip`. |
| B6 | Mouse, rocker and wheel gestures | Partial | Independent engine with selectable left/middle/right activation, wheel and right-button rocker support, user-editable four-direction command mappings, and exclusions for editable/media elements. Browser-chrome actions remain future work. |

### 3.10 Migration and packaging

| ID | Feature | Label | Notes |
|---|---|---|---|
| G1 | **Personal to me**: KaOS module, `vurgu-senkron` hook, Prism and Plasma hooks | Declared | All optional per §2. |
| G2 | Import bookmarks, history (optional) and passwords from Brave Origin | Proposed | |
| G3 | Updates come only from upstream `librewolf`; a pacman hook re-applies our overlay if an update overwrites anything | Proposed | **Verify** which paths survive an update (policies location, `librewolf.overrides.cfg`). |
| G4 | Set as default browser, with an option to switch back | Proposed | Brave Origin stays installed until the user drops it. |
| G5 | README + README.tr.md with screenshots, install/uninstall script with `--geri`, KaOS module | Proposed | User's standing rules. |

### 3.11 Security-professional toolkit (D5)

All items **Proposed** (2026-12-20). They are kept by default under the user's "optional items are always wanted" rule; the user may drop any of them. Every tool is passive or user-triggered and meant for authorised testing and analysis.

**Profiles and isolation**

| ID | Item | Notes |
|---|---|---|
| X1 | **Pentest profile** (third mode next to strict and normal) | Interception-friendly: HTTPS-only off, RFP off, proxy set to the interception tool. Daily profiles never trust the interception CA. |
| X2 | **One-click interception proxy** per container or profile: Burp Suite, OWASP ZAP, mitmproxy, or a custom address | Sits on the same proxy layer as Tor (§3.2). Status shown in the toolbar. |
| X3 | **Scope guard**: define the target scope (domains, IP ranges); in the pentest profile, out-of-scope requests warn or are blocked | Prevents accidental testing of systems that are not authorised. |
| X4 | **Disposable container**: opens a link in a throwaway container (optionally via Tor, JavaScript off), deleted on close | For phishing and suspicious-link analysis. |
| X5 | Per-container **host overrides** (like `/etc/hosts`) and **per-container DNS resolver** | Virtual-host testing, staging servers, DNS comparisons. |
| X6 | Per-container user agent, language, timezone and geolocation profiles | Testing what different clients see. |

**Page analysis (passive, local)**

| ID | Item | Notes |
|---|---|---|
| X7 | **Security headers panel**: CSP, HSTS, X-Frame-Options, Referrer-Policy, Permissions-Policy, CORS; cookie flags (Secure, HttpOnly, SameSite); mixed content | Clear pass/warn list for the current page. |
| X8 | **TLS and certificate inspector**: chain, expiry, key type, protocol and cipher, Certificate Transparency lookup (crt.sh, through Tor if on) | |
| X9 | **Technology fingerprint** (Wappalyzer-like) using a local rule set, no cloud calls | Server, framework, CMS and library versions. |
| X10 | **Outdated JavaScript library warning** (Retire.js-like, local vulnerability database) | |
| X11 | **JS endpoint and secret finder**: lists endpoints, API routes and likely leaked keys in scripts of the page you are on | Passive; only what the browser already loaded. |
| X12 | Source-map detector: warns when `.map` files are reachable | |

**Investigation and OSINT**

| ID | Item | Notes |
|---|---|---|
| X13 | **Right-click lookups** for a domain, IP, URL or hash: WHOIS, DNS records, crt.sh, Shodan, VirusTotal, urlscan.io, AbuseIPDB, Wayback | API keys stored locally in the password store; lookups can go through Tor. |
| X14 | **Homograph / lookalike-domain warning** (punycode shown, confusable characters flagged) | `network.IDN_show_punycode=true` plus our own check. |
| X15 | **Defang / refang** URLs and IPs for reports (`hxxp://example[.]com`) | |
| X16 | **Offline CyberChef** in the sidebar: encode/decode, hashes, JWT decode, Base64, hex | CyberChef is Apache-2.0; bundle with its licence. |
| X17 | Known-bad domain warning from **siper**'s threat-intel feeds (optional personal module) | Reuses the user's own firewall intel. |

**Evidence and reporting**

| ID | Item | Notes |
|---|---|---|
| X18 | **Evidence capture**: screenshot or full-page capture stamped with URL, UTC time and SHA-256 | Chain-of-custody friendly. |
| X19 | **WARC export** of a page or a browsing session (extends the web-archive features in §3.7) | Standard archive format, readable by forensic tools. |
| X20 | HAR export with secrets redacted (cookies, auth headers) on request | Safe to attach to reports. |
| X21 | **Per-target notes**: Markdown notes attached to a domain, stored locally, exportable | |

**Safety of the analyst**

| ID | Item | Notes |
|---|---|---|
| X22 | Downloads from pentest and disposable contexts go to a **quarantine folder** (no-exec), with an optional ClamAV scan | |
| X23 | **Hardening score page**: compares the current profile against the strict baseline and lists weaker settings | |
| X24 | Leak self-test (same as E4) linked from the toolbar | |

### 3.12 Scan centre (active and passive scanning) (D5)

All items **Proposed** (2026-12-20, user asked for more scanning). Kept by default; the user may drop any.

**Ground rules (not optional):**
- Active scans run **only in the pentest profile**, only against targets inside the **scope guard** (X3), and only after the user starts them.
- Before the first active scan of a target, Kuytu asks for an **engagement record**: target scope, who authorised it, date range. Stored with the findings.
- Active scans **never go through Tor** (slow, and the Tor Project asks people not to). They use a direct connection or the user's own VPN/proxy.
- Every scan has rate limits, a pause/stop button and an identifying user-agent option.
- Kuytu does not reimplement scanners. It orchestrates proven open-source tools running in **Docker containers** (stopped when idle, like the existing idle-container timer) and shows their results inside the browser. Tools are pulled from their official images, not bundled, so licences stay clean (§2).

**Passive (runs automatically on pentest traffic, sends nothing extra)**

| ID | Item | Notes |
|---|---|---|
| SC1 | **Passive scanner** on all proxied traffic: version banners, verbose errors, stack traces, internal IPs, missing security headers, insecure cookies, sensitive data in responses | Like ZAP's passive rules. |
| SC2 | **Reflection detector**: highlights parameters whose values come back in the response (XSS candidates) | |
| SC3 | Automatic discovery of `robots.txt`, `sitemap.xml`, `security.txt`, OpenAPI/Swagger and GraphQL endpoints seen in traffic | |

**Discovery (active, in scope)**

| ID | Item | Tool |
|---|---|---|
| SC4 | **Crawler / spider** with a live site-map tree (also JavaScript-rendered pages) | Built-in + ZAP spider |
| SC5 | **Subdomain enumeration** (passive sources + optional brute force), live-host check, screenshots of every live host | subfinder, httpx, gowitness |
| SC6 | **Port and service scan** of in-scope hosts, results as a table | nmap |
| SC7 | **Content / directory discovery** with wordlists, recursion and filters; custom wordlists can come from the user's `sozluk` tool | ffuf or feroxbuster |
| SC8 | **Hidden parameter discovery** | Arjun-like (x8 or Arjun) |
| SC9 | **WAF / CDN detection** before heavier scans | wafw00f |
| SC10 | **Exposed files check**: `.git`, `.env`, backups, config dumps, admin panels | nuclei templates |
| SC11 | **API discovery**: import OpenAPI/Swagger, GraphQL introspection check, then test the listed endpoints | Built-in + ZAP |

**Vulnerability scanning (active, in scope)**

| ID | Item | Tool |
|---|---|---|
| SC12 | **Template-based scanning** (CVEs, misconfigurations, default logins, takeovers) | nuclei (MIT), template sets selectable by severity |
| SC13 | **Full active web scan** (injection, XSS, path traversal, etc.) | OWASP ZAP (Apache-2.0) driven through its API |
| SC14 | **SQL injection deep test** of a single request (right-click "test this request") | sqlmap, run as an external container |
| SC15 | **Subdomain takeover** check (dangling CNAMEs) | nuclei templates |
| SC16 | Quick checks from the page: **CORS misconfiguration**, **open redirect**, **clickjacking** | Built-in, one request each |
| SC17 | **PoC generators**: clickjacking iframe page, CSRF form | Built-in, local files only |
| SC18 | **TLS configuration scan** of the host (protocols, ciphers, known weaknesses) | testssl.sh |

**Findings and reporting**

| ID | Item | Notes |
|---|---|---|
| SC19 | **Findings list** across all tools: deduplicated, severity, evidence (request/response), status (new, confirmed, false positive, fixed) | Linked to per-target notes (X21) and evidence captures (X18). |
| SC20 | **Report export**: Markdown, HTML, JSON and SARIF | |
| SC21 | **Re-test** a fixed finding with one click | |
| SC22 | Scan profiles: "quick" (passive + nuclei critical/high), "standard", "deep"; schedule a re-scan of an engagement | |

### 3.13 Tool bridge: capture from the page, build the command (D5)

User need (2026-12-20): tools like **Hydra** need exact details from the site (form field names, the login URL, the failure message, cookies, CSRF tokens). Kuytu captures these from the page and hands them to the external tool, so the user does not copy them out by hand. All items **Proposed**; same ground rules as §3.12 (pentest profile, scope guard, user-started, authorised use).

**Capture**

| ID | Item | Notes |
|---|---|---|
| TB1 | **Form inspector**: pick a form and read its method, action URL, every field name and type, hidden fields and their values, and the submit parameter | One click on any login or input form. |
| TB2 | **Record a real submit**: the user logs in once with wrong and then right credentials; Kuytu records the exact request (URL, body template, headers, cookies) and the success/failure difference | This is what Hydra's `http-post-form` string needs, taken from a real request instead of guessed. |
| TB3 | **Failure/success marker**: Kuytu diffs the two responses and suggests the fail string, fail status, or redirect that marks a failed login | The hardest part of a Hydra command, filled in automatically. |
| TB4 | **CSRF / dynamic token handling**: detects a per-request token, marks it, and notes the two-step fetch-then-submit the tool will need | |
| TB5 | **Session export**: current cookies and auth headers for the target, as a cookie string, header list, or Netscape cookie file | Lets a tool reuse your logged-in session. |

**Build the command**

| ID | Item | Notes |
|---|---|---|
| TB6 | **Command builder** that fills the template from the capture for: `hydra`, `ffuf`, `sqlmap`, `curl`, `nuclei`, `wfuzz`, `medusa` | Example: from TB2+TB3, produce the full `hydra -L users.txt -P pass.txt <host> http-post-form "<path>:<body>:<fail-marker>"`. |
| TB7 | **Wordlist slots**: point user/password/payload lists at files, including lists from the user's `sozluk` tool | |
| TB8 | **Review before run**: the command is shown and editable; nothing runs until the user confirms | Teaching value and a safety gate. |
| TB9 | **Run in Docker and stream output** back into Kuytu, or **copy to clipboard** to run in a terminal | Reuses the §3.12 Docker runner. |
| TB10 | **cURL/Burp/ZAP handoff**: send the captured request to "Copy as cURL", to Burp Repeater, or to the ZAP request editor | |

**Export for other tools**

| ID | Item | Notes |
|---|---|---|
| TB11 | Export the captured request as: raw HTTP (Burp-style), cURL, Python `requests`, HTTPie, or a Hydra/ffuf/sqlmap line | |
| TB12 | **Request collection**: save several captured requests per target, name them, replay or export them later | Tied to per-target notes (X21). |
| TB13 | **Login sequence capture** (multi-step: landing, token, submit) exported as a small script for tools that need a flow | |

Note: Kuytu fills in and hands over the commands; it does not run brute-force or exploitation itself. The actual tool (Hydra, sqlmap, ...) does the work, in a container or in the user's terminal, under the §3.12 authorisation rules.

### 3.14 General browser features (non-security) (Proposed)

From a review of Zen, Floorp, Vivaldi and Firefox power-user features (2026-12-20). All **Proposed**; kept by default under the user's "optional items are always wanted" rule. Most are native to Gecko or doable with `userChrome.css` plus a small extension.

**Tabs and layout**

| ID | Item | Notes |
|---|---|---|
| N1 | **Split view**: 2-4 tabs side by side in one window, no window-manager tiling | Partial | Built-in 2/3/4-pane workspace uses isolated iframes and opens the source URL in a new tab when frame embedding is refused. Some sites block framing through CSP or X-Frame-Options; these cannot be forced into a pane. |
| N2 | **Workspaces**: named sets of tabs (and containers) switched in one window | Pair each workspace with a container and an accent tint. |
| N3 | **Tree-style / vertical tabs** with collapsible parent-child nesting | `sidebar.verticalTabs` exists; nesting needs our sidebar. |
| N4 | **Mouse gestures** and **rocker gestures** | Partial | Selectable left/middle/right activation, wheel gestures, right-button rocker and per-user command map are implemented; browser-chrome actions remain future work. |
| N5 | **Tab search / command palette** (quick-switch, run actions by typing) | Vivaldi "quick commands" style. |
| N6 | **Sleep idle tabs** on a timer, not only on low memory | Partial | When Energy Saver is active, tabs idle for 30+ minutes are discarded unless active, pinned, audible or marked as having unsaved form edits. |
| N7 | **Session manager**: name, save and restore window/tab sets; crash recovery | |

**Reading and content**

| ID | Item | Notes |
|---|---|---|
| N8 | **Reader mode** polish: fonts, width, accent theme, estimated time; send-to later | Native reader, themed to the accent. |
| N9 | **Web panels / sidebar sites**: dock a site (chat, translate, notes) in the sidebar | Vivaldi-style. |
| N10 | **Built-in RSS reader** in the sidebar | |
| N11 | **Per-site zoom, font and CSS overrides**, remembered | |
| N12 | **(AI-deferred, D8) Vertical reading / translate** of the page via the local AI (optional module), accent-themed | Ties to the user's local AI + yt-altyazi stack. |

**Productivity and quality of life**

| ID | Item | Notes |
|---|---|---|
| N13 | **Keyword / bang search** (`!g`, `!gh`), custom search keywords per container | |
| N14 | **Notes and screenshot annotation** in the sidebar, stored locally | Shares storage with X21 per-target notes. |
| N15 | **Picture-in-picture** and media controls through Plasma/MPRIS (L3) feeding the Ada widget | |
| N16 | **Profiles-as-first-class**: a profile/workspace switcher in the toolbar, not `about:profiles` | |
| N17 | **Custom New Tab**: accent colours, local wallpaper, quick links, no telemetry (already L5) | |
| N18 | **(AI-deferred, D8) Local-AI helpers** (optional module): summarise page, explain selection, name-a-tab-group — all through the user's own local model, nothing sent to a cloud | Off when the local AI is off (oyun-ai pattern). |

### 3.15 Extra privacy and security features — from the agent review (Proposed)

Deduplicated against §3.1-3.13. Only items that were genuinely new.

**Everyday privacy**

| ID | Item | Source |
|---|---|---|
| Y1 | **Global panic wipe / quit-and-discard**: one key closes everything and wipes cache, storage, service workers and in-memory state (not just one context) | Qwen, GPT-4.1 |
| Y2 | **Permission dashboard**: every site's camera/mic/location/notification/autoplay/WebUSB/WebBluetooth state in one view, one-click revoke | Qwen, Codex |
| Y3 | **Cookie / session inspector**: view, edit, delete and **lock** cookies and storage for the current site (X7 only reports) | Qwen |
| Y4 | **Password leak check** via k-anonymity (HIBP-style, the password itself never leaves the machine); optional, can go through Tor | Qwen |
| Y5 | **Clipboard hygiene**: warn before pasting into a form a secret copied from a password field or dev tools; optional auto-clear timer | Qwen |
| Y6 | **Device-API access warnings**: notify when a page reads motion sensors, screen/audio capture, WebUSB/WebBluetooth or device IDs | GPT-4.1 |
| Y7 | **Ephemeral container cleardown**: wipe cache, IndexedDB and storage the moment a container/disposable tab is destroyed | Gemini, GPT-4.1 |
| Y8 | **Autofill / field-masking defence**: reduce credential and card-field autofill fingerprinting (Gecko lacks Tor Browser's patch) | Qwen |

**Integrity and account security**

| ID | Item | Source |
|---|---|---|
| Y9 | **Overlay & tool integrity check**: verify the LibreWolf package, our overlay files, built-in extension hashes and tool images; warn clearly when something changed unexpectedly | Codex, GPT-4.1 |
| Y10 | **Reliable profile/container reset**: documented wipe of cookies, storage, service workers, cache, permissions and extension state for a chosen profile | Codex |
| Y11 | **FIDO2 / WebAuthn inspector**: test security-key flows across profiles/containers and show which credentials each profile can reach | Codex, OpenRouter |

**For the pentest side (feed into §3.11-3.13)**

| ID | Item | Source |
|---|---|---|
| Y12 | **Leak kill-switch auditor**: actively verify a container cannot bypass its proxy/VPN/Tor — STUN/TURN WebRTC, DNS and IPv6 leak alerts in real time | Gemini, OpenRouter |
| Y13 | **Encrypted artifact vault**: local SQLite encrypted with an argon2 master key for captured credentials, WARC archives, session tokens and API keys | Gemini |
| Y14 | **Upstream chain switcher**: per-container route through Burp, Caido or mitmproxy, not only ZAP | Gemini |
| Y15 | **Egress / beacon watchdog**: flag unexpected POSTs, telemetry and webhooks by header and payload-entropy analysis | Gemini |
| Y16 | **Third-party script / supply-chain analysis**: track third-party scripts and iframes, validate SRI, warn on injected or changed code | OpenRouter |
| Y17 | **Per-context TLS cert override / pinning**: accept a self-signed or specific cert for one container (interception), without disabling HTTPS-only globally | OpenRouter |

Dropped as too vague or not buildable as stated: "surveillanceware / compromise-indicator detection" and "canary traps" (OpenRouter). Parked separately in `PARK-CLAUDE-OKUMAYACAK.md` (not part of this spec; Claude does not auto-read or act on it). Revisit only with a concrete, testable definition.

### 3.16 Claude's own proposals (Proposed)

Ideas of mine, beyond what the agent review produced and not duplicating §3.1-3.15. All **Proposed**.

**Routing and container intelligence**

| ID | Item | Notes |
|---|---|---|
| Z1 | **Container auto-assignment rules**: a domain always opens in its container ("always open banking here"); a tab that escapes its container is caught and reopened in the right one | Firefox Multi-Account-Containers behaviour, built in. Reduces identity mix-ups. |
| Z2 | **Routing policy by domain**: banking and e-Devlet are pinned to a **direct, non-Tor, RFP-off** route so they never break; an in-scope target offers to open in the pentest profile | Ties the scope guard (X3) and Tor kill switch (T5) to a per-site rule. |
| Z3 | **Container / tab time-to-live**: a container or tab self-destructs and wipes after a set time or idle period | Extends the ephemeral cleardown (Y7) with a timer. |

**Trust and early-warning (uses the observation pipeline, §1b)**

| ID | Item | Notes |
|---|---|---|
| Z4 | **Daily-site certificate watch**: Kuytu remembers the TLS cert/issuer of sites you visit often and **alarms if it suddenly changes** — a lightweight MITM early-warning for your own banking and mail, separate from the pentest cert-override (Y17) | Cheap, high value; a real daily-driver safety feature, not just a pentest one. |
| Z5 | **(AI-deferred, D8) "Explain this" learning overlay**: right-click a header, cookie flag, TLS detail or scan finding and the **local AI** explains what it means and the risk — offline, nothing sent to a cloud | Turns the security panels into a teaching tool; off when the local AI is off. |

**Analyst convenience**

| ID | Item | Notes |
|---|---|---|
| Z6 | **Built-in lightweight request repeater**: edit and resend a captured request (method, headers, body) and diff the responses, without leaving Kuytu for Burp/ZAP | A quick Repeater for small checks; the full tools (TB10) stay for heavy work. |
| Z7 | **Evidence auto-redaction**: when exporting a screenshot, HAR or WARC, automatically blur or strip cookies, auth headers, tokens and emails unless the user opts to keep them | Makes X18-X20 safe to attach to a report by default. |

**Personal data, on your terms**

| ID | Item | Notes |
|---|---|---|
| Z8 | **Local encrypted full-text search** over visited pages and saved archives (opt-in, off in strict/Tor contexts) — your own offline search of what you have read | Private, no cloud; respects the strict-mode no-history rule. |
| Z9 | **Own-storage encrypted sync**: bookmarks, settings and container rules sync through **your own** storage (a chosen folder, Syncthing, KDE Connect), encrypted, with **no Mozilla/Google account** | Fits the "fully mine, no big-vendor account" goal of §2/§3. |
| Z10 | **Keyboard-driven navigation**: vim-style link hints and tab/command control, so the whole browser is usable without the mouse | Power-user and accessibility win. |

### 3.17 Non-cyber features from the agent review (Proposed)

Deduplicated against §3.14 and §3.16. Sources: API workers GPT-4.1, Gemini, Nemotron, OpenRouter (2026-12-20). Feasibility tag: **[pref]** about:config, **[CSS]** userChrome, **[ext]** built-in WebExtension, **[daemon]** companion daemon. All **Proposed**.

**Tabs and windows**

| ID | Item | How |
|---|---|---|
| W1 | **Floating always-on-top popout**: pop a tab (calculator, reference, video) into a small borderless always-on-top window | [daemon]+[ext] |
| W2 | **Tab hover thumbnail previews** to tell same-title tabs apart | [ext]+[CSS] |
| W3 | **Per-tab / per-site mute memory** | [ext] |
| W4 | **Per-tab auto-refresh** with a countdown badge (dashboards, build pages) | [ext] |
| W5 | **Duplicate tab** keeping scroll and container; **undo-closed-tab list** (menu, not just Ctrl+Shift+T) | [ext] |
| W6 | **Tab parking tray**: a drawer for unloaded tabs awaiting triage | [ext] |
| W7 | **Favicon/page dominant-colour tab tint** (optional "ambient" mode, separate from the wallpaper-accent system) | [ext]+[CSS] |

**Reading and research**

| ID | Item | How |
|---|---|---|
| W8 | **Read aloud / TTS** of page or selection, speed control, local voices (Firefox lacks this) | [ext], [daemon] for system voices |
| W9 | **Scroll-position & reading-progress memory** across sessions ("read 60%", jump to furthest point) | [ext] |
| W10 | **Citation extractor**: title/author/date to BibTeX, APA, MLA, copy | [ext], local |
| W11 | **Double-click offline dictionary** lookup + vocabulary review list | [ext]+[daemon] |
| W12 | **Flashcard export**: selection to cloze cards, CSV for Anki/Quizlet | [ext], local |
| W13 | **Page outline navigator**: clickable heading/landmark tree of the current page | [ext] |
| W14 | **Find-in-page upgrade**: "match 3 of 12" + highlight all | [ext] |
| W15 | **Reading mask / line guide** (dim everything but the current line) | [ext]+[CSS] |
| W16 | **Focus / declutter mode**: hide headers, footers, nav, comments on content pages | [ext]+[CSS] |

**Media**

| ID | Item | How |
|---|---|---|
| W17 | **HTML5 playback speed 0.5-3x**, remembered per site | [ext] |
| W18 | **Global audio EQ / volume normalisation** for HTML5 media (fits the existing speaker-EQ setup) | [ext] Web Audio |
| W19 | **Audio-only mode**: drop the video track, keep audio, save bandwidth | [ext] |
| W20 | **Universal media controller**: one overlay controls audio/video in every tab, global hotkeys | [ext]+[pref] |
| W21 | **Copy timestamped video link** / export chapters to Markdown | [ext] |
| W22 | **Per-tab audio output device** (music to speakers, call to headset) | [daemon]+[ext] |
| W23 | **Local DLNA/UPnP cast** to a smart TV | [daemon]+[ext] |

**Productivity and writing**

| ID | Item | How |
|---|---|---|
| W24 | **Text-expansion snippets** (`;sig` expands in any field) | [ext] |
| W25 | **Clipboard history + snippet manager** (local, encrypted) | [daemon]+[ext] |
| W26 | **Markdown scratchpad** page (`kuytu://scratch`), autosave, live preview | [ext] |
| W27 | **Read-later / return-later queue** with priority, estimated read time and reminders | [ext], [daemon] for reminders |
| W28 | **Deep-link to a selection**: shareable URL that reopens at a chosen passage | [ext] |
| W29 | **Markdown toolbar** injected into plain web textareas | [ext] |
| W30 | **Send page to my own devices** via KDE Connect (no cloud account) | [daemon]+[ext] |

**Shopping**

| ID | Item | How |
|---|---|---|
| W31 | **Price-drop watcher**: alert when a watched page's price falls below a target | [daemon] polling |
| W32 | **Restock watcher**: alert when "add to cart" reappears | [ext] DOM observer |
| W33 | **Coupon-field detector** with a local code list | [ext] |

**Organisation**

| ID | Item | How |
|---|---|---|
| W34 | **Dead-bookmark checker** (flags 404/410) | [ext], [daemon] optional |
| W35 | **Bookmark tags + filter chips**; open all bookmarks in a folder | [ext]+[CSS] |

**Accessibility and ergonomics**

| ID | Item | How |
|---|---|---|
| W36 | **Dyslexia-friendly typography** (OpenDyslexic / Atkinson Hyperlegible, spacing, optional bionic bold) | [ext]+[CSS] |
| W37 | **Colour-blindness / light-sensitivity filters** | [pref] or [ext] |
| W38 | **Reduce-motion toggle** freezing CSS animations and GIF loops globally | [pref] |
| W39 | **High-contrast chrome toggle**, independent of page colours | [CSS]+[pref] |

**Appearance and UX**

| ID | Item | How |
|---|---|---|
| W40 | **Time-of-day theme cycling** (light/dark by clock, on top of the accent system) | [ext]+[CSS] |
| W41 | **Presentation mode**: hide bookmarks, badges, tabs and notifications for screen sharing | [CSS]+[ext] |
| W42 | **Status bar** showing the hovered link's target URL | [ext]+[CSS] |
| W43 | **Page weight indicator** in the URL bar (DOM/JS/image size, heavy-page warning) | [ext] |
| W44 | **Emergency minimal-load mode**: strip a page to text and basic CSS for a weak connection | [ext] |

**Data portability and resilience**

| ID | Item | How |
|---|---|---|
| W45 | **Session-state diff**: what tabs/windows differ between two saved states | [ext] |
| W46 | **Takeout export/import with diff preview**: all browser data, fine-grained merge on import | [ext]+[daemon] |
| W47 | **Smart import from any browser/profile** (Chrome, Edge, Opera, not only Brave) | [daemon]+[ext] |
| W48 | **Browsing timeline chart** over days and weeks (local, opt-in, off in strict/Tor) | [ext] |

**Life tools**

| ID | Item | How |
|---|---|---|
| W49 | **Pomodoro / focus timer** in the toolbar with micro-break reminders | [ext] |
| W50 | **(AI-deferred, D8) Daily web digest**: local-AI recap of changes and new items since last session (optional module) | [daemon]+[ext] |

Dropped as duplicates of covered items: tab memory-pressure guardian (= idle-tab sleep C5/N6), single-file/MHTML archiver (= §3.7 A4), semantic summary sidebar and contextual AI actions (= local-AI helpers N18 / explain-this Z5), per-site forced dark mode (= dark-mode engine §3.4), RSS poller (= N10), vimium hints (= N-vim/Z10), per-site consent memory and "site info/summary" (edge toward the privacy/security sections).

---

## 4. Known limits (be honest about these)

1. **"Not detectable at all" is not possible while using Tor.** Tor exit IPs are public, so a site can always tell the visit comes from Tor. What we can do is make you look like every other Tor Browser user: the site sees Tor, not who you are.
2. **Not identical to Tor Browser.** Tor Browser has extra patches beyond RFP. Our private mode will be close, but fingerprint tests may still tell the two apart.
3. **Tor and normal browsing in one browser is weaker than a dedicated Tor Browser.** Shared program state, extensions and human mistakes can link identities. Our Tor feature is a privacy boost, not an anonymity guarantee. For high-stakes anonymity, use the real Tor Browser.
4. **Speed versus Brave:** Chromium is generally faster in JS-heavy web apps and has fewer site-compatibility problems. LibreWolf's advantages are RAM, RFP and full uBlock Origin. S3 will measure this on this machine.
5. Firefox updates can break `userChrome.css` selectors. Expect small fixes after major updates.
6. The **companion daemon** (§1b) is a privileged local program: it is the biggest attack surface we add. It must listen only to Kuytu, never to the network, ship with a threat model, and be fully off when the pentest features are off.
7. **Response-body capture via `filterResponseData` is Firefox-only** and unreliable for streamed/cached/large/service-worker responses — which is exactly why the interception proxy, not the extension, does the capturing (§1b).

---

## 5. Decisions on the open questions (answered 2026-12-20)

| # | Question | Answer | Source |
|---|---|---|---|
| O1 | Name & icon | **Kuytu** (approved). Icon = **Akhal-Teke horse** silhouette, accent-coloured (artwork to draw). | Declared |
| O2 | Strict mode JavaScript | **On by default, block per site** with one click (remembered). | Declared |
| O3 | Tor in private windows | **On by default in both modes** (normal and strict). Can be switched off per window. | Declared |
| O4 | Bridges | **Automatic** (try direct, fall back to bridges and say so), **plus a full manual panel for experts**: custom bridge lines, transport choice (obfs4, Snowflake, meek, webtunnel), and advanced torrc options such as entry/exit node rules. | Declared |
| O5 | Dark mode engine | **Our own engine**, not Dark Reader. If it breaks a site, switch it off for that site only (remembered). Colours from the accent. | Declared |
| O6 | Loading our own extensions | Claude decides during M0 after checking what LibreWolf 162 allows (unsigned vs unlisted AMO signing). **Verify.** | Claude |
| O7 | Import from Brave Origin | **Bookmarks, passwords and history.** Done with security in mind (see I1-I5 below). | Declared |
| O8 | Search engines | Default **DuckDuckGo**. Built-in list: **DuckDuckGo, DuckDuckGo noAI, Startpage, SearXNG, Google**. Users can add and remove engines freely. **SearXNG must be done properly** (see SX1-SX5). | Declared |
| O9 | Tab-strip transparency | **Adjustable** (slider in settings). Default matches the current Brave Origin look. | Declared |
| O10 | Which Proposed items to keep | **All of them** (standing user rule: optional items are always wanted). | Claude, per user rule |

### Secure import (O7)

| ID | Item | Label |
|---|---|---|
| I1 | Passwords go into Kuytu's password store and a **Primary Password is required** before import. Nothing is stored unencrypted. | Declared (secure) / Proposed (how) |
| I2 | Temporary decrypted export files never touch persistent disk: work in memory or a tmpfs, then wipe. | Proposed |
| I3 | Import report: how many items, what failed, duplicates merged. | Proposed |
| I4 | Imported data goes only into the **normal** profile, never into strict mode. | Proposed |
| I5 | After a successful import, offer to remove the data from Brave Origin (never automatic). | Proposed |

### SearXNG done properly (O8)

| ID | Item | Label |
|---|---|---|
| SX1 | Own local SearXNG instance in Docker, bound to 127.0.0.1 only, with a generated secret key. | Declared (solid) / Proposed (how) |
| SX2 | Hardened settings: no logging, image proxy on, result links without tracking, rate limiter on. | Proposed |
| SX3 | Its outgoing queries can go through Tor (toggle), so upstream engines see Tor, not your IP. | Proposed |
| SX4 | Starts on demand and stops when idle, like the existing idle-container timer. | Proposed |
| SX5 | Optional module: if Docker is not present the engine is simply not offered (shareable core, §2). | Proposed |

### Expert controls (D5)

| ID | Item | Label |
|---|---|---|
| E1 | "Expert" section in settings: Tor torrc options, bridges, per-container proxy (SOCKS/HTTP, own proxy or VPN), DNS mode, RFP exceptions. | Declared (direction) / Proposed (contents) |
| E2 | Per-tab connection info: direct or Tor, exit country, circuit, TLS version and certificate, blocked trackers. | Proposed |
| E3 | Custom user-agent and header profiles per container (for testing). | Proposed |
| E4 | One-click leak self-test page (DNS, WebRTC, IP, fingerprint summary). | Proposed |

---

## 6. Test plan

- **Fingerprint:** EFF Cover Your Tracks, BrowserLeaks, CreepJS. Run in strict mode, in normal mode and in a private window with Tor; compare with real Tor Browser.
- **Tor:** check.torproject.org in every Tor context; kill-switch test (stop `tor`, the page must fail, not load directly); DNS and WebRTC leak tests; per-container circuit isolation check.
- **Performance:** same 20-tab set in Brave Origin and in ours; RAM with `smem`; Speedometer 3; cold start time.
- **Compatibility:** banking, e-Devlet, Google services, YouTube, video calls; record what breaks in strict mode.
- **Integration:** Prism handover with a logged-in download; MPRIS media controls in Plasma and Ada; accent change recolours the UI and the dark-mode engine; transparency matches Brave Origin.
- **Update survival:** reinstall or upgrade `librewolf` and confirm the overlay is still applied.
- Test in a separate test profile, never on the live daily profile first.

---

## 7. Milestones (draft)

| M | Content |
|---|---|
| M0 | **Prove the capture pipeline (§1b): companion daemon + embedded interception proxy + `cookieStoreId` fail-closed routing.** Verify the **Verify** items, record the current Brave Origin setup (translucency, flags, extensions). |
| M1 | Two profiles (strict, normal), base prefs, policies, update-survival hook. |
| M2 | Look: translucent tab strip, accent colours, Plasma integration, portal dialogs, VA-API. |
| M3 | Tor extension: per-tab, per-container and private-window routing, kill switch, isolation, new identity, bridges. |
| M4 | Automatic dark mode with per-site toggle and accent colours. |
| M5 | Prism handover with fallback. |
| M6 | Web archive features. |
| M7 | Containers and tab-group polish, Brave Origin import. |
| M7b | Security-professional toolkit (§3.11): pentest profile, interception proxy, scope guard first; analysis, OSINT and evidence tools after. |
| M7c | Scan centre (§3.12): engagement record and passive scanner first, then discovery, then vulnerability scanning and reporting. |
| M7d | Tool bridge (§3.13): form inspector and request capture first, then the Hydra/ffuf/sqlmap command builder and exports. |
| M8 | Measurements (§6), README + screenshots, KaOS module, naming, license. |

---

## 8. Prior art to study before building

Projects that already solve parts of this, to learn from (not copy branding from):
- **Mullvad Browser**: Tor Browser's anti-fingerprinting without Tor; the closest reference for T3.
- **Tor Browser**: RFP, letterboxing, new identity, circuit isolation.
- **arkenfox user.js** and **Betterfox**: privacy and performance pref sets (MIT).
- **Floorp** and **Zen Browser**: Firefox-based browsers with workspaces, vertical tabs and theming.
- **Firefox Multi-Account Containers** and **Container Proxy**: per-container proxy patterns.
