> **SUPERSEDED (2026-12-23):** This document describes the former QtWebEngine/Chromium prototype. It is retained as historical implementation context only. The approved target is a Firefox ESR source fork using Gecko. See [Product Decisions](PRODUCT_DECISIONS.md); do not use this document as the current architecture specification.

# Kuytu standalone browser architecture

Updated: 2026-12-23

## Product boundary

Kuytu is a separate Linux desktop browser application. It does not install into, launch, or reuse a user's LibreWolf/Firefox profile. It must start even when those browsers are absent.

- Desktop shell: Python + PySide6 / Qt 6.
- Rendering engine: QtWebEngine (Chromium-based, supplied by Qt).
- Browser engine source: not forked by Kuytu.
- User data: `$XDG_DATA_HOME/kuytu/data` (fallback `~/.local/share/kuytu/data`).
- Settings: Qt `QSettings` under the user's XDG config directory.
- Installation: private Python virtual environment, local bin launchers and desktop entries.

The initial LibreWolf-overlay design in the early draft of SPEC.md is superseded by the 2026-12-23 standalone acceptance requirement. The old Gecko extension implementation remains legacy code and is not loaded by QtWebEngine.

## Profile model

| Mode | WebEngine profile | Persistent data | Intended use |
|---|---|---|---|
| Normal | Named profile | Yes | Daily browsing; cookies, site data, history and bookmarks persist |
| Strict | Off-the-record profile | No | Temporary session; site permission requests denied |
| Pentest | Separate named profile | Yes | Isolated testing workspace; proxy/capture is not yet connected |
| Private window | Off-the-record profile | No | Temporary window in the currently selected mode |

The default launcher restores the last selected mode. Normal and Pentest have separate profile, cache and SQLite paths. Strict and Private are memory-only contexts.

## Browser shell currently implemented

- Tab strip, tab reordering, close/reopen, context menu and target-blank routing into a new tab.
- Address/search bar, search engine selection, navigation controls and keyboard shortcuts.
- SQLite history and bookmarks, bookmarks menu/toolbar.
- Download confirmation, sanitized filenames, symlink/collision checks, progress, pause/resume/cancel and open/reveal actions.
- Site permission prompt for secure origins; Strict denies all permission requests.
- PDF viewer and print-to-PDF.
- Session restore for persistent modes.
- Automatic background-tab freezing after five idle minutes. The timer consults QtWebEngine's recommended lifecycle state; automatic Discarded is opt-in and only used when the engine recommends it.
- DNT/GPC request headers, mixed-content blocking, DNS prefetch off, hyperlink auditing off and WebRTC public-interface restriction.

## Tab lifecycle safety

QtWebEngine exposes Active, Frozen and Discarded lifecycle states plus a recommended state. Visible pages must remain Active; Discarded pages reload when reactivated. Kuytu therefore:

1. Never freezes the current/visible tab or a loading page.
2. Skips tabs whose engine-recommended state is Active.
3. Freezes idle background tabs after the configured delay (default five minutes).
4. Keeps automatic discard disabled by default.
5. Discards only after the longer delay and only if the engine recommends Discarded.
6. Reactivates a page when the user selects its tab.

The recommendation is a safe limit, not a guarantee that every site-specific activity is detected. Manual controls and real-world tests remain required.

## Legacy code

- `extension/`, XPI and `web-ext`: previous Firefox WebExtension prototype.
- `daemon/org.kuytu.daemon.json` and Native Messaging setup: previous Firefox integration.
- `scripts/kuytu_profiles.py` and the old LibreWolf CLI: previous Gecko profile manager.
- `daemon/kuytu_daemon.py` and `proxy_addon.py`: potentially reusable security tooling, but they are not yet connected to the Qt application.

These files must not be presented as working features of the standalone browser until a native Qt process/IPC integration and end-to-end tests exist.

## Important limitations

- QtWebEngine does not run Firefox WebExtensions or Firefox native containers.
- QtWebEngine does not provide Firefox's `proxy.onRequest` API. Per-tab Tor/proxy routing and fail-closed isolation are not implemented.
- Pentest mode currently isolates its profile only. It does not start an interception proxy, trust a test CA or route traffic through a scope guard.
- Strict mode is ephemeral and denies site permissions, but it does not provide Gecko Resist Fingerprinting or Tor Browser-level fingerprint resistance.
- DNT/GPC are requests to websites, not enforcement.
- WebRTC public-interface restriction is not a Tor/VPN kill-switch.
- DRM/Widevine, codecs, VA-API/GPU acceleration, sandbox behavior and performance require validation on CachyOS.
- QtWebEngine security updates must be tracked and shipped promptly; do not pin an old vulnerable engine indefinitely.

## Next engineering gates

1. Obtain a green CI run with accessible logs.
2. Run the app on CachyOS and verify profile persistence, downloads, permissions, PDF and lifecycle behavior.
3. Implement site-permission management, bookmark import/export and complete download history.
4. Design an isolation-safe native proxy/Tor architecture before exposing Tor toggles.
5. Connect the companion daemon only through a documented, local-only IPC contract with explicit user consent.
6. Add ad/tracker filtering, SponsorBlock, archives, gestures and advanced workspaces as separate tested modules.
7. Produce the original Akhal-Teke Kuytu icon; the current icon is a placeholder.

Kuytu is not a daily-driver release until the CI, CachyOS runtime, security and compatibility gates pass.
