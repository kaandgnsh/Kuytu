import pathlib
import shutil
import socket
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "daemon"))
from kuytu_daemon import KuytuDaemon


@unittest.skipUnless(shutil.which("tor"), "tor is not installed")
class TorStartTests(unittest.TestCase):
    def test_own_tor_starts_and_stops_with_the_daemon(self):
        with socket.socket() as free:
            free.bind(("127.0.0.1", 0))
            port = free.getsockname()[1]
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            daemon = KuytuDaemon(state_dir=root / "state", data_dir=root / "data")
            self.assertTrue(daemon.tor_start(port)["reachable"])
            process = daemon.tor_proc
            self.assertIsInstance(daemon.tor_status(port=port)["bootstrap"], int)
            self.assertTrue(daemon.tor_start(port)["reachable"])
            self.assertIs(daemon.tor_proc, process, "a running Tor is used again")
            daemon.shutdown()
            process.wait(timeout=10)
            self.assertFalse(daemon.tor_status(port=port)["reachable"])
            self.assertTrue(daemon.tor_start(port)["reachable"], "it can start again")
            daemon.tor_stop()
            self.assertFalse(daemon.tor_status(port=port)["reachable"])
            self.assertEqual(daemon.tor_stop(), {"stopped": True})

    def test_a_tor_of_someone_else_is_not_stopped(self):
        with tempfile.TemporaryDirectory() as directory, socket.create_server(("127.0.0.1", 0)) as other:
            root = pathlib.Path(directory)
            daemon = KuytuDaemon(state_dir=root / "state", data_dir=root / "data")
            port = other.getsockname()[1]
            daemon.tor_start(port)
            self.assertIsNone(daemon.tor_proc)
            daemon.tor_stop()
            self.assertTrue(daemon.connection_probe({"type": "http", "host": "127.0.0.1", "port": port})["reachable"])
            self.assertIsNone(daemon.tor_status(port=port)["bootstrap"])


if __name__ == "__main__":
    unittest.main()
