# M0 automated regression checks

These checks cover code-level invariants that can be tested without a running
LibreWolf session, mitmproxy installation, Tor daemon, or desktop environment.

## Covered

- Invalid URLs and missing `cookieStoreId` values fail closed in every routing mode.
- A failed Tor connection never degrades to a direct connection.
- Private-window routing, explicit container routes, and the normal-mode direct
  pins are tested together.
- Pentest allowlists fail closed when empty; deny rules override allow rules.
- Python scope matching handles IPv4 and IPv6 CIDRs, exact domains, wildcard
  domains, trailing dots, and IDNs.
- The daemon's persisted `scope_enabled` / `scope_allowlist` /
  `scope_denylist` / `capture_enabled` keys are translated into the proxy
  addon's canonical settings.
- Host overrides must keep both the originally requested host and the
  effective upstream destination inside the allowlist; deny rules apply to both.
- Capture proxy startup requires enabled scope enforcement and a non-empty
  allowlist. A running proxy refuses attempts to disable or empty its scope.
- Daemon and mitmproxy share one SQLite schema; capture list/detail, UUID-based
  finding updates and HAR/WARC export use that schema.
- Native Messaging manifest rendering validates the executable path and fixed
  extension ID; the daemon remains importable when mitmproxy is not installed.
- Secret redaction covers common API tokens, provider-key formats, private-key
  blocks, Bearer values and personal email addresses.
- HAR exports encode binary bodies as base64; WARC exports preserve their bytes.

## Running locally

```sh
node --test tests/*.test.js
python -m unittest discover -s tests -p 'test_*.py' -v
python -m compileall -q daemon scripts tests
```

## Important boundary

A passing CI run is **not** an M0 sign-off. It does not prove that LibreWolf
actually supplies `cookieStoreId` on every request, that an unsigned XPI loads,
that Native Messaging is registered correctly, or that mitmproxy captures real
TLS and response bodies. Those machine-level checks remain open in
`NEXT_ACTIONS.md` and must be recorded in `docs/m0-verify.md` after execution
on the target desktop.

GitHub Actions jobs for the current branch have repeatedly failed before a
runner was allocated (`runner_id=0`, no executed steps and no job logs). This
is not a green CI result and does not identify a failing test. Run the commands
above locally until the hosted runner can execute the workflow.
