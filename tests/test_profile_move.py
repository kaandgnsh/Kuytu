"""Profiles of Kuytu 0.6 move to switches that the user can change, without losing a value."""
from __future__ import annotations

import fcntl
import json
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts/kuytu_profile_move.py"
sys.path.insert(0, str(ROOT / "scripts"))
import kuytu_profile_move as mover  # noqa: E402

# What 0.6 wrote into the profiles, with comments as they were.
USER_JS = """// Conservative defaults for the first independent Kuytu profile.
user_pref("browser.shell.checkDefaultBrowser", false);
user_pref("browser.newtabpage.enabled", true);
// Menus follow the system language (Turkish and English are included).
user_pref("intl.locale.requested", "");
user_pref("toolkit.telemetry.enabled", false);
user_pref("browser.tabs.insertAfterCurrent", true);
user_pref("browser.ctrlTab.recentlyUsedOrder", true);
user_pref("sidebar.visibility", "hide-sidebar");
user_pref("browser.startup.page", 3);
user_pref("cookiebanners.service.mode", 1);
user_pref("privacy.donottrackheader.enabled", true);
user_pref("privacy.trackingprotection.enabled", true);
"""
STRICT_JS = """// Initial strict profile.
user_pref("privacy.resistFingerprinting", true);
user_pref("network.cookie.cookieBehavior", 5);
user_pref("geo.enabled", false);
user_pref("dom.security.https_only_mode", true);
user_pref("privacy.spoof_english", 2);
"""
PENTEST_JS = 'user_pref("network.proxy.allow_hijacking_localhost", true);\n'
SHIPPED = {"normal": USER_JS, "strict": USER_JS + STRICT_JS, "pentest": USER_JS + PENTEST_JS}


def product_defaults() -> dict:
    text = (ROOT / "gecko/branding/pref/kuytu.js").read_text(encoding="utf-8")
    return {name: json.loads(value) for name, value in re.findall(r'^pref\("([^"]+)", (.+?)(?:, locked)?\);', text, re.M)}


