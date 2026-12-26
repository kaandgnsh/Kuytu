import fcntl
import importlib.util
import os
import pathlib
import subprocess
import tarfile
import tempfile
import unittest
from unittest import mock

ROOT = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("kuytu_update", ROOT / "scripts/kuytu_update.py")
update = importlib.util.module_from_spec(spec)
spec.loader.exec_module(update)


class UpdateTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.tmp = pathlib.Path(directory.name)
        self.root = self.tmp / "kuytu"
        self.key = self.tmp / "key"
        subprocess.run(["ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-f", self.key], check=True)
        public = " ".join(self.key.with_suffix(".pub").read_text().split()[:2])
        self.signers = f'kuytu-release namespaces="kuytu-update" {public}\n'
        self.make_tree(self.root, "1.0.0")

    def make_tree(self, root, version):
        (root / "app").mkdir(parents=True, exist_ok=True)
        (root / "app/firefox").write_text(version)
        (root / "app/firefox").chmod(0o755)
        (root / "runtime/gecko/update").mkdir(parents=True)
        (root / "runtime/gecko/VERSION").write_text(version + "\n")
        (root / "runtime/gecko/update/allowed_signers").write_text(self.signers)

    def release(self, version, key=None):
        name = f"Kuytu-{version}"
        self.make_tree(self.tmp / name, version)
        archive = self.tmp / f"{name}.tar.gz"
        with tarfile.open(archive, "w:gz") as bundle:
            bundle.add(self.tmp / name, name)
        subprocess.run(["ssh-keygen", "-q", "-Y", "sign", "-f", key or self.key, "-n", "kuytu-update", archive],
                       check=True, capture_output=True)
        return archive, self.tmp / f"{name}.tar.gz.sig"

    def installed(self):
        return (self.root / "app/firefox").read_text()

    def test_signed_update_installs_and_rolls_back(self):
        self.assertEqual(update.stage(self.root, *self.release("1.1.0")), "1.1.0")
        self.assertEqual(self.installed(), "1.0.0")
        self.assertEqual(update.apply(self.root), "1.1.0")
        self.assertEqual(self.installed(), "1.1.0")
        self.assertIsNone(update.apply(self.root))
        self.assertEqual(update.apply(self.root, "previous"), "1.0.0")
        self.assertEqual(self.installed(), "1.0.0")

    def test_optional_security_tools_stay_where_they_are_installed(self):
        for part in ("Kuytu-1.1.0/security", "Kuytu-1.1.0/runtime/daemon", "Kuytu-1.2.0/security", "Kuytu-1.2.0/runtime/daemon"):
            (self.tmp / part).mkdir(parents=True)
        for version in ("1.1.0", "1.2.0"):
            (self.tmp / f"Kuytu-{version}/security/tool_jobs.py").write_text(version)
        installed = self.root / "runtime/daemon/tool_jobs.py"
        update.stage(self.root, *self.release("1.1.0"))
        update.apply(self.root)
        self.assertFalse(installed.exists())
        installed.write_text("1.1.0")
        update.stage(self.root, *self.release("1.2.0"))
        update.apply(self.root)
        self.assertEqual(installed.read_text(), "1.2.0")

    def test_changed_foreign_or_old_archives_are_refused(self):
        archive, signature = self.release("1.1.0")
        archive.write_bytes(archive.read_bytes() + b"x")
        with self.assertRaisesRegex(update.UpdateError, "imzası"):
            update.stage(self.root, archive, signature)
        other = self.tmp / "other"
        subprocess.run(["ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-f", other], check=True)
        with self.assertRaisesRegex(update.UpdateError, "imzası"):
            update.stage(self.root, *self.release("1.2.0", other))
        with self.assertRaisesRegex(update.UpdateError, "yeni değil"):
            update.stage(self.root, *self.release("0.9.0"))
        self.assertFalse((self.root / "next").exists())

    def test_running_browser_blocks_the_swap(self):
        update.stage(self.root, *self.release("1.1.0"))
        with (self.root / ".lock").open("a") as lock:
            fcntl.flock(lock, fcntl.LOCK_SH)
            with self.assertRaisesRegex(update.UpdateError, "pencerelerini"):
                update.apply(self.root)
        self.assertEqual(self.installed(), "1.0.0")

    def test_failed_swap_restores_the_installed_version(self):
        update.stage(self.root, *self.release("1.1.0"))
        rename = pathlib.Path.rename

        def failing(path, target):
            if path == self.root / "next/runtime":
                raise OSError("disk")
            return rename(path, target)

        with mock.patch.object(pathlib.Path, "rename", failing), self.assertRaises(OSError):
            update.apply(self.root)
        self.assertEqual(self.installed(), "1.0.0")
        self.assertEqual(update.installed_version(self.root), "1.0.0")

    def test_mode_defaults_to_off_and_makes_no_request(self):
        with mock.patch.dict(os.environ, {"XDG_CONFIG_HOME": str(self.tmp)}):
            self.assertEqual(update.read_settings()["mode"], "off")
            with mock.patch.object(update, "open_url", side_effect=AssertionError("network")):
                update.background(self.root)

    def test_plain_http_is_refused(self):
        with self.assertRaises(update.UpdateError):
            update.open_url("http://example.org/")


if __name__ == "__main__":
    unittest.main()
