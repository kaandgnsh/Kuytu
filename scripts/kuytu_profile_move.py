#!/usr/bin/env python3
"""Move a profile of Kuytu 0.6 or older to switches that the user can change.

Up to 0.6 each profile had a copy of Kuytu's user.js, and Firefox applied it again at every start:
what the user had changed in between was lost. The defaults are now in the browser itself
(gecko/branding/pref/kuytu.js), and the modes are presets (gecko/app/KuytuFeatures.sys.mjs).

The values of the last session are in prefs.js already, with one gap: Firefox does not write a value
that equals its own default. Where the user had gone back to that default, this script writes it down,
or the new default of Kuytu would take its place. Only the lines that Kuytu shipped leave user.js.
"""
from __future__ import annotations

try:
    import fcntl
except ImportError:
    fcntl = None  # type: ignore[assignment]
import json
import os
import re
import sys
from pathlib import Path

LINE = re.compile(r'^\s*user_pref\(\s*"([^"]+)"\s*,\s*(.+?)\s*\)\s*;\s*$')

# name: (default of Firefox ESR 153, value that Kuytu shipped). None: Firefox has no default, the
# preference does nothing in this version, or it is fixed now.
NORMAL = {
    "app.normandy.enabled": (None, False),
    "app.shield.optoutstudies.enabled": (None, False),
    "browser.aboutwelcome.enabled": (True, False),
    "browser.altClickSave": (False, True),
    "browser.ctrlTab.recentlyUsedOrder": (None, True),
    "browser.newtabpage.enabled": (True, True),
    "browser.preferences.config_warning.warningSafeBrowsing.dismissed": (False, True),
    "browser.safebrowsing.downloads.enabled": (None, False),
    "browser.safebrowsing.downloads.remote.enabled": (None, False),
    "browser.safebrowsing.malware.enabled": (None, False),
    "browser.safebrowsing.phishing.enabled": (None, False),
    "browser.search.suggest.enabled": (None, False),
    "browser.shell.checkDefaultBrowser": (True, False),
    "browser.startup.homepage": (None, "about:home"),
    "browser.startup.page": (1, 3),
    "browser.tabs.groups.alternateMenu": (False, True),
    "browser.tabs.groups.enabled": (True, True),
    "browser.tabs.groups.smart.enabled": (True, False),
    "browser.tabs.groups.smart.userEnabled": (True, False),
    "browser.tabs.insertAfterCurrent": (False, True),
    "browser.tabs.loadInBackground": (True, True),
    "browser.tabs.warnOnClose": (False, True),
    "browser.tabs.warnOnCloseOtherTabs": (True, True),
    "browser.uidensity": (None, 0),
    "browser.urlbar.suggest.searches": (None, False),
    "browser.urlbar.trimURLs": (True, True),
    "cookiebanners.service.mode": (0, 1),
    "cookiebanners.service.mode.privateBrowsing": (0, 1),
    "intl.locale.requested": (None, ""),
    "nimbus.rollouts.enabled": (None, False),
    "permissions.isolateBy.userContext": (False, True),
    "privacy.donottrackheader.enabled": (False, True),
    "privacy.fingerprintingProtection": (False, True),
    "privacy.globalprivacycontrol.enabled": (False, True),
    "privacy.trackingprotection.enabled": (False, True),
    "privacy.userContext.enabled": (True, True),
    "privacy.userContext.ui.enabled": (True, True),
    "sidebar.revamp": (False, True),
    "sidebar.verticalTabs.dragToPinPromo.dismissed": (False, True),
    "sidebar.visibility": ("always-show", "hide-sidebar"),
    "toolkit.legacyUserProfileCustomizations.stylesheets": (False, True),
    "toolkit.telemetry.enabled": (None, False),
    "ui.context_menus.after_mouseup": (False, True),
}
# Here the default of Kuytu is the one of Firefox, so a value that the user had taken back needs no line.
MODES = {
    "normal": NORMAL,
    "strict": NORMAL | {name: (None, value) for name, value in {
        "browser.search.suggest.enabled": False,
        "browser.urlbar.suggest.searches": False,
        "dom.battery.enabled": False,
        "dom.security.https_only_mode": True,
        "geo.enabled": False,
        "intl.accept_languages": "en-US, en",
        "media.peerconnection.ice.default_address_only": True,
        "media.peerconnection.ice.no_host": True,
        "network.cookie.cookieBehavior": 5,
        "privacy.exposeContentTitleInWindow": False,
        "privacy.exposeContentTitleInWindow.pbm": False,
        "privacy.partition.network_state": True,
        "privacy.resistFingerprinting": True,
        "privacy.spoof_english": 2,
        "privacy.trackingprotection.pbmode.enabled": True,
    }.items()},
    "pentest": NORMAL | {"network.proxy.allow_hijacking_localhost": (None, True)},
}
# Kuytu shipped "browser.ctrlTab.recentlyUsedOrder", which Firefox does not know, so Ctrl+Tab went from
# left to right. It stays that way in a profile that is used to it.
NEVER_WORKED = {"browser.ctrlTab.sortByRecentlyUsed": False}


