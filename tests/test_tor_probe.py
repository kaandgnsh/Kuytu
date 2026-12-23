# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import pathlib
import sys
import unittest
from unittest.mock import MagicMock, patch

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "daemon"))
from kuytu_daemon import socks5_probe  # noqa: E402


class Socks5ProbeTests(unittest.TestCase):
    def make_socket(self, replies):
        fake = MagicMock()
        fake.__enter__ = Mock(return_value=fake)
        fake.__exit__ = Mock(return_value=False)
        fake.recv.side_effect = replies
        return fake

    def test_accepts_socks5_no_auth_greeting(self):
        fake = self.make_socket([b"\\x05\\x00"])
        with patch("kuytu_daemon.socket.create_connection", return_value=fake):
            self.assertTrue(socks5_probe("127.0.0.1", 9050))
        fake.sendall.assert_called_once_with(b"\\x05\\x02\\x00\\x02")

    def test_accepts_socks5_username_password_negotiation(self):
        fake = self.make_socket([b"\\x05\\x02", b"\\x01\\x00"])
        with patch("kuytu_daemon.socket.create_connection", return_value=fake):
            self.assertTrue(socks5_probe("127.0.0.1", 9050))
        self.assertEqual(fake.sendall.call_count, 2)
        self.assertIn(b"kuytu-health", fake.sendall.call_args_list[1].args[0])

    def test_rejects_non_socks_service_and_no_acceptable_auth(self):
        for reply in (b"HTTP", b"\\x05\\xff"):
            fake = self.make_socket([reply[:2]])
            with patch("kuytu_daemon.socket.create_connection", return_value=fake):
                self.assertFalse(socks5_probe("127.0.0.1", 9050))

    def test_rejects_failed_username_password_auth(self):
        fake = self.make_socket([b"\\x05\\x02", b"\\x01\\x01"])
        with patch("kuytu_daemon.socket.create_connection", return_value=fake):
            self.assertFalse(socks5_probe("127.0.0.1", 9050))


if __name__ == "__main__":
    unittest.main()
