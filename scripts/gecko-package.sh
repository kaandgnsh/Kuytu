#!/usr/bin/env bash
set -Eeuo pipefail

# Create a relocatable user-install archive from a verified local Kuytu Gecko build.
# This packages the built application; it does not compile Firefox or certify runtime behavior.

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
data_home="${XDG_DATA_HOME:-${HOME}/.local/share}"
installed="$data_home/kuytu"
app="$installed/app"
runtime="$installed/runtime"
lock="$repo_root/gecko/UPSTREAM.lock"
esr="$(awk -F': ' '/^release_version: / {print $2; exit}' "$lock")"
version="$(cat "$repo_root/gecko/VERSION")"
commit="$(awk -F': ' '/^release_commit: / {print $2; exit}' "$lock")"
arch="$(uname -m)"
output_dir="${1:-$repo_root/release}"

[[ "$arch" == x86_64 ]] || { echo "Only x86_64 Linux release archives are currently supported (host: $arch)." >&2; exit 1; }
[[ -x "$app/firefox" ]] || { echo "Built/installed Gecko app missing: $app/firefox. Run gecko-build.sh first." >&2; exit 1; }
[[ "$(cat "$app/.kuytu-upstream-commit" 2>/dev/null || true)" == "$commit" ]] || { echo "Installed app does not match pinned upstream commit." >&2; exit 1; }
[[ -f "$runtime/gecko/UPSTREAM.lock" ]] || { echo "Runtime upstream lock missing." >&2; exit 1; }
runtime_commit="$(awk -F': ' '/^release_commit: / {print $2; exit}' "$runtime/gecko/UPSTREAM.lock")"
[[ "$runtime_commit" == "$commit" ]] || { echo "Runtime lock does not match installed binary." >&2; exit 1; }
for required in gecko/distribution/policies.json gecko/profile/chrome/userChrome.css gecko/profile/chrome/userContent.css scripts/gecko-run.sh scripts/kuytu_profile_move.py; do
  [[ -f "$runtime/$required" ]] || { echo "Required runtime file missing: $required" >&2; exit 1; }
done
[[ -f "$repo_root/icon/kuytu.svg" && -d "$repo_root/icon/png" && -f "$repo_root/LICENSE" ]] || { echo "Kuytu icon or license missing." >&2; exit 1; }

# A release must be reproducible: the locked commit is still the one Mozilla tagged, and every
# change of Kuytu is in a commit that the notice can name.
tag="$(awk -F': ' '/^release_tag: / {print $2; exit}' "$lock")"
upstream="$(awk -F': ' '/^upstream_repository: / {print $2; exit}' "$lock")"
kuytu_commit="$(git -C "$repo_root" rev-parse HEAD 2>/dev/null || echo unknown)"
if [[ "${KUYTU_CHECK_SOURCE:-1}" != 0 ]]; then
  tagged="$(git ls-remote "$upstream" "refs/tags/$tag" "refs/tags/$tag^{}" | tail -n1 | cut -f1)"
  [[ "$tagged" == "$commit" ]] || { echo "Mozilla's tag $tag names ${tagged:-nothing}, but the lock names $commit." >&2; exit 1; }
  [[ -z "$(git -C "$repo_root" status --porcelain)" ]] || { echo 'Commit all changes before you create a release archive.' >&2; exit 1; }
fi

mkdir -p "$output_dir"
output_dir="$(cd "$output_dir" && pwd -P)"
stage="$(mktemp -d)"
trap 'rm -rf -- "$stage"' EXIT
bundle="Kuytu-Linux-x86_64-$version-ESR-$esr"
mkdir -p "$stage/$bundle"
cp -a "$app" "$stage/$bundle/app"
ln -f "$stage/$bundle/app/firefox" "$stage/$bundle/app/kuytu"
cp -a "$runtime" "$stage/$bundle/runtime"
# The security tools stay beside the runtime; the installer copies them only when asked.
mkdir "$stage/$bundle/security"
for file in "$repo_root"/daemon/*.py "$repo_root"/daemon/*.json; do
  case "${file##*/}" in
    kuytu_daemon.py|ai_bridge.py|tor_bridges.py|org.kuytu.daemon.json) ;;
    *) install -m 644 "$file" "$stage/$bundle/security/"; rm -f -- "$stage/$bundle/runtime/daemon/${file##*/}" ;;
  esac
