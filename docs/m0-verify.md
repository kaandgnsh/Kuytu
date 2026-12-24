# Checks of the pentest mode on a real desktop

Unit tests cannot prove that the browser, the native daemon and the capture proxy work together. Repeat this list after a change to one of them, with a site that is yours or a local test server.

## Prepare

1. Build and install: `scripts/gecko-build.sh`, then `scripts/gecko-install.sh <source folder>`.
2. Run `scripts/gecko-verify-install.sh`. It checks the program, the native host and the files.
3. Start `kuytu --mode pentest`, open the site, open the security panel and use **Test this site**.

## Results

Last run: 2026-12-24, Kuytu 0.6.0, CachyOS, in a headless KWin/Wayland session with an empty pentest profile.

| Check | Result |
|---|---|
| Before the capture starts, an allowed site opens directly | pass |
| One step sets the target, the record, the certificate and the capture; HTTPS works without a restart | pass |
| The proxy listens on `127.0.0.1:18080` only (`ss -ltn`) | pass |
| Requests appear in the traffic with method, address, status, headers and body; secrets are masked | pass |
| A site outside the allowed targets is blocked, and the panel says so | pass |
| When the proxy process is killed, requests fail and do not go out directly | pass |
| The capture starts again from the panel | pass |
| Port 18080 is closed after the browser quits | pass |
| The WARC export is read by `warcio` with its checksums, the HAR export is valid JSON of version 1.2 | pass |
| The certificate goes into the pentest profile only; the daemon refuses other profiles | pass (automated test) |
| Deny rules win over allow rules; an empty list blocks everything; binary bodies stay exact | pass (automated tests) |

The automated part is described in [m0-automated-checks.md](m0-automated-checks.md).
