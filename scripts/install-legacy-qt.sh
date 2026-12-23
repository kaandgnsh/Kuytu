#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
DATA_HOME="${XDG_DATA_HOME:-$HOME/.local/share}"
APP_DIR="$DATA_HOME/kuytu"
BIN_DIR="$HOME/.local/bin"
case "$DATA_HOME" in
  /*) ;;
  *) echo "XDG_DATA_HOME mutlak bir yol olmalı: $DATA_HOME" >&2; exit 1 ;;
esac
DESKTOP_DIR="$DATA_HOME/applications"
ICON_DIR="$DATA_HOME/icons/hicolor/scalable/apps"
VENV="$APP_DIR/venv"

if ! command -v python3 >/dev/null 2>&1; then
  echo "Python 3 bulunamadı. CachyOS: sudo pacman -S python python-pip" >&2
  exit 1
fi

python3 - <<'PY'
import sys
if sys.version_info < (3, 10):
    raise SystemExit("Kuytu için Python 3.10 veya üstü gerekli.")
PY

mkdir -p "$APP_DIR" "$BIN_DIR" "$DESKTOP_DIR" "$ICON_DIR"
python3 -m venv "$VENV"
"$VENV/bin/python" -m pip install --upgrade pip
"$VENV/bin/python" -m pip install --upgrade "$ROOT"

cat > "$BIN_DIR/kuytu-browser" <<EOF
#!/usr/bin/env bash
exec "$VENV/bin/kuytu-browser" "\$@"
EOF
chmod 755 "$BIN_DIR/kuytu-browser"
cat > "$BIN_DIR/kuytu" <<EOF
#!/usr/bin/env bash
exec "$BIN_DIR/kuytu-browser" "\$@"
EOF
chmod 755 "$BIN_DIR/kuytu"
install -m 644 "$ROOT/icon/kuytu.svg" "$ICON_DIR/kuytu.svg"

write_desktop() {
  local file="$1" name="$2" args="$3" comment="$4"
  cat > "$DESKTOP_DIR/$file" <<EOF
[Desktop Entry]
Version=1.0
Name=$name
Comment=$comment
Exec="$BIN_DIR/kuytu-browser" $args %U
Icon=kuytu
Terminal=false
Type=Application
Categories=Network;WebBrowser;
MimeType=text/html;application/xhtml+xml;x-scheme-handler/http;x-scheme-handler/https;
StartupNotify=true
StartupWMClass=Kuytu
EOF
}
write_desktop "kuytu.desktop" "Kuytu" "" "Son kullanılan Kuytu modunda aç"
write_desktop "kuytu-normal.desktop" "Kuytu — Normal" "--mode normal" "Günlük gezinme profili"
write_desktop "kuytu-strict.desktop" "Kuytu — Sıkı" "--mode strict" "Geçici ve sıkı gizlilik profili"
write_desktop "kuytu-pentest.desktop" "Kuytu — Pentest" "--mode pentest" "Yetkili güvenlik testleri profili"

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$DESKTOP_DIR" || true
fi
if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -f "$DATA_HOME/icons/hicolor" >/dev/null 2>&1 || true
fi

echo "Kuytu kuruldu."
echo "Başlat: $BIN_DIR/kuytu-browser"
echo "Uygulama menüsünde Kuytu, Kuytu — Normal, Kuytu — Sıkı ve Kuytu — Pentest."
if [[ ":$PATH:" != *":$BIN_DIR:"* ]]; then
  echo "Not: ~/.local/bin PATH içinde değil. Oturumu yenile veya PATH'e ekle."
fi