done
rm -rf -- "$stage/$bundle/runtime/daemon/__pycache__"
[[ "${KUYTU_BUNDLE_PRISM:-1}" == 0 ]] || bash "$repo_root/scripts/gecko-prepare-prism.sh" "$stage/$bundle/runtime/prism"
cp "$repo_root/LICENSE" "$stage/$bundle/LICENSE-Kuytu"
{
  cat <<EOF
# Sources and licenses

Kuytu $version is a modified Firefox ESR $esr. It is not made or endorsed by Mozilla.

- **Firefox:** Mozilla Public License 2.0. Source: $upstream, tag \`$tag\`, commit \`$commit\`.
- **Changes of Kuytu:** Mozilla Public License 2.0, see \`LICENSE-Kuytu\`. Source: https://github.com/kaandgnsh/Kuytu, commit \`$kuytu_commit\`.
- **List of weak libraries in the security panel:** from RetireJS, Copyright Erlend Oftedal and contributors, Apache License 2.0 (https://www.apache.org/licenses/LICENSE-2.0), shortened.
- **Libraries, fonts and other parts inside Firefox:** open \`about:license\` in the browser.
EOF
  if [[ -d "$stage/$bundle/runtime/prism" ]]; then
    # shellcheck disable=SC2016 # Markdown, no command
    echo '- **Prism download manager:** MIT License, unmodified. Its license and the notices of its libraries are in `runtime/prism`.'
  fi
  cat <<'EOF'

The browser downloads uBlock Origin (GPL-3.0), SponsorBlock (LGPL-3.0) and the Prism add-on (MIT) from Mozilla on its first start. They are not part of this package.
EOF
} > "$stage/$bundle/NOTICE.md"
cp "$repo_root/icon/kuytu.svg" "$stage/$bundle/kuytu.svg"
cp -R "$repo_root/icon/png" "$stage/$bundle/icons"
cp "$repo_root/packaging/stage.sh" "$repo_root/packaging/launcher.sh" "$repo_root/packaging/kuytu.desktop" "$stage/$bundle/"
cat > "$stage/$bundle/INSTALL.md" <<'EOF'
# Kuytu Linux user install bundle

This archive contains a locally built Firefox ESR/Gecko binary with Kuytu branding.
It is not an official Mozilla Firefox distribution and has not been independently security-audited.

## Install

Extract this archive, then run:

```bash
bash install.sh                   # the browser
bash install.sh --with-security   # and the optional security tools
```

Without an option an update keeps what is installed; `--without-security` takes the tools away.

The installer places the app/runtime in `~/.local/share/kuytu`, creates `~/.local/bin/kuytu`,
and adds Kuytu to the application menu. The menu of its icon opens the other modes.
No root access is required. Existing Kuytu profiles are preserved.

## Launch

```bash
~/.local/bin/kuytu
~/.local/bin/kuytu --mode strict
~/.local/bin/kuytu --mode pentest   # with the security tools
~/.local/bin/kuytu --private
```

## Remove

Run the source repository's `scripts/gecko-uninstall.sh` or manually remove the installed
app/runtime and launchers. User profile data is intentionally kept.

This build is pinned to the Firefox ESR commit recorded in runtime/gecko/UPSTREAM.lock.
EOF
cat > "$stage/$bundle/install.sh" <<'INSTALL'
#!/usr/bin/env bash
set -Eeuo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
data_home="${XDG_DATA_HOME:-${HOME}/.local/share}"
config_home="${XDG_CONFIG_HOME:-${HOME}/.config}"
bin_dir="$HOME/.local/bin"
applications="$data_home/applications"
icons="$data_home/icons/hicolor/scalable/apps"
daemon="$data_home/kuytu/runtime/daemon"
security=0
[[ ! -f "$daemon/tool_jobs.py" ]] || security=1
case "${1:-}" in
  '') ;;
  --with-security) security=1 ;;
  --without-security) security=0 ;;
  *) echo 'Usage: install.sh [--with-security | --without-security]' >&2; exit 2 ;;
esac
mkdir -p "$data_home/kuytu" "$bin_dir" "$applications" "$icons" "$config_home/kuytu/profiles"
cp -a "$root/app" "$data_home/kuytu/"
cp -a "$root/runtime" "$data_home/kuytu/"
for file in "$root/security"/*; do
  if (( security )); then install -D -m 644 "$file" "$daemon/${file##*/}"; else rm -f -- "$daemon/${file##*/}"; fi
done
if [[ -f "$daemon/render_native_host.py" ]]; then
  python3 "$daemon/render_native_host.py" --template "$daemon/org.kuytu.daemon.json" \
    --daemon "$daemon/kuytu_daemon.py" --output "$HOME/.mozilla/native-messaging-hosts/org.kuytu.daemon.json"
fi
for profile in default strict pentest; do
  target="$config_home/kuytu/profiles/$profile"
  mkdir -p "$target/chrome"
  # gecko-run.sh compares the copies in .kuytu-shipped to see whether the user edited a file.
  for css in chrome/userChrome.css chrome/userContent.css; do
    if [[ ! -e "$target/$css" ]]; then
      install -D -m 644 "$root/runtime/gecko/profile/$css" "$target/$css"
      install -D -m 644 "$target/$css" "$target/.kuytu-shipped/${css##*/}"
    fi
  done
done
install -m 644 "$root/kuytu.svg" "$icons/kuytu.svg"
for png in "$root/icons"/*.png; do
  size="$(basename "$png" .png)"
  install -D -m 644 "$png" "$data_home/icons/hicolor/${size}x$size/apps/kuytu.png"
done
cat > "$bin_dir/kuytu" <<EOF
#!/usr/bin/env bash
export KUYTU_FIREFOX_BIN="$data_home/kuytu/app/firefox"
export KUYTU_LAUNCHER="$bin_dir/kuytu"
exec /bin/bash "$data_home/kuytu/runtime/scripts/gecko-run.sh" "\$@"
EOF
chmod 755 "$bin_dir/kuytu"
desktop="$(<"$root/kuytu.desktop")"
desktop="${desktop//@EXEC@/"\"$bin_dir/kuytu\""}"
if (( ! security )); then
  desktop="${desktop/strict;pentest;/strict;}"
  desktop="${desktop%$'\n\n[Desktop Action pentest]'*}"
fi
printf '%s\n' "${desktop//@ICON@/kuytu}" > "$applications/kuytu.desktop"
# Up to 0.4, each mode was an application of its own. Remove only the files this installer wrote.
for mode in strict pentest private; do
  if grep -qF "Exec=\"$bin_dir/kuytu\" --" "$applications/kuytu-$mode.desktop" 2>/dev/null; then
    rm -f -- "$applications/kuytu-$mode.desktop"
  fi
done
command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "$applications" || true
echo "Kuytu installed at $data_home/kuytu"
echo "Launch with: $bin_dir/kuytu"
INSTALL
chmod 755 "$stage/$bundle/install.sh"
tar -C "$stage" -czf "$output_dir/$bundle.tar.gz" "$bundle"
(
  cd "$output_dir"
  sha256sum "$bundle.tar.gz" > "$bundle.tar.gz.sha256"
)
signing_key="${KUYTU_SIGNING_KEY:-${XDG_CONFIG_HOME:-${HOME}/.config}/kuytu-release/signing_key}"
if [[ -f "$signing_key" ]]; then
  rm -f -- "$output_dir/$bundle.tar.gz.sig"
  ssh-keygen -q -Y sign -f "$signing_key" -n kuytu-update "$output_dir/$bundle.tar.gz"
else
  echo 'No signing key: the updater will refuse this archive.' >&2
fi
printf 'Release archive: %s/%s.tar.gz\n' "$output_dir" "$bundle"
printf 'SHA256: %s/%s.tar.gz.sha256\n' "$output_dir" "$bundle"
echo 'Archive created from the installed binary. This is packaging, not a runtime/security certification.'
