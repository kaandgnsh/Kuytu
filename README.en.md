# Kuytu

Kuytu is an early-stage LibreWolf/Gecko browser overlay focused on privacy-aware routing and security-professional workflows. It is not a browser fork; it is designed to run on top of an upstream LibreWolf installation.

**Version:** 0.2.0 release candidate (unsigned, not stable). Do not treat it as a stable daily-use release until native LibreWolf integration, Mozilla signing and Linux desktop verification are complete. Changes: [CHANGELOG.md](CHANGELOG.md).

## Implemented foundation

- WebExtension core with Normal, Strict and Pentest routing modes.
- Per-tab and per-container routing decisions, private-window Tor defaults, .onion routing, fail-closed defaults until an on-demand SOCKS5 handshake probe succeeds, and fail-closed handling when cookieStoreId is absent.
- Local companion daemon using Native Messaging over stdio; it does not expose a network control listener.
- Optional mitmproxy/mitmdump capture pipeline bound to loopback.
- Pentest scope guard with allow/deny rules, empty-allowlist fail-closed behavior, IPv4/IPv6 CIDR matching, domain/subdomain matching and IDN normalization.
- Capture proxy startup requires scope enforcement plus at least one allowlist entry; enforcement cannot be disabled or emptied while the proxy is running. Host overrides must keep both the requested host and upstream destination in scope.
- Local popup, scope settings and a traffic/findings sidebar (Turkish by default, English toggle); the sidebar opens captured requests with redacted details, updates passive-finding status, downloads HAR plus size-bounded WARC exports, and exports findings as SARIF 2.1.0, JSON, Markdown or a self-contained HTML report.
- HAR/WARC export with text redaction and base64 preservation for binary bodies.
- User-scoped installer and safe uninstall command.
- Gesturefy-inspired built-in mouse, rocker and wheel gestures: left/middle/right activation, navigation, zoom, pin/mute tabs, archive and four-pane workspace commands. Gestures stay out of editable fields and media players; activation button, wheel handling and up-to-four-direction mappings can be customised in Settings.
- YouTube SponsorBlock integration with explicit opt-in, category selection and automatic skipping of community-marked `skip` segments. The full video ID is not sent; the recommended four-character SHA-256 prefix is used. It covers `www.youtube.com` and `m.youtube.com` and is designed to coexist with Rein (Remove YouTube Suggestions) without changing Rein's settings or data.
- Linux Energy Saver polls battery/AC state once per minute from `/sys/class/power_supply`. Automatic mode enables low-motion styling while on battery and discards tabs idle for 30+ minutes, except active, pinned, audible or tabs with any previously edited form field. Dirty-form protection is persisted across background restarts.
- A 2-, 3- or 4-pane workspace. HTTP(S) pages are shown in sandboxed iframes; some sites block embedding through CSP or X-Frame-Options. Those pages can be opened in a new tab instead.
- Web Archives: context-menu access to Wayback history and Save Page Now, plus notifications for 404/410, DNS and selected connection failures. Archive tabs inherit the source tab's container and per-tab Tor/direct override. SponsorBlock's API request uses the Firefox MV2 content-script fetch context; its Tor/proxy route still needs live LibreWolf verification.

## Requirements

- Linux desktop with LibreWolf 140 or newer (Manifest V2 extension).
- Python 3.10 or newer.
- Node.js 18 or newer for installation-time regression checks.
- Current `web-ext` 10.x requires Node.js 22 or newer; the launcher checks this before `run`, `sign` and `release`.
- `web-ext` (installable with npm) to launch the extension in a temporary development session; persistent distribution requires Mozilla signing credentials from AMO.
- mitmdump from mitmproxy is required only for interception capture. The installer does not install it.
- NSS certutil is required only to install the interception CA into a dedicated Pentest profile.
- Starting the capture proxy requests optional `websiteActivity` and `websiteContent` consent; without consent the proxy does not start. Captured traffic is sent only to the local Kuytu daemon and stored locally.

The installer does not change system packages, browser signature policy, existing profiles or browser preferences.

For Arch Linux/CachyOS, install the development and optional capture tools, then install the current `web-ext` CLI:

    sudo pacman -S --needed nodejs npm mitmproxy nss
    npm install --global web-ext@10

`nodejs`/`npm` are used for development and tests, `mitmproxy` provides HTTP capture, and `nss` provides `certutil` for installing the interception CA into the Pentest profile. The Kuytu installer does not install system packages.
Kuytu currently targets a native Linux LibreWolf package. Flatpak LibreWolf is not supported by the current installer because its sandboxed Native Messaging daemon bridge has not been implemented.

## Install

Run from the repository directory:

    ./install.sh --dry-run
    ./install.sh

The installer copies the daemon into the user data directory, registers the Native Messaging host for LibreWolf and Firefox, and builds the XPI. It never uses sudo.

