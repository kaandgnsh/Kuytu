# Changelog

## 0.9.0 — in development (not stable)

### Changed
- The security tools are an optional part of the installation: `--with-security` and `--without-security`, and the package `kuytu-security` for Arch and Debian. A new installation comes without them; an existing one keeps them.
- README in English, with the Turkish guide in `README.tr.md`; security policy and contribution guide.

### Fixed
- AI bridge: a page that did not load was reported as a protected site. The answer now says that it did not load.
- The build progress window stayed at 98% and kept using the CPU after a build had ended. It now closes by itself and reads the log only when it changes.
- Tabs and groups were lost when the last normal window closed while a site app stayed open and the browser then crashed or was stopped. They are now kept on disk (`gecko/patches/session-web-apps.patch`), and so is the list of closed windows when an app starts first.

### Added
- AI bridge: numbered elements, click by number, text or point, typing into any kind of field, keys, scrolling, waiting, navigation and screenshots, with a pointer that shows where the AI clicks. The answer names the point that was clicked, so that another program can show it. Switches for screenshots and the pointer.
- AI panel: "Show it this page" writes the text of the open page into the chat of the service. Switch: Settings > Features > Show the AI a page.
- A new build waits until Kuytu closes instead of replacing files in use. A bar offers "Restart" and "Go on"; the tabs come back.
- Top-Browser Wishlist Pack (10 features, all toggleable): Pinned Side Web Panels (`KuytuWebPanels.sys.mjs`, Vivaldi/Opera style right-hand drawer + Command Palette integration), Break Mode (`KuytuBreakMode.sys.mjs`, `Ctrl+Shift+B` mute & dark-glass veil without losing tabs), Smart Link Copy (`Ctrl+Shift+C` clean URL, `Ctrl+Alt+Shift+C` Markdown `[Title](URL)`), Auto-PiP on tab switch away from playing video, Smart Text Selection Mini Bubble (`Kopyala · Vurgula · Ara`), Air Traffic Control URL→Workspace routing (`air_traffic.js`), Per-Workspace Accent Color (`workspace_themes.js`), Smart Download Shelf with meaningful filename suggester (`download_shelf.js`), Live Folders RSS/Atom/GitHub feed reader (`live_folders.js`), and Keyboard Shortcut Studio with collision detection (`shortcut_studio.js`).
- Built-in cross-platform Kuytu Release Update Notifier (`KuytuAppUpdate.sys.mjs`): works on any device (Linux/Windows/macOS), checks GitHub Releases twice daily without cookies, shows a native top notification bar with "Download / Release notes" and "Skip this version", includes a Settings > Features on/off switch (`app-update-check`) and a Command Palette manual check action.
- Full responsive auto-scaling across Kuytu chrome (`userChrome.css`), New Tab (`newtab.css`), Settings & own pages (`kuytu-settings.css`, `kuytu-page.css`, `kuytu-palette.css`), and Extension UI (`styles.css`: Power Tools, Popup, Sidebar) so narrow, tiled, and wide windows adjust cleanly with zero horizontal overflow.
- Polish & Productivity Pack: Power Tools 2-column responsive grid with sticky search bar, per-card favorite pinning (`★ Favoriler`), and EN/TR language toggle; Single-File Offline Page Archiver (`singlefile.js`, standalone script-free HTML snapshot with SHA-256); 100% Local GPU Page & Selection Translator (`local_translate.js`, Ollama); Kuytu ↔ Terminal/KCode project bridge (`scripts/kuytu-proje.sh`); animated terminal build/job progress monitor (`scripts/kuytu-progress.py`); and automated Extension UI Smoke & DOM Integrity test (`tests/test_extension_ui_smoke.js`).
- Deep Inspectors Pack: Full TLS Certificate Chain & Cipher Suite Inspector (`tls_inspector.js`, passive Gecko `getSecurityInfo` with full chain + validity countdown), Passive DOM Intelligence (`dom_intel.js`: hidden form fields, interesting HTML comments, meta tags, hydration data), Public-to-Private LAN / Localhost Rebinding Guard (`lan_guard.js`, monitor + optional blocker), and Page Performance & Resource Weight Profiler (`perf_audit.js`: TTFB, load timings, 3rd-party byte ratio, heaviest 10 resources).
- Defensive & Privacy Pack: automatic strict CSP draft builder (`csp_builder.js`, nginx/Apache ready from observed page resources), RFC 9116 `security.txt` & `robots.txt` passive auditor (`wellknown_audit.js`), 3rd-party tracker classification & A–F privacy score (`tracker_score.js`), and 1-click group-tabs-by-host in Tab Memory Board.
- Advanced Cyber Scan Suite: expanded authorized defensive scanner center from 6 to 13 tools (`nuclei`, `nmap`, `whatweb`, `nikto`, `sslscan`, `testssl`, `subfinder`, `httpx`, `dnsx`, `wafw00f`, `katana`, `whois`, `dig`) with a 1-click **Full Recon Suite** (`Tam Keşif Zinciri`) launcher, expanded passive `vuln_engine.js` to 25+ classes (CSP wildcard/object-src, short HSTS, Referrer-Policy, Permissions-Policy, COOP, broad cookie Domain, insecure `ws://`, `postMessage('*')`), and added 1-click **Unified Full Cyber Audit** (`cyber_audit.js`) combining all in-browser engines into one executive HTML/JSON report.
- Cyber-first expansion pack (all toggleable): Passive Domain & Email Security Intel (RDAP domain age + DoH SPF/DMARC/CAA/MX), Passive SPA API & GraphQL Endpoint Mapper with Markdown inventory, Subresource Integrity (SRI) & 3rd-party CDN Supply-Chain Auditor, Live Download Shield (`browser.downloads` double-extension alerts & local log), one-click Popup Container Pinner, Local GPU Vision OCR (Ollama multimodal), Per-Site Custom CSS Patcher (Mini Stylus), and Live Tab Memory & Cleanup Board (host density, bulk discard, dedup).
- Toolbar popup quick shields (one-click Engine Lockdown and Active Farbling switches + one-click per-site cookies/storage wipe), standalone print-ready HTML security report export (`report_export.js`), offline local file SHA-256/SHA-1 hash & double-extension risk inspector (`download_hash.js`), and offline Codec & Hash Lab (`codec_lab.js`, CyberChef-lite).
- Major architectural additions (all with on/off switches): Engine-level Lockdown Mode (`KuytuLockdown`, one-click JIT/WASM/WebGL/remote-font disable with clean restore), Visual Mod & Theme Studio (`KuytuThemeStudio`, Zen Mods–style live tab shape, density, radius, blur & accent overrides), In-Browser EDR & AiTM Phishing Shield (`aitm_guard.js`, pre-login brand-impersonation detection + egress summary), Active Fingerprint Farbling (`farbling.js`, deterministic per-origin/per-session micro-noise for Canvas/WebGL/Audio), Local Agentic Browser & WebMCP Bridge (`webmcp_bridge.js`, Accessibility Tree + `data-webmcp-tool` discovery with sensitive-tab exclusion and prompt-injection guard), Multi-Tab Local GPU Research Space (`research_space.js`, cross-tab Ollama GPU synthesis with Obsidian/SECOND-BRAIN Markdown export), and Cross-Device E2EE Sync Pack (`e2ee_sync_pack.js`, AES-256-GCM + PBKDF2-SHA256 encrypted tab/highlight transfer).
- Named session snapshots, floating mini window for any page, profile-local text expander, network dead-bookmark (404) scanner, read-only JWT inspector, WebSocket frame log, defensive TLS certificate change monitor, page table-of-contents with reading progress memory, and per-tab audio booster (up to 300%) with 5-band EQ — all toggleable in Power tools (`Gelişmiş araçlar`).
- Command palette (`F2` / `Ctrl+K`) with command chains, auto-hiding compact bars (`Ctrl+Alt+C`), built-in URL cleaner & redirect unwrapper, and automatic tab archiving (`KuytuTabArchive`).
- Power tools workbench (`Gelişmiş araçlar` in the toolbar popup): passive secret & endpoint hunter, host/container HTTP header & redirect rules, per-site third-party request matrix, cookie & storage inspector, page highlights with Obsidian Markdown clipper, catch-all disposable email alias generator, automatic OSINT evidence vault with SHA-256 timeline export, and duplicate bookmark cleaner — each with an on/off switch.
- Favorite new-tab background pictures: star any painting to keep it locally in the profile, browse saved pictures in the Favorites gallery (show as background or open in a new tab), or set the new-tab category to "Favorites only". Can be turned off in Edit or Settings > Home page without deleting saved favorites.
- Quick dark-page toggles (global and per-site) directly in the Kuytu toolbar popup.
- Temporary containers from the "+" button (right-click or hold) and with Alt+Shift+T, numbered so that a new tab can go into a chosen one. Their tabs show no color, name or icon; the menu of a tab hides or shows the mark of any other container. The new tab keeps the connection of the tab in front.
- Windows 10/11 x64, experimental: build script, installer, start menu entries, local service and import from Windows browsers. Compiled on Linux and tried under Wine, not yet on a real Windows computer (`docs/WINDOWS.md`).
- Own pages, side panels and the new tab page use Spline Sans Mono when it is installed; KaOS Sans and Inter are the next choices.
- Tree of tabs in the vertical tab bar, from the page that opened each tab, with folding. New tabs never cut a branch.
- Media bar: a button that appears when a tab plays sound, with play, pause, next, mute, volume and audio output for each tab. Volume and output are part of the engine (`gecko/patches/tab-sound.patch`), so they also hold for Web Audio and frames, and pages do not see them.
- Tidy tabs (`about:kuytu-topla`): suggests groups by site, or by topic with a local model of Ollama that must fit completely on the graphics card. Shown first, applied on request.
- Page watch (`about:kuytu-izlenen`, context menu > Watch this part): loads a page out of sight in its container and reports when the chosen text changes. Not for private, Tor, proxy and temporary container tabs.
- Focus mode (`about:kuytu-odak`): closes the sites of a list and mutes notifications for a chosen time, with a break of five minutes for one site.
- Report card of the open site, from A to E, without a new request.
- File cleaner: location, device, author and date are removed from the copy of a JPEG, PNG, WebP or PDF that goes to a site, for file fields and dropped files. The picture stays the same bit for bit. Files that cannot be cleaned are named. Photo archives are exempt; the list can be edited. Off in the pentest preset.
- KeePassXC: Settings > Add-ons shows what is missing between Kuytu and KeePassXC.
- Time machine for tabs (`about:kuytu-sekmeler`, main menu > Earlier tabs): one record of the open tabs for each hour, kept for two weeks, opened again in a new window with containers and groups. Tabs that must leave no trace are never written, and deleting a page from the history deletes it here.
- Quick look: a link that is clicked with Shift opens in a frame over the page. Esc closes it, Alt+Enter keeps it as a tab. It is an ordinary tab from the start, so its container, its connection and all guards apply. A switch under Settings > Features gives Shift+click back to new windows.
- Scan tab: speed choice (Careful, Normal, Fast) for Nuclei, Nmap and WhatWeb, and an optional validated port list (including "all") for Nmap.

