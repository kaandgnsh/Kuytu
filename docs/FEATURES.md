# Features of Kuytu

**English** · [Türkçe](FEATURES.tr.md)

Kuytu is built around separate Normal, Strict and Pentest profiles, a temporary Private session, Kuytu branding and a Gecko-based browser shell. The features were tried in the real browser; the [roadmap](ROADMAP.md) lists what was and was not tested. There was no independent security audit.

**Settings > Features** has a switch for every feature, in every mode, and your choice survives restarts and updates. Normal, Strict and Pentest are presets of these switches: “Apply here” first shows what will change, “Separate window” opens a profile with its own history and sign-ins.

**Cookies.** On the banners that it knows, Kuytu chooses “reject” for you, and the cookie lists of uBlock Origin hide the banners, also those that cannot be rejected. The panel behind the shield turns the rejection off for one site. Third-party cookies are kept separate for each site, or blocked if you like. On request, the cookies of a site go when you close it, except for the sites that you name. The rules for the banners come from Mozilla and were not renewed since September 2024, so not every banner is known. A banner that is only hidden gives the site no answer; a site that takes this as consent can go on, but the tracker protection works there too.

![Features: the modes are presets, each feature has a switch](images/kuytu-ozellikler.png)

![The panel behind the shield says that the cookie banner of this page was rejected](images/kuytu-cerez-kalkan.png)

Kuytu ships workspaces, per-container proxy or Tor routes, disposable containers, its own settings page, a split view with up to four tabs, sites installed as apps with a window and a menu entry of their own, single-file page saving, the bundled Prism download manager, signed updates with rollback, import from Firefox and Chromium-based browsers, a one-step import from Brave, and a connection panel that routes a tab, a container or all private windows through Tor or a proxy.

**Share a link as a QR code:** the address bar button, the page, link and tab context menus, or the main menu turns a shareable link into a QR code locally on this computer, with the full link to copy directly below it plus buttons to copy or save the image. Nothing leaves the computer, credentials in URLs are stripped, it works in private windows, and Settings > Appearance can turn it off.

![Share a link as a QR code with the copyable address below it](images/kuytu-qr-paylas.png)

The **AI panel** in the side bar keeps Claude, ChatGPT, Copilot, Gemini, Le Chat and any service you add by address open and signed in at the same time. A model on this computer (Ollama, LM Studio, llama.cpp) chats in the same panel and can read the open page; the models of all these programs are in one list; nothing leaves the computer. For the other services, **Show it this page** writes the text of the open page into the message field of the chat; you add the question and send it. It does not work from tabs that hide behind Tor or a proxy. The side bar can be on the left or on the right.

![A local model summarizes the open page](images/kuytu-yapay-zeka.png)

**Pages in your look.** Pages without a dark theme turn dark when the desktop is dark; pictures, videos and maps stay as they are, and a site with its own dark theme shows that one. Switch it off for one site or as a whole directly from the Kuytu toolbar button (or Settings > Appearance); the preset of the Strict mode turns it off, because a site can measure it. Right-click a page > Kuytu > Look of this site sets the font, the text size, your own CSS rules and the video speed (0.25x to 4x), and Kuytu remembers them per site. The tab bar and the toolbar are glass and let the desktop show through; Settings > Appearance switches that off. The search box in the settings finds a setting by its Turkish or English name.

**New tab favorites.** Star any new-tab background picture to keep it locally in the profile, view saved pictures in the Favorites gallery (show as background or open in a new tab), or rotate through Favorites only. Can be turned off in Edit or Settings > Home page without deleting saved favorites.

**Command palette, compact bars, URL cleaner and tab archive.** Press `F2` or `Ctrl+K` for the command palette and command chains; `Ctrl+Alt+C` toggles auto-hiding top/side bars; the built-in URL cleaner strips tracking query parameters (`utm_*`, `fbclid`, `gclid`) and skips redirect wrappers; optional automatic tab archiving moves long-idle tabs into an archive restorable from the palette.