### One-command Linux developer session

After installation, run from the repository root:

    ./kuytu doctor
    npm install --global web-ext@10
    ./kuytu run

The launcher starts LibreWolf with the extension temporarily installed in a disposable development profile. Use `./kuytu run --npx` to download `web-ext@10` through npm on first use, or pass `--browser /absolute/path/to/librewolf` to select a browser binary.

For Pentest testing, create and launch an isolated profile once to generate its `prefs.js`:

    ./kuytu profile create pentest
    ./kuytu profile launch pentest

Close LibreWolf, then start a disposable development session copied from that profile:

    ./kuytu run --firefox-profile "$HOME/.librewolf/Kuytu Profiles/Kuytu Pentest"

`web-ext` copies the source profile into a temporary profile; changes from the development session are not written back. `web-ext` copies profile data, including cookies and site storage, into the temporary profile. Never point this option at your everyday browser profile; use only a separate profile created by Kuytu. In Kuytu settings, install the interception CA into the source `Kuytu Pentest` profile path. After the CA is created and imported, close the browser and run the same command again so the new temporary profile inherits the trusted CA.

This is a development session: the temporary extension installation ends when that browser session closes. Persistent daily use requires a Mozilla-signed XPI, which requires an AMO account and API credentials. Kuytu does not disable extension-signature enforcement or weaken browser policy.

After you have a signed XPI in `dist/`, install the production runtime without Node.js:

    ./install-release.sh dist/kuytu-signed.xpi

This validates the package and Mozilla signature metadata, installs the companion daemon and user-scoped Native Messaging manifests, then asks you to install the XPI from LibreWolf's **about:addons → gear → Install Add-on From File** menu. LibreWolf verifies the signature trust chain at installation. Uninstall the companion payload with `./install.sh --geri`.

To request a Mozilla-signed unlisted XPI for self-distribution, set the AMO API credentials in the current shell only (never commit or store them in the repository):

    export WEB_EXT_API_KEY='AMO_JWT_ISSUER'
    export WEB_EXT_API_SECRET='AMO_JWT_SECRET'
    ./kuytu sign

For the full release gate (Python/JavaScript tests, Mozilla lint, XPI build and then signing), run:

    ./kuytu release

The release command does not attempt signing until every local check passes. Without AMO credentials it stops after validation and reports the missing credentials.

The command requests signing and writes artifacts under `dist/`. Do not treat an artifact as installable until Mozilla reports successful signing. Then install the signed `.xpi` through LibreWolf's `about:addons` gear menu → “Install Add-on From File”.

`./kuytu build` creates a local unsigned XPI and does not make it persistently installable.

Undo the installation:

    ./install.sh --geri

Uninstall removes only Kuytu program files and host registrations that point to the installed Kuytu daemon. It preserves browser profiles and the local state/capture database.

## M0 installation preflight

After installing, run `python scripts/m0-selfcheck.py` from the repository. It validates the installed Native Messaging manifests, daemon handshake, XPI resources and optional capture dependencies without changing browser profiles or certificates.

## Browser feature limitations

- SponsorBlock is off by default. Enabling it requests optional `websiteActivity` consent; revoking that permission disables it. Playback is not interrupted when no segment is available. Segments whose reported source-video duration materially differs from the current video are ignored to reduce wrong-version skips.
- Wayback pages open only after a user action or an unavailable-page notification, and inherit the source tab's container/Tor context. SponsorBlock's request path must also be confirmed against a live LibreWolf proxy route. A native local single-file HTML archive and a calendar UI are not implemented yet. WARC output from the capture proxy is a separate feature.
- The four-pane workspace does not access the embedded pages' DOM. Pages run in sandboxed iframes; CSP or X-Frame-Options may refuse embedding. Kuytu does not attempt to bypass those restrictions.
- Automatic Energy Saver depends on Linux sysfs battery data. If power status is unavailable, automatic mode does not guess that saving is needed. Tab discard is limited to HTTP(S) tabs idle for 30+ minutes that are unpinned, inaudible and have no previously edited form fields.
- Mouse gesture mappings are editable in Settings; only supported commands and up to four direction steps are accepted.