## 0.8.0 — in development (not stable)

### Changed
- The security tools never ask whether you have a permission. A target in the list is enough for the capture, Repeater and scans; the confirmation boxes, the permission record and the question of Firefox before the first capture are gone. Requests to addresses outside the list are still refused.

### Fixed
- A tab in which you had typed once was never put to sleep again, even after it had moved to another page.
- Message bars had the violet and orange edge of Firefox. They are neutral now; warnings keep their colour.

### Added
- When less than a tenth of the memory is free, the heaviest tab that was not used for ten minutes is unloaded. Tabs with sound or typed text stay.
- A page in the background that keeps the processor busy for a minute is named, with a button that puts it to sleep.

## 0.7.0 — in development (not stable)

### Security
- Firefox sent the address and the name of each downloaded program to Google, although its check of dangerous sites and files cannot work without a Google key. This check is off, and the Firefox settings no longer claim a protection that is missing.

### Added
- Status page (`about:kuytu-durum`): tries each part of Kuytu when it opens, names the repair, and has a leak test for normal, private and Tor tabs.
- Encrypted backup in one file, also with container download folders, reading list, feeds, site apps, looks of sites, the connection of normal windows, the Tor choice of a tab and Tor bridges, and a restore that shows its changes first, never deletes and adds nothing twice. The text of the memory, client jobs and the tabs of locked workspaces stay out.
- Sync over a folder of the user, encrypted, one file for each computer. Off by default. It works without trusting clocks and keeps both sides of a conflict.
- Notice of a new Firefox ESR: a user timer looks once a day, and the status page can turn it off. `scripts/update-engine.py` brings the engine to a new point release and restores everything when a patch, the build or a check fails.
- Keyboard navigation with link hints and scroll keys. Off by default, with a list of sites to leave out.
- Search inside common sites from the address bar: type the name and press Tab.
- Dark pages: a page without a dark theme of its own turns dark when the desktop is dark. Pictures, videos, maps and canvases stay as they are. It can be switched off per site and as a whole, and is off in the preset of the Strict mode.
- Look of this site: font, text size, own CSS rules and video speed (0.25x to 4x), remembered per site. Choices in a private window are never written to the disk.
- The tab bar and the toolbar are frosted glass: the desktop behind them shows through, blurred by the window manager. One switch in Settings > Appearance turns it off. They stay opaque in private windows, and when the desktop asks for less transparency.
- KRunner finds the open tabs, and the context menu sends a page or a link to a phone over KDE Connect. One switch in Settings > Desktop, off by default. Private, Tor and proxy tabs never report anything.
- Search box in the settings page. It finds a setting by its Turkish or English text.
- Client jobs are the start of the security panel: one record for client, targets, dates and permission, a folder that reads the result files of eleven tools, one list without duplicates, evidence with `Alt+Shift+K`, a work log, a report for the client in Turkish or English and a follow-up report with the changes. `kuytu is` does the same from the terminal.
- Install tools: search in the package databases, one command for the selection, and the installation in the terminal of the user. The panel lists all security tools of the computer by category. The old command field gave no answer when only a tool without a package was missing.
- Link room: opens a suspicious link in a closed browser without a window and reports what happened.
- Daily look at the certificate and the headers of the targets of a job, and weakness news for the software that was seen there. Both are off until the user turns them on.
- One switch in Settings > Cyber security hides the security feature.
- Own context menus for pages, links, pictures, videos, text, tabs, the empty tab bar and bookmarks: short, in a fixed order, with the rest under More. Entries of Mozilla services and the Share menu of Firefox are gone, entries of add-ons stay. A switch in Settings > Appearance brings the full menus of Firefox back at once.
- Open tabs become a group or a split view: a panel lists the tabs of the window and the workspace, from the menu of a tab, the menu of the empty tab bar and the list of all tabs. Links and bookmarks open directly in a group.
- Settings > Features: a switch with one plain sentence for every feature, in every mode. Normal, Strict and Pentest are presets of these switches: Kuytu shows what a preset changes before it applies it, and each switch can be changed alone afterwards. A mode still opens as a separate window with its own history.
- Cookies: rejecting cookie banners is now visible, in the settings and in the panel behind the shield, which also says when Kuytu gave the site the answer in advance, and the cookie lists of uBlock Origin hide the banners, also those that cannot be rejected. New switches block third-party cookies and delete the cookies of a site when it closes, with exceptions.
- Always open a site in its container, from the page menu or the container settings. The request is cancelled before it leaves, and the page opens in a tab of the container. Forms, private windows and disposable containers are left alone. A tab with Tor or a proxy only moves to a container with the same connection.
- A download folder for each container (Settings > Downloads), also when Kuytu asks where to save a file. If the folder is gone, the general one is used and a message says so.
- A workspace can carry a container and with it a connection. New tabs and links from other programs open there. If the connection is down, the page does not open.
- A workspace can be locked with a password. Its tabs are unloaded and leave the tab bar, the tab lists, Ctrl+Tab and the suggestions of open tabs. It locks after a chosen idle time and at every start. The lock hides tabs from people at this screen; it does not encrypt the profile.
- Tor bridges for networks that block Tor: Snowflake, obfs4 or own bridge lines. Kuytu then starts its own Tor and never falls back to one without a bridge. Tested with a plain bridge; obfs4 and Snowflake are not tested against a real bridge yet.
- Workspaces can be renamed.
- Protection against phishing sites without a Google key: uBlock Origin gets a list of known ones, once per profile. All other lists of the user stay as they are.
- Warning before a page whose name imitates a well-known site or one that the user visits often. The names are compared on this computer.
- Settings > Protections: check one password or all saved ones against known leaks. Only five characters of the hash are sent.
- Panic key (Ctrl+Alt+Shift+Q, off by default): closes all windows and deletes the traces of browsing.
- Memory (off by default): Kuytu keeps the text of pages that were really read, encrypted on this computer, and finds them again by words, by meaning or with a question to the local model. Private windows, Tor and proxy tabs, pages with a password or card field, banks, mail and health sites are never kept.
- Read later with saved copies that open without a connection, and feeds (RSS, Atom) in the same panel.
- Selected text can be translated, summarised or explained by the chosen AI service or by the local model. From a tab with Tor or a proxy nothing goes to an outside service.
- Every process of Kuytu has the name "Kuytu" in task managers.
- Install a site as an app: a window and an icon of its own, an entry in the application menu, and a container if wanted. The entry starts Kuytu with its own command, so the profile keeps its settings. Settings > Apps opens, renames and removes them. Not in private windows and the Flatpak.
- Share a link as a QR code from the address bar, page, link and tab context menus, or the main menu, with the full link to copy directly below it and buttons to copy or save the QR image. Generated locally without network requests, strips URL credentials, works in private windows, and can be switched off live in Settings > Appearance (`kuytu.share.enabled`).

