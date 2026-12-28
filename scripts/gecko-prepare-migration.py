#!/usr/bin/env python3
"""Install the Kuytu browser migration entry point into a locked Gecko tree."""
from __future__ import annotations

import argparse
import hashlib
import json
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
LOCK = ROOT / "gecko" / "UPSTREAM.lock"
SOURCE_MODULES = {
    pathlib.Path("browser/base/content/kuytu-migration.js"): ROOT / "gecko" / "app" / "KuytuMigration.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-ui.js"): ROOT / "gecko" / "app" / "kuytu-ui.js",
    pathlib.Path("browser/base/content/kuytu-security.svg"): ROOT / "gecko" / "app" / "kuytu-security.svg",
    pathlib.Path("browser/base/content/kuytu-split-view.js"): ROOT / "gecko" / "app" / "kuytu-split-view.js",
    pathlib.Path("browser/base/content/kuytu-split-view.css"): ROOT / "gecko" / "app" / "kuytu-split-view.css",
    pathlib.Path("browser/base/content/kuytu-menu-layout.sys.mjs"): ROOT / "gecko" / "app" / "KuytuMenuLayout.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-menus.js"): ROOT / "gecko" / "app" / "kuytu-menus.js",
    pathlib.Path("browser/base/content/kuytu-menus.css"): ROOT / "gecko" / "app" / "kuytu-menus.css",
    pathlib.Path("browser/base/content/kuytu-tab-picker.js"): ROOT / "gecko" / "app" / "kuytu-tab-picker.js",
    pathlib.Path("browser/base/content/kuytu-settings.sys.mjs"): ROOT / "gecko" / "app" / "KuytuSettings.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-settings.html"): ROOT / "gecko" / "app" / "kuytu-settings.html",
    pathlib.Path("browser/base/content/kuytu-settings.css"): ROOT / "gecko" / "app" / "kuytu-settings.css",
    pathlib.Path("browser/base/content/kuytu-settings-search.js"): ROOT / "gecko" / "app" / "kuytu-settings-search.js",
    pathlib.Path("browser/base/content/kuytu-settings.js"): ROOT / "gecko" / "app" / "kuytu-settings.js",
    pathlib.Path("browser/base/content/kuytu-permissions.js"): ROOT / "gecko" / "app" / "kuytu-permissions.js",
    pathlib.Path("browser/base/content/kuytu-protections.js"): ROOT / "gecko" / "app" / "kuytu-protections.js",
    pathlib.Path("browser/base/content/kuytu-paste-guard.sys.mjs"): ROOT / "gecko" / "app" / "KuytuPasteGuard.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-lookalike.sys.mjs"): ROOT / "gecko" / "app" / "KuytuLookalike.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-lookalike.html"): ROOT / "gecko" / "app" / "kuytu-lookalike.html",
    pathlib.Path("browser/base/content/kuytu-lookalike.css"): ROOT / "gecko" / "app" / "kuytu-lookalike.css",
    pathlib.Path("browser/base/content/kuytu-lookalike.js"): ROOT / "gecko" / "app" / "kuytu-lookalike.js",
    pathlib.Path("browser/base/content/kuytu-leak-check.sys.mjs"): ROOT / "gecko" / "app" / "KuytuLeakCheck.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-panic.sys.mjs"): ROOT / "gecko" / "app" / "KuytuPanic.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-addon-guard.sys.mjs"): ROOT / "gecko" / "app" / "KuytuAddonGuard.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-download-guard.sys.mjs"): ROOT / "gecko" / "app" / "KuytuDownloadGuard.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-workspace-guard.sys.mjs"): ROOT / "gecko" / "app" / "KuytuWorkspaceGuard.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-container-folders.sys.mjs"): ROOT / "gecko" / "app" / "KuytuContainerFolders.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-quiet.sys.mjs"): ROOT / "gecko" / "app" / "KuytuQuiet.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-container-folders.js"): ROOT / "gecko" / "app" / "kuytu-container-folders.js",
    pathlib.Path("browser/base/content/kuytu-features.sys.mjs"): ROOT / "gecko" / "app" / "KuytuFeatures.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-features.js"): ROOT / "gecko" / "app" / "kuytu-features.js",
    pathlib.Path("browser/base/content/kuytu-features.css"): ROOT / "gecko" / "app" / "kuytu-features.css",
    pathlib.Path("browser/base/content/kuytu-filter-lists.sys.mjs"): ROOT / "gecko" / "app" / "KuytuFilterLists.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-filter-lists-child.js"): ROOT / "gecko" / "app" / "kuytu-filter-lists-child.js",
    pathlib.Path("browser/base/content/kuytu-cookie-banners.sys.mjs"): ROOT / "gecko" / "app" / "KuytuCookieBanners.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-peek.sys.mjs"): ROOT / "gecko" / "app" / "KuytuPeek.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-peek.css"): ROOT / "gecko" / "app" / "kuytu-peek.css",
    pathlib.Path("browser/base/content/kuytu-tab-times.sys.mjs"): ROOT / "gecko" / "app" / "KuytuTabTimes.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-tab-times.html"): ROOT / "gecko" / "app" / "kuytu-tab-times.html",
    pathlib.Path("browser/base/content/kuytu-tab-times.js"): ROOT / "gecko" / "app" / "kuytu-tab-times.js",
    pathlib.Path("browser/base/content/kuytu-file-clean.sys.mjs"): ROOT / "gecko" / "app" / "KuytuFileClean.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-file-clean-child.sys.mjs"): ROOT / "gecko" / "app" / "KuytuFileCleanChild.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-file-cleaner.sys.mjs"): ROOT / "gecko" / "app" / "KuytuFileCleaner.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-media.sys.mjs"): ROOT / "gecko" / "app" / "KuytuMedia.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-media.css"): ROOT / "gecko" / "app" / "kuytu-media.css",
    pathlib.Path("browser/base/content/kuytu-next.svg"): ROOT / "gecko" / "app" / "kuytu-next.svg",
    pathlib.Path("browser/base/content/kuytu-watch.sys.mjs"): ROOT / "gecko" / "app" / "KuytuWatch.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-watch-child.sys.mjs"): ROOT / "gecko" / "app" / "KuytuWatchChild.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-watch.html"): ROOT / "gecko" / "app" / "kuytu-watch.html",
    pathlib.Path("browser/base/content/kuytu-watch.js"): ROOT / "gecko" / "app" / "kuytu-watch.js",
    pathlib.Path("browser/base/content/kuytu-tab-tree.sys.mjs"): ROOT / "gecko" / "app" / "KuytuTabTree.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-tab-tree.css"): ROOT / "gecko" / "app" / "kuytu-tab-tree.css",
    pathlib.Path("browser/base/content/kuytu-focus.sys.mjs"): ROOT / "gecko" / "app" / "KuytuFocus.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-focus.html"): ROOT / "gecko" / "app" / "kuytu-focus.html",
    pathlib.Path("browser/base/content/kuytu-focus.svg"): ROOT / "gecko" / "app" / "kuytu-focus.svg",
    pathlib.Path("browser/base/content/kuytu-focus.js"): ROOT / "gecko" / "app" / "kuytu-focus.js",
    pathlib.Path("browser/base/content/kuytu-tidy.sys.mjs"): ROOT / "gecko" / "app" / "KuytuTidy.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-tidy.html"): ROOT / "gecko" / "app" / "kuytu-tidy.html",
    pathlib.Path("browser/base/content/kuytu-tidy.js"): ROOT / "gecko" / "app" / "kuytu-tidy.js",
    pathlib.Path("browser/base/content/kuytu-card.sys.mjs"): ROOT / "gecko" / "app" / "KuytuCard.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-card.css"): ROOT / "gecko" / "app" / "kuytu-card.css",
    pathlib.Path("browser/base/content/kuytu-keepass.sys.mjs"): ROOT / "gecko" / "app" / "KuytuKeePass.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-tab-care.sys.mjs"): ROOT / "gecko" / "app" / "KuytuTabCare.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-cookie-cleaner.sys.mjs"): ROOT / "gecko" / "app" / "KuytuCookieCleaner.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-prism.sys.mjs"): ROOT / "gecko" / "app" / "KuytuPrism.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-dark-colors.sys.mjs"): ROOT / "gecko" / "app" / "KuytuDarkColors.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-look-page.sys.mjs"): ROOT / "gecko" / "app" / "KuytuLookPage.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-look.sys.mjs"): ROOT / "gecko" / "app" / "KuytuLook.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-addon-move.sys.mjs"): ROOT / "gecko" / "app" / "KuytuAddonMove.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-apps.sys.mjs"): ROOT / "gecko" / "app" / "KuytuApps.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-apps.css"): ROOT / "gecko" / "app" / "kuytu-apps.css",
    pathlib.Path("browser/base/content/kuytu-app-list.js"): ROOT / "gecko" / "app" / "kuytu-app-list.js",
    pathlib.Path("browser/base/content/kuytu-share.sys.mjs"): ROOT / "gecko" / "app" / "KuytuShare.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-share.css"): ROOT / "gecko" / "app" / "kuytu-share.css",
    pathlib.Path("browser/base/content/kuytu-ai.sys.mjs"): ROOT / "gecko" / "app" / "KuytuAI.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-ai.html"): ROOT / "gecko" / "app" / "kuytu-ai.html",
    pathlib.Path("browser/base/content/kuytu-ai.css"): ROOT / "gecko" / "app" / "kuytu-ai.css",
    pathlib.Path("browser/base/content/kuytu-ai.js"): ROOT / "gecko" / "app" / "kuytu-ai.js",
    pathlib.Path("browser/base/content/kuytu-reading.sys.mjs"): ROOT / "gecko" / "app" / "KuytuReading.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-reading.html"): ROOT / "gecko" / "app" / "kuytu-reading.html",
    pathlib.Path("browser/base/content/kuytu-reading.css"): ROOT / "gecko" / "app" / "kuytu-reading.css",
    pathlib.Path("browser/base/content/kuytu-reading.js"): ROOT / "gecko" / "app" / "kuytu-reading.js",
    pathlib.Path("browser/base/content/kuytu-reading-ui.js"): ROOT / "gecko" / "app" / "kuytu-reading-ui.js",
    pathlib.Path("browser/base/content/kuytu-page-child.sys.mjs"): ROOT / "gecko" / "app" / "KuytuPageChild.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-memory.sys.mjs"): ROOT / "gecko" / "app" / "KuytuMemory.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-memory-search.sys.mjs"): ROOT / "gecko" / "app" / "KuytuMemorySearch.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-read-later.sys.mjs"): ROOT / "gecko" / "app" / "KuytuReadLater.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-feeds.sys.mjs"): ROOT / "gecko" / "app" / "KuytuFeeds.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-chromium-sessions.sys.mjs"): ROOT / "gecko" / "app" / "KuytuChromiumSessions.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-chromium-cookies.sys.mjs"): ROOT / "gecko" / "app" / "KuytuChromiumCookies.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-firefox-cookies.sys.mjs"): ROOT / "gecko" / "app" / "KuytuFirefoxCookies.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-firefox-logins.sys.mjs"): ROOT / "gecko" / "app" / "KuytuFirefoxLogins.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-firefox-places.sys.mjs"): ROOT / "gecko" / "app" / "KuytuFirefoxPlaces.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-chromium-places.sys.mjs"): ROOT / "gecko" / "app" / "KuytuChromiumPlaces.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-migration-dialog.xhtml"): ROOT / "gecko" / "app" / "kuytu-migration-dialog.xhtml",
    pathlib.Path("browser/base/content/kuytu-migration-dialog.js"): ROOT / "gecko" / "app" / "kuytu-migration-dialog.js",
    pathlib.Path("browser/base/content/kuytu-status.html"): ROOT / "gecko" / "app" / "kuytu-status.html",
    pathlib.Path("browser/base/content/kuytu-status.js"): ROOT / "gecko" / "app" / "kuytu-status.js",
    pathlib.Path("browser/base/content/kuytu-backup.html"): ROOT / "gecko" / "app" / "kuytu-backup.html",
    pathlib.Path("browser/base/content/kuytu-backup.js"): ROOT / "gecko" / "app" / "kuytu-backup.js",
    pathlib.Path("browser/base/content/kuytu-page.css"): ROOT / "gecko" / "app" / "kuytu-page.css",
    pathlib.Path("browser/base/content/kuytu-page.js"): ROOT / "gecko" / "app" / "kuytu-page.js",
    pathlib.Path("browser/base/content/kuytu-addon.sys.mjs"): ROOT / "gecko" / "app" / "KuytuAddon.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-vault.sys.mjs"): ROOT / "gecko" / "app" / "KuytuVault.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-merge.sys.mjs"): ROOT / "gecko" / "app" / "KuytuMerge.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-items.sys.mjs"): ROOT / "gecko" / "app" / "KuytuItems.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-sync.sys.mjs"): ROOT / "gecko" / "app" / "KuytuSync.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-backup.sys.mjs"): ROOT / "gecko" / "app" / "KuytuBackup.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-leak-test.sys.mjs"): ROOT / "gecko" / "app" / "KuytuLeakTest.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-upstream.sys.mjs"): ROOT / "gecko" / "app" / "KuytuUpstream.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-app-update.sys.mjs"): ROOT / "gecko" / "app" / "KuytuAppUpdate.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-keys.sys.mjs"): ROOT / "gecko" / "app" / "KuytuKeys.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-keys-child.sys.mjs"): ROOT / "gecko" / "app" / "KuytuKeysChild.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-site-search.sys.mjs"): ROOT / "gecko" / "app" / "KuytuSiteSearch.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-url-cleaner.sys.mjs"): ROOT / "gecko" / "app" / "KuytuUrlCleaner.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-compact.sys.mjs"): ROOT / "gecko" / "app" / "KuytuCompact.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-compact.css"): ROOT / "gecko" / "app" / "kuytu-compact.css",
    pathlib.Path("browser/base/content/kuytu-palette.sys.mjs"): ROOT / "gecko" / "app" / "KuytuPalette.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-palette.css"): ROOT / "gecko" / "app" / "kuytu-palette.css",
    pathlib.Path("browser/base/content/kuytu-tab-archive.sys.mjs"): ROOT / "gecko" / "app" / "KuytuTabArchive.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-lockdown.sys.mjs"): ROOT / "gecko" / "app" / "KuytuLockdown.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-theme-studio.sys.mjs"): ROOT / "gecko" / "app" / "KuytuThemeStudio.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-theme-studio.css"): ROOT / "gecko" / "app" / "kuytu-theme-studio.css",
    pathlib.Path("browser/base/content/kuytu-break-mode.sys.mjs"): ROOT / "gecko" / "app" / "KuytuBreakMode.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-break.css"): ROOT / "gecko" / "app" / "kuytu-break.css",
    pathlib.Path("browser/base/content/kuytu-web-panels.sys.mjs"): ROOT / "gecko" / "app" / "KuytuWebPanels.sys.mjs",
    pathlib.Path("browser/base/content/kuytu-web-panels.css"): ROOT / "gecko" / "app" / "kuytu-web-panels.css",
    pathlib.Path("browser/base/content/kuytu-navigation.js"): ROOT / "gecko" / "app" / "kuytu-navigation.js",
}
# Lines of the chrome manifest: the engine calls these functions at that moment.
MANIFEST_LINES = [
    f"%  category {category} chrome://browser/content/kuytu-apps.sys.mjs KuytuApps.{function}"
    for category, function in (
        ("browser-before-ui-startup", "start"),
        ("browser-window-load", "initAppWindow"),
        ("browser-window-delayed-startup", "initWindow"),
    )
] + [
    "%  category browser-window-delayed-startup chrome://browser/content/kuytu-share.sys.mjs KuytuShare.initWindow",
]
MARKER = "kuytu-migration-entrypoint"