## Development checks

    python scripts/verify-extension.py
    python scripts/verify-xpi.py dist/kuytu-unsigned.xpi
    node --test tests/*.test.js
    python -m unittest discover -s tests -p 'test_*.py' -v
    python -m compileall -q daemon scripts tests
    bash -n install.sh

GitHub Actions runs syntax and regression checks on pushes and pull requests. The local installer also runs Python tests plus Node.js syntax and routing regression checks.

## Passive HTTP security analysis

The findings panel can export the newest 200 filtered findings as SARIF 2.1.0 (rule catalogue, severity mapping, fingerprints and redacted locations), JSON, Markdown or a self-contained HTML report. HTML output escapes untrusted fields and only turns HTTP(S) URLs into links. The capture addon evaluates HTML response security headers and applies CORS/referrer checks to API responses too. It checks CSP directives (unsafe-inline/eval and object-source wildcards), HSTS max-age/subdomain coverage, frame embedding restrictions, X-Content-Type-Options, CORS wildcard/credentials combinations, reflected credentialed origins, Vary: Origin and Referrer-Policy, and Set-Cookie Secure/HttpOnly/SameSite plus __Host-/__Secure- prefix constraints. Findings are heuristic and require manual validation; CSP nonce/hash-aware handling reduces common false positives. Finding URLs and details are redacted before storage and again before display.

## Security boundaries and open verification

- Unit tests cannot prove that LibreWolf supplies cookieStoreId on every request. This requires isolated desktop verification.
- The sidebar export actions use the daemon's bounded Native Messaging responses; very large HAR/WARC exports need narrower capture filters or a future file-handoff path.
- Unsigned XPI loading, Native Messaging registration, real TLS interception, response-body capture and CA isolation still require verification on a real LibreWolf installation.
- Tor in a mixed daily-use browser is not an anonymity guarantee. For high-stakes anonymity, use the dedicated Tor Browser.
- Active scanning must be limited to explicitly authorized targets. Never route active scans through Tor.

See SPEC.md, docs/threat-model.md, docs/m0-automated-checks.md, docs/m0-verify.md and NEXT_ACTIONS.md.

## License

MPL-2.0. See LICENSE.

## Isolated profiles

Create fresh Normal, Strict and Pentest profiles without touching an existing LibreWolf profile:

    python scripts/kuytu-profile create normal
    python scripts/kuytu-profile create strict
    python scripts/kuytu-profile create pentest
    python scripts/kuytu-profile list

Launch a dedicated profile in a separate LibreWolf process:

    python scripts/kuytu-profile launch normal
    python scripts/kuytu-profile launch strict
    python scripts/kuytu-profile launch pentest

Defaults live in each profile's own `user.js` and are reapplied at startup. The command refuses to overwrite non-empty profiles or launch profiles whose generated configuration has changed. Strict mode enables Resist Fingerprinting, letterboxing and disables WebRTC, which can affect site compatibility and calls. Pentest mode does not set a static proxy: Kuytu's extension controls routing and requires the scope guard before capture. Launch the Pentest profile once before importing its CA so LibreWolf creates `prefs.js`.

An optional shared defaults layer can be installed into an explicit LibreWolf configuration path. It uses `defaultPref`, so per-profile `user.js` values remain user-level overrides. Existing user content is preserved:

    python scripts/kuytu-profile overrides install --path ~/.librewolf/librewolf.overrides.cfg
    python scripts/kuytu-profile overrides status --path ~/.librewolf/librewolf.overrides.cfg
    python scripts/kuytu-profile overrides remove --path ~/.librewolf/librewolf.overrides.cfg

For LibreWolf's newer XDG layout, pass `$XDG_CONFIG_HOME/librewolf/librewolf/librewolf.overrides.cfg` instead. The command requires an explicit path and refuses symlinked or malformed files. The installer’s `--geri` removes managed blocks from the two standard LibreWolf paths; a custom path should be cleaned with the `overrides remove` command before uninstalling.

After all three profiles have been created, desktop launchers can be installed or removed under the user's XDG applications directory:

    python scripts/kuytu-profile desktop install
    python scripts/kuytu-profile desktop remove

If you intentionally edit a generated `user.js`, record that change before launching again:

    python scripts/kuytu-profile adopt strict

After installation, the profile and preflight tools are also available under `$XDG_DATA_HOME/kuytu/bin` (or `~/.local/share/kuytu/bin` when XDG_DATA_HOME is unset):

    ~/.local/share/kuytu/bin/kuytu-profile create normal
    ~/.local/share/kuytu/bin/kuytu-profile desktop install
    ~/.local/share/kuytu/bin/m0-selfcheck.py

### Scoped HTTP Repeater

The sidebar includes a Repeater for manually crafted HTTP requests. It is available only in Pentest mode with an enabled allowlist and a current engagement record containing an authoriser, start/end dates and an explicit operator attestation. The attestation is not a digital signature or independent verification of legal permission. The daemon checks the date window and both the allowlist and engagement scope before opening a connection. Request headers are validated, hop-by-hop/Host/Content-Length overrides are rejected, request bodies are limited to 256 KiB, and TLS verification stays enabled in the UI. Responses are redacted by default; binary response bodies are omitted from the redacted view. DNS results are checked and the socket is pinned to the checked IP; private/reserved destinations require explicit IP/CIDR authorization in both active scope and the dated engagement record.