### Changed
- The panel behind the shield is plain: no fox and no violet card. A warning keeps its color.
- Mouse gestures and SponsorBlock were there twice. Only the add-ons Gesturefy and SponsorBlock are left, because they can do more; Settings > Add-ons opens their settings. A profile that used the own version keeps its gestures and its categories: they move to the add-on. Two own gestures have no command there: the four-pane page and the archive, which stay in the context menu.
- Kuytu no longer sets preferences at every start, so every choice stays. The defaults are part of the browser, and existing profiles are moved once without losing a value. Search suggestions are off by default, but no longer locked.
- A site permission counts only in the container where it was given. The permissions from before stay for tabs without a container; inside a container the site asks again.

### Fixed
- An open security panel answered the messages of other pages of the add-on, so a second panel or the connection page could say that the helper program was not running.
- Ctrl+Tab goes to the last used tab in new profiles. The setting for it had a name that Firefox does not know. Existing profiles keep the order from left to right; a switch changes it.
- “Close duplicate tabs” and the mouse gestures for the next, the previous and the other tabs also reached hidden tabs of other workspaces, so they could close tabs out of sight.
- On a site with a service worker, a tab with Tor loaded the page itself over the direct connection. Requests of service workers, shared workers and content scripts of add-ons now use the Tor of the tab that they work for.
- A link opened in a new tab or window from a tab with Tor used the direct connection. The new tab now uses Tor as well, and its first request waits until this is known. The choice also stays with the tab after a restart; before, it could move to another tab.
- “Open in a disposable container” used the direct connection for a link in a Tor or proxy tab. The new tab now keeps the connection of its page. The item also appears on the page itself.
- The text on buttons in the accent color was hard to read with some wallpapers. It is now black or white, whichever is clearer.
- With KWin before 6.8.5 the blur behind a window with a shadow was moved by the width of the shadow. Kuytu corrects that for these versions.
- The panel and the menu entries of Kuytu stayed Turkish in an English browser.
- The new tab page stayed Turkish when Kuytu ran in English. Its Wikipedia search now uses the English Wikipedia in that case.
- The label of a tab group stayed in the tab bar when its tabs were in another workspace.

