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
MODE="install"

usage() {
  cat <<'EOF'
Kuytu kullanıcı kurulumu
  ./install.sh             Kur
  ./install.sh --dry-run   Değişiklik yapmadan ön kontrolleri çalıştır
  ./install.sh --geri      Kurulumu geri al
  ./install.sh --uninstall Kurulumu geri al

Sistem paketlerine, tarayıcı imza politikasına ve mevcut profillere dokunulmaz.
EOF
}
case "${1:-}" in
  "") ;;
  --dry-run) MODE="dry-run" ;;
  --geri|--uninstall) MODE="uninstall" ;;
  -h|--help) usage; exit 0 ;;
  *) usage >&2; exit 2 ;;
esac
if [[ $# -gt 1 ]]; then usage >&2; exit 2; fi

command -v "$PYTHON" >/dev/null 2>&1 || { echo "Hata: Python 3 bulunamadı." >&2; exit 1; }
"$PYTHON" - <<'PY'
import sys
if sys.version_info < (3, 10):
    raise SystemExit("Hata: Python 3.10 veya üzeri gerekli.")
PY

run_js_checks() {
  command -v node >/dev/null 2>&1 || { echo "Hata: Node.js 18+ gerekli (JavaScript regresyon testleri için)." >&2; return 1; }
  NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"
  if [[ "$NODE_MAJOR" -lt 18 ]]; then
    echo "Hata: Node.js 18 veya üzeri gerekli; bulunan: $(node --version)" >&2
    return 1
  fi
  node --check "$ROOT/extension/routing.js"
  node --check "$ROOT/extension/background.js"
  node --check "$ROOT/extension/ui/popup.js"
  node --check "$ROOT/extension/ui/options.js"
  node --check "$ROOT/extension/ui/sidebar.js"
  node --test "$ROOT"/tests/*.test.js
}
DATA_HOME="${XDG_DATA_HOME:-$HOME/.local/share}"
case "$DATA_HOME" in /*) ;; *) echo "Hata: XDG_DATA_HOME mutlak yol olmalı." >&2; exit 1 ;; esac

INSTALL_ROOT="$DATA_HOME/kuytu"
DAEMON_DIR="$INSTALL_ROOT/daemon"
BIN_DIR="$INSTALL_ROOT/bin"
DAEMON_PATH="$DAEMON_DIR/kuytu_daemon.py"
XPI_PATH="$INSTALL_ROOT/extensions/kuytu@kuytu.local.xpi"
HOST_FILE="org.kuytu.daemon.json"
HOST_DIRS=("$HOME/.librewolf/native-messaging-hosts" "$HOME/.mozilla/native-messaging-hosts")
CONFIG_HOME="${XDG_CONFIG_HOME:-$HOME/.config}"
case "$CONFIG_HOME" in /*) ;; *) CONFIG_HOME="$HOME/.config" ;; esac
OVERRIDE_FILES=("$HOME/.librewolf/librewolf.overrides.cfg" "$CONFIG_HOME/librewolf/librewolf/librewolf.overrides.cfg")

is_owned_manifest() {
  local manifest="$1"
  [[ -f "$manifest" ]] || return 1
  "$PYTHON" - "$manifest" "$DAEMON_PATH" <<'PY'
import json, pathlib, sys
try:
    item=json.loads(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8"))
    expected=str(pathlib.Path(sys.argv[2]).resolve())
    actual=str(pathlib.Path(item.get("path","")).resolve())
    raise SystemExit(0 if item.get("name")=="org.kuytu.daemon" and actual==expected else 1)
except Exception:
    raise SystemExit(1)
PY
}

if [[ "$MODE" == "dry-run" ]]; then
  "$PYTHON" "$ROOT/scripts/verify-extension.py"
  "$PYTHON" -m compileall -q "$ROOT/daemon" "$ROOT/scripts" "$ROOT/tests"
  "$PYTHON" -m unittest discover -s "$ROOT/tests" -p 'test_*.py' -v
  run_js_checks
  bash -n "$ROOT/install.sh"
  for dir in "${HOST_DIRS[@]}"; do
    manifest="$dir/$HOST_FILE"
    if [[ -e "$manifest" ]] && ! is_owned_manifest "$manifest"; then
      echo "Hata: Mevcut Native Messaging kaydı korunacak: $manifest" >&2
      exit 1
    fi
  done
  "$PYTHON" "$ROOT/scripts/kuytu-profile" --help >/dev/null
  "$PYTHON" "$ROOT/scripts/m0-selfcheck.py" --help >/dev/null
  echo "Ön kontrol başarılı. Kurulum hedefi: $INSTALL_ROOT"
  printf 'Native Messaging dizinleri:\n'
  for dir in "${HOST_DIRS[@]}"; do echo "  - $dir/$HOST_FILE"; done
  exit 0
fi

if [[ "$MODE" == "uninstall" ]]; then
  if [[ -x "$BIN_DIR/kuytu-profile" ]]; then
    for config in "${OVERRIDE_FILES[@]}"; do
      if [[ -f "$config" ]]; then
        "$BIN_DIR/kuytu-profile" overrides remove --path "$config" || echo "Uyarı: Kuytu varsayılan bloğu kaldırılamadı: $config" >&2
      fi
    done
    "$BIN_DIR/kuytu-profile" desktop remove || echo "Uyarı: Kuytu masaüstü başlatıcıları otomatik kaldırılamadı." >&2
  fi
  for dir in "${HOST_DIRS[@]}"; do
    manifest="$dir/$HOST_FILE"
    if is_owned_manifest "$manifest"; then
      rm -f -- "$manifest"
      rmdir -- "$dir" 2>/dev/null || true
      echo "Native host kaydı kaldırıldı: $manifest"
    elif [[ -f "$manifest" ]]; then
      echo "Atlandı; başka bir daemon yoluna ait: $manifest"
    fi
  done
  rm -f -- "$DAEMON_DIR/kuytu_daemon.py" "$DAEMON_DIR/proxy_addon.py" "$DAEMON_DIR/scope.py"
  rmdir -- "$DAEMON_DIR" 2>/dev/null || true
  rm -f -- "$BIN_DIR/kuytu-profile" "$BIN_DIR/kuytu_profiles.py" "$BIN_DIR/m0-selfcheck.py" "$BIN_DIR/m0_selfcheck.py" "$BIN_DIR/verify-xpi.py" "$BIN_DIR/verify-signed-xpi.py" "$BIN_DIR/kuytu_cli.py"
  rmdir -- "$BIN_DIR" 2>/dev/null || true
  rm -f -- "$XPI_PATH"
  rmdir -- "$INSTALL_ROOT/extensions" 2>/dev/null || true
  rmdir -- "$INSTALL_ROOT" 2>/dev/null || true
  echo "Kuytu program dosyaları kaldırıldı. Bilinmeyen dosyalar, tarayıcı profilleri ve durum/yakalama verileri korundu."
  exit 0
fi

"$PYTHON" "$ROOT/scripts/verify-extension.py"
"$PYTHON" -m compileall -q "$ROOT/daemon" "$ROOT/scripts" "$ROOT/tests"
"$PYTHON" -m unittest discover -s "$ROOT/tests" -p 'test_*.py' -v
run_js_checks
for dir in "${HOST_DIRS[@]}"; do
  manifest="$dir/$HOST_FILE"
  if [[ -e "$manifest" ]] && ! is_owned_manifest "$manifest"; then
    echo "Hata: Mevcut Native Messaging kaydı korunacak: $manifest" >&2
    echo "Kurulum, mevcut kayda dokunmadan durduruldu." >&2
    exit 1
  fi
done
mkdir -p "$DAEMON_DIR" "$BIN_DIR" "$(dirname -- "$XPI_PATH")"
install -m 0755 "$ROOT/daemon/kuytu_daemon.py" "$DAEMON_PATH"
install -m 0644 "$ROOT/daemon/proxy_addon.py" "$DAEMON_DIR/proxy_addon.py"
install -m 0644 "$ROOT/daemon/scope.py" "$DAEMON_DIR/scope.py"
install -m 0755 "$ROOT/scripts/kuytu-profile" "$BIN_DIR/kuytu-profile"
install -m 0644 "$ROOT/scripts/kuytu_profiles.py" "$BIN_DIR/kuytu_profiles.py"
install -m 0755 "$ROOT/scripts/m0-selfcheck.py" "$BIN_DIR/m0-selfcheck.py"
install -m 0644 "$ROOT/scripts/m0_selfcheck.py" "$BIN_DIR/m0_selfcheck.py"
install -m 0644 "$ROOT/scripts/verify-xpi.py" "$BIN_DIR/verify-xpi.py"
"$PYTHON" "$ROOT/scripts/build-xpi.py" --out "$XPI_PATH"
"$PYTHON" "$ROOT/scripts/verify-xpi.py" "$XPI_PATH"

for dir in "${HOST_DIRS[@]}"; do
  manifest="$dir/$HOST_FILE"
  if [[ -e "$manifest" ]] && ! is_owned_manifest "$manifest"; then
    echo "Hata: Mevcut Native Messaging kaydı korunuyor: $manifest" >&2
    echo "Mevcut kayıt otomatik olarak değiştirilmedi." >&2
    exit 1
  fi
  "$PYTHON" "$ROOT/scripts/render_native_host.py" \
    --template "$ROOT/daemon/org.kuytu.daemon.json" \
    --daemon "$DAEMON_PATH" \
    --output "$manifest"
done

echo
echo "Kuytu kuruldu: $INSTALL_ROOT"
echo "XPI paketi: $XPI_PATH"
echo "Profil aracı: $BIN_DIR/kuytu-profile"
echo "M0 ön kontrolü: $BIN_DIR/m0-selfcheck.py"
echo "Geliştirme oturumu: depo kök dizininde ./kuytu run"
echo "İsteğe bağlı: npm install --global web-ext@10 (veya ./kuytu run --npx)"
echo "Kalıcı kurulum için Mozilla imzalı XPI gerekir; imza doğrulaması değiştirilmedi."
if ! command -v mitmdump >/dev/null 2>&1; then
  echo "Not: mitmdump bulunamadı; daemon çalışabilir ancak yakalama proxy'si başlatılamaz."
fi
