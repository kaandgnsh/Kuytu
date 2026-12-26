import json
import pathlib
import sys
import tempfile
import zipfile
import unittest
from unittest.mock import patch, Mock

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from kuytu_cli import build_sign_command, build_web_ext_command, installed_web_ext_version, node_major_version, resolve_browser, resolve_web_ext_command, verify_mozilla_signed_xpi  # noqa: E402


class KuytuLauncherTests(unittest.TestCase):
    def test_web_ext_command_uses_argument_list_and_temp_install(self):
        command = build_web_ext_command(
            ["/usr/bin/web-ext"],
            pathlib.Path("/tmp/Kuytu extension"),
            "/usr/bin/librewolf",
            devtools=True,
            browser_console=True,
            firefox_profile="/home/user/.librewolf/Kuytu Profiles/Kuytu Pentest",
        )
        self.assertEqual(command[:2], ["/usr/bin/web-ext", "run"])
        self.assertIn("--source-dir", command)
        self.assertIn("/tmp/Kuytu extension", command)
        self.assertIn("--no-reload", command)
        self.assertIn("--devtools", command)
        self.assertIn("--browser-console", command)
        self.assertIn("--firefox-profile", command)
        self.assertIn("/home/user/.librewolf/Kuytu Profiles/Kuytu Pentest", command)

    def test_sign_command_uses_unlisted_channel_without_credentials_in_argv(self):
        command = build_sign_command(
            ["/usr/bin/web-ext"],
            pathlib.Path("/repo/extension"),
            pathlib.Path("/repo/dist"),
        )
        self.assertEqual(command[:2], ["/usr/bin/web-ext", "sign"])
        self.assertIn("--channel", command)
        self.assertIn("unlisted", command)
        self.assertNotIn("WEB_EXT_API_SECRET", " ".join(command))

    def test_explicit_browser_path_must_be_executable(self):
        with tempfile.TemporaryDirectory() as directory:
            candidate = pathlib.Path(directory) / "librewolf"
            candidate.write_text("#!/bin/sh\nexit 0\n", encoding="utf-8")
            candidate.chmod(0o755)
            self.assertEqual(resolve_browser(str(candidate)), str(candidate.resolve()))
            candidate.chmod(0o644)
            self.assertIsNone(resolve_browser(str(candidate)))

    @patch("kuytu_cli.subprocess.run")
    @patch("kuytu_cli.shutil.which", return_value="/usr/bin/node")
    def test_node_major_version_reads_node_runtime(self, _which, run):
        run.return_value = Mock(returncode=0, stdout="22\n", stderr="")
        self.assertEqual(node_major_version(), 22)
        run.assert_called_once()

    @patch("kuytu_cli.shutil.which", return_value=None)
    def test_node_major_version_reports_missing_runtime(self, _which):
        self.assertIsNone(node_major_version())

    @patch("kuytu_cli.subprocess.run")
    @patch("kuytu_cli.shutil.which", return_value="/usr/bin/web-ext")
    def test_installed_web_ext_version_parses_major(self, _which, run):
        run.return_value = Mock(returncode=0, stdout="10.2.1\n", stderr="")
        self.assertEqual(installed_web_ext_version(), (10, "10.2.1"))

    @patch("kuytu_cli.subprocess.run")
    @patch("kuytu_cli.shutil.which", return_value="/usr/bin/web-ext")
    def test_old_web_ext_is_rejected(self, _which, run):
        run.return_value = Mock(returncode=0, stdout="9.9.0\n", stderr="")
        self.assertIsNone(resolve_web_ext_command())

    @patch("kuytu_cli.shutil.which")
    def test_npx_fallback_uses_pinned_web_ext_ten(self, which):
        which.side_effect = lambda name: "/usr/bin/npx" if name == "npx" else None
        self.assertEqual(resolve_web_ext_command(use_npx=True), ["/usr/bin/npx", "--yes", "web-ext@10"])

    def test_signed_xpi_requires_mozilla_signature_manifest(self):
        with tempfile.TemporaryDirectory() as directory:
            package = pathlib.Path(directory) / "unsigned.xpi"
            with zipfile.ZipFile(package, "w") as archive:
                archive.writestr("manifest.json", json.dumps({
                    "version": "0.9.0",
                    "browser_specific_settings": {"gecko": {"id": "kuytu@kuytu.local"}}
                }))
            ok, detail = verify_mozilla_signed_xpi(package)
        self.assertFalse(ok)
        self.assertIn("signature", detail.lower())

    def test_signed_xpi_rejects_missing_rsa_block(self):
        with tempfile.TemporaryDirectory() as directory:
            package = pathlib.Path(directory) / "partial.xpi"
            with zipfile.ZipFile(package, "w") as archive:
                archive.writestr("manifest.json", json.dumps({
                    "version": "0.9.0",
                    "browser_specific_settings": {"gecko": {"id": "kuytu@kuytu.local"}}
                }))
                archive.writestr("META-INF/manifest.mf", "Manifest-Version: 1.0\\n")
                archive.writestr("META-INF/mozilla.sf", "Signature-Version: 1.0\\n")
            ok, detail = verify_mozilla_signed_xpi(package)
        self.assertFalse(ok)
        self.assertIn(".rsa", detail)

    def test_signed_xpi_accepts_mozilla_meta_inf_signature_files(self):
        with tempfile.TemporaryDirectory() as directory:
            package = pathlib.Path(directory) / "signed.xpi"
            with zipfile.ZipFile(package, "w") as archive:
                archive.writestr("manifest.json", json.dumps({
                    "version": "0.9.0",
                    "browser_specific_settings": {"gecko": {"id": "kuytu@kuytu.local"}}
                }))
                archive.writestr("META-INF/manifest.mf", "Manifest-Version: 1.0\n")
                archive.writestr("META-INF/mozilla.sf", "Signature-Version: 1.0\n")
                archive.writestr("META-INF/mozilla.rsa", b"signature")
            ok, detail = verify_mozilla_signed_xpi(package)
        self.assertTrue(ok)
        self.assertIn("mozilla.rsa", detail)

    @patch("kuytu_cli.os.access", return_value=True)
    @patch("kuytu_cli.Path.is_file", return_value=True)
    def test_explicit_librewolf_name_checks_native_package_paths(self, _is_file, _access):
        self.assertEqual(
            resolve_browser("librewolf", which=lambda _name: None),
            "/usr/bin/librewolf",
        )

    def test_flatpak_browser_is_not_advertised_as_supported(self):
        self.assertIsNone(resolve_browser("flatpak:io.gitlab.librewolf-community", which=lambda _name: None))

    def test_browser_name_resolves_through_path_lookup(self):
        self.assertEqual(resolve_browser("librewolf", which=lambda name: "/usr/bin/librewolf"), "/usr/bin/librewolf")
        self.assertIsNone(resolve_browser("missing", which=lambda _name: None))


if __name__ == "__main__":
    unittest.main()