**Power tools workbench.** From the Kuytu toolbar popup > **Power tools**: passive secret & endpoint hunter, HTTP header & redirect rules, per-site third-party request matrix, cookie & storage inspector, page highlights with Obsidian Markdown clipper, catch-all disposable email mask, automatic OSINT evidence vault with SHA-256 timeline export, duplicate & dead (404) bookmark cleaner, named session snapshots, text expander, read-only JWT inspector, WebSocket frame log, TLS certificate change monitor, floating mini window, page table-of-contents with reading progress memory, and per-tab audio booster (300%) + 5-band EQ. Every tool has its own on/off switch.

![A page without a dark theme of its own, with the look panel](images/kuytu-koyu-sayfa.png)

**Plasma.** One switch in Settings > Desktop lets KRunner find your open tabs and sends a page to a phone that is paired with KDE Connect. It is off by default and needs the package `plasma-browser-integration`. Private, Tor and proxy tabs never report anything.

**Ask about selected text:** right click > explain, translate or summarize. The menu names the service that gets the text; with the local model it stays on this computer. Text of a tab that uses Tor or a proxy is not sent to an outside service.

**Memory** is off by default. When you turn it on, Kuytu keeps the text of pages that you read for at least 30 seconds, encrypted on this computer, and finds them with questions like “the Docker article I read last week” (Ctrl+Shift+F or `about:kuytu-hafiza`). The search knows Turkish word endings and needs no model. With an embedding model in Ollama it also searches by meaning, and the local model can answer from the pages with its sources. Models run completely on the graphics card or not at all, and not while a game or the battery mode is on. Private, Tor, proxy and temporary tabs, the temporary private session, pages with a password or card field, the local network and the sites on the list (banks, mail, health, messengers) are never kept. Clearing the history clears these pages too.

![The memory finds pages that were read](images/kuytu-hafiza.png)

**Read later** (Ctrl+Shift+L, or the menu of the page or tab) saves an article with its reading time and opens it without a connection. **Feeds:** a symbol in the address bar shows that a page has an RSS or Atom feed. The side bar lists the news as plain text, without pictures or scripts, and looks for more once an hour or as often as you choose. In the strict and pentest mode they start switched off.

**Context menus** are short and in a fixed order; the rest is under **More**. Services of Mozilla are gone, entries of add-ons stay. Settings > Appearance > “Kuytu context menus” brings the full menus of Firefox back at once. Links and bookmarks have **Open in group**. **Group from open tabs…** and **Open tabs side by side…** list the open tabs of the window; you tick them, and the split view keeps the order of your clicks.

![The panel that makes a group of open tabs](images/kuytu-acik-sekmelerden-grup.png)

Downloads that Prism runs appear in the download panel of the browser, where you can pause, continue and cancel them. Allow it once in Prism under Settings > MCP & CLI.

![A Prism download in the panel of the browser](images/kuytu-prism-indirme.png)

Settings > Protections controls these features:

