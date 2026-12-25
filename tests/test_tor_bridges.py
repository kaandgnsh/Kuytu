import os
import pathlib
import shutil
import socket
import sys
import tempfile
import time
import unittest
from unittest import mock

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "daemon"))
import tor_bridges
from kuytu_daemon import KuytuDaemon

PRINT = "0123456789ABCDEF0123456789ABCDEF01234567"
OBFS4 = f"obfs4 198.51.100.7:443 {PRINT} cert=AbC+/x iat-mode=0"

# Speaks the client side of the pluggable transport protocol and writes down what Tor asks for.
TRANSPORT = """#!/usr/bin/env python3
import os, pathlib, socket
server = socket.create_server(("127.0.0.1", 0))
print("VERSION 1", flush=True)
for name in os.environ["TOR_PT_CLIENT_TRANSPORTS"].split(","):
    print(f"CMETHOD {name} socks5 127.0.0.1:{server.getsockname()[1]}", flush=True)
print("CMETHODS DONE", flush=True)
while True:
    client, _address = server.accept()
    client.recv(300); client.sendall(b"\\5\\2")
    login = client.recv(600); client.sendall(b"\\1\\0")
    request = client.recv(300)
    port = int.from_bytes(request[8:10], "big")
    line = f"{socket.inet_ntoa(request[4:8])}:{port} {login[2:].decode(errors='replace')}"
    with open(pathlib.Path(__file__).with_name("asked"), "a") as log:
        log.write(line + "\\n")
    client.close()
"""


class BridgeLineTests(unittest.TestCase):
    def test_lines_are_cleaned(self):
        text = f"# from the web page\n\n  Bridge {OBFS4.replace('ABC', 'abc')}  \n{OBFS4}\n198.51.100.8:9001\n[2001:DB8::1]:443 {PRINT}\n"
        self.assertEqual(tor_bridges.parse(text), [
            ("obfs4", OBFS4), (None, "198.51.100.8:9001"), (None, f"[2001:db8::1]:443 {PRINT}"),
        ])

    def test_the_line_for_snowflake_is_valid(self):
        self.assertEqual(tor_bridges.bridges_for({"mode": "snowflake"}), [("snowflake", tor_bridges.SNOWFLAKE)])

    def test_wrong_lines_are_named(self):
        for text, line, reason in [
            ("", 0, "empty"), ("# nothing", 0, "empty"),
            (f"{OBFS4}\nmeek 1.2.3.4:5 url=x", 2, "transport"),
            ("obfs4", 1, "address"), ("bridge", 1, "address"), ("example.org:443", 1, "address"), ("1.2.3.4", 1, "address"),
            ("1.2.3.4:0", 1, "address"), ("1.2.3.4:70000", 1, "address"), ("1.2.3:443", 1, "address"),
            ("0.0.0.0:443", 1, "address"), ("[::1:443", 1, "address"),
            ("1.2.3.4:443 0123", 1, "fingerprint"),
            (f"obfs4 1.2.3.4:443 {PRINT} iat-mode=0", 1, "arguments"), (f"obfs4 1.2.3.4:443 {PRINT} cert", 1, "arguments"),
            (f"1.2.3.4:443 {PRINT} cert=a", 1, "arguments"), ("obfs4 1.2.3.4:443 cert=" + "a" * 600, 1, "arguments"),
            (f"{OBFS4} # x", 1, "characters"), (f"{OBFS4} x=\\", 1, "characters"), (f'{OBFS4} x="', 1, "characters"),
            (f"{OBFS4} x=\u00e7", 1, "characters"), (f"{OBFS4}\tx=1", 1, "characters"), (f"{OBFS4} x=\0", 1, "characters"),
            ("\n".join(f"1.2.3.4:{port}" for port in range(1, 60)), 51, "count"),
        ]:
            with self.subTest(text=text[:80]), self.assertRaises(tor_bridges.BridgeError) as caught:
                tor_bridges.parse(text)
            self.assertEqual((caught.exception.line, caught.exception.reason), (line, reason))

    def test_no_line_can_add_a_setting(self):
        """Every separator that some program could take for a new line."""
        for separator in ("\n", "\r", "\r\n", "\v", "\f", "\x1c", "\x85", "\u2028"):
            with self.subTest(separator=separator), self.assertRaises(tor_bridges.BridgeError):
                tor_bridges.parse(f"{OBFS4}{separator}Socks5Proxy 1.2.3.4:5")
        text = tor_bridges.torrc(tor_bridges.parse(OBFS4), {"obfs4": "/usr/bin/lyrebird"})
        self.assertEqual(text, f"UseBridges 1\nClientTransportPlugin obfs4 exec /usr/bin/lyrebird\nBridge {OBFS4}\n")

    def test_programs(self):
        bridges = tor_bridges.parse(f"{OBFS4}\n{tor_bridges.SNOWFLAKE}\n1.2.3.4:5")
        present = {"obfs4proxy": "/usr/bin/obfs4proxy", "lyrebird": "/home/a b/lyrebird"}
        with mock.patch.object(tor_bridges.shutil, "which", present.get):
            self.assertEqual(tor_bridges.find_programs(bridges), ({"obfs4": "/usr/bin/obfs4proxy"}, ["snowflake"]))


class BridgeTorTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = pathlib.Path(folder.name)
        self.daemon = KuytuDaemon(state_dir=self.root / "state", data_dir=self.root / "data")
        self.addCleanup(self.daemon.shutdown)

    def test_check(self):
        self.assertEqual(self.daemon.bridges_check({"mode": "own", "lines": "x"}), {"line": 1, "reason": "transport"})
        with mock.patch.object(tor_bridges.shutil, "which", lambda _name: None):
            self.assertEqual(self.daemon.bridges_check({"mode": "snowflake"}), {"count": 1, "missing": ["snowflake"]})

    def test_a_missing_program_stops_tor(self):
        with mock.patch.object(tor_bridges.shutil, "which", lambda _name: None):
            status = self.daemon.tor_start_bridges({"mode": "snowflake"})
        self.assertEqual((status["reachable"], status["missing"], self.daemon.tor_proc), (False, ["snowflake"], None))

    @unittest.skipUnless(shutil.which("tor"), "tor is not installed")
    def test_tor_reaches_the_bridge_only_through_the_transport(self):
        program = self.root / "bin" / "lyrebird"
        program.parent.mkdir()
        program.write_text(TRANSPORT)
        program.chmod(0o755)
        with (socket.create_server(("127.0.0.1", 0)) as bridge, socket.create_server(("127.0.0.1", 0)) as other,
              mock.patch.dict(os.environ, {"PATH": f"{program.parent}:{os.environ['PATH']}"})):
            address = f"127.0.0.1:{bridge.getsockname()[1]}"
            settings = {"mode": "own", "lines": f"obfs4 {address} {PRINT} cert=AbC iat-mode=0"}
            status = self.daemon.tor_start_bridges(settings)
            self.assertTrue(status["reachable"], status)
            self.assertNotIn(status["port"], (9050, 9150))
            process = self.daemon.tor_proc
            self.assertIs(process, self.daemon.tor_start_bridges(settings) and self.daemon.tor_proc, "the same settings keep it running")
            asked = program.with_name("asked")
            deadline = time.monotonic() + 20
            while not asked.exists() and time.monotonic() < deadline:
                time.sleep(0.2)
            self.assertIn(address, asked.read_text())
            self.assertIn("cert=AbC", asked.read_text())
            bridge.settimeout(0.5)
            with self.assertRaises(TimeoutError):
                bridge.accept()

            # Other lines need a new start; the plain Tor needs the bridges gone.
            self.daemon.tor_start_bridges({"mode": "own", "lines": f"127.0.0.1:{other.getsockname()[1]}"})
            self.assertIsNot(self.daemon.tor_proc, process)
            self.assertIsNotNone(process.poll())
            bridged = self.daemon.tor_proc
            self.daemon.tor_start(other.getsockname()[1])
            self.assertIsNotNone(bridged.poll())


if __name__ == "__main__":
    unittest.main()