## 0.6.0

### Security
- Prism fetched the downloads of Tor, proxy and container tabs over the plain connection, so the site saw the real IP address. These downloads now stay in the browser. This covers automatic downloads, the video button and the Prism menu.
- A page in a Tor or proxy tab could find the real IP address with WebRTC in a blank frame. Such a frame now follows the connection of its page.
- The online certificate check (OCSP) told the issuer of a certificate which site was open, unencrypted and outside the proxy of the tab. It is off; the revocation lists on this computer answer instead.
- While the browser closed, a page in a proxy tab could send one last request over the direct connection. Such requests are now refused.

### Added
- Security panel, tab This site: checks the connection, the certificate, the headers, the cookies and the software of the open page in every mode, without preparation and without a request to the site.
- The check of libraries knows 66 of them with 753 weaknesses, from the list of RetireJS (Apache-2.0). It also reads the version from the address of a script. `scripts/update-weak-libraries.py` renews the list.
- Security panel, tab Decoder: recognises Base64, hex, URL, JWT, HTML, Unicode, binary and packed text, encodes and hashes. The context menu sends a selected text to it.
- Test this site prepares the pentest mode in one step: allowed target, permission record, HTTPS certificate and capture.
- A captured request goes to the Repeater or to the clipboard as cURL with one click. The traffic has a search and hides images, fonts and styles.
- AI panel: several services stay open and signed in side by side, and a click on an icon changes between them. Any other service can be added by its address.
- A model on this computer as one of these services. The models of Ollama, LM Studio, llama.cpp and one more address are in one list. It can read the open page, and nothing leaves the computer.
- Downloads that Prism runs are in the download panel of the browser with progress, speed and remaining time, and can be paused, continued and cancelled there. Prism must allow it once in its own settings.
- The side panel and the vertical tabs can be on the right (Settings > Appearance).
- Settings page: HTTPS-only mode, the oldest allowed TLS version, the certificate manager, the filter lists of uBlock Origin, and a switch between Prism and the browser for downloads.
- The Scan tab runs the installed Nmap, WhatWeb, Nikto, SSLScan and Subfinder against allowed targets: fixed arguments, a queue, a stop button, limits for time and output, and the output in the panel. An installation that does not work is named with its error.
- The Scan tab can run Nmap, WhatWeb, Nikto, SSLScan and Subfinder on a computer from the SSH configuration. The checks, the arguments and the limits are the same, and the tool ends with the job.
- Import of saved passwords directly from a Firefox profile, also when it has a primary password. The CSV file is no longer needed.
- Import of payment cards (without the security code), zoom levels and the download list from Brave and the other Chromium browsers.
- Import of tab stacks from Vivaldi, and of open tabs from the encrypted session files that new Chromium versions write.
- Practice target: OWASP Juice Shop runs in an isolated Docker network without internet access, with one click to open it or to add it as a target.
- Activity log of all active tests, readable only by the user.
- Installed Wireshark, Burp Suite and ZAP open from the panel.
- Debian package (`gecko-package-linux.sh deb`), and a notice with the sources and licenses in every package. Packaging stops when the source does not match Mozilla's release tag.
- `scripts/measure-performance.py` measures the start, the session restore and the memory use.

