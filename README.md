<p align="center">
  <img src="icon/png/128.png" width="112" alt="Kuytu logo">
</p>

<h1 align="center">Kuytu</h1>

<p align="center">
  <strong>A privacy-first Linux desktop browser, built from the source of Firefox ESR.</strong><br>
  <sub>Gecko engine · a connection for each container · local AI · fits KDE Plasma</sub>
</p>

<p align="center"><strong>English</strong> · <a href="README.tr.md">Türkçe</a></p>

<p align="center"><a href="https://github.com/kaandgnsh/Kuytu/releases/download/v0.9.0-windows-test1/Kuytu-Windows-x86_64-0.9.0-ESR-153.9.0.zip"><strong>⬇ Download for Windows (test build)</strong></a></p>

![New tab page of Kuytu with a painting from Wikimedia Commons](docs/images/kuytu-yeni-sekme.png)

Kuytu (Turkish for *a sheltered, quiet corner*) is a browser of its own, not an add-on and not a theme. It is compiled from the source of Mozilla Firefox ESR, with its own profiles, start page, settings, menus and side panels. The interface speaks Turkish and English.

> **Status: in development.** On Linux you build it from source; for Windows there is a [test build](https://github.com/kaandgnsh/Kuytu/releases/tag/v0.9.0-windows-test1) that nobody has tried on a real computer yet. The features were tried in the real browser, and the [roadmap](docs/ROADMAP.md) says what was and was not tested. **Nobody has audited Kuytu independently.** If your safety depends on anonymity, use Tor Browser.

## Contents

- [What it does](#what-it-does)
- [Download](#download)
- [Requirements](#requirements)
- [Install](#install)
- [Optional security tools](#optional-security-tools)
- [Use](#use)
- [Privacy: what Kuytu connects to](#privacy-what-kuytu-connects-to)
- [Update and remove](#update-and-remove)
- [Build and package](#build-and-package)
- [Troubleshooting](#troubleshooting)
- [How it is built](#how-it-is-built)
- [Contribute](#contribute)
- [License and trademarks](#license-and-trademarks)

## What it does

Every feature has its own switch in **Settings > Features**. The full list with pictures is in [docs/FEATURES.md](docs/FEATURES.md).

| | |
|---|---|
| **Privacy** | No telemetry, studies or crash reports. Tracker blocking, cookie banners rejected or hidden, third-party cookies separated by site, optional deletion of cookies when a site closes. Warnings for look-alike site names and for harmful commands that a page puts on the clipboard. |
| **Connections** | Each container, tab or private window can go direct, through your proxy or through Tor (Snowflake and obfs4 bridges included). When the proxy fails, the page does not load; it never falls back to a direct connection. |
| **Order** | Workspaces with an optional password, tab groups, a tree of tabs, up to four tabs side by side, sites as apps with their own window, disposable containers, a record of your earlier tabs. |
| **AI, on your terms** | A side panel for Claude, ChatGPT, Gemini and others, or for a model on your own computer (Ollama, LM Studio, llama.cpp). An optional encrypted memory finds pages that you read. |
| **Your data** | Encrypted backup in one file, sync over your own folder without an account, import from Firefox, Brave, Chrome and other Chromium browsers. |
| **Comfort** | Dark pages, fonts and video speed for each site, volume and audio output for each tab, focus mode, page watch, read later, RSS feeds, a panel for [Prism](docs/PRISM_INTEGRATION.md) downloads. |
| **Cyber security** *(optional)* | A panel for authorized tests: page check, decoder, traffic capture, scans, findings and client reports. [Not installed unless you ask for it.](#optional-security-tools) |

![Four tabs side by side, with tab groups](docs/images/kuytu-bolunmus-ekran.png)

<details>
<summary><strong>More pictures</strong></summary>

![Settings > Features](docs/images/kuytu-ozellikler.png)

![Tor in a private window](docs/images/kuytu-gizli-baglanti.png)

![A local model summarizes the open page](docs/images/kuytu-yapay-zeka.png)

![A page without a dark theme of its own](docs/images/kuytu-koyu-sayfa.png)

</details>

## Download

| System | |
|---|---|
| Windows 10/11 x64 | **[Download the test build (zip, 115 MB)](https://github.com/kaandgnsh/Kuytu/releases/download/v0.9.0-windows-test1/Kuytu-Windows-x86_64-0.9.0-ESR-153.9.0.zip)** · [notes and SHA-256](https://github.com/kaandgnsh/Kuytu/releases) |
| Linux | No ready-made package yet: [build it with one command](#install) |

Windows: install [Python 3.12 or newer](https://www.python.org/downloads/windows/) with **Add python.exe to PATH**, extract the whole zip archive, run `install.cmd`, and start **Kuytu** from the Start menu. The files are not signed, so SmartScreen may warn.

## Requirements

| | |
|---|---|
| System | Arch Linux or CachyOS is the tested host. Other distributions may build, but nobody has tried it. |
| Windows | Experimental. It compiles, starts and installs under Wine, but was never tried on a real Windows computer. [Download the test build](https://github.com/kaandgnsh/Kuytu/releases/tag/v0.9.0-windows-test1) · [docs/WINDOWS.md](docs/WINDOWS.md) |
| Architecture | x86_64 |
| Memory | 8 GiB at least, 16 GiB is better |
| Disk | 45 GiB free for the first checkout, then another 20 GiB for the build. Plan for 65 GiB. |
| Time | The first build takes from under an hour to several hours, depending on the processor. |

## Install

```bash
git clone https://github.com/kaandgnsh/Kuytu.git
cd Kuytu
bash scripts/gecko-setup.sh
```

This one command checks the computer, downloads the pinned Firefox source to `~/src/kuytu-firefox-esr153`, starts the bootstrap of Mozilla, builds the browser, opens it once as a test, and installs it for your user. Close the test window to let it finish.

- Choose **Firefox for Desktop** when Mozilla's bootstrap asks. Read the packages and licenses that it shows before you agree.
- The script asks whether you want the [security tools](#optional-security-tools). The default is no.
- Nothing is installed system-wide, except packages that you agree to.

Then start **Kuytu** from the application menu, or run `~/.local/bin/kuytu`.

<details>
<summary><strong>The same, step by step</strong></summary>

```bash
bash scripts/gecko-preflight.sh            # check the computer, change nothing
bash scripts/gecko-checkout.sh             # get the pinned source and verify its commit
(cd ~/src/kuytu-firefox-esr153 && ./mach bootstrap)
bash scripts/gecko-build.sh --build-only   # build
bash scripts/gecko-install.sh              # install for this user
bash scripts/gecko-verify-install.sh       # check the installation
```

</details>

## Optional security tools

Kuytu installs without them. They are for people who test systems **with permission of the owner**.

```bash
bash install.sh --with-security            # first installation, with the tools
bash scripts/gecko-install.sh --with-security      # add them later, no new build
bash scripts/gecko-install.sh --without-security   # remove them
```

Close Kuytu before you add or remove them.

| | Without | With |
|---|---|---|
| Security panel, toolbar button, menu entries | no | yes |
| Separate Pentest profile (`kuytu --mode pentest`) | no | yes |
| Local service | Tor, battery and connection test only | also capture, scans, jobs and reports |

An update keeps your choice. Removing the tools keeps your job folders and the Pentest profile. In a portable archive the same flags work with its `install.sh`; the Arch and Debian packages have a second package, `kuytu-security`.

Programs such as Nmap, Nuclei, mitmproxy or Docker are not included. The panel finds installed ones and can start the installation of others in your terminal. Active tests run only against targets that you put on the list. Guide: [Security Tools](docs/SECURITY_TOOLS.md), limits: [Lab Security Model](docs/LAB_SECURITY_MODEL.md).

## Use

```bash
kuytu                          # everyday profile
kuytu --mode strict            # separate profile, strong privacy preset
kuytu --private                # temporary profile, deleted when you close it
kuytu --private-window         # private window in the running browser
kuytu https://example.com
```

If your shell does not find `kuytu`, add `~/.local/bin` to `PATH`. The entry in the application menu offers the same by right click.

A mode is a preset for a new profile. After that every switch is yours, and your choice survives restarts and updates. Profiles are in `~/.config/kuytu/profiles/`; back them up like any other browser profile.

**Private does not mean anonymous.** Without Tor or a proxy, sites and your provider still see your address. Tor in Kuytu hides the address, but does not make the browser look like every other one, as Tor Browser does.

## Privacy: what Kuytu connects to

Besides the pages that you open:

| Connection | Why | Turn off |
|---|---|---|
| addons.mozilla.org | installs uBlock Origin, SponsorBlock, Gesturefy, Web Archives, Rein and Prism at the first start, and updates them | remove or disable the add-ons |
| Wikimedia Commons | picture of the new tab page | Settings > Home page |
| Filter list servers of uBlock Origin | block lists | settings of uBlock Origin |
| Mozilla | what the engine itself needs: lists for certificates, tracking protection and cookie banners, your country for the search engine, the check for a login page of the network, web notifications | `about:config` |
| product-details.mozilla.org | once a day: is there a new Firefox ESR? | status page (`about:kuytu-durum`) |
| Servers of your add-ons, feeds and AI services | only for what you use | the feature itself |

Off until you turn them on: update check of Kuytu, weekly leaked password check, memory, sync, the link to KRunner and the phone. The site check of Google Safe Browsing is off, because it needs a key; uBlock Origin gets a phishing list instead. Search suggestions are off. The default search engine is Google; DuckDuckGo, Brave Search and Startpage are included.

## Update and remove

```bash
git pull
bash scripts/gecko-build.sh            # build, test start, install
```

For a new Firefox ESR of the same main version, `python3 scripts/update-engine.py` fetches the source, tries the patches, builds, tests and installs. The signed updater (`kuytu --update`) is ready, but needs published releases, which do not exist yet. Details, in Turkish: [Updates and packages](docs/UPDATES.md).

```bash
bash uninstall.sh                      # keeps profiles, downloads and the source folder
```

## Build and package

Pinned engine: Firefox ESR `153.9.0`, `FIREFOX_153_9_0esr_RELEASE`, commit `ddb95fa1bb32e33d7ed8c6b615d83b0fb18eadd1`. The file `gecko/UPSTREAM.lock` decides; the build stops when the source has another commit.

```bash
bash scripts/gecko-package.sh          # portable archive with SHA-256 from the installed browser
bash scripts/gecko-package-linux.sh <archive> <folder>   # Arch, Debian, AppImage, Flatpak
```

The normal CI checks scripts, unit tests and packaging with a stand-in for the browser; it does not compile Firefox. The full build is `.github/workflows/gecko-build.yml` and runs only by hand on a self-hosted runner with the label `kuytu-gecko-builder`. More in [gecko/README.md](gecko/README.md).

## Troubleshooting

| Problem | What to do |
|---|---|
| Not enough disk space | The checkout needs 45 GiB, the build another 20 GiB. |
| The source has the wrong commit | Do not switch to a moving ESR branch. Run `bash scripts/gecko-checkout.sh <new folder>`. |
| `mach bootstrap` fails | Install the packages that it names and run it again. |
| `rsvg-convert` is missing | `sudo pacman -S --needed librsvg` |
| Kuytu does not start | `bash scripts/gecko-verify-install.sh`, then start `~/.local/bin/kuytu` in a terminal. |
| Add-ons are missing | They come at the first start and need a connection to addons.mozilla.org. |
| Something inside the browser | Main menu > **Kuytu status** tries every part and offers the repair. |

`bash scripts/gecko-doctor.sh` collects facts about the build environment without changing anything.

## How it is built

```text
gecko/         patches, branding, preferences, own pages and modules, new tab page
extension/     built-in add-on: containers, routes, security panel
daemon/        local service that the add-on reaches over Native Messaging
scripts/       checkout, build, install, package, update
packaging/     Arch, Debian, AppImage and Flatpak
tests/         Python, Node and shell tests
browser/       old QtWebEngine prototype, kept for history and not developed
```

The source of Firefox is not in this repository. The scripts put the files of Kuytu over a verified checkout and apply a few small patches. Read next: [product decisions](docs/PRODUCT_DECISIONS.md), [threat model](docs/threat-model.md), [workspaces](docs/WORKSPACES.md), [new tab](docs/NEW_TAB.md). Some of these documents are in Turkish.

## Contribute

Bug reports and small pull requests are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md). Report weaknesses privately as described in [SECURITY.md](SECURITY.md).

Kuytu is made by [kaandgnsh](https://github.com/kaandgnsh) with [Claude](https://claude.com/claude-code) as a contributor.

## License and trademarks

Kuytu is licensed under the [Mozilla Public License 2.0](LICENSE). The source of Firefox and all third-party parts keep their own licenses:

- Add-ons, installed from addons.mozilla.org and not made by Kuytu: uBlock Origin, Gesturefy and Web Archives (GPL-3.0), SponsorBlock (LGPL-3.0), Rein (MPL-2.0), Prism.
- List of libraries with known weaknesses: [RetireJS](https://github.com/RetireJS/retire.js) (Apache-2.0).
- Pictures of the new tab page: Wikimedia Commons, with author and license shown on the page.

Firefox and Mozilla are trademarks of the Mozilla Foundation. Kuytu is an independent project and is not affiliated with or endorsed by Mozilla, the Tor Project or the makers of the add-ons.
