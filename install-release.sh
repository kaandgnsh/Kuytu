#!/usr/bin/env bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
set -euo pipefail

# Legacy installer: this installs the retired Firefox/LibreWolf extension prototype.
echo "Bu betik eski Firefox/LibreWolf uzantı prototipine aittir; bağımsız Kuytu tarayıcısını kurmaz." >&2
echo "Bağımsız tarayıcı geliştirme sürümünü başlatmak için depo kökünde ./kuytu-browser çalıştır." >&2
exit 2
umask 077

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
PYTHON="${PYTHON:-python3}"
PACKAGE="${1:-}"

usage() {
  cat <<'EOF'
Kuytu 0.2.0 signed release installer (user-scoped, no sudo)

Usage:
  ./install-release.sh /path/to/kuytu-signed.xpi

This installs the companion daemon and Native Messaging manifests.
You must then install the signed XPI in LibreWolf via:
  about:addons -> gear menu -> Install Add-on From File

Uninstall using:
  ./install.sh --geri
EOF
}

if [[ "$PACKAGE" == "-h" || "$PACKAGE" == "--help" || -z "$PACKAGE" ]]; then
  usage
  exit 0
fi
if [[ ! -f "$PACKAGE" ]]; then
  echo "Signed XPI not found: $PACKAGE" >&2
  exit 1
fi
if [[ "$(uname -s)" != "Linux" ]]; then
  echo "Kuytu's signed release installer currently supports Linux only." >&2
  exit 2
fi
command -v "$PYTHON" >/dev/null 2>&1 || { echo "Python 3 was not found." >&2; exit 1; }
"$PYTHON" - <<'PY'
import sys
if sys.version_info < (3, 10):
    raise SystemExit("Python 3.10 or newer is required.")
PY

"$PYTHON" "$ROOT/scripts/verify-signed-xpi.py" "$PACKAGE"

DATA_HOME="${XDG_DATA_HOME:-$HOME/.local/share}"
case "$DATA_HOME" in
  /*) ;;
  *) echo "XDG_DATA_HOME must be an absolute path." >&2; exit 1 ;;
esac
INSTALL_ROOT="$DATA_HOME/kuytu"
DAEMON_DIR="$INSTALL_ROOT/daemon"
BIN_DIR="$INSTALL_ROOT/bin"
EXTENSION_DIR="$INSTALL_ROOT/extensions"
DAEMON_PATH="$DAEMON_DIR/kuytu_daemon.py"
XPI_PATH="$EXTENSION_DIR/kuytu@kuytu.local.xpi"
HOST_FILE="org.kuytu.daemon.json"
HOST_DIRS=("$HOME/.librewolf/native-messaging-hosts" "$HOME/.mozilla/native-messaging-hosts")

mkdir -p "$DAEMON_DIR" "$BIN_DIR" "$EXTENSION_DIR"
chmod 700 "$INSTALL_ROOT" "$DAEMON_DIR" "$BIN_DIR" "$EXTENSION_DIR"

install -m 0755 "$ROOT/daemon/kuytu_daemon.py" "$DAEMON_PATH"
install -m 0644 "$ROOT/daemon/proxy_addon.py" "$DAEMON_DIR/proxy_addon.py"
install -m 0644 "$ROOT/daemon/scope.py" "$DAEMON_DIR/scope.py"
install -m 0755 "$ROOT/scripts/kuytu-profile" "$BIN_DIR/kuytu-profile"
install -m 0644 "$ROOT/scripts/kuytu_profiles.py" "$BIN_DIR/kuytu_profiles.py"
install -m 0755 "$ROOT/scripts/m0-selfcheck.py" "$BIN_DIR/m0-selfcheck.py"
install -m 0644 "$ROOT/scripts/m0_selfcheck.py" "$BIN_DIR/m0_selfcheck.py"
install -m 0644 "$ROOT/scripts/verify-xpi.py" "$BIN_DIR/verify-xpi.py"
install -m 0644 "$ROOT/scripts/verify-signed-xpi.py" "$BIN_DIR/verify-signed-xpi.py"
install -m 0644 "$ROOT/scripts/kuytu_cli.py" "$BIN_DIR/kuytu_cli.py"
install -m 0644 "$PACKAGE" "$XPI_PATH"

for dir in "${HOST_DIRS[@]}"; do
  manifest="$dir/$HOST_FILE"
  if [[ -L "$manifest" ]]; then
    echo "Refusing to replace a symlinked Native Messaging manifest: $manifest" >&2
    exit 1
  fi
  if [[ -e "$manifest" ]]; then
    "$PYTHON" - "$manifest" "$DAEMON_PATH" <<'PY'
import json, pathlib, sys
try:
    existing = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8"))
    expected = str(pathlib.Path(sys.argv[2]).resolve())
    actual = str(pathlib.Path(existing.get("path", "")).resolve())
    if existing.get("name") != "org.kuytu.daemon" or actual != expected:
        raise SystemExit("Refusing to overwrite a Native Messaging host owned by another application.")
except (OSError, ValueError, TypeError, json.JSONDecodeError) as exc:
    raise SystemExit(f"Refusing to overwrite an invalid Native Messaging manifest: {exc}")
PY
  fi
  "$PYTHON" "$ROOT/scripts/render_native_host.py" \
    --template "$ROOT/daemon/org.kuytu.daemon.json" \
    --daemon "$DAEMON_PATH" \
    --output "$manifest"
done

echo
echo "Kuytu signed-release payload installed under: $INSTALL_ROOT"
echo "XPI: $XPI_PATH"
echo "Next: open LibreWolf -> about:addons -> gear -> Install Add-on From File"
echo "Choose the XPI above. LibreWolf verifies Mozilla's signature at install time."
echo "No system packages, browser signature settings, or existing profiles were changed."
if ! command -v mitmdump >/dev/null 2>&1; then
  echo "Optional: install mitmproxy if you need Pentest HTTP capture."
fi
