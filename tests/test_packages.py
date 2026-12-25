"""Detection, search and installation of security tools, with sample answers of pacman and apt."""

from __future__ import annotations

import os
import pathlib
import subprocess
import sys
import tempfile
import time
import unittest
from unittest import mock

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "daemon"))

import packages  # noqa: E402
import result_files  # noqa: E402
from kuytu_daemon import KuytuDaemon  # noqa: E402

HOSTILE = ["-Rns", "--noconfirm", "a; b", "two words", "$(id)", "x" * 300, "../x", "NMAP\n"]
ARCH_SEARCH = """extra/rustscan 2.4.1-1 (tools)
    A modern port scanner
blackarch/scan-kit 12.abc-1 (blackarch blackarch-scanner) [installed]
    Kit for rustscan
blackarch/rustscan 2.0.0-1 (blackarch)
    An older build
"""
ARCH_INFO = """Repository      : extra
Name            : rustscan
Version         : 2.4.1-1
Description     : A modern port scanner

"""
APT_SHOW = """Package: kali-tools-web
Version: 2026.4.1
Depends: kali-linux-core, nikto, sqlmap | sqlmap-ng, whatweb (>= 0.5)
Recommends: ffuf, seclists

Package: kali-tools-top10
Depends: nmap
"""
DPKG = """Package: nikto
Status: install ok installed
Version: 1:2.5.0-1
Description: web server scanner
 A longer text.

Package: seclists
Status: install ok installed
Version: 2026.2
Description: lists

Package: whatweb
Status: deinstall ok config-files
Version: 0.5.5-1

Package: nmap
Status: install ok installed
Version: 7.95
Description: The Network Mapper

Package: bash
Status: install ok installed
Version: 5.3
Description: shell
"""
POLICY = """nikto:
  Installed: 1:2.5.0-1
  Candidate: 1:2.5.0-1
  Version table:
 *** 1:2.5.0-1 500
        500 http://http.kali.org/kali kali-rolling/main amd64 Packages
        100 /var/lib/dpkg/status
ffuf:
  Installed: (none)
  Candidate: 2.1.0-1
  Version table:
     2.1.0-1 500
        500 http://http.kali.org/kali kali-rolling/main amd64 Packages
ghost:
  Installed: (none)
  Candidate: (none)
  Version table:
"""


