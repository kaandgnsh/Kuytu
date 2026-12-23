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
            self.assertTrue(daemon.tor_start(port)["reachable"])
            self.assertIs(daemon.tor_proc, process, "a running Tor is used again")
            daemon.shutdown()
            process.wait(timeout=10)
            self.assertFalse(daemon.tor_status(port=port)["reachable"])


if __name__ == "__main__":
    unittest.main()
