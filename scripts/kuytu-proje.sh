#!/usr/bin/env bash
# Kuytu <-> Terminal / KCode project bridge: opens a project's GitHub repo and local dev URL in Kuytu.
set -euo pipefail

TARGET="${1:-$PWD}"
KUYTU_BIN="${KUYTU_BIN:-$HOME/.local/bin/kuytu}"

if [[ ! -x "$KUYTU_BIN" ]]; then
  echo "Kuytu bulunamadı: $KUYTU_BIN" >&2
  exit 1
fi

URLS=()

if [[ "$TARGET" =~ ^https?:// ]]; then
  URLS+=("$TARGET")
elif [[ -d "$TARGET" ]]; then
  if git -C "$TARGET" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    REMOTE="$(git -C "$TARGET" remote get-url origin 2>/dev/null || true)"
    if [[ "$REMOTE" =~ ^git@github\.com:(.+)\.git$ ]]; then
      URLS+=("https://github.com/${BASH_REMATCH[1]}")
    elif [[ "$REMOTE" =~ ^https://github\.com/(.+)$ ]]; then
      URLS+=("${REMOTE%.git}")
    fi
  fi
  if [[ -f "$TARGET/package.json" ]]; then
    URLS+=("http://127.0.0.1:3000")
  fi
fi

if [[ "${#URLS[@]}" -eq 0 ]]; then
  echo "Açılacak proje URL'si bulunamadı: $TARGET" >&2
  exit 1
fi

exec "$KUYTU_BIN" "${URLS[@]}" >/dev/null 2>&1 &
echo "Kuytu'da açıldı: ${URLS[*]}"
