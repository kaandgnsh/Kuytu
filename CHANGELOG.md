# Changelog

## 0.2.0 — Release candidate (not signed / not stable)

### Added
- Original, user-configurable mouse and rocker gesture engine.
- Wayback history and Save Page Now context-menu actions, plus opt-in notifications for missing/unreachable pages.
- YouTube SponsorBlock integration with explicit opt-in, category controls, four-character SHA-256 prefix queries and skip-only segments.
- Linux sysfs battery/AC detection with automatic Energy Saver, low-motion styling and cautious idle-tab discard.
- Two-, three- and four-pane sandboxed workspace with open-in-new-tab fallback.

### Changed
- UI strings for the new settings and workspace support Turkish and English.
- Archive/workspace tabs preserve the source container and per-tab Tor route; creation fails closed instead of silently changing containers.
- Release tooling checks the tests, Mozilla extension lint, XPI build and presence of Mozilla signing metadata before reporting a signed package.

### Build and CI
- CI no longer cancels same-branch validation runs during rapid pushes.
- Every extension JavaScript file is syntax-checked; Python and JavaScript regression suites run before packaging.
- CI builds and validates an unsigned XPI, then publishes it as a short-lived validation artifact.

### Verification still required before a stable release
- GitHub Actions must complete on an allocated runner with a green result.
- Native LibreWolf 140+ integration, browser startup, permission prompts, routing, cookies/containers, YouTube SponsorBlock live behavior, real TLS capture and CA isolation must be exercised on the target Linux desktop.
- The unlisted XPI must be signed through Mozilla AMO and the resulting artifact independently inspected.
- Performance, energy consumption and memory claims need measurements on a repeatable workload.

This candidate is not a production/stable release. A zero exit code from local build checks is not a substitute for the browser and signing checks above.
