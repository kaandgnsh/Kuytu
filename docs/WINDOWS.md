# Kuytu on Windows 10/11 x64

This document records every Linux-only part of Kuytu, how it is handled on Windows 10/11 x64, and how to build, install and run Kuytu for a single user without administrator rights.

**What was tried (2026-12-26):** Kuytu 0.9.0 was compiled for Windows on Linux. The finished zip archive was installed, updated and removed under Wine 11 with Windows Python 3.12, from a folder name with Turkish letters. The browser started through its own start command, with an empty and with a used profile; the new tab, the settings page, the Security panel and the bundled add-ons loaded, and the local service answered (power, Tor state, jobs, scans).

**Nothing ran on a real Windows computer yet**, so the port stays experimental. Not tried: graphics acceleration, sound, the sandbox of real Windows, import from Windows browsers, Tor, and the check that stops the uninstaller while Kuytu is open (Wine lets a program rename the folder of a running browser; the unit test covers it).

## Platform inventory

| Area | Linux implementation | Windows 10/11 x64 handling | Status |
| --- | --- | --- | --- |
| Build config | `gecko/mozconfig` | `gecko/mozconfig.windows` (`--target=x86_64-pc-windows-msvc`, `--disable-maintenance-service`, same options as Linux) | Replaced |
| Branding assets | `rsvg-convert` PNGs from `icon/*.svg` | Committed `gecko/branding/kuytu.ico` (16–64 BMP + 256 PNG), `branding.nsi`, `*.VisualElementsManifest.xml`, `VisualElements_{70,150}.png`, `wizHeader*.bmp`, `wizWatermark.bmp`, `content/about.png`; `gecko-prepare-branding.sh` falls back to committed `icon/png/*.png` when `rsvg-convert` is absent | Replaced |
| Build script | `scripts/gecko-build.sh` | `scripts/gecko-build-windows.sh` (MozillaBuild shell, reuses all `gecko-prepare-*` scripts) | Replaced |
| Launcher / installer / uninstaller / packager | `gecko-run.sh`, `gecko-install.sh`, `gecko-uninstall.sh`, `gecko-package.sh` | Single Python CLI `scripts/kuytu_win.py` (`run`, `install`, `uninstall`, `package`), per-user under `%LOCALAPPDATA%\Kuytu`, supports `--with-security` and `--without-security`; without an answer an installation keeps what it has and a new one comes without the tools | Replaced |
| XDG directories | `XDG_CONFIG_HOME`, `XDG_DATA_HOME`, `XDG_STATE_HOME` | `%LOCALAPPDATA%\Kuytu` (`app`, `runtime`, `profiles`, `state`, `bin`, `upstream.json`) across `kuytu_win.py`, `kuytu_daemon.py`, `check-upstream.py`, `KuytuUpstream.sys.mjs` | Replaced |
| Start menu / desktop entries | `.desktop` files, `update-desktop-database` | Start Menu `.lnk` shortcuts under `%APPDATA%\Microsoft\Windows\Start Menu\Programs\Kuytu\` launching `pythonw.exe` with `kuytu.ico` | Replaced |
| `KUYTU_LAUNCHER` for the other modes | Direct exec of `~/.local/bin/kuytu` | `KUYTU_LAUNCHER` is `pythonw.exe` and `KUYTU_LAUNCHER_SCRIPT` is `kuytu_win.py`. The settings page and the local service start them directly and never through `cmd.exe`, which would read an `&` in the address of a page as a second command | Replaced |
| Native Messaging host | `~/.mozilla/native-messaging-hosts/org.kuytu.daemon.json` pointing to `kuytu_daemon.py` | `kuytu-daemon.cmd` starts `python -u kuytu_daemon.py`; the manifest is registered under `HKCU\Software\Mozilla\NativeMessagingHosts\org.kuytu.daemon`. The file names no folder of the user, because `cmd.exe` misreads letters outside ASCII | Replaced |
| File locking (`flock`, `fcntl`) | `flock` in `gecko-run.sh`, `fcntl.lockf` on `.parentlock` in `kuytu_profile_move.py` | `kuytu_profile_move.py` guards `fcntl` and checks Windows `parent.lock` with `msvcrt.locking`; `kuytu_win.py` does not need `flock` | Replaced |
| Process signals & groups | `os.killpg`, `SIGTERM`, `SIGKILL`, `start_new_session=True` | Guarded in `kuytu_daemon.py`: `proc.terminate()`/`proc.kill()`, `CREATE_NEW_PROCESS_GROUP \| CREATE_NO_WINDOW`, binary stdin/stdout via `msvcrt.setmode` | Replaced |
| Power status | `/sys/class/power_supply` sysfs | Win32 `kernel32.GetSystemPowerStatus` via `ctypes` in `daemon/kuytu_daemon.py` | Replaced |
| Tor discovery & bridges | `/usr/sbin/tor`, `systemctl is-active tor` | Skips `systemctl`; searches `KUYTU_TOR_BIN`, `PATH`, `%LOCALAPPDATA%\Kuytu\tor\tor.exe`, Tor Browser, and `%ProgramFiles%\Tor\tor.exe`; `tor_bridges.py` allows Windows `\` paths and normalizes to `/` for `torrc` | Replaced |
| `chmod`, symlinks, hard links | `chmod 700/600`, `ln -f firefox kuytu` | `chmod` errors ignored (NTFS user profile ACLs isolate `%LOCALAPPDATA%`); app files are copied directly (`symlinks=False`); `firefox.exe` carries Kuytu branding via `splash.rc` and `MOZ_APP_DISPLAYNAME` | Not needed |
| Keyring / `OSKeyStore` (`KuytuMemory`) | `libsecret-1.so.0` check + `OSKeyStore` | `libsecret` check is Linux-only; Windows uses `OSKeyStore` (Windows Credential Manager / DPAPI) natively; `pgrep` game check is skipped on Windows | Replaced / Switched off |
| Browser data import | Linux `~/.mozilla/firefox`, `~/.config/*`, `secret-tool` / `kwallet-query` | `KuytuMigration.sys.mjs` discovers Windows Firefox (`%APPDATA%\Mozilla\Firefox`) and Chrome/Brave/Edge/Chromium/Vivaldi/Opera (`%LOCALAPPDATA%` / `%APPDATA%`). Bookmarks, history, tabs, form history, permissions, zoom, downloads and Firefox logins/cookies work. Encrypted Windows Chromium cookies/passwords/cards (DPAPI / v20 app-bound encryption) are skipped and counted in `KuytuChromiumCookies.sys.mjs` without attempting v20 decryption | Replaced (encrypted Chromium skipped) |
| KeePassXC detection | `PATH` + `/var/lib/flatpak/...` | Skips Flatpak path on Windows; checks `%ProgramFiles%\KeePassXC\KeePassXC.exe` and `%ProgramFiles(x86)%\KeePassXC\KeePassXC.exe` | Replaced |
| KRunner / KDE Connect (`plasma`) | `/usr/bin/plasma-browser-integration-host` | Inactive on Windows (`AppConstants.platform === "win"`), shows an obstacle in `KuytuFeatures.sys.mjs` without calling `FileUtils.File("/usr/bin/...")` | Switched off (KDE Linux-only) |
| Sites as apps (`KuytuApps`) | `ShellService.createLinuxDesktopEntry` (`.desktop`) | Inactive on Windows (`obstacle = "windows"`), locks `browser.taskbarTabs.enabled` off and explains why in Settings > Apps | Switched off (Linux `.desktop` overlay) |
| Glass top bar / KWin blur | `glass-background-blur.patch` (`widget/gtk`), `KUYTU_KWIN_FRAME_BLUR` | Patch only touches `widget/gtk/*` (uncompiled on Windows); `userChrome.css` gates translucency on `-moz-gtk-csd-transparency-available`; `KuytuFeatures.sys.mjs` marks `glass-bar` unavailable on Windows | Switched off (Wayland-only) |
| Prism download manager | Bundled Linux `.deb` (`gecko-prepare-prism.sh`), `/proc/<pid>` check | Not bundled on Windows; `KuytuPrism.sys.mjs` returns `false` on Windows without probing `/proc` | Switched off (Linux bundle only) |
| Security tools | Docker Unix socket, `pacman`/`apt`, `bwrap`, `prlimit` | Optional as on Linux (`--with-security`). Jobs, reports, decoder and findings answer; scans, practice targets, link room and tool installation answer "not available on Windows". Traffic capture was not tried | Partly switched off |
| Daily ESR timer & `notify-send` | `systemd --user` timer + `notify-send` | Not installed on Windows; `about:kuytu-durum` checks on demand and `scripts/check-upstream.py` writes `%LOCALAPPDATA%\Kuytu\upstream.json` without `notify-send` | Not needed |
| Signed self-updater | `scripts/kuytu_update.py` (`.tar.gz`, `fcntl`, `ssh-keygen`) | Not wired into `kuytu_win.py`; re-run `install.cmd` from a new Windows zip archive | Switched off |

## Engine patches (`gecko/patches/`)

All 13 patches were reviewed for Windows compilation:

- **JS-only (cross-platform):** `ai-panel.patch`, `newtab-preload.patch`, `prism-downloads.patch`, `proxy-fail-closed.patch`, `proxy-worker-site.patch`, `session-web-apps.patch`, `split-view-four-panes.patch`.
- **Cross-platform C++ (XPCOM/Gecko APIs only):** `clipboard-write-check.patch` (`widget/nsBaseClipboard.cpp`), `proxy-container-identity.patch` (`netwerk/protocol/http/nsHttpChannelAuthProvider.cpp`), `tab-sound.patch` (`docshell/base/*`, `dom/audiochannel/*`, `dom/base/*`, `dom/media/*`), `webrtc-proxied-frames.patch` (`dom/media/webrtc/jsapi/PeerConnectionImpl.cpp`).
- **Linux-only (harmless on Windows):** `glass-background-blur.patch` (touches only `widget/gtk/*`, not built when `MOZ_WIDGET_TOOLKIT=windows`) and `process-name.patch` (touches `ipc/glue/ProcessUtils_linux.cpp` and wraps the `nsAppRunner.cpp` call in `#ifdef XP_LINUX`; `mozilla/ipc/ProcessUtils.h` is exported on all platforms in `ipc/glue/moz.build`).

## Building on Windows (MozillaBuild — primary path)

Requirements: Windows 10/11 x64, 16 GB RAM recommended (8 GB minimum), at least 65 GB free disk space, no spaces in the source or MozillaBuild paths.

1. Install [MozillaBuild](https://ftp.mozilla.org/pub/mozilla/libraries/win32/MozillaBuildSetup-Latest.exe) to `C:\mozilla-build`.
2. Open `C:\mozilla-build\start-shell.bat`.
3. Clone Kuytu and check out the pinned Firefox ESR 153.9.0 source outside the repo:
   ```bash
   git clone https://github.com/kaandgnsh/Kuytu.git /c/mozilla-source/Kuytu
   cd /c/mozilla-source/Kuytu
   bash scripts/gecko-checkout.sh --yes /c/mozilla-source/kuytu-firefox-esr153
   ```
4. Bootstrap the Windows Firefox build toolchain once (choose **Firefox for Desktop**):
   ```bash
   cd /c/mozilla-source/kuytu-firefox-esr153
   ./mach bootstrap
   ```
5. Build, install per-user (`%LOCALAPPDATA%\Kuytu`), and optionally produce a portable zip:
   ```bash
   cd /c/mozilla-source/Kuytu
   bash scripts/gecko-build-windows.sh --package /c/mozilla-source/Kuytu/release /c/mozilla-source/kuytu-firefox-esr153
   ```
   Pass `--build-only` to skip the installation, or `--with-security` to install the optional security tools. A zip archive always holds both choices.

## Cross-compiling for Windows from Linux

Checked against the pinned Firefox ESR 153.9.0 source (`build/moz.configure/windows-toolchain.configure`, `build/moz.configure/toolchain.configure`, `taskcluster/scripts/misc/get_vs.py`, `build/vs/vs2026.yaml`): **yes, Linux-to-Windows x64 cross-compilation is supported by Mozilla's build system** using `clang-cl`, `lld-link`, and a `WINSYSROOT` containing the MSVC headers/libraries, Windows 10 SDK, and a case-folding `overlay.yaml`.

This is how the first Windows build of Kuytu was made on 2026-12-26 (Arch Linux, 15 GB of memory). The downloads come from Microsoft, about 2.7 GB in all, and need your consent to the licences of Visual Studio and of the Windows SDK. Unpacked they take 6.5 GB, the build about 6 GB.

Needed: `msitools`, `wine`, `llvm`, `lld`, `clang`, Python with `pyyaml` and `certifi`, and a source tree that `./mach bootstrap` has prepared.

```bash
rustup target add x86_64-pc-windows-msvc
cd ~/src/kuytu-firefox-esr153

# 1. Compiler libraries and Windows SDK, with overlay.yaml
PYTHONPATH=$PWD/third_party/python/vsdownload \
  ./mach python taskcluster/scripts/misc/get_vs.py build/vs/vs2026.yaml "$HOME/.mozbuild/vs"

# 2. Source of the "windows" crate; URL and SHA-256 are in taskcluster/kinds/fetch/toolchains.yml
curl -fL https://static.crates.io/crates/windows/windows-0.62.2.crate | tar -xz -C ~/.mozbuild

# 3. Windows App SDK: take Microsoft.WindowsAppRuntime.Redist.2.2.zip (same file for URL and SHA-256),
#    unpack MSIX/win10-x64/Microsoft.WindowsAppRuntime.2.msix from it, and copy the ten DLLs that
#    taskcluster/scripts/misc/build-WindowsAppSDK.sh names to
#    ~/.mozbuild/winappsdk-x86_64-pc-windows-msvc

export WINSYSROOT="$HOME/.mozbuild/vs"
export MOZ_WINDOWS_RS_DIR="$HOME/.mozbuild/windows-0.62.2"
export MOZ_WINDOWS_APP_SDK_DIR="$HOME/.mozbuild/winappsdk-x86_64-pc-windows-msvc"
export WINEPREFIX="$HOME/.mozbuild/kuytu-wine" KUYTU_JOBS=4
cd /path/to/Kuytu
bash scripts/gecko-build-windows.sh --build-only --package ./release ~/src/kuytu-firefox-esr153
```

- With 16 GB of memory the large Rust library (`gkrust`) must not compile beside many C++ files. If the build is killed, run `./mach build -j1 toolkit/library/rust` once with the same variables and `MOZCONFIG`, stop it when `gkrust.lib` exists, and start the script again.
- The Windows build has its own folder, `obj-x86_64-pc-windows-msvc`, and leaves the Linux build alone.
- **WebGPU is off** in this build: Mozilla's own build of `dxcompiler.dll` is not part of these steps.

## Installing, running and uninstalling on Windows

Start Kuytu from its own Start menu entries or with `kuytu.cmd`. `app\firefox.exe` started directly knows nothing of the Kuytu folders and uses a separate Firefox profile under `%APPDATA%\Mozilla\Firefox`.

Python 3.12 or newer must be installed and in `PATH`; the start commands and the local service use it. Close Kuytu before you install a new version.

From a portable zip bundle (`Kuytu-Windows-x86_64-<version>-ESR-153.9.0.zip`):

```cmd
install.cmd
```

Or directly via Python (add `--with-security` for the optional security tools):

```cmd
python scripts\kuytu_win.py install --source C:\mozilla-source\kuytu-firefox-esr153
%LOCALAPPDATA%\Kuytu\bin\kuytu.cmd
%LOCALAPPDATA%\Kuytu\bin\kuytu.cmd --mode strict
%LOCALAPPDATA%\Kuytu\bin\kuytu.cmd --mode pentest
%LOCALAPPDATA%\Kuytu\bin\kuytu.cmd --private
python scripts\kuytu_win.py uninstall
```

Uninstalling removes `app`, `runtime`, `bin`, Start menu shortcuts and the HKCU Native Messaging registration (only when it points to this install), and preserves `%LOCALAPPDATA%\Kuytu\profiles`.
