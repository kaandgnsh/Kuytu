#!/usr/bin/env bash
set -Eeuo pipefail

# Build helper for Kuytu Android (GeckoView APK).
# Checks Android SDK/JDK/Gradle prerequisites, syncs Kuytu built-in extensions,
# and builds the debug APK when the Android toolchain is installed.

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
ANDROID_DIR="$ROOT/android"
OUT_DIR="$ROOT/dist/android"

missing=()
command -v java >/dev/null 2>&1 || missing+=("jdk17-openjdk")
command -v gradle >/dev/null 2>&1 || [[ -x "$ANDROID_DIR/gradlew" ]] || missing+=("gradle")
if [[ -z "${ANDROID_HOME:-}" && ! -d "$HOME/Android/Sdk" && ! -d "/opt/android-sdk" ]]; then
  missing+=("android-sdk")
fi

if (( ${#missing[@]} > 0 )); then
  echo "Kuytu Android APK derlemesi için eksik araçlar: ${missing[*]}" >&2
  echo "Kurulum (Arch/CachyOS): yay -S android-sdk android-sdk-cmdline-tools-latest android-sdk-build-tools gradle jdk17-openjdk" >&2
  echo "Ayrıntı: docs/ANDROID.md" >&2
  exit 2
fi

export ANDROID_HOME="${ANDROID_HOME:-$([ -d "$HOME/Android/Sdk" ] && echo "$HOME/Android/Sdk" || echo "/opt/android-sdk")}"
mkdir -p "$ANDROID_DIR/app/src/main/assets/extensions/kuytu-panel" "$ANDROID_DIR/app/src/main/assets/extensions/kuytu-newtab" "$OUT_DIR"
cp -a "$ROOT/extension/." "$ANDROID_DIR/app/src/main/assets/extensions/kuytu-panel/"
cp -a "$ROOT/gecko/newtab/." "$ANDROID_DIR/app/src/main/assets/extensions/kuytu-newtab/"

cd "$ANDROID_DIR"
if [[ -x "./gradlew" ]]; then
  ./gradlew assembleDebug
else
  gradle assembleDebug
fi

apk="$(find "$ANDROID_DIR/app/build/outputs/apk/debug" -name '*.apk' | head -n 1)"
[[ -n "$apk" ]] || { echo "APK üretilemedi." >&2; exit 1; }
cp -f "$apk" "$OUT_DIR/kuytu-android-debug.apk"
echo "Kuytu APK hazır: $OUT_DIR/kuytu-android-debug.apk"
