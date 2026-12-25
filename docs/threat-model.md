# Kuytu Companion Daemon & Interception Proxy Threat Model

This document describes the trust boundaries, attack surface, and mitigations for Kuytu's two privileged local components: `daemon/kuytu_daemon.py` and `daemon/proxy_addon.py` (running inside `mitmdump`).

## 1. Architecture & Trust Boundaries

- **Unprivileged web content** runs inside Gecko's Fission-isolated content processes.
- **Kuytu WebExtension (`kuytu@kuytu.local`)** handles UI, per-request proxy routing (`proxy.onRequest`), DOM inspection, and user-approved actions. It communicates with the companion daemon exclusively over Mozilla Native Messaging (`stdio`, length-prefixed JSON).
- **Companion daemon (`daemon/kuytu_daemon.py`)** runs as the current desktop user (never root). It exposes **zero network listeners**. Every action is dispatched via an explicit allowlist of commands.
- **Embedded interception proxy (`mitmdump` + `daemon/proxy_addon.py`)** binds strictly to `127.0.0.1` on an ephemeral or configured local port, and is **started only in pentest mode, when the user presses Start**.
- **Tor.** When a Tor tab, container or private window needs Tor and nothing answers on the local Tor port, the daemon starts its own `tor` process with an empty configuration and its own data directory. That process ends with the browser. An already running Tor is used as it is and never stopped. With a bridge Kuytu always starts its own `tor` with a separate data directory, because it cannot know whether a running one uses the bridge.
- **Optional capture-data consent**: HTTP request activity and content are forwarded from the extension to the local companion daemon only after the browser grants the optional `websiteActivity` and `websiteContent` data-collection permissions. The background script independently checks the grant before proxy startup and stops the proxy when the permission is revoked. Captures are stored locally; Kuytu does not send them to a cloud service.

## 2. Primary Threats & Mitigations

| Threat | Mitigation |
|---|---|
| Malicious website invokes daemon commands | The background message guard requires an extension-page URL for state changes and native-daemon calls. Content scripts are limited to two narrow tab-scoped signals (energy dirty state and the video download button); their messages cannot invoke the native daemon or change routing/security mode. Node regression tests cover this boundary. |
| Another local process connects to the daemon | Native messaging uses private stdio pipes inherited from the browser; no TCP/UDP or Unix control socket is opened by the daemon. |
| Interception CA compromises daily browsing | The mitmproxy CA certificate is installed **only** into the isolated `pentest` profile's NSS `cert9.db` via `certutil`. Normal and strict profiles never trust it. |
| Silent Tor bypass when Tor is down | Requests for Tor tabs, containers and private windows wait for a health check and are blocked if Tor cannot be reached; they never go out directly. |
| Silent Tor bypass when `cookieStoreId` is missing | `routing.js` enforces fail-closed routing: if `cookieStoreId` is missing/unknown on startup, redirect, or subresource, requests route to a blackhole proxy (`127.0.0.1:1`) instead of direct egress. |
| A link from a tab with Tor opens over the direct connection | `tab_routes.js` hands the choice to a tab or window that is opened from such a tab. The first request of a new tab waits until its source is known (at most 0.4 seconds, only while a tab uses Tor). The choice is stored with the tab, not with its number, so it survives a restart. |
| A worker of a page leaves a tab with Tor over the direct connection | A service worker, a shared worker and a content script of an add-on send requests without a tab. The engine names the site that such a request works for (`proxy-worker-site.patch`), and `tab_routes.js` finds the tab. When a tab with Tor and a direct tab show the same site, or when the owner is not clear, the request uses Tor. Not covered: requests that the background page of another add-on sends. They have no site and use the connection of the normal windows. |
| A pasted bridge line changes the configuration of Tor | `tor_bridges.py` reads a line into known parts and writes the configuration from those parts. Unknown transports, options and characters are refused, so a line cannot add another setting or start another program. |
| A page opens in the wrong container before its rule applies | The request is cancelled before it leaves, and an error cancels it too. A form that is sent with POST stays in its container, because its data cannot be sent again. |
| Someone at the screen opens a locked workspace | The password is stored as a salted PBKDF2-SHA-512 hash with 600,000 iterations. The lock only hides tabs: the session file on the disk is not encrypted, and history and bookmarks stay visible. |
| Accidental out-of-scope or Tor active scanning | The daemon requires a non-empty scope allowlist and a current engagement record before it starts a scan or a tool, checks both again when a waiting job starts, and the panel offers scans only in pentest mode. Nuclei runs at 20 requests per second with 10 at a time; nothing runs through Tor. Each active operation is written to the activity log. |
| Command injection through tool helpers | The tool helpers only build argument arrays and show them. The Scan tab starts five installed tools without a shell: the arguments are fixed, and only the checked target is filled in. A job has a time limit and an output limit. The Nuclei container runs as the current user with `--rm`, limited resources and two private mounts (targets and templates). It uses the bridge network; only a loopback or practice target switches it to the host network, because `127.0.0.1` inside a bridge container is the container itself. |
| Hostile text in a result file of a client job | Files are recognised by content and read with a size limit. XML entities are refused, no path or command from a file is used, and the panel and the report show its text as text. The report has a content policy without scripts. Results outside the targets stay out of the list and the report. |
| A page or a file starts an installation | Only an extension page can send the command, and the panel reacts to a real click only. Package names must match the pattern of the package manager and exist in its database. The package manager runs in a visible terminal and asks there; Kuytu passes no option that skips a question. |
| A suspicious link attacks the user | The link room uses a second browser in bubblewrap without the home folder, session bus, display and camera, with a profile that is deleted afterwards. It shares the network of the computer; the refusal of local addresses is a filter, not a separate network. A weakness in the kernel or in bubblewrap could break out. |
| Sensitive data leaked in exported evidence | HAR, WARC and finding exports redact `Cookie`, `Set-Cookie`, `Authorization`, `Proxy-Authorization`, bearer tokens, API keys, and email addresses. |
| Secrets exposed on disk | The capture database is **not encrypted**. It stays in the private state directory (mode 0700) of the current user. Treat it as sensitive, and use disk encryption if the device can be lost. Imported passwords go to the Firefox password store; a Primary Password protects them only if the user sets one. |
| A page tricks the user into pasting a command | The engine reports every clipboard write of a page before it happens. Text that matches a known attack pattern is dropped, and the user sees the reason and the full text. The default answer keeps the clipboard unchanged. New or unusual commands can pass. |
| An add-on is sold or taken over | An update waits if the owner account changed or if it asks for a powerful permission without a Firefox prompt. New code from the same account with the same permissions is not detected. |
| Other programs read page names from window titles | Private windows and the strict mode show only the browser name; a switch does it everywhere. |
| Desktop programs read private tabs | The link to Plasma is off by default. It asks the routing for each tab: private, Tor and proxy tabs, and other schemes than http(s) are never told, and nothing is sent before KRunner asks or the user picks a phone. |
| A site measures the changed look | Dark pages are a switch, off in the preset of the strict mode; while they are on, a site can measure that its page was darkened. The accent color of the desktop does not tint the page in private windows and while the strong fingerprinting protection is on. Choices for a site stay in memory in private windows and while their switch is off. |
| The access test acts as the wrong user | The session headers of the original request are removed before the headers of the chosen container are added. A test proves that no role carries the session of another. |
| Stale/rogue daemon left running | The daemon exits automatically on stdin EOF when the browser closes, and terminates the `mitmdump` and `tor` processes it spawned. |

