# Kuytu

**Kuytu is a standalone desktop web browser, not a Firefox or LibreWolf extension.**

## Current status

The project is migrating from an earlier WebExtension prototype to a standalone browser architecture. The first desktop shell has been added with PySide6 and QtWebEngine. It has its own window and persistent profile and does not require an existing LibreWolf/Firefox installation.

This is an early development shell, not a daily-driver browser release. Bookmarks, history UI, permission management, safe download confirmation, private windows, update delivery and Kuytu-specific features are not complete.

## Run from source

Python 3.10+ is required. From the repository root:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -e .
./kuytu-browser
```

The first install downloads PySide6/QtWebEngine dependencies. Browser data is stored in a dedicated Kuytu profile under Qt's AppDataLocation.

## Architecture

- Desktop shell: Python + PySide6 / Qt 6.
- Rendering engine: QtWebEngine (Chromium-based).
- Profile: dedicated persistent Kuytu storage and cache.
- Architecture notes: [Standalone browser architecture](docs/standalone-browser-architecture.md).

## Not yet complete

- [ ] Bookmarks, history, downloads UI and download confirmation.
- [ ] Permission manager and private windows.
- [ ] Privacy/security settings, DNS and routing policies.
- [ ] Tor integration and verified leak/kill-switch tests.
- [ ] Native split view, workspaces and mouse gestures.
- [ ] SponsorBlock and YouTube recommendation controls.
- [ ] Web archives, automatic power saver and pentest tools.
- [ ] Arch/CachyOS packaging, desktop entry, icon and uninstall.
- [ ] GPU/VA-API, DRM/Widevine, codec and compatibility testing.
- [ ] Security review and real desktop validation.

## Legacy prototype

The extension/, XPI, web-ext, Native Messaging and LibreWolf installation files belong to the previous extension prototype. They are not part of the new browser shell and do not install the standalone browser. Portable Python security components will be reviewed for reuse.

**The old install.sh and install-release.sh scripts now exit with a warning and cannot install the legacy extension.** They have been disabled so they cannot install the legacy extension by mistake. Use ./kuytu-browser for the current development shell.

## License

Mozilla Public License 2.0. See [LICENSE](LICENSE).