### Changed
- The security panel shows only the tabs that work in the current mode. The Repeater takes headers as lines, and installed tools come before the missing ones.
- The import finds Firefox profiles in `~/.config/mozilla/firefox` too, and offers the profile in use first.
- A scan target can be a host name or an IP address without `http://`.
- The connection button of a private window shows in words whether Tor is on.

### Fixed
- Imported tabs were opened in the opposite order, and inside the group of the current tab. They now come at the end, in the order of the source.
- The Open button of Wireshark, Burp Suite and ZAP in the panel worked only once.
- The import from Edge and Opera asked for a password in the keyring under a name that these browsers do not use on Linux.
- The panel did not find an installed testssl.sh, because Arch and Debian name the program `testssl`.
- On a system without the program `cmp` a new version never renewed the files of the profile.
- Closing the save dialog of an export was shown as an error.
- Three of the add-ons were downloaded again at every start.
- The WhatWeb package of BlackArch (0.6.4) does not start, because its start script asks for a gem folder that is missing. The panel starts the program without that script.
- Bold text in the settings, the panels and the new tab was drawn thin when the font came from the Inter package.
- On Arch and BlackArch one selected tool without a package (Greenbone) stopped the installation command for all others. Such a tool can no longer be selected.
- The authorization form asked for an allow rule when only the switch of the scope guard was off, and some errors appeared in English in the Turkish interface.
- Plasma showed the icon of Firefox for Kuytu in the task bar when Firefox was installed too. The program file is now also called `kuytu`, and small sizes of the icon have their own drawing.
- Alt+click on a link did nothing, although Prism promises that it leaves the download to the browser. It now saves the file with the browser.
- Wrong package names for Wireshark, dig, Docker and Greenbone in the install command.
- Warnings about Docker and BlackArch were in English in the Turkish panel.
- In strict mode the switch for page names in window titles looked changeable, but every start set it back.

