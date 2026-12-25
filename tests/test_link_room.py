"""The room for a suspicious link: which links it takes and what its browser can see."""

from __future__ import annotations

import pathlib
import sys
import tempfile
import unittest
from unittest import mock

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "daemon"))

import link_room  # noqa: E402


class LinkRoomTests(unittest.TestCase):
    def test_links(self):
        for given, expected in {"example.com": "https://example.com/", " http://a.example:8080/x?y=1#z ": "http://a.example:8080/x?y=1#z",
                                "https://user:secret@a.example/": "https://a.example/", "https://ağ.example/": "https://xn--a-eja.example/", "http://[2606:4700::1111]/": "http://[2606:4700::1111]/"}.items():
            self.assertEqual(link_room.check_link(given), expected)
        for wrong in ("", None, "file:///etc/passwd", "javascript:alert(1)", "about:config", "chrome://browser/", "https://", "https://a b.example/", "https://a.example/\nx", "http://a.example:99999/", "x" * 5000):
            with self.subTest(link=wrong), self.assertRaises(ValueError):
                link_room.check_link(wrong)

    def test_the_browser_sees_no_folder_of_the_user(self):
        program = pathlib.Path("/home/someone/.local/share/kuytu/app/firefox")
        command = link_room.sandbox(program, pathlib.Path("/tmp/room-x"))
        bound = [command[index + 2] for index, part in enumerate(command) if part in {"--bind", "--ro-bind", "--ro-bind-try"}]
        self.assertEqual([target for target in bound if not target.startswith(("/usr", "/etc/", "/lib", "/bin", "/sbin"))], [str(program.parent), "/tmp/profile"])
        self.assertIn("--clearenv", command)
        self.assertIn("--unshare-all", command)
        shown = " ".join(command)
        for name in ("WAYLAND", "DISPLAY", "DBUS", "XDG_RUNTIME_DIR", "/run/user", "/dev/dri", "/dev/video"):
            self.assertNotIn(name, shown)
        self.assertLess(command.index("/home"), command.index(str(program.parent)))

    def test_nothing_opens_without_the_sandbox_or_a_choice(self):
        daemon = mock.Mock()
        with mock.patch.object(link_room, "visit", side_effect=AssertionError("must not open")):
            with mock.patch.object(link_room.shutil, "which", return_value=None), self.assertRaisesRegex(RuntimeError, "bubblewrap"):
                link_room.open_room(daemon, {"url": "https://a.example/", "route": "direct"})
            with self.assertRaisesRegex(ValueError, "Choose the connection"):
                link_room.open_room(daemon, {"url": "https://a.example/"})
            with mock.patch.object(link_room.shutil, "which", return_value="/usr/bin/bwrap"), self.assertRaisesRegex(RuntimeError, "Tor"):
                link_room.open_room(daemon, {"url": "https://a.example/", "route": "tor"})
        daemon.tor_start.assert_not_called()  # It would go around the bridges of the user.
        background = (ROOT / "extension/background.js").read_text(encoding="utf-8")
        self.assertRegex(background, r"'room_open' && msg\.params\?\.route === 'tor'\) \{\s+//[^\n]*\n\s+return refreshTorHealth\(true\)")

    def test_program_of_the_browser(self):
        with tempfile.TemporaryDirectory() as folder:
            program = pathlib.Path(folder) / "firefox"
            program.write_text("")
            (program.parent / "application.ini").write_text("")
            with mock.patch.dict(link_room.os.environ, {"KUYTU_FIREFOX_BIN": str(program)}):
                self.assertEqual(link_room.browser_program(), program.resolve())
        with mock.patch.dict(link_room.os.environ, {"KUYTU_FIREFOX_BIN": ""}), self.assertRaises(RuntimeError):
            link_room.browser_program()


if __name__ == "__main__":
    unittest.main()
