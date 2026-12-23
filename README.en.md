# Kuytu

**Kuytu is a standalone desktop browser. It is not a Firefox/LibreWolf extension and does not require either browser to be installed.**

Kuytu is planned as an independent desktop browser forked from Mozilla Firefox source and powered by Gecko. Firefox ESR is the base; Kuytu will have its own branding, UI and release cadence. See [Product Decisions](docs/PRODUCT_DECISIONS.md) and the [Gecko Migration Plan](docs/GECKO_MIGRATION_PLAN.md).

## Profiles

- **Normal:** Persistent cookies, site data, history and bookmarks for daily browsing.
- **Strict:** Temporary in-memory profile. Site data is not persisted to disk; site permission requests are denied by default.
- **Pentest:** Separate persistent profile. Only profile isolation exists today; proxy/capture/scope integration is not active yet.
- **Private window:** Temporary/off-the-record profile independent of the selected mode.

The default launcher remembers the last selected mode. Modes are also available from the application menu and the in-browser Mode menu.

## Legacy prototype features (not yet verified in the Gecko build)

> The checked items below describe the old QtWebEngine/Chromium prototype only. They are not completed features in the approved Firefox ESR/Gecko target. Each must be ported and tested before being marked complete.

- [x] Tabs, tab reordering, back/forward/reload/stop and tab context menu.
- [x] Address/search bar with DuckDuckGo, Brave Search and Google choices.
- [x] Separate persistent Normal and Pentest profiles.
- [x] Off-the-record Strict and Private profiles.
- [x] Session tab restore per persistent mode.
- [x] SQLite browsing history, bookmark manager (edit/remove), menu/toolbar and JSON import/export.
- [x] Download confirmation, filename/symlink/collision protection, persistent download history, progress list, pause/resume/cancel and open-file actions.
- [x] Site permission prompts and a manager to view/reset stored permissions; deny non-HTTPS origins except localhost. Strict mode denies all site permissions.
- [x] DNT/GPC headers, mixed-content blocking, WebRTC public-interface restriction, disabled DNS prefetch and hyperlink auditing.
- [x] Built-in PDF viewing and print-to-PDF.
- [x] Explicit local-file opening, user-initiated fullscreen video, keyboard shortcuts, find-in-page and zoom.
- [x] Automatic background-tab freezing after five minutes, respecting the engine's `recommendedState`.
- [x] Optional automatic tab discard, disabled by default.
- [x] CachyOS/Arch user install, four desktop launchers and uninstaller.

## Run the legacy Qt prototype (not the Gecko target)

> The commands below install the old QtWebEngine prototype only. They are not the installation method for the future Firefox ESR/Gecko build.

## Install on CachyOS / Arch

Python 3.10+ with venv support is required. From the repository directory:

```bash
bash install.sh
```

The installer creates `~/.local/share/kuytu/venv` and four launchers: last-used mode, Normal, Strict and Pentest.

```bash
~/.local/bin/kuytu-browser
~/.local/bin/kuytu-browser --mode normal
~/.local/bin/kuytu-browser --mode strict
~/.local/bin/kuytu-browser --mode pentest
~/.local/bin/kuytu-browser --private https://example.com
```

Uninstall with `bash uninstall.sh`. The uninstaller removes Kuytu profiles and settings but leaves downloaded files untouched.

## Development setup

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -e .
./kuytu-browser
```

## Engine and security boundaries

- Approved target: Firefox ESR source fork + Gecko.
- Current QtWebEngine/Chromium shell is a legacy prototype, not the target runtime.
- Current approved requirements: [docs/PRODUCT_DECISIONS.md](docs/PRODUCT_DECISIONS.md).
- Migration steps: [docs/GECKO_MIGRATION_PLAN.md](docs/GECKO_MIGRATION_PLAN.md).

**Primary blocking work:** verify and pin the Firefox ESR upstream source revision, bootstrap and build Gecko on Arch/CachyOS, then implement the Kuytu application identity and browser shell. The full approved feature scope is tracked in the Product Decisions document.

**Security note:** DNT/GPC headers do not force sites to honor them. WebRTC public-interface restriction is not complete leak protection or a Tor kill-switch. Strict mode does not provide a Gecko RFP-equivalent fingerprinting defence. Pentest mode does not currently start a proxy or route test traffic; it must not be treated as a ready-to-use authorised testing tool.

## Legacy prototypes

The `extension/`, XPI, `web-ext`, Firefox Native Messaging and LibreWolf profile helpers in `scripts/kuytu_profiles.py` belong to the previous Gecko prototype. They are not used by the QtWebEngine browser runtime.

## License

Mozilla Public License 2.0. See [LICENSE](LICENSE).