## 0.5.1 — Security tools in sight, named groups (not stable)

### Added
- The security panel has a toolbar button, a main menu item and its own section on the settings page. The first start of the pentest mode opens it. Before, only the hidden sidebar led to it.
- The panel shows what is still missing before a test: targets, the permission record, the capture and the HTTPS certificate. It starts and stops the capture, and it opens the pentest mode.
- "Change the name and color of the group…" in the tab menu; a double click on the group label opens the same editor.

### Changed
- The panel follows the captured traffic and running scans by itself.
- A tab group without a name shows "Unnamed" instead of an empty label.
- In the group editor you can pick a color first and then type the name.

### Fixed
- The import from Chromium browsers lost the names and colors of tab groups. Importing the session again names the groups that are still open.
- A scan whose target did not answer looked like a clean result. The panel now names these targets.
- The panel did not fit into a narrow sidebar.

## 0.5.0 — One application, own settings (not stable)

### Added
- Settings page (`about:kuytu`, Ctrl+,) for appearance, the new tab, protections, site permissions, the connection, modes and import. It replaces the separate windows for protections and site permissions.
- Connection panel for private and normal windows: connect through Tor or your own proxy, disconnect, see the live state and check the exit address on request.
- Split view with up to four tabs. Another tab joins an open split view from the menu, with Alt+click or by dragging; the dividers can be moved with the mouse and the keyboard.
- "Import everything from Brave": bookmarks, history, cookies, passwords, form entries, site permissions and open tabs with their groups.
- Shortcuts on the new tab page show the logo of the site. Logos are kept in the profile.
- The search bar of the new tab page can also be in the middle or hidden.
- Tab groups have a filled label, a coloured line below their tabs and a count when they are collapsed.
- Ctrl+Shift+N opens a private window, as in other browsers.

