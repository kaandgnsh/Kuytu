# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""The companion daemon must remain usable when mitmproxy is not installed."""

import pathlib
import subprocess
import sys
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
        completed = subprocess.run(
            [sys.executable, "-c", script, str(DAEMON_DIR)],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(
            completed.returncode,
            0,
            msg=completed.stdout + completed.stderr,
        )


if __name__ == "__main__":
    unittest.main()
