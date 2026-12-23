# Kuytu

**Kuytu is a standalone desktop web browser, not a Firefox or LibreWolf extension.**

Kuytu is a Linux desktop browser with its own Chromium-based QtWebEngine views, application window and user profile. It does not require Firefox/LibreWolf and never uses their profiles.

## Features

- [x] Tabs, tab reordering, back/forward/reload/stop.
- [x] Address and search bar; DuckDuckGo, Brave Search and Google choices.
- [x] Dedicated persistent profile, cookies, cache and session tab restore.
- [x] SQLite browsing history, bookmarks menu and bookmarks toolbar.
- [x] Download confirmation, filename sanitization, symlink/collision protection, progress list, pause/resume/cancel and open-file actions.
- [x] Private windows backed by a temporary/off-the-record WebEngine profile.
- [x] Site permission prompts; deny permissions on non-HTTPS origins except localhost development.
- [x] DNT/GPC headers, mixed-content blocking, WebRTC public-interface restriction and disabled DNS prefetch.
- [x] PDF viewing and print-to-PDF.
- [x] Keyboard shortcuts, tab context menu, find-in-page, zoom and URL launch support.
- [x] Local user installation and removal scripts for CachyOS/Arch.

## Install on CachyOS / Arch

Python 3 with venv support is required. From the repository directory:

```bash
bash install.sh
```

The installer installs Kuytu into `~/.local/share/kuytu/venv`, creates `~/.local/bin/kuytu-browser` and adds a desktop entry. Launch it from the desktop menu or:

```bash
~/.local/bin/kuytu-browser https://example.com
```

Uninstall:

```bash
bash uninstall.sh
```

The uninstaller removes the application profile and program files, but leaves downloaded files untouched.

## Development setup

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -e .
./kuytu-browser
```

## Architecture

- Desktop shell: Python + PySide6 / Qt 6.
- Rendering engine: QtWebEngine (Chromium-based).
- Profile/history: dedicated Kuytu disk profile and SQLite database.
- Architecture notes: [Standalone browser architecture](docs/standalone-browser-architecture.md).

## Known limitations / not yet implemented

- [ ] Firefox WebExtensions compatibility or extension store.
- [ ] Built-in ad/tracker filter lists and advanced content filtering.
- [ ] Tor, verified kill-switch and DNS/WebRTC/IPv6 leak testing.
- [ ] Tab groups, tiled workspaces and mouse gestures.
- [ ] SponsorBlock and YouTube recommendation controls.
- [ ] Web archives and automatic energy saver.
- [ ] Password manager, sync and automatic updates.
- [ ] DRM/Widevine, codec, GPU/VA-API and hardware acceleration matrix.
- [ ] Security audit and end-to-end testing on a real CachyOS desktop.

**Security note:** DNT and GPC headers do not force websites to honor them. The WebRTC setting reduces exposure of local interfaces but is not a VPN/Tor kill-switch or a complete leak-prevention guarantee. Tor, DRM and hardware acceleration are not claimed as supported until verified.

## Legacy prototype

The `extension/`, XPI, `web-ext`, Native Messaging and Firefox/LibreWolf integration belong to the previous WebExtension prototype. They are not part of the new browser runtime.

## License

Mozilla Public License 2.0. See [LICENSE](LICENSE).