### Changed
- One application in the menu instead of four. The modes are in the context menu of its icon and on the settings page, and the window title names the mode.
- The picture of a new tab is prepared before the tab opens, so it is there at once. The first start shows a painting too.
- Paintings are shown without museum rooms, frames and visitors.
- uBlock Origin also works in private windows.
- The tab list button has a frame like the sign of a private window.

### Fixed
- No site opened in pentest mode until the capture was started.
- Requests on a chosen connection never fall back to a direct one, including those that a page sends while the last private window closes.
- Sites asked for their language in the strict profile in Turkish although it reports English.
- Chromium import: open tabs of newer versions, the SameSite value of cookies and entries of trackers without a page.
- The compact layout was reset at each start.
- Other accounts of the computer could read the profile folder when the home folder was open to them.

## 0.4.1 — Turkish findings (not stable)

### Changed
- The update check is off by default. Kuytu has no public release, so there was nothing to find. `kuytu --update mode` turns it on.

### Fixed
- Findings and tool categories were shown in English in the Turkish interface. Exported reports stay in English.

## 0.4.0 — Protections and role tests (not stable)

### Added
- Clipboard check: a page cannot put a harmful command on the clipboard ("ClickFix") without a question. It covers copying by hand, scripts and frames.
- Add-on update check: an update waits for a decision when the owner of the add-on changed or when it asks for a powerful permission that Firefox grants silently.
- Access test: repeat a captured request as other containers and without a session, and compare the answers.
- The captured traffic shows which container sent each request.
- Tab notes, and window titles without the page name (always in private windows and in the strict profile).
- Tools > Protections, with a switch for each of these.