class PackageTests(unittest.TestCase):
    def setUp(self):
        self.root = pathlib.Path(tempfile.mkdtemp())
        self.addCleanup(lambda: subprocess.run(["rm", "-r", "--", str(self.root)], check=True))
        packages._running.clear()
        packages._cache = None
        for name, value in {"PACMAN_LOCAL": self.root / "local", "PACMAN_SYNC": self.root / "sync", "DPKG_STATUS": self.root / "status", "OPT": self.root / "opt"}.items():
            patch = mock.patch.object(packages, name, value)
            patch.start()
            self.addCleanup(patch.stop)
        home = mock.patch.dict(os.environ, {"HOME": str(self.root), "PATH": str(self.root / "bin")})
        home.start()
        self.addCleanup(home.stop)
        (self.root / "bin").mkdir()
        (self.root / "status").write_text(DPKG)

    def arch(self, name, version="1-1", groups=(), text="A tool"):
        folder = self.root / "local" / f"{name}-{version}"
        folder.mkdir(parents=True)
        (folder / "desc").write_text(f"%NAME%\n{name}\n\n%VERSION%\n{version}\n\n%DESC%\n{text}\n\n" + ("%GROUPS%\n" + "\n".join(groups) + "\n\n" if groups else ""))

    def program(self, folder, name, text="#!/bin/sh\n"):
        path = self.root / folder / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)
        path.chmod(0o755)

    def test_arch_tools_come_with_their_category_and_lists_stand_apart(self):
        self.arch("cewl", groups=("blackarch", "blackarch-cracker"))
        self.arch("nmap", "7.99-1")
        self.arch("nuclei-templates", groups=("blackarch",))
        self.arch("blackarch-mirrorlist", groups=("blackarch", "blackarch-config"))
        self.arch("firefox")
        self.program(".local/bin", "testssl")
        self.program(".local/bin", "my-own-script")
        (self.root / "opt/SpiderFoot").mkdir(parents=True)
        packages.extend_path()
        found = packages.detect("arch")
        self.assertEqual([(tool["category"], tool["name"], tool["version"]) for tool in found["tools"]],
                         [("cracker", "cewl", "1-1"), ("recon", "spiderfoot", ""), ("scanner", "nmap", "7.99-1"), ("scanner", "testssl", "")])
        self.assertEqual([entry["name"] for entry in found["data"]], ["blackarch-mirrorlist", "nuclei-templates"])
        with mock.patch.object(packages, "installed", side_effect=AssertionError("read again without a change")):
            packages.detect("arch")
        self.arch("amass", groups=("blackarch", "blackarch-recon"))
        self.assertIn("amass", [tool["name"] for tool in packages.detect("arch")["tools"]])

    def test_programs_only_in_the_home_folder_are_not_missing(self):
        # The PATH of a desktop session has no ~/.local/bin, and a wrapper there is no package.
        daemon = KuytuDaemon(self.root / "state", self.root / "data")
        self.addCleanup(daemon.shutdown)
        names = {"burpsuite", "testssl", "testssl.sh"}
        missing = lambda: {row["name"] for row in packages.COMMANDS["packages_home"](daemon, {})["missing"]} & names
        self.assertEqual(len(missing()), 2)
        self.program(".local/bin", "burpsuite")
        self.program(".local/bin", "testssl")
        packages.extend_path()
        self.assertEqual(missing(), set())
        self.assertLessEqual({"burpsuite", "testssl"}, {tool["name"] for tool in packages.detect("arch")["tools"]})

    def test_kali_tools_follow_the_metapackages(self):
        answers = {"search": "kali-tools-web - web tools\nkali-tools-top10 - ten\n", "show": APT_SHOW}
        with mock.patch.object(packages, "_ask", side_effect=lambda *command, **_: answers[command[1]]):
            found = packages.detect("debian")
        self.assertEqual([(tool["category"], tool["name"]) for tool in found["tools"]], [("scanner", "nmap"), ("webapp", "nikto")])
        self.assertEqual([entry["name"] for entry in found["data"]], ["seclists"])

    def test_search_on_arch(self):
        with mock.patch.object(packages, "_ask", return_value=ARCH_SEARCH) as ask:
            found = packages.search("arch", " rustscan ")
        self.assertEqual(ask.call_args.args, ("pacman", "-Ss", "--", "rustscan"))
        self.assertEqual([(row["name"], row["repository"], row["installed"]) for row in found["results"]], [("rustscan", "extra", False), ("scan-kit", "blackarch", True)])
        for word in ("a", "-S", "x" * 65, "a;b", "$(id)", None, "a\0b"):
            with self.subTest(word=word), self.assertRaises(ValueError):
                packages.search("arch", word)
        with mock.patch.object(packages, "_ask", return_value="") as ask:
            packages.search("arch", "c++ .x")
        self.assertEqual(ask.call_args.args[3:], (r"c\+\+", r"\.x"))

    def test_search_on_debian(self):
        answers = {"search": "ffuf - fast fuzzer\nnikto - web server scanner\nghost - has no version\n", "policy": POLICY}
        with mock.patch.object(packages, "_ask", side_effect=lambda *command, **_: answers[command[1]]):
            found = packages.search("debian", "nikto")
        self.assertEqual([(row["name"], row["version"], row["repository"], row["installed"]) for row in found["results"]],
                         [("nikto", "1:2.5.0-1", "kali-rolling/main", True), ("ffuf", "2.1.0-1", "kali-rolling/main", False)])

    def test_one_bad_name_does_not_stop_the_plan(self):
        self.arch("nmap")
        with mock.patch.object(packages, "_ask", return_value=ARCH_INFO) as ask:
            plan = packages.plan("arch", ["greenbone", "rustscan", "no-such-tool", "nmap", *HOSTILE])
        self.assertEqual(ask.call_args.args, ("pacman", "-Si", "--", "rustscan", "no-such-tool"))
        self.assertEqual(plan["command"], ["sudo", "pacman", "-S", "--needed", "--", "rustscan"])
        self.assertEqual(plan["installed"], ["nmap"])
        reasons = {entry["name"]: entry["reason"] for entry in plan["left_out"]}
        self.assertEqual((reasons["greenbone"], reasons["no-such-tool"]), ("elsewhere", "unknown"))
        self.assertEqual([entry["reason"] for entry in plan["left_out"]].count("name"), len(HOSTILE))
        with mock.patch.object(packages, "_ask", return_value=ARCH_INFO):
            plan = packages.plan("arch", ["rustscan", "naabu"], blackarch=False)
        self.assertEqual((plan["packages"], plan["left_out"]), (["rustscan"], [{"name": "naabu", "reason": "repository"}]))

    def test_only_a_tool_without_a_package_is_missing(self):
        plan = packages.plan("arch", ["greenbone"])
        self.assertIsNone(plan["command"])
        self.assertTrue(plan["left_out"][0]["link"].startswith("https://greenbone.github.io/"))
        with self.assertRaisesRegex(ValueError, "can be installed"):
            packages.install("arch", ["greenbone"], self.root / "run")

    def test_plan_on_debian_and_elsewhere(self):
        with mock.patch.object(packages, "_ask", return_value=POLICY):
            plan = packages.plan("debian", ["ffuf", "nikto", "ghost", "Bad_Name"])
        self.assertEqual(plan["command"], ["sudo", "apt", "install", "--", "ffuf"])
        self.assertEqual({entry["name"]: entry["reason"] for entry in plan["left_out"]}, {"ghost": "unknown", "Bad_Name": "name"})
        for wrong in ([], "nmap", None, ["a"] * 61):
            with self.assertRaises(ValueError):
                packages.plan("arch", wrong)
        with self.assertRaises(RuntimeError):
            packages.plan("other", ["nmap"])

    def run_in(self, script, *, names=("rustscan",)):
        """Install with a terminal that has no window and with a package manager that is a script."""
        self.program("bin", "kitty", '#!/bin/sh\nexec "$@"\n')
        self.program("bin", "sudo", script)
        with mock.patch.dict(os.environ, {"PATH": f"{self.root / 'bin'}:/usr/bin:/bin", "TERMINAL": ""}), \
             mock.patch.object(packages, "_ask", return_value=ARCH_INFO):
            started = packages.install("arch", list(names), self.root / "run", language="en")
            self.assertEqual(started["state"], "running")
            for _ in range(100):
                state = packages.state("arch")
                if state["state"] != "running":
                    return state
                time.sleep(0.05)
        self.fail("the installation did not end")

    def test_installation_reports_what_is_there_now(self):
        folder = self.root / "local/rustscan-2.4.1-1"
        state = self.run_in(f'#!/bin/sh\necho "$@" > {self.root}/args\nmkdir -p {folder}\nprintf "%%NAME%%\\nrustscan\\n\\n%%VERSION%%\\n2.4.1-1\\n" > {folder}/desc\n')
        self.assertEqual((self.root / "args").read_text(), "pacman -S --needed -- rustscan\n")
        self.assertEqual((state["code"], state["installed"], state["failed"]), (0, [{"name": "rustscan", "version": "2.4.1-1"}], []))

    def test_failed_installation_names_the_reason(self):
        state = self.run_in('#!/bin/sh\necho "error: failed retrieving file rustscan.pkg : The requested URL returned error: 404"\nexit 1\n')
        self.assertEqual((state["code"], state["failed"], state["outdated"], state["renew"]), (1, ["rustscan"], True, "sudo pacman -Syu"))
        self.assertIn("404", state["message"])
        self.assertEqual((self.root / "run").stat().st_mode & 0o777, 0o700)

    def test_no_terminal(self):
        with mock.patch.object(packages, "_ask", return_value=ARCH_INFO), self.assertRaisesRegex(ValueError, "No terminal"):
            packages.install("arch", ["rustscan"], self.root / "run")

    def test_every_option_writes_a_format_that_the_job_reads(self):
        known = {program for programs in packages.KNOWN.values() for program in programs}
        self.assertLessEqual(set(packages.RESULT_OPTIONS), known)
        masscan = b'<?xml version="1.0"?><nmaprun scanner="masscan" start="1790000000" version="1.0-BETA"><host endtime="1790000001"><address addr="192.0.2.7" addrtype="ipv4"/>' \
                  b'<ports><port protocol="tcp" portid="3306"><state state="open" reason="syn-ack"/></port></ports></host><runstats><finished time="1790000002"/></runstats></nmaprun>'
        self.assertTrue(result_files.read_bytes(masscan).items)


if __name__ == "__main__":
    unittest.main()
