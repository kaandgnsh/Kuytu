# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""The companion daemon must remain usable when mitmproxy is not installed."""

import os
import pathlib
import subprocess
import sys
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
DAEMON_DIR = ROOT / "daemon"


class OptionalProxyDependencyTests(unittest.TestCase):
    def test_proxy_addon_module_imports_without_mitmproxy(self):
        script = r'''
import importlib.abc
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(sys.argv[1])))

class BlockMitmproxy(importlib.abc.MetaPathFinder):
    def find_spec(self, fullname, path=None, target=None):
        if fullname == "mitmproxy" or fullname.startswith("mitmproxy."):
            raise ModuleNotFoundError("mitmproxy intentionally blocked by this test")
        return None

sys.meta_path.insert(0, BlockMitmproxy())
import proxy_addon
assert proxy_addon.http is None
assert isinstance(proxy_addon.SCHEMA_SQL, str)
'''
        with tempfile.TemporaryDirectory() as temp_dir:
            env = os.environ.copy()
            env["KUYTU_CAPTURE_DB"] = str(pathlib.Path(temp_dir) / "capture.db")
            env["KUYTU_PROXY_STATE"] = str(pathlib.Path(temp_dir) / "proxy_state.json")
            completed = subprocess.run(
                [sys.executable, "-c", script, str(DAEMON_DIR)],
                capture_output=True,
                text=True,
                check=False,
                env=env,
            )
        self.assertEqual(
            completed.returncode,
            0,
            msg=completed.stdout + completed.stderr,
        )

    def test_daemon_works_without_the_security_tools(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            root = pathlib.Path(temp_dir)
            for name in ("kuytu_daemon.py", "tor_bridges.py", "ai_bridge.py"):
                (root / name).write_bytes((DAEMON_DIR / name).read_bytes())
            script = r'''
import pathlib, sys
sys.path.insert(0, sys.argv[1])
import kuytu_daemon
daemon = kuytu_daemon.KuytuDaemon(pathlib.Path(sys.argv[1], "state"), pathlib.Path(sys.argv[1], "data"))
for command in ("ping", "power_status", "tor_status", "tor_stop", "ai_bridge_status"):
    assert daemon.handle({"id": 1, "cmd": command})["ok"], command
assert daemon.handle({"id": 1, "cmd": "connection_probe", "params": {"host": "127.0.0.1", "port": 1}})["ok"]
for command in ("scan_start", "proxy_status", "job_home", "room_open", "packages_home", "status"):
    reply = daemon.handle({"id": 1, "cmd": command})
    assert reply == {"ok": False, "id": 1, "error": "The security tools are not installed"}, reply
daemon.shutdown()
'''
            completed = subprocess.run([sys.executable, "-c", script, temp_dir], capture_output=True, text=True, check=False,
                                       env={**os.environ, "HOME": temp_dir})
        self.assertEqual(completed.returncode, 0, msg=completed.stdout + completed.stderr)


if __name__ == "__main__":
    unittest.main()