### Fixed
- Compressed responses were stored compressed, so the passive checks and the detail view could not read them.

### Known limitations
- The clipboard check knows common attack patterns; it cannot recognise every harmful command.
- The add-on check cannot see a change of code that keeps the same owner and permissions.
- The access test compares words. Verify each result by hand.

## 0.3.0 — Gecko browser (not stable)

Kuytu is now its own Firefox ESR 153.9.0 build. The Qt shell below is legacy code.

### Added
- New tab page with random classic paintings, landscapes, architecture and nature from Wikimedia Commons; search bar at the top or bottom; optional darkening, quick links and bookmarks.
- Workspaces, containers with their own proxy or Tor route, and disposable containers.
- Tor for one tab, one container or all private windows. Kuytu starts its own Tor when none is running.
- Site permission page, single-file HTML and MHTML saving, archive lookup for missing pages, tab sleeping, power saving and a four-pane split page.
- Import from Firefox and Chromium-based browsers: bookmarks, history, cookies, passwords and open tabs.
- Strict and pentest profiles; traffic capture, Repeater, Scan Center, findings with export, and an isolated Docker lab network.
- Bundled Prism download manager.
- Signed updates with rollback, and Arch, AppImage and Flatpak packages.
- Turkish and English user interface.

### Known limitations
- Firefox passwords are imported through a CSV file.
- Chromium cookies and passwords need the v11 format, which is encrypted with the system keyring.
- Containers without a proxy share the system DNS, and there is no download folder per container.
- The Flatpak contains neither Prism nor Tor, mitmproxy and Docker.
- GPU video decoding, DRM and broad privacy-leak tests are still open. There was no independent security audit.
- The updater and the AUR package need a public release; there is none yet.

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

### Verification required before a stable release
- Obtain a green GitHub Actions run with accessible job logs.
- Launch on CachyOS and verify normal/strict/pentest/private profile isolation, cookies, session restore, downloads, permissions, PDF and tab lifecycle behavior.
- Run security and network-leak tests; do not advertise Tor or Pentest routing before their fail-closed tests pass.
- Verify QtWebEngine security update delivery and real-world site compatibility.

This is a development milestone, not a stable or daily-driver release.