class ProfileMoveTests(unittest.TestCase):
    def setUp(self) -> None:
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.profile = Path(folder.name)

    def old_profile(self, mode: str, changed: dict | None = None, user: str | None = None, shipped: bool = True) -> dict:
        """Write a profile as 0.6 left it. `changed`: what the user set after the last start."""
        values = {**self.values(SHIPPED[mode]), **(changed or {})}
        # Firefox leaves out what equals its own default.
        firefox = {name: default for name, (default, _) in mover.MODES[mode].items()}
        firefox |= {"geo.enabled": True, "network.cookie.cookieBehavior": 5, "privacy.resistFingerprinting": False, "dom.security.https_only_mode": False}
        lines = [f"user_pref({json.dumps(name)}, {json.dumps(value)});" for name, value in values.items() if firefox.get(name) != value]
        (self.profile / "prefs.js").write_text("// Mozilla User Preferences\n\n" + "\n".join(lines) + "\n", encoding="utf-8")
        (self.profile / "prefs.js").chmod(0o600)
        (self.profile / "user.js").write_text(SHIPPED[mode] if user is None else user, encoding="utf-8")
        if shipped:
            (self.profile / ".kuytu-shipped").mkdir(exist_ok=True)
            (self.profile / ".kuytu-shipped/user.js").write_text(SHIPPED[mode], encoding="utf-8")
        return values

    @staticmethod
    def values(text: str) -> dict:
        return {match[1]: json.loads(match[2]) for line in text.splitlines() if (match := mover.LINE.match(line))}

    def move(self, mode: str) -> dict:
        subprocess.run([sys.executable, SCRIPT, self.profile, mode], check=True)
        return self.now()

    def now(self) -> dict:
        """What the new Kuytu shows after its next start."""
        read = [self.profile / name for name in ("prefs.js", "user.js")]
        return product_defaults() | {k: v for path in read if path.exists() for k, v in self.values(path.read_text(encoding="utf-8")).items()}

    def test_untouched_profiles_keep_every_value(self) -> None:
        for mode in ("normal", "strict", "pentest"):
            with self.subTest(mode):
                values = self.old_profile(mode)
                now = self.move(mode)
                self.assertFalse((self.profile / "user.js").exists())
                for name, value in values.items():
                    # Firefox does not know these two, or locks them.
                    if name in ("browser.ctrlTab.recentlyUsedOrder", "toolkit.telemetry.enabled") or name not in now:
                        continue
                    self.assertEqual(now[name], value, name)
                self.assertIs(now["browser.ctrlTab.sortByRecentlyUsed"], False)

    def test_every_shipped_value_is_a_default_or_a_state_of_a_switch(self) -> None:
        defaults = product_defaults()
        features = (ROOT / "gecko/app/KuytuFeatures.sys.mjs").read_text(encoding="utf-8")
        for name, (firefox, shipped) in mover.NORMAL.items():
            if firefox is None or firefox == shipped:
                continue
            self.assertEqual(defaults.get(name), shipped, name)
        self.assertIs(defaults["browser.search.suggest.enabled"], False)
        # Without effect in this version of Firefox, or fixed for every window.
        idle = {"dom.battery.enabled", "privacy.partition.network_state", "privacy.exposeContentTitleInWindow.pbm"}
        for mode in ("strict", "pentest"):
            for name in mover.MODES[mode].keys() - mover.NORMAL.keys() - idle:
                self.assertIn(f'"{name}"', features, name)

    def test_a_choice_of_the_last_session_survives(self) -> None:
        changed = {"privacy.trackingprotection.enabled": False, "browser.startup.page": 1, "sidebar.visibility": "always-show",
                   "cookiebanners.service.mode": 2, "geo.enabled": True, "privacy.spoof_english": 1}
        self.old_profile("strict", changed)
        now = self.move("strict")
        for name in ("privacy.trackingprotection.enabled", "browser.startup.page", "sidebar.visibility", "cookiebanners.service.mode", "privacy.spoof_english"):
            self.assertEqual(now[name], changed[name], name)
        self.assertNotIn("geo.enabled", now, "the default of Firefox and of Kuytu")
        self.assertIs(now["privacy.resistFingerprinting"], True)
        self.assertEqual((self.profile / "prefs.js").stat().st_mode & 0o777, 0o600)

    def test_own_lines_of_user_js_stay(self) -> None:
        own = '/* mine\n   too */\nuser_pref("browser.startup.page", 1);\nuser_pref("my.own", "a // b");\n'
        user = SHIPPED["normal"].replace('user_pref("browser.startup.page", 3);\n', "").replace(
            'user_pref("privacy.donottrackheader.enabled", true);\n', "") + own
        self.old_profile("normal", {"browser.startup.page": 1, "privacy.donottrackheader.enabled": False}, user=user)
        now = self.move("normal")
        self.assertEqual((self.profile / "user.js").read_text(encoding="utf-8"), own)
        self.assertEqual((self.profile / ".kuytu-shipped/user-before-0.7.js").read_text(encoding="utf-8"), user)
        self.assertEqual([now["browser.startup.page"], now["my.own"]], [1, "a // b"])
        # The user had deleted this line, so Firefox decided.
        self.assertIs(now["privacy.donottrackheader.enabled"], False)

    def test_a_profile_from_before_the_shipped_copies(self) -> None:
        self.old_profile("normal", shipped=False)
        self.move("normal")
        self.assertFalse((self.profile / "user.js").exists())

    def test_a_profile_that_never_ran_starts_like_a_new_one(self) -> None:
        self.old_profile("strict")
        (self.profile / "prefs.js").unlink()
        self.move("strict")
        self.assertFalse((self.profile / "user.js").exists() or (self.profile / "prefs.js").exists())

    def test_an_open_profile_waits(self) -> None:
        self.old_profile("normal")
        with open(self.profile / ".parentlock", "w") as lock:
            fcntl.lockf(lock, fcntl.LOCK_EX)
            done = subprocess.run([sys.executable, SCRIPT, self.profile, "normal"], capture_output=True, text=True)
            self.assertEqual(done.returncode, 1)
            self.assertIn("open", done.stderr)
            self.assertEqual((self.profile / "user.js").read_text(encoding="utf-8"), USER_JS)


if __name__ == "__main__":
    unittest.main()
