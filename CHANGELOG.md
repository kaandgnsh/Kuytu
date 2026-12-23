# Changelog

## 0.2.0 — Standalone browser development milestone (not stable)

### Added
- Separate Qt 6 WebEngine desktop browser shell; does not require LibreWolf/Firefox or reuse their profiles.
- Normal and Pentest persistent profiles, plus off-the-record Strict and Private profiles.
- Last-used mode restore and dedicated desktop launchers for each mode.
- Tabs, address/search bar, history, bookmarks, downloads, permission prompts and PDF viewing/printing.
- Background tab freezing based on QtWebEngine lifecycle recommendations; automatic discard remains opt-in.
- CachyOS/Arch local installer, XDG-aware data paths, desktop entries and uninstaller.
- Runtime and data-layer tests for the standalone browser.

### Changed
- The earlier LibreWolf WebExtension/XPI implementation is now legacy prototype code, not the standalone browser runtime.
- The browser engine target is QtWebEngine. Kuytu does not fork Chromium and does not depend on an external browser executable.
- The main CI workflow now installs PySide6/QtWebEngine and is intended to run browser tests under Xvfb.

### Known limitations
- Pentest mode currently isolates its profile only; interception proxy, capture and scope guard are not connected.
- Tor routing, fail-closed kill-switch, per-context isolation, ad/tracker blocking, SponsorBlock, archives, mouse gestures and advanced workspaces are not implemented in the Qt runtime.
- Strict mode is ephemeral and denies site permission requests, but it does not provide Gecko RFP/Tor Browser-level fingerprint resistance.
- GPU/VA-API, DRM/Widevine, codecs, sandbox, memory and compatibility have not been verified on the target CachyOS machine.
- The current SVG icon is a placeholder; the original Akhal-Teke Kuytu mark remains to be designed.

### Verification required before a stable release
- Obtain a green GitHub Actions run with accessible job logs.
- Launch on CachyOS and verify normal/strict/pentest/private profile isolation, cookies, session restore, downloads, permissions, PDF and tab lifecycle behavior.
- Run security and network-leak tests; do not advertise Tor or Pentest routing before their fail-closed tests pass.
- Verify QtWebEngine security update delivery and real-world site compatibility.

This is a development milestone, not a stable or daily-driver release.