## Scan evidence storage

Each active scan receives a unique directory under the daemon's private state directory. The directory is explicitly mode 0700; target lists are mode 0600. Nuclei JSONL results and Docker logs remain inside that private directory so raw engagement evidence is not exposed through world-readable directory permissions. The browser exports only the redacted findings view unless the operator explicitly chooses another export path.

## Remote tool-environment inventory

The optional SSH inventory probe accepts only a restricted host alias, uses strict known-host verification, batch authentication, no TTY, no agent forwarding, no local/remote forwarding, no ProxyCommand/ProxyJump, no host-key auto-update, and no SSH control socket. It sends a fixed read-only command to inspect `/etc/os-release` and `command -v` results; it does not accept remote shell text or launch security tools. The response is capped and the connection is not persisted. This is not a remote execution bridge.

## Active request authorisation

The Repeater is an active HTTP client, not a passive capture viewer. It must not open a connection unless all of the following are true: the extension is in Pentest mode, the daemon scope guard is enabled with a non-empty allowlist, a local engagement record names an authoriser, contains an explicit operator attestation, and has valid start/end dates covering the current host date, and the target matches both the daemon allowlist and the engagement scope. The daemon enforces these checks independently of the UI before constructing the HTTP connection. Repeater requests use TLS verification by default, reject URL userinfo and hop-by-hop/Host/Content-Length overrides, cap request/response sizes, and redact sensitive response values by default.


The operator-attestation checkbox is a local self-declaration stored by the daemon. It is not a cryptographic signature, a verified identity check, or independent proof of legal permission. Operators must retain and independently verify the actual written authorisation before testing.

## Passive finding data minimisation

Passive findings are summary data, not raw forensic traffic. Before a finding is written to SQLite, its URL, title and evidence detail are run through the common secret/PII redaction function and length-capped. Legacy finding records are redacted again at read time. Raw HTTP flow capture remains a separate forensic dataset with its own explicit redacted export/detail views; operators should treat the local capture database as sensitive and protect the profile/state directory accordingly.

## Reading memory, saved articles and feeds

- The memory is off until the user turns it on, in every mode, and never works in the temporary private profile. It never stores private windows, Tor, proxy and temporary tabs, pages with a password or payment field in any frame, this computer, the local network or sites on the block list. When a check gives no answer, the page is not stored.
- Each page is one AES-256-GCM file with a random start value; its name is an HMAC of the address and part of the seal. The keys are wrapped with the secret that the engine keeps in the system keyring. Without a keyring the memory stays off. The folder still shows how many pages exist, their size and when they were read.
- A program that runs as the same user while the keyring is open can get the key, as it can for saved passwords.
- The text of pages, feeds and answers is untrusted. The panel shows it as text only. A model gets it between two random lines, named as data, without any tool. This lowers the risk of instructions hidden in a page, but a model can still repeat what such a page says; links open only when the user clicks.
- The memory talks only to Ollama on `127.0.0.1:11434`. A model that is not completely on the graphics card is unloaded and not used.
- Feeds are read by a small scanner without entity expansion, with limits for size, time and entries. Requests carry no cookies and no referrer and use the connection of the profile. In the strict and pentest mode they start switched off.
- Saved articles and the list of feeds are not encrypted, like bookmarks.