def names_in(text: str) -> set[str]:
    return {match[1] for line in text.splitlines() if (match := LINE.match(line))}


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8") if path.exists() else ""


def replace(path: Path, text: str) -> None:
    """Write the file at once, so that an interruption never leaves half of it."""
    new = path.with_name(f"{path.name}.kuytu-new")
    new.write_text(text, encoding="utf-8")
    try:
        os.chmod(new, path.stat().st_mode & 0o777 if path.exists() else 0o600)
    except OSError:
        pass
    os.replace(new, path)


def in_use(profile: Path) -> bool:
    """Whether a browser runs with this profile. It would write its own prefs.js over the new one."""
    if fcntl is None:
        # Windows Firefox holds an exclusive lock on parent.lock while the profile is open.
        lock_path = profile / "parent.lock"
        if not lock_path.exists():
            return False
        try:
            import msvcrt

            with open(lock_path, "r+b") as lock:
                msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
                msvcrt.locking(lock.fileno(), msvcrt.LK_UNLCK, 1)
        except FileNotFoundError:
            return False
        except OSError:
            return True
        return False
    try:
        with open(profile / ".parentlock", "r+") as lock:
            fcntl.lockf(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except FileNotFoundError:
        return False
    except OSError:
        return True
    return False


def is_shipped(line: str, table: dict, shipped_lines: set[str]) -> bool:
    if line in shipped_lines:
        return True
    match = LINE.match(line)
    if not match or match[1] not in table:
        return False
    try:
        value = json.loads(match[2])
    except ValueError:
        return False
    return type(value) is type(table[match[1]][1]) and value == table[match[1]][1]


def move(profile: Path, mode: str) -> None:
    table = MODES[mode]
    user = profile / "user.js"
    prefs = profile / "prefs.js"
    shipped = read(profile / ".kuytu-shipped/user.js")
    old = read(user)
    # A blank line or a brace of the user is no line of Kuytu.
    shipped_lines = {line for line in shipped.splitlines() if line.strip().startswith(("//", "user_pref("))}
    own = [line for line in old.splitlines() if not is_shipped(line, table, shipped_lines)]

    # A profile that was only created by the installer has no prefs.js and starts like a new one.
    if prefs.exists():
        text = read(prefs)
        known = names_in(text) | names_in("\n".join(own))
        had = names_in(shipped) | names_in(old)
        gone_back = {name: table[name][0] for name in sorted(had & table.keys())
                     if table[name][0] is not None and table[name][0] != table[name][1]}
        values = {name: value for name, value in (gone_back | NEVER_WORKED).items() if name not in known}
        if values:
            lines = "".join(f"user_pref({json.dumps(name)}, {json.dumps(value)});\n" for name, value in values.items())
            replace(prefs, text + ("" if text.endswith("\n") else "\n") + lines)

    keep = profile / ".kuytu-shipped"
    keep.mkdir(exist_ok=True)
    os.replace(user, keep / "user-before-0.7.js")
    (keep / "user.js").unlink(missing_ok=True)
    if names_in("\n".join(own)):
        user.write_text("\n".join(own).strip("\n") + "\n", encoding="utf-8")


if __name__ == "__main__":
    if len(sys.argv) != 3 or sys.argv[2] not in MODES:
        raise SystemExit("usage: kuytu_profile_move.py PROFILE normal|strict|pentest")
    if in_use(Path(sys.argv[1])):
        raise SystemExit("Kuytu: this profile is open. Its settings are moved at the next start.")
    if (Path(sys.argv[1]) / "user.js").exists():
        move(Path(sys.argv[1]), sys.argv[2])