- **Clipboard check.** A page that puts a harmful command on the clipboard is stopped, and Kuytu asks you. The text never leaves the computer.
- **Time machine for tabs.** Kuytu writes the name and the address of the open tabs once an hour and keeps them for two weeks. Main menu > Earlier tabs opens “my tabs of yesterday at 3 p.m.” in a new window, with their groups. The records stay on this computer; private, Tor, proxy and temporary container tabs and workspaces with a password are left out, and a page that you delete from the history leaves them too. Off in the preset of the Strict mode.
- **Tree of tabs.** With vertical tabs, a tab that you open from a page stands below it. The arrow folds a branch; a right-click closes it.
- **Playing tabs.** A toolbar button appears when a tab plays sound. Volume and audio output are set for each tab; the page does not see it.
- **Tidy the tabs.** Suggests groups by site or by topic. For topics it asks your own model in Ollama, which sees only titles and runs only when it fits on the graphics card. Nothing changes before Apply.
- **Watch a part of a page.** Right-click a price or a table. Kuytu loads the page out of sight and a desktop message tells you when that text changes. The site sees these visits.
- **Focus mode.** Closes the sites of a list and mutes notifications for the time you choose.
- **Report card.** A mark from A to E for the open site, from what the browser already saw.
- **File cleaner.** Location, device, author and date leave the copy of a JPEG, PNG, WebP or PDF that you give to a site. Pasted files, HEIC and signed or encrypted PDFs are not cleaned. Off in the pentest preset.
- **KeePassXC.** Settings > Add-ons leads to the official add-on and names the missing step.
- **Containers without a mark.** Right-click the `+` button > “New temporary container”, or press Alt+Shift+T, for a new tab in a container that is deleted with its last tab. The same menu adds tabs to the open ones (Geçici 1, Geçici 2…). These tabs show no color, name or icon. The menu of a tab hides the mark of any other container. Menus in which you choose a container still show the names. The switch is under Settings > Features.
- **Quick look.** A link that you click with Shift opens in a frame over the page. Esc closes it, Alt+Enter keeps it as a tab without loading it again. It uses the same container and connection.
- **Heavy tabs.** A page in the background that keeps the processor busy for a minute is named, with a button that puts it to sleep. When less than a tenth of the memory is free, the heaviest tab that was not used for ten minutes is unloaded; tabs with sound or typed text stay.
- **Add-on update check.** An update waits when the owner of the add-on changed or when it silently asks for a powerful permission. The old version keeps running.
- **Status page.** Main menu > Kuytu status tries Tor, proxy, uBlock Origin, Prism, local models, protections, passwords, DRM and the engine at that moment and offers the repair. Its leak test compares what the network sees of a normal, a private and a Tor tab, and names the services that it asks before it starts.
- **Encrypted backup.** One file with settings, workspaces, containers, bookmarks, open tabs, reading list, feeds and site apps, saved passwords only on request. The text of the memory, client jobs and the tabs of locked workspaces stay out. A restore shows first what it adds and changes, and never deletes.
- **Sync over your own folder.** Syncthing, a USB stick or a network folder, without an account or a server. Never passwords, cookies or history.
- **Keyboard navigation** (off by default) and **search inside a site** from the address bar with Tab.
- **Engine updates.** Kuytu tells about a new Firefox ESR. `python3 scripts/update-engine.py` fetches it, tries the patches, builds, checks and installs it.
- **Dangerous sites.** Kuytu adds a list of known phishing sites to uBlock Origin once; if you turn it off, it stays off. The Google check of Firefox needs a key, so it is off here and sends nothing about your downloads.
- **Look-alike names.** Kuytu asks before it loads a page whose name imitates a well-known site or one that you visit often (`paypa1.com`, letters of another alphabet, `turkiye.gov.tr.example.com`). The names are compared on this computer. It is tuned for few false alarms and does not know every fake.
- **Leaked passwords.** Compares one password, or all saved ones, with Have I Been Pwned. Only the first five characters of the SHA-1 hash are sent, over the connection of the window. The weekly check is off until you turn it on.
- **Panic key.** When you turn it on, Ctrl+Alt+Shift+Q closes all windows and deletes history, cookies, cache, site data, tab records and the download list without asking. Bookmarks and passwords stay.
- **Tab notes.** Right-click a tab to add a note to its page.
- **Generic window titles.** Private windows and the strict mode show no page name in the window title.

![The clipboard check stops a command](images/kuytu-yapistirma-korumasi.png)

## Security tools

