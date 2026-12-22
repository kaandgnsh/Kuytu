# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
import json, os, pathlib, sys, tempfile, unittest
ROOT=pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"scripts"))
from render_native_host import render_manifest, write_manifest

class NativeHostManifestTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.root=pathlib.Path(self.temp.name)
        self.daemon=self.root/"kuytu_daemon.py"
        self.daemon.write_text("#!/usr/bin/env python3\\n",encoding="utf-8")
        self.daemon.chmod(0o700)
        self.template=ROOT/"daemon"/"org.kuytu.daemon.json"
    def tearDown(self):
        self.temp.cleanup()
    def test_template_renders_absolute_executable_path(self):
        data=render_manifest(self.template,self.daemon)
        self.assertEqual(data["name"],"org.kuytu.daemon")
        self.assertEqual(data["type"],"stdio")
        self.assertEqual(data["path"],str(self.daemon.resolve()))
        self.assertEqual(data["allowed_extensions"],["kuytu@kuytu.local"])
    def test_manifest_write_is_atomic_private_json(self):
        output=self.root/"native-messaging-hosts"/"org.kuytu.daemon.json"
        write_manifest(output,render_manifest(self.template,self.daemon))
        data=json.loads(output.read_text(encoding="utf-8"))
        self.assertEqual(data["path"],str(self.daemon.resolve()))
        self.assertEqual(os.stat(output).st_mode&0o777,0o600)
    def test_non_executable_or_missing_daemon_is_rejected(self):
        self.daemon.chmod(0o600)
        with self.assertRaises(ValueError): render_manifest(self.template,self.daemon)
        with self.assertRaises(ValueError): render_manifest(self.template,self.root/"missing")
    def test_template_identity_must_match(self):
        bad=self.root/"bad.json"
        bad.write_text(json.dumps({"name":"other.host","type":"stdio","path":"@KUYTU_DAEMON_PATH@","allowed_extensions":["kuytu@kuytu.local"]}),encoding="utf-8")
        with self.assertRaises(ValueError): render_manifest(bad,self.daemon)

if __name__=="__main__": unittest.main()
