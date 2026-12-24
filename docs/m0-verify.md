# M0 desktop verification (LibreWolf)

This checklist is deliberately separate from unit tests. A passing unit suite cannot prove browser integration, TLS interception or real Native Messaging registration.

## Before testing

Use a disposable LibreWolf profile named **Kuytu Pentest**. Do not install the interception CA into your everyday profile.

From the repository root:

```sh
python scripts/m0-selfcheck.py
```

The preflight validates the installed Native Messaging manifests, runs a framed daemon ping, checks the installed XPI resources, and reports optional mitmdump/NSS tooling. The ping may create Kuytu's private state directory and SQLite schema when this is the first launch; it does not alter browser profiles or certificates.


```sh
./install.sh --dry-run
./install.sh
```

Confirm that the XPI and Native Messaging manifests exist:

```sh
test -x "$HOME/.local/share/kuytu/daemon/kuytu_daemon.py"
python -m json.tool "$HOME/.librewolf/native-messaging-hosts/org.kuytu.daemon.json"
python -m json.tool "$HOME/.mozilla/native-messaging-hosts/org.kuytu.daemon.json"
```

The two host manifests are alternative browser discovery locations; the installer writes both. A host manifest must contain an absolute executable path and must allow only `kuytu@kuytu.local`.

## 1. Native Messaging handshake

The daemon must answer a framed `ping` and exit cleanly at stdin EOF:

```sh
python - "$HOME/.local/share/kuytu/daemon/kuytu_daemon.py" <<'PY'
import json, struct, subprocess, sys
request = json.dumps({"id": 1, "cmd": "ping", "params": {}}).encode()
result = subprocess.run(
    [sys.argv[1]],
    input=struct.pack("<I", len(request)) + request,
    capture_output=True,
    check=True,
)
length = struct.unpack("<I", result.stdout[:4])[0]
reply = json.loads(result.stdout[4:4 + length])
assert reply["ok"] and reply["data"]["pong"]
print(reply["data"])
PY
```

For a reproducible development session, prefer the repository launcher. It uses Mozilla `web-ext` to load the extension temporarily into LibreWolf. To test TLS interception in a dedicated profile:

```sh
./kuytu profile create pentest
./kuytu profile launch pentest
```

Close that LibreWolf window after it has created `prefs.js`, then run:

```sh
./kuytu run --firefox-profile "$HOME/.librewolf/Kuytu Profiles/Kuytu Pentest"
```

`web-ext` copies the source profile to a temporary profile. Kuytu's extension is loaded only in that temporary session; source profile changes are not saved. Start the proxy once, install its generated CA into the source `Kuytu Pentest` profile using the settings page, close the browser, then launch the same command again so the new temporary copy inherits the CA. The popup should show a connected daemon after **Check**.

The manual `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** path remains available when you intentionally use a separate disposable profile.

## 2. Loopback capture proxy

Install `mitmproxy` using the operating system's normal package or Python environment. Kuytu does not install packages automatically.

```sh
command -v mitmdump
mitmdump --version
```

In Kuytu, choose **Pentest**, add one host you own or are explicitly authorized to test to the allowlist, enable scope enforcement, save, then start the capture proxy.

Verify it listens only on loopback:

```sh
ss -ltnp | grep ':18080'
```

Expected bind address: `127.0.0.1:18080`. It must not listen on `0.0.0.0`, a LAN interface or a public interface.

## 3. TLS CA isolation

Start the proxy first so mitmproxy generates its CA. Read the CA path from the popup's proxy status (normally `~/.local/state/kuytu/mitmproxy/mitmproxy-ca-cert.pem`).

The default source profile created by Kuytu is:

```sh
"$HOME/.librewolf/Kuytu Profiles/Kuytu Pentest"
```

In Kuytu **Settings → Pentest TLS certificate**, enter that source profile directory (not the temporary profile path displayed by the active `web-ext` session) and choose **Install CA into this profile**. The daemon requires an existing profile with `prefs.js` whose directory name explicitly identifies a Pentest/test profile. With NSS tools installed, the equivalent manual command is:

```sh
certutil -A -n "Kuytu Pentest Interception CA" -t "C,," \
  -i "$HOME/.local/state/kuytu/mitmproxy/mitmproxy-ca-cert.pem" \
  -d "sql:$HOME/.librewolf/Kuytu Profiles/Kuytu Pentest"
```

Use the actual source profile directory if you created the profiles under a custom root. Never install the CA in a Normal or Strict profile. After importing the CA, close the development session and launch `./kuytu run --firefox-profile "$HOME/.librewolf/Kuytu Profiles/Kuytu Pentest"` again; the new temporary profile will inherit the CA from the source profile.

## 4. Scope and capture behavior

Before starting capture, scope enforcement must be enabled and the allowlist must contain at least one authorized host. The daemon rejects proxy startup without this configuration and rejects disabling or emptying the list while capture is running.

With the authorized test host on the allowlist:

- [ ] A request to the allowed host appears in the sidebar Traffic list.
- [ ] The request detail shows method, URL, status, headers and body.
- [ ] Authorization, Cookie and Set-Cookie values are redacted in the default detail view.
- [ ] A host outside the allowlist is blocked in Pentest mode.
- [ ] A denylist entry overrides an otherwise matching allowlist entry.
- [ ] An enabled empty allowlist is rejected by settings and fails closed at the proxy.
- [ ] Binary request/response bodies survive HAR and WARC export byte-for-byte.
- [ ] Passive findings appear in the Findings view and their status can be updated.
- [ ] HAR and WARC files can be opened by an independent parser.

## 5. Fail-closed and exit behavior

- [ ] Before the capture starts, sites open directly in Pentest mode.
- [ ] Start the capture, then end the proxy process. Requests must fail rather than silently fall back to Direct.
- [ ] Press Stop in the panel. Sites open directly again.
- [ ] Switch from Pentest to Normal. The capture proxy must stop.
- [ ] Check the listening socket again; port 18080 should be closed.
- [ ] Restart LibreWolf and confirm Normal mode remains the selected mode.
- [ ] Confirm no Native Messaging or capture listener is exposed on non-loopback interfaces.

## 6. Record results

Record the following in this file or an attached test report:

| Field | Result |
|---|---|
| Date / time | |
| OS and kernel | |
| LibreWolf version | |
| Python version | |
| mitmproxy / mitmdump version | |
| Extension version | |
| Native Messaging ping | [ ] Pass / [ ] Fail |
| Proxy loopback bind | [ ] Pass / [ ] Fail |
| TLS CA isolated profile | [ ] Pass / [ ] Fail |
| Scope allow/deny behavior | [ ] Pass / [ ] Fail |
| HAR / WARC parsing | [ ] Pass / [ ] Fail |
| Proxy stop / no-direct-fallback | [ ] Pass / [ ] Fail |
| Notes / log references | |

Do not mark M0 complete until the checks above have been run on the target desktop and the evidence has been recorded.
