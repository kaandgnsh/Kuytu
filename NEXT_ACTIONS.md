# Kuytu — Active Build Progress

- [ ] M0-A: Test suite is committed (scope/routing, daemon schema, Native Messaging, export and binary-body regressions); GitHub Actions currently fails before runner allocation, so no green CI result is claimed.
- [x] M0-UI: Turkish-first popup, sidebar and pentest scope settings; manifest references verified against the repository tree.
- [x] M0-setup: User-scoped Native Messaging installer, XPI build, safe --geri uninstall and private host-manifest rendering.
- [x] M0-panel: Local traffic/findings sidebar, redacted request details, finding-status updates and bounded HAR/WARC downloads.
- [ ] M0: Capture pipeline (companion daemon + mitmdump addon + fail-closed cookieStoreId routing + unsigned XPI + SysConfD/Prism verification) -> `docs/m0-verify.md`
- [x] M1-P: Isolated Normal / Strict / Pentest profile templates, no-overwrite creation, profile validation, separate-process launch, managed user desktop entries, intentional `user.js` adoption and user-scoped installation of the CLI.
- [x] M1-P2: Shared `librewolf.overrides.cfg` base defaults with safe marked-block install/update/remove; per-profile `user.js` keeps mode-specific overrides.
- [ ] M1: `/etc` policies + pacman update-survival hook and LibreWolf update-survival verification.
- [ ] M2: Look & desktop integration (`userChrome.css`, translucent tab strip with adjustable slider, `vurgu-senkron` accent integration, KDE Plasma integration, XDG portal dialogs, VA-API iGPU config, Akhal-Teke SVG/PNG icons, custom New Tab page)
- [x] M3-P1: Tor routes start fail-closed and trigger an on-demand, rate-limited SOCKS5 handshake probe only when a request actually needs Tor; unit tests cover no-auth and username/password negotiation.
- [ ] M3: Tor subsystem (per-tab/container/private-window routing, verified live kill switch, stream isolation, New Identity, automatic + manual bridges, `.onion` & Onion-Location, WebRTC/DNS/IPv6 leak protection + leak self-test)
- [ ] M4: Automatic dark mode engine (OKLCH accent-derived palette, prefers-color-scheme respect, per-site toggle)
- [ ] M5: Prism Download Manager handover + fallback + small/blob exceptions
- [ ] M6: Web archive features (dead-page Wayback prompt, save-to-archive, local single-file HTML snapshot, calendar viewer, Tor-aware lookup, WARC/HAR export with auto-redaction)
- [ ] M7: Containers, workspaces, split view, tree tabs, mouse gestures, command palette, productivity/reading/media/accessibility/privacy features (N1-N17, Y1-Y17, Z1-Z10, W1-W49, excluding AI-deferred D8), Brave Origin secure importer (I1-I5), SearXNG Docker module (SX1-SX5)
- [x] M7b-P1: Scope-enforced HTTP Repeater with validated headers, bounded bodies, TLS verification and redacted responses.
- [ ] M7b/M7c/M7d: Security-professional toolkit (X1-X24), Scan centre (SC1-SC22 with engagement record, passive scanner, Docker OSS runners, SARIF/MD/HTML/JSON reports), Tool bridge (TB1-TB13 form inspector, dual-submit diff, CSRF detector, hydra/ffuf/sqlmap/curl builder, CyberChef offline panel)
- [ ] M8: Full test suite, measurements (RAM/startup/leak/compatibility), isolated visual verification screenshots, `README.md` + `README.tr.md`, `install.sh` (`--geri`), KaOS module + Araç Kutusu + `~/komutlarim.md` integration
