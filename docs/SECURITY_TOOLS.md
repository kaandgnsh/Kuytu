# Kuytu Security Tools

## Installation

The tools are an optional part of Kuytu. Close the browser and run `bash scripts/gecko-install.sh --with-security` to add them, or the same with `--without-security` to remove them; no new build is needed. Archives take the same flags in their `install.sh`, and the Arch and Debian packages have the package `kuytu-security`. Without the tools the panel, its button and menus and the pentest mode do not exist, and the local service answers only the commands for Tor, battery and connection tests. Jobs and the pentest profile stay when the tools are removed.

## Open the panel

The bug button in the toolbar opens the security panel beside a page. The main menu and Settings > Cyber security lead to it as well. It starts with the client job. **This site** and **Decoder** stand beside it; **More tools** holds the rest. Traffic, Findings, Repeater and Scan appear while the switch “Traffic, Repeater and scans” under Settings > Features is on; the pentest mode starts with it.

The switch in Settings > Cyber security (`kuytu.security.enabled`) hides the toolbar button, the menu items, the shortcut and the panel. Jobs and results stay. The test tools rest too while the panel is hidden.

## Client jobs

A job keeps everything of one order: client, targets and dates, and, only if you want it in the report, who gave the permission. The targets of the open job are the allowed targets of the pentest mode. Kuytu never asks whether you have a permission: a target in the list is enough. Several jobs stand side by side; a finished one goes to the archive. An older record becomes the first job when the panel opens.

A job is a folder, by default `~/Kuytu-Isler/<job>/`, readable only by the user:

| Part | Content |
|---|---|
| `gelen/` | result files; everything new is read automatically |
| `kanit/` | screenshots, saved requests |
| `rapor/` | the reports |
| `job.json`, `job.db`, `watch.json` | the record, the findings and the work log, the daily look |

### Result files

Kuytu knows a file by its content, not by its name: Nmap (XML, text), Nuclei (JSON, JSONL), Nikto (JSON, XML, text), SSLScan (XML, text), testssl.sh (JSON), WhatWeb (JSON, text), ffuf (JSON), Subfinder (list, JSON), Burp and ZAP (XML, ZAP also JSON) and HAR. Any other file is kept as an attachment. Results of the Scan tab and of the capture join the open job by themselves.

A file reaches the job in three ways: the tool writes into `gelen/`, a file is dropped on the panel, or `kuytu is ekle <file>` copies it. `kuytu is durum` shows the open job in the terminal, `kuytu is klasor` prints the folder.

Result files are treated as hostile: no XML entities, at most 50 MB, no path from a file is used, and no text from a file becomes markup.

### Findings

The same problem from several tools is one finding with all its places. Texts in Turkish and English for 55 kinds are part of the browser; `daemon/finding_texts.json` holds them. Results outside the targets are put aside and never enter a report. A finding has a state (open, fixed, risk accepted, false alarm), a severity with a reason, a target date, a responsible person, notes and evidence.

When a tool runs again with the same scope and does not see a finding any more, the finding asks for a check: probably fixed. When it is seen again after that, it is marked as come back. An unfinished or narrower scan closes nothing.

For a finding without a ready text, a model on this computer (Ollama, LM Studio, llama.cpp) can write a draft. Only loopback addresses are used, and the draft stays out of the report until it is accepted. Check every draft: results of tools are text from strangers, and a model can be misled by it.

### Report

The report has a summary for the owner, scope and dates, method, the findings with effect, evidence and fix, what was checked without a result, and what was done when. It is written as HTML, Markdown and CSV; **Save as PDF** prints the HTML page. A follow-up report compares with the last full report. Known secrets are masked. The name, contact and logo are typed once.

### Daily look

Off by default, for each job. Once a day, at the chosen time, Kuytu asks the chosen hosts for their start page and compares the certificate and the security headers with the day before. It runs while the browser is open, connects directly, and only when normal windows do that too: not in the strict mode and not while Tor or a proxy is set. It never runs outside the dates of the job. The optional port check is the Nmap job of the Scan tab and needs the pentest mode.

### Weakness news

