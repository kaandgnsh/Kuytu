# Kuytu AI Bridge — Design

**Date:** 2026-12-29
**Status:** Approved

## Intent & Why

Give local AI agents (Claude, agy, Codex, KCode, Hermes, and CLI scripts) direct, low-overhead access to the user's real Kuytu browser session without launching a second ~400 MB browser instance, without shipping a separate browser binary, and without enabling WebDriver/Marionette automation flags that sites reject.

## Goals

- **Near-zero RAM and disk footprint:** Ships inside Kuytu (~20 KB of Python + JS); reuses the running Kuytu browser via its existing Native Messaging daemon (`kuytu_daemon.py`) and built-in extension (`kuytu@kuytu.local`).
- **Full profile session continuity:** Uses the active Kuytu tabs, cookies, and logins when Kuytu is open; when Kuytu is closed, read/download commands fall back to a lightweight Python HTTP client (~15 MB transient RAM) that reads cookies/sessionstore from `~/.config/kuytu/profiles/default` read-only.
- **No automation fingerprint:** Never starts Marionette, WebDriver, or CDP. Runs through normal WebExtension APIs inside the real browser session, preserving genuine TLS, User-Agent, and `navigator.webdriver === false`.
- **Two interfaces:** CLI (`kuytu ai ...`) for humans/scripts and stdio MCP server (`kuytu ai mcp`) for AI agents.
- **Settings toggles:** On/off switches in `options.html` (`enabled`, `mode`: `full` | `readonly`, `protectSensitive`).
- **Safety boundaries:** Sensitive hosts (banks, e-Devlet, password managers) blocked by default via `webmcp_bridge.js`; password inputs never read; CAPTCHA/anti-bot gates detected and reported (`captcha_detected: true`) rather than bypassed; local Unix socket created with mode `0600` (user-only).

## Non-Goals & Anti-Goals

- No CAPTCHA solving, anti-bot bypass, or browser fingerprint spoofing.
- No separate Chromium/Gecko binary or persistent headless browser daemon.
- No network-exposed listening port (Unix domain socket only, `0600`).

## Approaches Considered

1. **Built-in Extension Bridge + Lightweight Cookie Fallback (Chosen):** Unix socket in `kuytu_daemon.py` relays requests over the existing Native Messaging channel to `extension/ai_bridge.js`; when Kuytu is closed, `daemon/ai_bridge.py` falls back to read-only profile cookies (`cookies.sqlite` + `recovery.jsonlz4`) for `read`, `links`, and `download`. Zero extra RAM when open, ~15 MB transient when closed, zero WebDriver flags.
2. **Separate Headless Kuytu Profile (`kuytu --ai`):** Launches a stripped Gecko `--headless` process. Rejected because Gecko alone consumes ~120–180 MB RAM, cannot share live SQLite session locks with the running profile, and exposes headless heuristics.

## Component Map

- `daemon/ai_bridge.py` — Thread-safe Unix socket server (`~/.config/kuytu/ai-bridge.sock`, `0600`), request/response correlation with `kuytu_daemon.py`, lightweight read-only cookie/sessionstore fallback (`read`, `links`, `download`), CAPTCHA/challenge detector, and socket client.
- `daemon/kuytu_daemon.py` — Thread-safe `write_native_message` lock, `ai_bridge_start`, `ai_bridge_stop`, `ai_bridge_status`, `ai_response` commands, and clean socket shutdown.
- `extension/ai_bridge.js` — Handles `ai_request` pushes from daemon (`tabs`, `open`, `close`, `read`, `links`, `tree`, `click`, `type`, `download`), enforces `enabled`, `mode`, `protectSensitive`, and CAPTCHA detection.
- `extension/background.js`, `extension/manifest.json` — Loads `ai_bridge.js`, forwards daemon `ai_request` pushes, auto-starts bridge on startup when enabled, handles settings get/set messages.
- `extension/ui/options.html`, `extension/ui/options.js` — Adds AI Bridge card with TR/EN labels and toggles.
- `scripts/kuytu_ai.py` — CLI (`status`, `tabs`, `open`, `close`, `read`, `links`, `tree`, `click`, `type`, `download`, `mcp`) with Turkish-default help and JSON-RPC 2.0 stdio MCP server.
- `scripts/gecko-run.sh`, `scripts/gecko-install.sh`, `README.md`, `README.tr.md` — Wires `kuytu ai`, ships `ai_bridge.py` and `kuytu_ai.py` in all installs (even `--without-security`), and documents the feature in both languages.