def locked_commit() -> str:
    for line in LOCK.read_text(encoding="utf-8").splitlines():
        if line.startswith("release_commit: "):
            value = line.split(": ", 1)[1].strip()
            if re.fullmatch(r"[0-9a-f]{40}", value):
                return value
    raise RuntimeError("A valid release_commit is missing from gecko/UPSTREAM.lock")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=pathlib.Path)
    args = parser.parse_args()
    source = args.source.resolve()
    actual = subprocess.check_output(
        ["git", "-C", str(source), "rev-parse", "HEAD"], text=True
    ).strip()
    expected = locked_commit()
    if actual != expected:
        raise RuntimeError(f"Gecko source SHA mismatch: expected {expected}, got {actual}")

    browser_xhtml = source / "browser" / "base" / "content" / "browser.xhtml"
    jar_manifest = source / "browser" / "base" / "jar.mn"
    target_modules = {source / relative: payload for relative, payload in SOURCE_MODULES.items()}
    if not browser_xhtml.is_file():
        raise RuntimeError(f"Expected browser chrome document is missing: {browser_xhtml}")
    if not jar_manifest.is_file():
        raise RuntimeError(f"Expected browser jar manifest is missing: {jar_manifest}")

    original = browser_xhtml.read_text(encoding="utf-8")
    script_tag = '<script src="chrome://browser/content/kuytu-migration.js"></script>'
    ui_tag = '<script src="chrome://browser/content/kuytu-ui.js"></script>'
    if MARKER in original:
        if script_tag not in original:
            raise RuntimeError("A migration marker exists but the module script is missing; refusing to guess.")
        # A tree prepared before the window script existed has only the first tag.
        if ui_tag not in original:
            browser_xhtml.write_text(original.replace(script_tag, f"{script_tag}\n  {ui_tag}"), encoding="utf-8")
    else:
        # Insert at the end of the browser window body; do not rewrite any
        # upstream menu structure or replace existing Mozilla scripts.
        closing = re.search(r"</html:body>\s*</html>\s*$", original)
        if not closing:
            raise RuntimeError("Could not locate the final </html:body> in browser.xhtml")
        insertion = (
            f'  <!-- {MARKER}: local Kuytu overlay; upstream files remain otherwise intact -->\n'
            f'  {script_tag}\n'
            f'  {ui_tag}\n'
        )
        updated = original[:closing.start()] + insertion + original[closing.start():]
        browser_xhtml.write_text(updated, encoding="utf-8")

    jar_original = jar_manifest.read_text(encoding="utf-8")
    jar_entries = [
        f"        content/browser/{relative.name} (content/{relative.name})" for relative in SOURCE_MODULES
    ] + MANIFEST_LINES
    if MARKER in jar_original:
        marker_line = re.search(
            rf"^# {re.escape(MARKER)}: local Kuytu migration modules\s*$",
            jar_original,
            re.M,
        )
        if not marker_line:
            raise RuntimeError("Kuytu jar manifest marker exists in an unexpected format.")
        missing_entries = [entry for entry in jar_entries if entry not in jar_original]
        if missing_entries:
            insertion = "\n".join(missing_entries) + "\n"
            jar_updated = (
                jar_original[:marker_line.end()]
                + "\n"
                + insertion
                + jar_original[marker_line.end():]
            )
            jar_manifest.write_text(jar_updated, encoding="utf-8")
            jar_original = jar_updated
    else:
        browser_entry = re.search(
            r"^\*?[ \t]*content/browser/browser\.xhtml[ \t]+\(content/browser\.xhtml\)[ \t]*$",
            jar_original,
            re.M,
        )
        if not browser_entry:
            raise RuntimeError("Could not locate browser.xhtml in browser/base/jar.mn")
        jar_insertion = (
            f"# {MARKER}: local Kuytu migration modules\n"
            + "\n".join(jar_entries)
            + "\n"
        )
        jar_updated = (
            jar_original[:browser_entry.end()]
            + "\n"
            + jar_insertion
            + jar_original[browser_entry.end():]
        )
        jar_manifest.write_text(jar_updated, encoding="utf-8")

    manifest_path = source / ".kuytu-migration-managed-files.json"
    if manifest_path.exists():
        try:
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            managed_hashes = manifest.get("managed_files", {})
            if not isinstance(managed_hashes, dict):
                raise ValueError("managed_files is not an object")
        except (json.JSONDecodeError, ValueError) as exc:
            raise RuntimeError(f"Invalid Kuytu migration ownership manifest: {manifest_path}") from exc
    else:
        managed_hashes = {}

    prepared_modules = []
    for target_module, source_module in target_modules.items():
        payload = source_module.read_bytes()
        relative = target_module.relative_to(source).as_posix()
        new_hash = hashlib.sha256(payload).hexdigest()
        if target_module.exists():
            current_hash = hashlib.sha256(target_module.read_bytes()).hexdigest()
            if current_hash != new_hash and managed_hashes.get(relative) != current_hash:
                raise RuntimeError(
                    f"Refusing to overwrite an unmanaged or locally modified file: {target_module}"
                )
        prepared_modules.append((target_module, relative, payload, new_hash))

    next_hashes = {}
    for target_module, relative, payload, new_hash in prepared_modules:
        target_module.parent.mkdir(parents=True, exist_ok=True)
        if not target_module.exists() or hashlib.sha256(target_module.read_bytes()).hexdigest() != new_hash:
            target_module.write_bytes(payload)
        next_hashes[relative] = new_hash
        print(f"  installed {relative} sha256: {new_hash}")

    manifest_payload = json.dumps(
        {"format": 1, "managed_files": next_hashes},
        ensure_ascii=False,
        indent=2,
        sort_keys=True,
    ) + chr(10)
    temporary_manifest = manifest_path.with_suffix(".json.tmp")
    temporary_manifest.write_text(manifest_payload, encoding="utf-8")
    temporary_manifest.replace(manifest_path)
    print(f"Installed Kuytu migration entry points into {source}")
    print("  Native migration wizard and Kuytu local importers are installed.")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (OSError, RuntimeError, subprocess.CalledProcessError) as exc:
        print(f"gecko-prepare-migration: {exc}", file=sys.stderr)
        raise SystemExit(1)
