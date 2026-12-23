# Kuytu Companion Daemon & Interception Proxy Threat Model

This document describes the trust boundaries, attack surface, and mitigations for Kuytu's two privileged local components: `daemon/kuytu_daemon.py` and `daemon/proxy_addon.py` (running inside `mitmdump`).

## 1. Architecture & Trust Boundaries

- **Unprivileged web content** runs inside LibreWolf's Fission-isolated content processes.
- **Kuytu WebExtension (`kuytu@kuytu.local`)** handles UI, per-request proxy routing (`proxy.onRequest`), DOM inspection, and user-approved actions. It communicates with the companion daemon exclusively over Mozilla Native Messaging (`stdio`, length-prefixed JSON).
- **Companion daemon (`daemon/kuytu_daemon.py`)** runs as the current desktop user (never root). It exposes **zero network listeners**. Every action is dispatched via an explicit allowlist of commands.
- **Embedded interception proxy (`mitmdump` + `daemon/proxy_addon.py`)** binds strictly to `127.0.0.1` on an ephemeral or configured local port, and is **started only when the pentest profile/mode is active** (or explicitly enabled by the user).
- **Optional capture-data consent**: HTTP request activity and content are forwarded from the extension to the local companion daemon only after the browser grants the optional `websiteActivity` and `websiteContent` data-collection permissions. The background script independently checks the grant before proxy startup and stops the proxy when the permission is revoked. Captures are stored locally; Kuytu does not send them to a cloud service.

## 2. Primary Threats & Mitigations

| Threat | Mitigation |
|---|---|
| Malicious website invokes daemon commands | The background message guard requires an extension-page URL for state changes and native-daemon calls. Content scripts are limited to two narrow tab-scoped signals (energy dirty state and the fixed gesture-action allowlist); their messages cannot invoke the native daemon or change routing/security mode. Node regression tests cover this boundary. |
| Another local process connects to the daemon | Native messaging uses private stdio pipes inherited from LibreWolf; no TCP/UDP or Unix control socket is opened by the daemon. |
| Interception CA compromises daily browsing | The mitmproxy CA certificate is installed **only** into the isolated `pentest` profile's NSS `cert9.db` via `certutil`. Normal and strict profiles never trust it. |
| Silent Tor bypass when `cookieStoreId` is missing | `routing.js` enforces fail-closed routing: if `cookieStoreId` is missing/unknown on startup, redirect, or subresource, requests route to a blackhole proxy (`127.0.0.1:1`) instead of direct egress. |
| Accidental out-of-scope or Tor active scanning | `scanner.py` requires (1) pentest profile, (2) a non-empty scope allowlist, and (3) a signed-off engagement record before executing any active Docker scanner. Active scans explicitly prohibit Tor routing. |
| Command injection in Tool Bridge (`TB6`–`TB9`) | Tool bridge builds commands as argument arrays and displays the exact editable command for user review (`TB8`); nothing runs without explicit confirmation, and Docker runs with `--rm --network=bridge` without host mounts unless explicitly selected. |
| Sensitive data leaked in exported evidence | HAR/WARC/screenshot exports automatically redact `Cookie`, `Set-Cookie`, `Authorization`, `Proxy-Authorization`, bearer tokens, API keys, and email addresses unless the user explicitly opts to retain them (`Z7`). |
| Secrets exposed on disk | Captured credentials, notes, API keys, and full-text search indexes are stored encrypted with Argon2id + AES-256-GCM (`vault.py`). Brave import decrypts in memory or `/dev/shm` tmpfs only (`I2`) and requires a Primary Password (`I1`). |
| Stale/rogue daemon left running | The daemon exits automatically on stdin EOF when LibreWolf closes, and terminates any child `mitmdump` process it spawned. |

## Scan evidence storage

Each active scan receives a unique directory under the daemon's private state directory. The directory is explicitly mode 0700; target lists are mode 0600. Nuclei JSONL results and Docker logs remain inside that private directory so raw engagement evidence is not exposed through world-readable directory permissions. The browser exports only the redacted findings view unless the operator explicitly chooses another export path.

## Remote tool-environment inventory

The optional SSH inventory probe accepts only a restricted host alias, uses strict known-host verification, batch authentication, no TTY, no agent forwarding, no local/remote forwarding, no ProxyCommand/ProxyJump, no host-key auto-update, and no SSH control socket. It sends a fixed read-only command to inspect `/etc/os-release` and `command -v` results; it does not accept remote shell text or launch security tools. The response is capped and the connection is not persisted. This is not a remote execution bridge.

## Active request authorisation

The Repeater is an active HTTP client, not a passive capture viewer. It must not open a connection unless all of the following are true: the extension is in Pentest mode, the daemon scope guard is enabled with a non-empty allowlist, a local engagement record names an authoriser, contains an explicit operator attestation, and has valid start/end dates covering the current host date, and the target matches both the daemon allowlist and the engagement scope. The daemon enforces these checks independently of the UI before constructing the HTTP connection. Repeater requests use TLS verification by default, reject URL userinfo and hop-by-hop/Host/Content-Length overrides, cap request/response sizes, and redact sensitive response values by default.


The operator-attestation checkbox is a local self-declaration stored by the daemon. It is not a cryptographic signature, a verified identity check, or independent proof of legal permission. Operators must retain and independently verify the actual written authorisation before testing.

## Passive finding data minimisation

Passive findings are summary data, not raw forensic traffic. Before a finding is written to SQLite, its URL, title and evidence detail are run through the common secret/PII redaction function and length-capped. Legacy finding records are redacted again at read time. Raw HTTP flow capture remains a separate forensic dataset with its own explicit redacted export/detail views; operators should treat the local capture database as sensitive and protect the profile/state directory accordingly.