After a click, the list of [Known Exploited Vulnerabilities](https://www.cisa.gov/known-exploited-vulnerabilities-catalog) is downloaded as a whole from the GitHub repository of CISA (`cisagov/kev-data`); nothing about the job is sent. The software names seen in the job are compared with it on this computer. The list has no versions, so a match is a hint and no proof.

## Link room

The room opens a suspicious link in a second browser without a window, and shows the redirects, the final address, the age of the certificate, password forms, download attempts with their hashes and a picture. The user chooses a direct connection or Tor first.

bubblewrap separates that browser: no home folder, no session bus, no display and so no clipboard, no camera, and a profile that is deleted afterwards. It shares the network of the computer. Local addresses are refused by the engine and again by the room, but this is a filter and not a separate network. Without bubblewrap the room does not open. Nothing is clicked and no download is run. A site can recognise such a browser and behave differently, so an inconspicuous result proves nothing.

## This site

The tab follows the open page and needs no preparation. It reads what the browser already loaded and sends nothing to the site:

- the connection: TLS version, protocol, address, certificate issuer and the days that are left;
- the security headers, with the same rules as the captured traffic;
- cookies with names of a session that lack `HttpOnly`, `Secure` or `SameSite`;
- libraries with a version that has a known weakness, or that is no longer supported. The list comes from [RetireJS](https://github.com/RetireJS/retire.js) (Apache License 2.0) and is part of the browser; `scripts/update-weak-libraries.py` renews it, and the panel shows its date. The version comes from the page or from the address of the script. A version alone does not prove that the weakness can be used;
- a password form or another form that goes to an unencrypted address, and outside scripts without an integrity check;
- the software, the addresses that the page calls, the servers it connects to, comments, hidden form fields and the names in the browser storage. Values that a visitor typed and the values of the storage are not read.

The record of a page stays in memory and goes when the tab closes. A page that was open before the browser add-on started has none; reload it. During a capture the certificate of the site is not visible, because the capture answers with its own.

**Look it up elsewhere** opens crt.sh, Shodan, SSL Labs, the Wayback Machine, VirusTotal or urlscan.io in the container of the tab. These services learn the name of the site, so nothing opens without a click.

## Decoder

The decoder recognises Base64, Base64URL, hex, binary, URL, HTML and Unicode escapes, JSON Web Tokens, Unix times and ROT13, and unpacks gzip and deflate inside them. It names the likely type of a hash. It also encodes, and calculates MD5, SHA-1, SHA-256 and SHA-512. It does not check the signature of a token. The text stays on the computer.

## Prepare a test

**Open this page in pentest mode** starts the pentest profile with the page. There, **Test this site** needs one click and asks nothing. Kuytu does these steps:

1. It adds the host to the allowed targets. The pentest mode blocks all other hosts.
2. It writes the record of the job. A new record is valid for seven days. A site that joins an active record takes over its end date.
3. It starts the capture, installs its certificate in the pentest profile and reloads the page. No restart is needed.

Settings > Cyber security changes the allowed targets and the record by hand.

## Traffic

The search finds words in the method, the status and the address; all words must match. Images, fonts, media and styles are hidden at first. **Send to Repeater** takes the request over as it was sent, with its session, while the list and the details mask it. **Copy as cURL** does the same for a terminal, so look at the command before you share it. A body that is not text is left out.

## Supported environments

The local daemon detects Linux distribution metadata from `/etc/os-release` and selects a package-manager family:

- **Kali / Debian / Ubuntu:** APT.
- **BlackArch / Arch / CachyOS / Manjaro:** Pacman.
- Other distributions: read-only binary discovery remains available; no package command is proposed.

**Install tools** searches the package databases of this computer without root (`pacman -Ss`, `apt-cache search`). The command contains only packages that exist in the enabled repositories; every other name gets a reason. **Install** opens `$TERMINAL`, kitty, konsole or `x-terminal-emulator` with exactly this command. The package manager asks there for the confirmation and the password; Kuytu adds no option that skips a question and never sees the password. Afterwards the panel names what is there now and why something failed. Only a click in the panel can start it.

The panel also lists the security tools that are there: packages of the BlackArch groups or of the `kali-tools-*` metapackages with their category, and known programs without a package in the PATH, `~/.local/bin`, `~/go/bin`, `~/.cargo/bin`, pipx and `/opt`. No tool is started for this. The package names were checked on 2026-12-24 against the BlackArch repository and inside a Kali rolling container. Greenbone is in neither Arch nor BlackArch, so the panel links to the guide of its official containers instead. On Arch derivatives Kuytu checks whether a `[blackarch]` section is enabled in `/etc/pacman.conf`; if not, the panel says so beside a name that is not found. Kuytu does not add repositories, import keys or refresh package databases.

## Tool catalogue

The panel discovers installed binaries for network discovery (Nmap, Masscan), packet analysis (Wireshark, tcpdump), web testing (Burp Suite, OWASP ZAP, FFUF, Gobuster, SQLmap, Nikto, WhatWeb), authentication and offline hash auditing (Hydra, John the Ripper, Hashcat), validation and vulnerability checks (Metasploit, Nuclei, Greenbone), TLS/DNS/OSINT (sslscan, testssl.sh, dig, whois, Amass, Subfinder), malware scanning (ClamAV), and isolated runtime support (Docker).

Availability is based on executable discovery in PATH. Where the local dpkg or pacman database has a matching installed package, Kuytu also displays that package's installed version; manually installed binaries without package metadata are shown without a version. A missing binary does not imply the package is available in the configured repositories. For the tools that Kuytu starts itself, the panel also runs the version command once and names an installation that does not work.

Wireshark, Burp Suite and ZAP have a window of their own. When they are installed, **Open** starts them without a target.

## Remote Kali / BlackArch inventory over SSH

The Tools panel can inspect a remote Linux environment through a host alias already defined in the user's `~/.ssh/config`. The local daemon invokes OpenSSH with `BatchMode=yes`, `StrictHostKeyChecking=yes`, a short connection timeout and forwarding disabled. Host aliases are restricted to simple characters; credentials and private keys are never collected or persisted by Kuytu. The command of this check is fixed and read-only: it reads `/etc/os-release` and checks whether curated executable names are present in PATH. It does not install packages, launch scanners, execute user-supplied shell text, or create a persistent session.

Example SSH config entry (replace the documentation IP and key path with your own values):

```sshconfig
Host kali-lab
    HostName 192.0.2.10
    User kali
    IdentityFile ~/.ssh/kali_lab_ed25519
    IdentitiesOnly yes
```

Before using the panel, connect once with `ssh kali-lab` and verify the displayed host-key fingerprint against the VM console or another trusted channel. Do not accept an unexpected host-key change.

This is neither a VM manager nor a remote shell. The user must provision the machine, configure SSH access and verify its host key independently. Kuytu installs no package there. The Scan tab can start its five tools there; see [Scans over SSH](#scans-over-ssh).

## Tool Assistant

The Tools panel includes a curated helper for Nmap, Masscan, Wireshark, Burp Suite, ZAP, Metasploit, FFUF, Gobuster, SQLmap, Nuclei, Nikto, WhatWeb, SSLScan, testssl.sh, John the Ripper, Hashcat, dig, WHOIS, Amass, Subfinder, Greenbone, ClamAV, tcpdump, Docker and Hydra. It returns short usage notes and a copyable argument-array preview; it never invokes a shell or launches a tool. Network-active examples are pinned to loopback lab services. Masscan is deliberately limited to a help-only preview because it is not a suitable loopback scanner. Passive OSINT examples use the reserved example.com domain. Offline hash examples use explicit local file placeholders and warn that only owned or explicitly authorised hashes may be audited. GUI and console previews do not launch the application. Local file and packet-capture examples are also previews only.

The helper is a starting point, not a replacement for the manual page. It never runs a command; the Scan tab does that for a few tools.

## Scan tab

The Scan tab needs pentest mode and an enabled scope list. The daemon checks both itself, and again when a waiting job starts.

### Installed tools

The user chooses a tool, a target, a fixed speed level (`careful`, `normal`, or `fast` for tools that use it), and for Nmap optionally a validated port list; arbitrary flags are never accepted. The arguments are defined in `daemon/tool_jobs.py`:

| Tool | What it does | Limits |
|---|---|---|
| Nmap | Versions of the services on 47 common ports (default) or a custom port list (`22, 80 8000-8100`, or `all` for `1-65535`), plus the port of the target if not already covered | connect scan; `--max-rate` 50 (careful), 300 (normal), 2000 (fast) packets per second; 20 minutes (120 minutes with a custom port list) |
| WhatWeb | Software of a site | careful: `--aggression=1 --max-threads=2` (one request); normal: `--aggression=3 --max-threads=10`; fast: `--aggression=3 --max-threads=25`; no redirects, 5 minutes |
| Nikto | Known misconfigurations and forgotten files | no denial-of-service tests (`-Tuning x6`), no update check, 20 minutes (unchanged by speed) |
| SSLScan | TLS versions, ciphers and certificate | HTTPS targets only, 5 minutes (unchanged by speed) |
| Subfinder | Subdomains from public sources | sends nothing to the target; the sources learn the domain name, 10 minutes (unchanged by speed) |

Two jobs run at the same time; up to 20 more wait. **Stop** ends a waiting job or everything that a running one started. A job also ends at its time limit, when the pentest mode is left and when the browser closes. The output is kept up to 20 MB in the private state directory, and the panel shows the end of it with known secrets masked. The tools connect directly, never through Tor or a proxy of the browser.

Nmap and SSLScan get the address that was checked. WhatWeb and Nikto get the name and look it up again, so a name server that changes its answer in between could lead them elsewhere.

Tools that guess passwords or exploit a finding (Hydra, SQLmap, Metasploit and others) are left out on purpose. The panel shows an example for those.

### Scans over SSH

With a host alias in **SSH computer**, a tool of the table runs on that computer. Nuclei does not, because it needs the local container.

- The scope, the fixed arguments, the queue and the limits for time and output are the same. The activity log also names the alias.
- The SSH options are those of the environment check: a known host key, a key instead of a password, no forwarding. `ProxyJump` and `ProxyCommand` are off, so the computer must be reachable directly.
- The tool must be in the PATH of that computer. Kuytu runs no other command there.
- Kuytu refuses loopback targets, because `127.0.0.1` is another computer there. A private address such as `192.168.1.10` can also be another machine in the network of that computer; add the one that you mean.
- Nmap and SSLScan get the address that this computer checked. WhatWeb, Nikto and Subfinder get the name, and the other computer looks it up.
- The tool ends when the job is stopped, when its time is over and when Kuytu closes, because its connection ends then.

### Activity log

`audit.jsonl` in the state directory records scans, tools, Repeater requests, access tests, practice targets, the capture and each change of the job record: the time, the target, the exact command and the result, also for refused requests. The file is readable only by the user, known secrets are masked, and it is rotated at 5 MB with one older file kept. The user of the computer can edit it, so it is a memory aid and not evidence.

### Nuclei

Nuclei runs from its official image in Docker. The first scan downloads the image and the public templates into `nuclei/` under the Kuytu data directory; later scans reuse them. The container runs as the current user, at the chosen speed — careful (default): 20 requests per second with concurrency 10; normal: 75 requests per second with concurrency 25; fast: 150 requests per second with concurrency 25 — and leaves out templates tagged DoS, fuzz or intrusive at every speed. For a loopback target or a practice target it uses the host network; otherwise the bridge network. Findings are imported into the Findings list. Verify them by hand. Nuclei ends without an error when a target does not answer; the panel names such targets, because an empty result says nothing about them. A firewall that blocks containers from this computer causes this for its own network addresses; use `127.0.0.1` instead.

A tool that stops idle containers can end a scan early. Exclude containers whose name starts with `kuytu-` in such a tool.

## Access test

The access test looks for missing access checks (broken access control). Sign in to each role in its own container and browse through the capture proxy. The traffic list names the container of each request. Open a request that succeeded, choose the roles and start the test.

Kuytu repeats the request once for each role and once without a session, then compares each answer with the original one:

| Result | Meaning |
|---|---|
| Got the same answer | 95% or more of the words match. An access check may be missing; Kuytu adds a finding. |
| Got a similar answer | 60–95% match. Compare it by hand. |
| Got a different answer | Less than 60% match. |
| Access denied | Any answer other than 2xx, such as a redirect to the sign-in page. |
| Server error | 5xx. The result is unclear. |

The cookies of a role come from its container. Token headers (`Authorization`, `X-Api-Key`, `X-Auth-Token`) come from the latest captured request of that container to the same host. Anti-CSRF tokens in a request body are sent unchanged, so a role can be refused for that reason alone.

The limits are those of Repeater: pentest mode and an enabled scope list. A method other than GET, HEAD or OPTIONS needs a confirmation each time, because it runs on the target once for each role.

Only the proxy of Kuytu learns the container name. The browser sends it in `Proxy-Authorization`, and the proxy removes it before the request leaves the computer. Burp, ZAP, Caido and other proxies never get it.

## Hydra Lab Helper

The current helper is deliberately a **command preview only**. It accepts loopback addresses only (`127.0.0.1`, `::1`, `localhost`), a bounded service allowlist and a valid port. It inserts placeholders for the lab username and wordlist; the HTTP POST form option also includes an editable sample login path, form fields and failure marker. It never executes Hydra. It is intended for an isolated local training target, not real accounts or external hosts.

The helper is not a credential testing engine. For the targets of a job, use the scope controls already enforced by Scan Center and Repeater; those controls do not turn this loopback helper into a remote password-guessing interface.

## Next engineering gates

- [x] Add distro-specific package overrides for known Debian/Arch package-name differences.
- [x] Detect a configured BlackArch repository and warn when it is absent.
- [x] Add strict, read-only SSH inventory for configured Kali/BlackArch hosts.
- [x] Validate the package names against live Kali and BlackArch repositories.
- [x] Read installed package versions from local dpkg/pacman databases without invoking external commands.
- [x] Open installed tools that have a window.
- [x] Practice targets in an isolated container network.
- [x] Job output, queue, cancellation and activity log.
- Dropped on 2026-12-24: virtual machine profiles for Kali and BlackArch. Kuytu itself runs inside those systems.
- [x] Add curated tool-specific usage guidance and loopback-only network command previews.
- [x] Fixed arguments, limits and scope checks for each active tool.
- [x] Runtime-test Native Messaging on an Arch-based system.
- [x] Runtime-test Native Messaging on Kali and BlackArch. On 2026-12-24 the Debian and Arch packages were installed in the official containers: the panel reached the daemon, found the installed tools, wrote the installation command, and an Nmap scan of a local test server finished. The other scan tools ran on CachyOS only.

No tool is considered runtime-integrated merely because it appears in the catalogue.


## Practice targets and the lab network

The Tools tab runs OWASP Juice Shop, a deliberately weak web shop, in Docker on this computer: **Download** (517 MB on disk), **Start**, **Open**, **Add as target**, **Stop** and **Delete image**. It runs in the network `kuytu-lab`, which has no internet access, and stops when the browser closes. **Add as target** writes its address into the target list of the settings; one click on Save adds it.

The panel can create, inspect and remove the network as well. Removal needs the Kuytu label and the internal setting, and is refused while a container is connected. [LAB_SECURITY_MODEL.md](LAB_SECURITY_MODEL.md) describes the limits of a practice target and what they do not cover.

## Docker environment preflight

The Security Tools panel can run a read-only `docker info --format` inspection and display the daemon/server version, kernel, storage driver, cgroup configuration, and whether Docker reports rootless, seccomp and AppArmor security options. It does not change daemon settings, pull images, or create/start containers. Missing indicators are shown as review warnings, not as proof that the host is insecure: distributions may enforce other controls, and Docker's reported options are not a complete security audit. A successful preflight does not certify container isolation. Mock-based regression tests cover the parser, warning cases, missing Docker CLI and UI wiring.

The lab network controls and host preflight now refuse Docker contexts whose endpoint is not a local Unix socket. Commands are pinned to the verified context with `--context`, so a configured SSH/TCP Docker context is not silently used for Kuytu lab operations.
