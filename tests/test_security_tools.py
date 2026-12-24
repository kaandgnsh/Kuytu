# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Cross-distro tool discovery and loopback-only helper tests."""

import json
import pathlib
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "daemon"))
from kuytu_daemon import KuytuDaemon, read_installed_package_version
from lab_images import validate_catalog_document


class SecurityToolsTests(unittest.TestCase):
    def setUp(self):
        self.daemon = KuytuDaemon.__new__(KuytuDaemon)

    def test_tools_panel_wires_ssh_guides_and_copy_controls(self):
        sidebar_html = (ROOT / "extension" / "ui" / "sidebar.html").read_text(encoding="utf-8")
        sidebar_js = (ROOT / "extension" / "ui" / "sidebar.js").read_text(encoding="utf-8")
        manifest = (ROOT / "extension" / "manifest.json").read_text(encoding="utf-8")
        for element_id in ("security-ssh-alias", "security-ssh-probe",
                           "tool-assist-select", "tool-assist-preview",
                           "tool-assist-copy", "hydra-copy", "tools-install-copy"):
            self.assertIn('id="' + element_id + '"', sidebar_html)
        self.assertIn('id="lab-targets"', sidebar_html)
        self.assertIn("lab_target_list", sidebar_js)
        self.assertIn("ssh_environment_probe", sidebar_js)
        self.assertIn("previewToolAssist", sidebar_js)
        self.assertIn("copyHydraCommand", sidebar_js)
        self.assertIn('"message_guard.js"', manifest)

    def test_inventory_has_expected_tool_families(self):
        result = self.daemon.tools_inventory()
        ids = {item["id"] for item in result["tools"]}
        self.assertIn("nmap", ids)
        self.assertIn("hydra", ids)
        self.assertIn("hashcat", ids)
        self.assertIn("nuclei", ids)
        self.assertIn(result["family"], {"debian", "arch", "other"})

    def test_debian_package_version_is_read_from_local_status_database(self):
        with tempfile.TemporaryDirectory() as temp:
            status = pathlib.Path(temp) / "status"
            status.write_text(
                "Package: nmap\nStatus: install ok installed\nVersion: 7.95+dfsg-1\n",
                encoding="utf-8",
            )
            self.assertEqual(
                read_installed_package_version("nmap", "debian", dpkg_status_path=status),
                "7.95+dfsg-1",
            )

    def test_arch_package_version_is_read_from_local_database(self):
        with tempfile.TemporaryDirectory() as temp:
            package_dir = pathlib.Path(temp) / "nmap-7.95-1"
            package_dir.mkdir()
            (package_dir / "desc").write_text(
                "%NAME%\nnmap\n\n%VERSION%\n7.95-1\n",
                encoding="utf-8",
            )
            self.assertEqual(
                read_installed_package_version("nmap", "arch", pacman_local_dir=pathlib.Path(temp)),
                "7.95-1",
            )

    def test_hydra_helper_is_loopback_only_and_preview_only(self):
        result = self.daemon.hydra_lab_helper({"host": "127.0.0.1", "service": "ssh", "port": 2222})
        self.assertTrue(result["preview_only"])
        self.assertEqual(result["port"], 2222)
        self.assertIn("LAB_USERNAME", result["command"])
        self.assertIn("/path/to/lab-wordlist.txt", result["command"])
        self.assertNotIn("subprocess", result)

    def test_hydra_http_post_form_preview_contains_module_placeholders(self):
        result = self.daemon.hydra_lab_helper({
            "host": "127.0.0.1", "service": "http-post-form", "port": 8080,
        })
        self.assertTrue(result["preview_only"])
        self.assertIn(
            "/login:username=^USER^&password=^PASS^:F=Invalid credentials",
            result["command"],
        )

    def test_hydra_helper_rejects_external_hosts(self):
        with self.assertRaises(PermissionError):
            self.daemon.hydra_lab_helper({"host": "example.com", "service": "ssh"})

    def test_hydra_helper_rejects_invalid_port_and_protocol(self):
        with self.assertRaises(ValueError):
            self.daemon.hydra_lab_helper({"host": "localhost", "service": "ssh", "port": 0})
        with self.assertRaises(ValueError):
            self.daemon.hydra_lab_helper({"host": "localhost", "service": "telnet"})


    def test_blackarch_missing_repository_is_reported_in_install_plan(self):
        inventory = {
            "supported": True, "family": "arch", "package_manager": "pacman",
            "blackarch_repo_configured": False,
            "tools": [{"id": "nmap", "package": "nmap", "installed": False}],
        }
        with mock.patch.object(self.daemon, "tools_inventory", return_value=inventory):
            result = self.daemon.tools_install_plan({"tools": ["nmap"]})
        self.assertEqual(result["command"][:3], ["sudo", "pacman", "-S"])
        self.assertTrue(result["warnings"])
        self.assertIn("BlackArch repository", result["warnings"][0])

    def test_ssh_probe_detects_blackarch_without_running_security_tools(self):
        fake_output = (
            "---KUYTU_OS_RELEASE---\n"
            'ID=blackarch\nPRETTY_NAME="BlackArch Linux"\n'
            "---KUYTU_TOOLS---\n"
            "nmap=/usr/bin/nmap\n"
        )
        completed = mock.Mock(returncode=0, stdout=fake_output, stderr="")
        with mock.patch("kuytu_daemon.shutil.which", return_value="/usr/bin/ssh"), \
             mock.patch("kuytu_daemon.subprocess.run", return_value=completed) as run:
            result = self.daemon.ssh_environment_probe({"alias": "blackarch-lab"})
            remote_command = run.call_args.args[0][-1]
            self.assertIn("-oStrictHostKeyChecking=yes", run.call_args.args[0])
            self.assertIn("-oProxyCommand=none", run.call_args.args[0])
            self.assertIn("-oForwardAgent=no", run.call_args.args[0])
            self.assertIn("-oProxyJump=none", run.call_args.args[0])
            self.assertIn("-oControlMaster=no", run.call_args.args[0])
            self.assertIs(run.call_args.kwargs["stdin"], subprocess.DEVNULL)
            self.assertIn("if found=$(command -v", remote_command)
        self.assertEqual(result["family"], "arch")
        self.assertEqual(result["package_manager"], "pacman")
        self.assertEqual(result["tools"]["nmap"], "/usr/bin/nmap")
        self.assertEqual(result["host_key_policy"], "StrictHostKeyChecking=yes")
        shell_probe = subprocess.run(
            ["sh", "-c", remote_command], capture_output=True, text=True, timeout=5,
        )
        self.assertEqual(shell_probe.returncode, 0, shell_probe.stderr)
        self.assertIn("---KUYTU_OS_RELEASE---", shell_probe.stdout)
        self.assertIn("---KUYTU_TOOLS---", shell_probe.stdout)
        self.assertIn("inventory-only", result["execution"])

    def test_ssh_probe_rejects_shell_injection_in_alias(self):
        for alias in ("lab; id", "-oProxyCommand=evil", "lab name"):
            with self.assertRaises(ValueError):
                self.daemon.ssh_environment_probe({"alias": alias})

    def test_tool_assistant_returns_reviewable_preview_only_examples(self):
        for tool in ("nmap", "ffuf", "sqlmap", "nuclei", "john", "hashcat", "clamav"):
            result = self.daemon.tool_assist({"tool": tool})
            self.assertTrue(result["preview_only"])
            self.assertTrue(result["command"])
            self.assertIn("komutu çalıştırmaz", result["warning"])

    def test_masscan_guide_does_not_generate_a_loopback_scan(self):
        result = self.daemon.tool_assist({"tool": "masscan"})
        self.assertEqual(result["mode"], "documentation-only")
        self.assertEqual(result["command"], ["masscan", "--help"])

    def test_tool_assistant_covers_gui_and_passive_tools(self):
        for tool in ("wireshark", "burpsuite", "zaproxy", "metasploit",
                     "amass", "subfinder", "greenbone", "docker"):
            result = self.daemon.tool_assist({"tool": tool})
            self.assertTrue(result["preview_only"])
            self.assertTrue(result["command"])

    def test_tool_preview_helpers_never_spawn_processes(self):
        with mock.patch("kuytu_daemon.subprocess.run", side_effect=AssertionError("must not execute")), \
             mock.patch("kuytu_daemon.subprocess.Popen", side_effect=AssertionError("must not execute")):
            self.daemon.tool_assist({"tool": "nmap"})
            self.daemon.hydra_lab_helper({"host": "127.0.0.1", "service": "ssh"})

    def test_tool_assistant_rejects_unknown_tools(self):
        with self.assertRaises(ValueError):
            self.daemon.tool_assist({"tool": "arbitrary-shell"})

    def test_tool_assistant_active_network_examples_are_loopback_only(self):
        active_tools = ("nmap", "ffuf", "gobuster", "sqlmap",
                        "nuclei", "nikto", "whatweb", "sslscan", "testssl", "hydra")
        for tool in active_tools:
            result = self.daemon.tool_assist({"tool": tool})
            command = " ".join(result["command"])
            self.assertNotIn("example.com", command)
            self.assertTrue(
                "127.0.0.1" in command or tool in {"sslscan", "testssl"},
                f"{tool} example must be loopback-only"
            )

    def test_dispatcher_exposes_security_tool_commands(self):
        inventory = self.daemon.handle({"id": 1, "cmd": "tools_inventory"})
        hydra = self.daemon.handle({"id": 2, "cmd": "hydra_lab_helper",
                                    "params": {"host": "localhost", "service": "ssh", "port": 2222}})
        guide = self.daemon.handle({"id": 3, "cmd": "tool_assist",
                                    "params": {"tool": "nmap"}})
        self.assertTrue(inventory["ok"])
        self.assertTrue(hydra["ok"])
        self.assertTrue(hydra["data"]["preview_only"])
        self.assertTrue(guide["ok"])
        self.assertEqual(guide["data"]["tool"], "nmap")

    def test_install_plan_rejects_unknown_tool(self):
        with self.assertRaises(ValueError):
            self.daemon.tools_install_plan({"tools": ["not-a-real-tool"]})


    def test_docker_lab_preflight_is_read_only_and_reports_security_options(self):
        payload = {
            "ServerVersion": "28.0.1",
            "OperatingSystem": "CachyOS",
            "Architecture": "x86_64",
            "KernelVersion": "6.12.1",
            "Driver": "overlay2",
            "CgroupDriver": "systemd",
            "CgroupVersion": "2",
            "SecurityOptions": ["name=seccomp,profile=builtin", "name=apparmor", "name=rootless"],
        }
        completed = subprocess.CompletedProcess(
            args=["docker", "info"], returncode=0,
            stdout=json.dumps(payload), stderr="",
        )
        context = subprocess.CompletedProcess(args=[], returncode=0, stdout="default\n", stderr="")
        endpoint = subprocess.CompletedProcess(
            args=[], returncode=0, stdout=json.dumps({"Host": "unix:///var/run/docker.sock"}), stderr="",
        )
        with mock.patch("kuytu_daemon.shutil.which", return_value="/usr/bin/docker"), \
             mock.patch("kuytu_daemon.subprocess.run", side_effect=[context, endpoint, completed]) as run:
            result = self.daemon.lab_environment_status()
        self.assertTrue(result["available"])
        self.assertTrue(result["rootless"])
        self.assertTrue(result["seccomp_reported"])
        self.assertTrue(result["apparmor_reported"])
        self.assertEqual(result["cgroup_version"], "2")
        self.assertEqual(result["warnings"], [])
        self.assertTrue(result["read_only"])
        self.assertEqual(run.call_args_list[-1].args[0], [
            "/usr/bin/docker", "--context", "default", "info", "--format", "{{json .}}",
        ])

    def test_docker_lab_preflight_warns_when_hardening_is_not_reported(self):
        payload = {"ServerVersion": "28.0.1", "SecurityOptions": [], "CgroupVersion": "1"}
        completed = subprocess.CompletedProcess(
            args=["docker", "info"], returncode=0,
            stdout=__import__("json").dumps(payload), stderr="",
        )
        context = subprocess.CompletedProcess(args=[], returncode=0, stdout="default\n", stderr="")
        endpoint = subprocess.CompletedProcess(
            args=[], returncode=0, stdout=json.dumps({"Host": "unix:///var/run/docker.sock"}), stderr="",
        )
        with mock.patch("kuytu_daemon.shutil.which", return_value="/usr/bin/docker"), \
             mock.patch("kuytu_daemon.subprocess.run", side_effect=[context, endpoint, completed]):
            result = self.daemon.lab_environment_status()
        self.assertTrue(result["available"])
        self.assertGreaterEqual(len(result["warnings"]), 3)
        self.assertFalse(result["rootless"])

    def test_docker_lab_rejects_remote_contexts(self):
        selected = subprocess.CompletedProcess(args=[], returncode=0, stdout="production-ssh\n", stderr="")
        endpoint = subprocess.CompletedProcess(
            args=[], returncode=0, stdout=json.dumps({"Host": "ssh://deploy@example.invalid"}), stderr="",
        )
        with mock.patch("kuytu_daemon.shutil.which", return_value="/usr/bin/docker"), \
             mock.patch("kuytu_daemon.subprocess.run", side_effect=[selected, endpoint]):
            with self.assertRaises(PermissionError):
                self.daemon._local_docker_context()

    def test_docker_lab_pins_commands_to_verified_local_context(self):
        selected = subprocess.CompletedProcess(args=[], returncode=0, stdout="default\n", stderr="")
        endpoint = subprocess.CompletedProcess(
            args=[], returncode=0, stdout=json.dumps({"Host": "unix:///run/user/1000/docker.sock"}), stderr="",
        )
        with mock.patch("kuytu_daemon.shutil.which", return_value="/usr/bin/docker"), \
             mock.patch("kuytu_daemon.subprocess.run", side_effect=[selected, endpoint]) as run:
            docker, context = self.daemon._local_docker_context()
        self.assertEqual((docker, context), ("/usr/bin/docker", "default"))
        self.assertEqual(run.call_args_list[1].args[0][-1], "default")


    def test_lab_image_catalog_pins_every_target_and_records_its_origin(self):
        document = json.loads((ROOT / "daemon" / "lab_image_catalog.json").read_text(encoding="utf-8"))
        entries = validate_catalog_document(document)
        self.assertTrue(entries)
        for entry in entries:
            self.assertRegex(entry["reference"], r"@sha256:[0-9a-f]{64}$")
            self.assertIn("commit", entry["provenance"])

    def test_lab_image_catalog_rejects_mutable_tags_and_missing_provenance(self):
        entry = {
            "id": "kali-lab", "name": "Kali Lab", "upstream": "Kali",
            "repository": "docker.io/kalilinux/kali-rolling",
            "digest": "latest", "reference": "docker.io/kalilinux/kali-rolling:latest",
            "architectures": ["amd64"], "publisher": "Kali",
            "license": "Various", "source_url": "https://www.kali.org/",
            "purpose": "Local training", "reviewed_at": "2026-12-23",
            "verified_at": "2026-12-23", "digest_verified": False,
            "provenance_verified": False,
        }
        with self.assertRaises(ValueError):
            validate_catalog_document({
                "schema_version": 1, "policy": "digest-and-provenance-required",
                "images": [entry],
            })

    def test_lab_image_catalog_accepts_only_digest_pinned_verified_records(self):
        digest = "sha256:" + "a" * 64
        repository = "docker.io/example/kuytu-lab"
        entry = {
            "id": "verified-lab", "name": "Verified Lab", "upstream": "Example",
            "repository": repository, "digest": digest,
            "reference": repository + "@" + digest,
            "architectures": ["amd64"], "publisher": "Example Publisher",
            "license": "Apache-2.0", "source_url": "https://example.invalid/project",
            "purpose": "Test fixture only", "reviewed_at": "2026-12-23",
            "verified_at": "2026-12-23", "digest_verified": True,
            "provenance_verified": True, "provenance": "Built from commit 1 by the project's workflow",
            "port": 3000, "size_mb": 100, "memory_mb": 256, "writable": ["/app/data"],
        }
        result = validate_catalog_document({
            "schema_version": 1, "policy": "digest-and-provenance-required",
            "images": [entry],
        })
        self.assertEqual(result[0]["reference"], repository + "@" + digest)
        for change in ({"port": 0}, {"port": True}, {"memory_mb": 64_000}, {"provenance": ""}, {"writable": ["/"]},
                       {"writable": ["/app/../etc"]}, {"writable": ["/app/data:/host"]}):
            with self.assertRaises(ValueError, msg=change):
                validate_catalog_document({
                    "schema_version": 1, "policy": "digest-and-provenance-required",
                    "images": [{**entry, **change}],
                })

    def test_package_names_are_those_of_the_distributions(self):
        """Checked against the BlackArch repository and Kali rolling on 2026-12-24."""
        def packages(release):
            with mock.patch("kuytu_daemon.pathlib.Path.read_text", return_value=release), \
                 mock.patch("kuytu_daemon.read_installed_package_versions", return_value={}), \
                 mock.patch("kuytu_daemon.shutil.which", return_value=None):
                return self.daemon.tools_inventory(), {tool["id"]: tool["package"] for tool in self.daemon.tools_inventory()["tools"]}
        inventory, kali = packages('ID=kali\nPRETTY_NAME="Kali GNU/Linux Rolling"\nID_LIKE=debian\n')
        self.assertEqual((inventory["family"], inventory["package_manager"]), ("debian", "apt"))
        self.assertEqual([kali[name] for name in ("dig", "docker", "metasploit", "testssl", "wireshark")],
                         ["bind9-dnsutils", "docker.io", "metasploit-framework", "testssl.sh", "wireshark"])
        inventory, arch = packages("ID=arch\n")
        self.assertEqual([arch[name] for name in ("dig", "docker", "wireshark", "testssl", "greenbone")],
                         ["bind", "docker", "wireshark-qt", "testssl.sh", None])
        with mock.patch.object(self.daemon, "tools_inventory", return_value=inventory):
            with self.assertRaisesRegex(ValueError, "No package"):
                self.daemon.tools_install_plan({"tools": ["greenbone"]})

    def test_docker_lab_preflight_reports_missing_cli_without_running_commands(self):
        with mock.patch("kuytu_daemon.shutil.which", return_value=None), \
             mock.patch("kuytu_daemon.subprocess.run") as run:
            result = self.daemon.lab_environment_status()
        self.assertFalse(result["available"])
        self.assertFalse(result["ready"])
        run.assert_not_called()

    def test_docker_lab_preflight_is_exposed_and_wired_in_security_tools_panel(self):
        self.daemon.lab_environment_status = mock.Mock(return_value={
            "available": False, "ready": False, "reason": "mocked",
        })
        response = self.daemon.handle({"id": 77, "cmd": "lab_environment_status"})
        self.assertTrue(response["ok"])
        self.daemon.lab_environment_status.assert_called_once_with()
        html = (ROOT / "extension" / "ui" / "sidebar.html").read_text(encoding="utf-8")
        js = (ROOT / "extension" / "ui" / "sidebar.js").read_text(encoding="utf-8")
        self.assertIn('id="lab-environment-refresh"', html)
        self.assertIn('id="lab-environment-warnings"', html)
        self.assertIn("daemon('lab_environment_status')", js)
        self.assertIn("refreshLabEnvironment", js)


if __name__ == "__main__":
    unittest.main()