They are an optional part of the installation, for tests that you are allowed to do. See [how to add them](../README.md#optional-security-tools).

The bug button in the toolbar opens the **security panel** beside a page. A switch in Settings > Cyber security hides it.

**Client job:** describe the job once (client, targets and dates). Use your tools in the terminal as always and let them write into the folder `gelen` of the job, drop a file on the panel, or run `kuytu is ekle <file>`. Kuytu knows the results of Nmap, Nuclei, Nikto, SSLScan, testssl.sh, WhatWeb, ffuf, Subfinder, Burp, ZAP and HAR by their content, merges the same problem into one line, puts results outside the job aside and sorts by severity. **Write the report** makes a summary for the client and a technical part in Turkish or English (HTML, PDF, Markdown, CSV); after a second round it writes a follow-up report with the changes only. `Alt+Shift+K` keeps a screenshot of the page with address, UTC time and SHA-256.

![Open client job with the merged findings](images/kuytu-is.png)

**Install tools** searches the repositories of Kali/Debian and Arch/BlackArch and starts the installation in your own terminal. **Link room** opens a suspicious link in a closed browser without a window. A **daily look** at the targets and **weakness news** for the software of a job start only when you turn them on. See [Security Tools](SECURITY_TOOLS.md).

These tabs work in every mode:

- **This site** checks the connection, the certificate, the security headers, the cookies and the software of the open page, and lists the problems by severity. It also shows the addresses that the page calls, the servers it connects to, hidden form fields and comments in the source. It knows 66 libraries with known weaknesses by their version. It sends nothing to the site.
- **Decoder** recognises Base64, hex, URL, JWT, HTML, Unicode, binary and packed text, and encodes and hashes. Right-click a selected text > Kuytu > **Decode in the security panel** sends it there.
- **Tools** lists the installed security tools and has an isolated lab network.

![The check of the open page](images/kuytu-bu-site.png)

Capture, Repeater and scans need the switch “Traffic, Repeater and scans” under Settings > Features, which the pentest mode turns on. The HTTPS certificate is installed only in the separate pentest window. **Open this page in pentest mode**, then **Test this site**: it asks nothing. Kuytu adds the site to the targets, installs the HTTPS certificate and starts the capture. You can search the traffic, and send a request to the Repeater or copy it as cURL with one click.

![Captured traffic in pentest mode](images/kuytu-guvenlik-paneli.png)

In the pentest profile, the **access test** repeats a captured request as other containers and without a session, and reports each role that gets the same answer. See [Security Tools](SECURITY_TOOLS.md#access-test).

The Scan tab runs Nuclei and the installed Nmap, WhatWeb, Nikto, SSLScan and Subfinder against allowed targets. The arguments are fixed, two jobs run at a time, and each job can be stopped. The five installed tools can also run on a computer from `~/.ssh/config`, with the same checks. Every active test is written to an activity log. To practise, the Tools tab starts OWASP Juice Shop in a Docker network without internet access; see its [limits](LAB_SECURITY_MODEL.md).

![A practice target in the panel and on the page](images/kuytu-alistirma-hedefi.png)

![Kuytu new tab page](images/kuytu-yeni-sekme.png)

## Power Tools, Lockdown, Local AI Research & Theme Studio

All advanced tools live in the **Power tools** (`Gelişmiş araçlar`) workbench and **Settings > Features**, each with its own on/off switch:

- **Engine Lockdown Mode** (`KuytuLockdown`, Settings > Features & Command Palette): disables JIT, WebAssembly, WebGL, and remote fonts in one click and restores previous engine settings when turned off.
- **In-Browser EDR & AiTM Phishing Shield**: inspects login pages for brand impersonation on non-official domains before password entry, shows an immediate warning banner, and summarizes third-party egress hosts.
- **Active Fingerprint Farbling**: optional per-origin, per-session micro-noise on Canvas, WebGL, and AudioContext without breaking pages.
- **Local Agentic Browser & WebMCP Bridge**: extracts a compact Accessibility Tree and WebMCP tools (`data-webmcp-tool`) for local AI tools while automatically excluding banking, password-manager, and private tabs and filtering prompt-injection directives.
- **Multi-Tab Local GPU Research Space**: synthesizes answers with citations across open tabs using local Ollama GPU models and exports directly to Obsidian Markdown.
- **Visual Mod & Theme Studio**: live tab shape (default/pill/compact), toolbar density, corner radius, blur, and accent overrides with JSON preset export.
- **Cross-Device E2EE Sync Pack**: encrypts open tabs and highlights with AES-256-GCM (PBKDF2-SHA256) for offline transfer to another device.

The clipboard check knows common attack patterns, not every harmful command. The add-on check cannot see new code that keeps the same owner and permissions. Gecko has no per-container DNS without a proxy. The [roadmap](ROADMAP.md) lists what was tried.
