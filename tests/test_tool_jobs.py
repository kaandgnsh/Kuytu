# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""The job queue with real processes, the audit log and the practice targets."""

import datetime
import json
import os
import pathlib
import shutil
import sys
import tempfile
import time
import unittest
from unittest import mock

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "daemon"))
import kuytu_daemon
import tool_jobs

FAKE_TOOL = """#!/bin/sh
case "$1" in --version|-version|-Version) [ -e "{broken}" ] && {{ echo 'name_error.rb:1: warning: old' >&2; echo 'Could not find gem' >&2; exit 1; }}; echo 'fake 1.0'; exit 0;; esac
echo "args: $*"
[ -e "{slow}" ] || exit 0
sleep 60 & echo "child $!"; wait
"""
# Like sshd, the remote side has a session of its own and only sees that its input ended.
FAKE_SSH = """#!/bin/sh
for last; do :; done
while [ "$1" != -- ]; do shift; done
[ "$2" = down ] && {{ echo 'Host key verification failed.' >&2; exit 255; }}
[ "$2" = bare ] && PATH={bare}
exec {setsid} --wait {sh} -c "$last"
"""


class ToolJobTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="kuytu-jobs-")
        root = pathlib.Path(self.temp.name)
        self.slow, self.broken = root / "slow", root / "broken"
        tools = root / "bin"
        tools.mkdir()
        for name in (*tool_jobs.POLICIES, "wireshark"):
            (tools / name).write_text(FAKE_TOOL.format(slow=self.slow, broken=self.broken))
            (tools / name).chmod(0o755)
        path = mock.patch.dict(os.environ, {"PATH": f"{tools}:/usr/bin:/bin"})
        path.start()
        self.addCleanup(path.stop)
        self.daemon = kuytu_daemon.KuytuDaemon(root / "state", root / "data")
        self.daemon._lab_addresses = lambda: set()
        self.addCleanup(self.temp.cleanup)
        self.addCleanup(self.daemon.shutdown)
        self.allow(["127.0.0.1"])

    def allow(self, scope):
        today = datetime.date.today()
        self.daemon.set_engagement({"name": "Test", "authoriser": "Owner", "scope": scope,
                                    "date_from": today.isoformat(), "date_to": today.isoformat()})
        self.assertTrue(self.daemon.handle({"id": 1, "cmd": "proxy_state_set", "params": {
            "operating_mode": "pentest", "scope_enabled": True, "scope_block": True, "scope_allowlist": scope}})["ok"])

    def start(self, tool="nmap", targets=("http://127.0.0.1:8080/",)):
        return self.daemon.handle({"id": 2, "cmd": "tool_start", "params": {"tool": tool, "targets": list(targets)}})

    def jobs(self):
        return {job["id"]: job for job in self.daemon.list_scans()["jobs"]}

    def wait_for(self, condition):
        end = time.monotonic() + 10
        while time.monotonic() < end:
            result = condition()
            if result:
                return result
            time.sleep(0.05)
        self.fail("timed out")

    def test_a_job_runs_and_returns_the_output_of_the_tool(self):
        reply = self.start()
        self.assertTrue(reply["ok"], reply)
        job_id = reply["data"]["ids"][0]
        job = self.wait_for(lambda: self.jobs()[job_id]["status"] == "completed" and self.jobs()[job_id])
        self.assertIn("args: -sT -sV -Pn -n --max-rate 50", job["log_tail"])
        self.assertIn(",8080 127.0.0.1", job["log_tail"])
        self.assertEqual(job["log_tail"].count("8080"), 1)
        folder = self.daemon.scan_jobs_dir / job_id
        self.assertEqual(folder.stat().st_mode & 0o777, 0o700)

    def test_two_jobs_run_and_the_others_wait_even_without_a_request(self):
        self.slow.touch()
        reply = self.start(targets=[f"http://127.0.0.1:{port}/" for port in (1, 2, 3)])
        ids = reply["data"]["ids"]
        self.assertEqual([self.jobs()[job]["status"] for job in ids], ["running", "running", "queued"])
        self.slow.unlink()
        self.assertTrue(self.daemon.stop_scan(ids[0])["stopped"])
        # Nothing asks the daemon here: the watcher starts the third job.
        self.wait_for(lambda: self.daemon.scan_procs[ids[2]]["status"] in {"running", "completed"})

    def test_stop_ends_everything_the_tool_started(self):
        self.slow.touch()
        job_id = self.start()["data"]["ids"][0]
        child = self.wait_for(lambda: [line for line in self.jobs()[job_id]["log_tail"].splitlines() if line.startswith("child ")])
        self.daemon.stop_scan(job_id)
        self.assertEqual((self.jobs()[job_id]["status"], self.jobs()[job_id]["reason"]), ("stopped", "user"))
        self.wait_for(lambda: not self.is_running(int(child[0].split()[1])))

    @staticmethod
    def is_running(pid):
        try:
            return pathlib.Path(f"/proc/{pid}/stat").read_text().split(") ")[1][0] != "Z"
        except OSError:
            return False

    def test_a_job_over_its_time_limit_is_stopped(self):
        self.slow.touch()
        job_id = self.start()["data"]["ids"][0]
        self.daemon.scan_procs[job_id]["deadline"] = 0
        self.assertEqual((self.jobs()[job_id]["status"], self.jobs()[job_id]["reason"]), ("stopped", "time limit"))

    def test_too_many_targets_start_nothing(self):
        reply = self.start(targets=[f"http://127.0.0.1:{port}/" for port in range(1, 22)])
        self.assertIn("20 jobs", reply["error"])
        self.assertEqual(self.jobs(), {})

    def test_findings_are_kept_when_nobody_looks_at_the_list(self):
        self.start()
        job = next(iter(self.daemon.scan_procs.values()))
        results = self.daemon.state_dir / "results.jsonl"
        results.write_text(json.dumps({"template-id": "x", "info": {"severity": "high"}, "matched-at": "http://127.0.0.1/"}) + "\n")
        job["results_path"] = str(results)
        self.wait_for(lambda: job["status"] == "completed")
        self.assertEqual(job["imported_findings"], 1)

    def test_a_waiting_job_does_not_outlive_its_authorization(self):
        self.slow.touch()
        ids = self.start(targets=[f"http://127.0.0.1:{port}/" for port in (1, 2, 3)])["data"]["ids"]
        self.allow(["example.com"])
        self.daemon.stop_scan(ids[0])
        job = self.wait_for(lambda: self.jobs()[ids[2]]["status"] == "failed" and self.jobs()[ids[2]])
        self.assertIn("no longer in scope", job["reason"])

    def test_only_scoped_targets_known_tools_and_fixed_arguments(self):
        for tool, targets, error in (
            ("nmap", ["http://192.0.2.1/"], "outside the active scope"),
            ("sqlmap", ["http://127.0.0.1/"], "does not start this tool"),
            ("nmap", ["127.0.0.1"], "http"),
            ("nmap", ["http://127.0.0.1/", "http://192.0.2.1/"], "outside"),
            ("sslscan", ["http://127.0.0.1/"], "https"),
            ("subfinder", ["http://127.0.0.1/"], "domain name"),
        ):
            reply = self.start(tool, targets)
            self.assertFalse(reply["ok"], (tool, targets))
            self.assertIn(error, reply["error"])
        self.assertEqual(self.jobs(), {})
        self.assertTrue(self.daemon.handle({"id": 3, "cmd": "proxy_state_set", "params": {"operating_mode": "normal", "scope_enabled": False}})["ok"])
        self.assertEqual(self.daemon._active_scope(), (["*"], []))

    def test_commands_never_take_an_option_from_the_target(self):
        target = tool_jobs.Target("https://a.example:8443/x?y=1", "https", "a.example", 8443, "2001:db8::1")
        self.assertEqual(tool_jobs.build_command("nmap", target)[-3:], 
                         [tool_jobs.PORTS.replace(",8443", "") + ",8443", "-6", "2001:db8::1"])
        self.assertEqual(tool_jobs.build_command("sslscan", target)[1:], ["--sni-name=a.example", "[2001:db8::1]:8443"])
        self.assertIn("x6", tool_jobs.build_command("nikto", target))
        # Host names cannot start with a dash, so they cannot look like an option.
        self.assertFalse(self.start(targets=["http://-oN/"])["ok"])

    def test_parse_ports_normalizes_valid_lists_and_rejects_bad_input(self):
        for raw, expected in (
            ("", ""),
            ("   ", ""),
            ("80", "80"),
            ("22, 80 8000-8100", "22,80,8000-8100"),
            ("80, 443, 80, 80-80, 8000-8100, 8000-8100", "80,443,8000-8100"),
            ("080, 00443", "80,443"),
            ("all", "1-65535"),
            ("ALL", "1-65535"),
            (" All ", "1-65535"),
            ("1,65535", "1,65535"),
            (",".join(str(port) for port in range(1, 201)), ",".join(str(port) for port in range(1, 201))),
        ):
            self.assertEqual(tool_jobs.parse_ports(raw), expected, raw)
        for bad in (
            "80;id",
            "-oN x",
            "-80",
            "80-",
            "80-90-100",
            "0",
            "0-80",
            "70000",
            "1-65536",
            "9-3",
            "٣",
            ",",
            " , ",
            "all,80",
            ",".join(str(port) for port in range(1, 202)),
            "80," * 334,
            80,
        ):
            with self.assertRaises(ValueError, msg=repr(bad)):
                tool_jobs.parse_ports(bad)

    def test_speeds_and_custom_ports_in_build_command_and_job_minutes(self):
        target = tool_jobs.Target("https://a.example:8080/", "https", "a.example", 8080, "192.0.2.1")
        # Default command is unchanged.
        self.assertEqual(
            tool_jobs.build_command("nmap", target),
            ["-sT", "-sV", "-Pn", "-n", "--max-rate", "50", "--max-retries", "2",
             "-p", tool_jobs.PORTS.replace(",8080", "") + ",8080", "192.0.2.1"],
        )
        self.assertEqual(
            tool_jobs.build_command("whatweb", target),
            ["--no-errors", "--color=never", "--aggression=1", "--follow-redirect=never",
             "--max-threads=2", target.url],
        )
        for speed, rate in (("careful", "50"), ("normal", "300"), ("fast", "2000")):
            command = tool_jobs.build_command("nmap", target, speed=speed)
            self.assertEqual(command[:8], ["-sT", "-sV", "-Pn", "-n", "--max-rate", rate, "--max-retries", "2"])
        for speed, aggression, threads in (
            ("careful", "--aggression=1", "--max-threads=2"),
            ("normal", "--aggression=3", "--max-threads=10"),
            ("fast", "--aggression=3", "--max-threads=25"),
        ):
            self.assertEqual(
                tool_jobs.build_command("whatweb", target, speed=speed),
                ["--no-errors", "--color=never", aggression, "--follow-redirect=never", threads, target.url],
            )
        for tool in ("nikto", "sslscan", "subfinder"):
            base = tool_jobs.build_command(tool, target, speed="careful")
            for speed in ("normal", "fast"):
                self.assertEqual(tool_jobs.build_command(tool, target, speed=speed), base)
        self.assertIn("x6", tool_jobs.build_command("nikto", target, speed="fast"))
        # Custom ports: add target port only when not already covered.
        self.assertEqual(tool_jobs.build_command("nmap", target, ports="22, 80")[-2:], ["22,80,8080", "192.0.2.1"])
        self.assertEqual(tool_jobs.build_command("nmap", target, ports="22, 80 8000-8100")[-2:], ["22,80,8000-8100", "192.0.2.1"])
        self.assertEqual(tool_jobs.build_command("nmap", target, ports="all")[-2:], ["1-65535", "192.0.2.1"])
        self.assertEqual(tool_jobs.job_minutes("nmap", ""), 20)
        self.assertEqual(tool_jobs.job_minutes("nmap", "22,80"), 120)
        self.assertEqual(tool_jobs.job_minutes("whatweb", ""), 5)
        with self.assertRaises(ValueError):
            tool_jobs.build_command("nmap", target, speed="turbo")
        with self.assertRaises(ValueError):
            tool_jobs.build_command("whatweb", target, ports="80")

    def test_tool_start_applies_speed_ports_timeout_ssh_and_refuses_invalid(self):
        reply = self.daemon.handle({"id": 20, "cmd": "tool_start", "params": {
            "tool": "nmap", "targets": ["http://127.0.0.1:8080/"], "speed": "fast", "ports": "22, 8000-8100",
        }})
        self.assertTrue(reply["ok"], reply)
        job_id = reply["data"]["ids"][0]
        job = self.wait_for(lambda: self.jobs()[job_id]["status"] == "completed" and self.jobs()[job_id])
        self.assertIn("args: -sT -sV -Pn -n --max-rate 2000 --max-retries 2 -p 22,8000-8100 127.0.0.1", job["log_tail"])
        self.assertEqual(job["speed"], "fast")
        self.assertEqual(self.daemon.scan_procs[job_id]["minutes"], 120)
        audit = self.daemon.audit_path.read_text()
        self.assertIn('"speed": "fast"', audit)
        self.assertIn('"ports": "22, 8000-8100"', audit)

        ww_reply = self.daemon.handle({"id": 21, "cmd": "tool_start", "params": {
            "tool": "whatweb", "targets": ["http://127.0.0.1:8080/"], "speed": "normal",
        }})
        self.assertTrue(ww_reply["ok"], ww_reply)
        ww_id = ww_reply["data"]["ids"][0]
        ww_job = self.wait_for(lambda: self.jobs()[ww_id]["status"] == "completed" and self.jobs()[ww_id])
        self.assertIn("--aggression=3 --follow-redirect=never --max-threads=10", ww_job["log_tail"])
        self.assertEqual(ww_job["speed"], "normal")

        self.use_ssh()
        ssh_reply = self.daemon.handle({"id": 22, "cmd": "tool_start", "params": {
            "tool": "nmap", "targets": ["http://192.0.2.1:8080/"], "ssh": "kali-lab", "speed": "normal", "ports": "22,443",
        }})
        self.assertTrue(ssh_reply["ok"], ssh_reply)
        ssh_id = ssh_reply["data"]["ids"][0]
        ssh_job = self.wait_for(lambda: self.jobs()[ssh_id]["status"] == "completed" and self.jobs()[ssh_id])
        self.assertIn("args: -sT -sV -Pn -n --max-rate 300 --max-retries 2 -p 22,443,8080 192.0.2.1", ssh_job["log_tail"])
        self.assertEqual(self.daemon.scan_procs[ssh_id]["minutes"], 120)

        before = len(self.jobs())
        for params, error in (
            ({"tool": "nmap", "targets": ["http://127.0.0.1:8080/"], "speed": "turbo"}, "careful, normal or fast"),
            ({"tool": "nmap", "targets": ["http://127.0.0.1:8080/"], "speed": ""}, "careful, normal or fast"),
            ({"tool": "whatweb", "targets": ["http://127.0.0.1:8080/"], "ports": "80"}, "only supported for nmap"),
            ({"tool": "nmap", "targets": ["http://127.0.0.1:8080/"], "ports": "80;id"}, "Port list"),
            ({"tool": "nmap", "targets": ["http://127.0.0.1:8080/"], "ports": "-oN x"}, "Port list"),
        ):
            bad = self.daemon.handle({"id": 23, "cmd": "tool_start", "params": params})
            self.assertFalse(bad["ok"], params)
            self.assertIn(error, bad["error"])
        self.assertEqual(len(self.jobs()), before)

    def use_ssh(self):
        ssh = pathlib.Path(self.temp.name) / "bin" / "ssh"
        bare = pathlib.Path(self.temp.name) / "bare"
        bare.mkdir()
        (bare / "sh").symlink_to(shutil.which("sh"))
        ssh.write_text(FAKE_SSH.format(setsid=shutil.which("setsid"), sh=shutil.which("sh"), bare=bare))
        ssh.chmod(0o755)
        self.allow(["192.0.2.1", "127.0.0.1"])

    def start_remote(self, alias="kali-lab", target="http://192.0.2.1:8080/", tool="nmap"):
        return self.daemon.handle({"id": 7, "cmd": "tool_start", "params": {"tool": tool, "targets": [target], "ssh": alias}})

    def test_a_tool_runs_on_the_ssh_computer_and_ends_with_the_job(self):
        self.use_ssh()
        reply = self.start_remote()
        self.assertTrue(reply["ok"], reply)
        job_id = reply["data"]["ids"][0]
        job = self.wait_for(lambda: self.jobs()[job_id]["status"] == "completed" and self.jobs()[job_id])
        self.assertIn("args: -sT -sV -Pn -n --max-rate 50", job["log_tail"])
        self.assertIn(",8080 192.0.2.1", job["log_tail"])
        self.assertEqual(job["ssh"], "kali-lab")
        self.assertIn("StrictHostKeyChecking=yes", " ".join(self.daemon.scan_procs[job_id]["command"]))
        self.assertIn('"ssh": "kali-lab"', self.daemon.audit_path.read_text())

        # An exec keeps the number that the script prints: this process is the tool itself.
        tool = pathlib.Path(self.temp.name) / "bin" / "nmap"
        tool.write_text('#!/bin/sh\necho "child $$"\nexec sleep 60\n')
        job_id = self.start_remote()["data"]["ids"][0]
        child = self.wait_for(lambda: [line for line in self.jobs()[job_id]["log_tail"].splitlines() if line.startswith("child ")])
        self.daemon.stop_scan(job_id)
        self.wait_for(lambda: not self.is_running(int(child[0].split()[1])))

    def test_ssh_keeps_the_checks_and_names_the_problem(self):
        self.use_ssh()
        for arguments, error in (
            ({"alias": "bare"}, "nmap is not installed on bare"),
            ({"alias": "down"}, "SSH connection to down failed: Host key verification failed."),
            ({"alias": "-oProxyCommand=id"}, "simple host alias"),
            ({"alias": "lab; id"}, "simple host alias"),
            ({"target": "http://198.51.100.7/"}, "outside the active scope"),
            ({"target": "http://127.0.0.1/"}, "another computer"),
            ({"tool": "sqlmap"}, "does not start this tool"),
        ):
            reply = self.start_remote(**arguments)
            self.assertFalse(reply["ok"], arguments)
            self.assertIn(error, reply["error"])
        self.assertEqual(self.jobs(), {})

    def test_ssh_suggestions_are_the_plain_names_of_the_configuration(self):
        folder = pathlib.Path(self.temp.name) / ".ssh"
        folder.mkdir()
        (folder / "config").write_text("Host kali-lab other\n  User x\nhost=third\n\nHost *.example !no ?\nMatch all\n")
        with mock.patch.dict(os.environ, {"HOME": self.temp.name}):
            self.assertEqual(self.daemon.ssh_hosts(), {"hosts": ["kali-lab", "other", "third"]})
        with mock.patch.dict(os.environ, {"HOME": "/nonexistent"}):
            self.assertEqual(self.daemon.ssh_hosts(), {"hosts": []})

    def test_a_broken_installation_is_named(self):
        self.broken.touch()
        tools = {tool["id"]: tool for tool in self.daemon.tool_policies()["tools"]}
        self.assertEqual((tools["whatweb"]["installed"], tools["whatweb"]["works"]), (True, False))
        self.assertIn("Could not find gem", tools["whatweb"]["problem"])
        self.broken.unlink()
        self.assertTrue(all(tool["works"] for tool in self.daemon.tool_policies()["tools"]))

    def test_the_broken_whatweb_wrapper_of_blackarch_is_left_out(self):
        with tempfile.TemporaryDirectory() as folder:
            wrapper = pathlib.Path(folder) / "whatweb"
            wrapper.write_text('#!/bin/sh\ncd /usr/share/whatweb\nexec bundle exec ruby whatweb "$@"\n')
            self.assertEqual(tool_jobs.program(str(wrapper)), ["/usr/bin/ruby", "/usr/share/whatweb/whatweb"])
            wrapper.write_text("#!/usr/bin/env ruby\n")
            self.assertEqual(tool_jobs.program(str(wrapper)), [str(wrapper)])
            self.assertEqual(tool_jobs.program(folder + "/absent"), [folder + "/absent"])

    def test_window_tools_open_without_a_target(self):
        with mock.patch("kuytu_daemon.subprocess.Popen") as popen:
            self.assertTrue(self.daemon.handle({"id": 4, "cmd": "tool_open", "params": {"tool": "wireshark"}})["ok"])
        self.assertEqual(len(popen.call_args.args[0]), 1)
        self.assertFalse(self.daemon.handle({"id": 5, "cmd": "tool_open", "params": {"tool": "sh"}})["ok"])

    def test_the_audit_log_names_the_operation_and_hides_secrets(self):
        secret = "abcdefghijklmnopqrstuvwxyz0123456789"
        job_id = self.start(targets=[f"http://127.0.0.1:8080/?access_token={secret}"])["data"]["ids"][0]
        self.start("sqlmap")
        self.wait_for(lambda: self.jobs()[job_id]["status"] == "completed")
        self.assertEqual(self.daemon.audit_path.stat().st_mode & 0o777, 0o600)
        text = self.daemon.audit_path.read_text()
        self.assertNotIn(secret, text)
        entries = self.daemon.handle({"id": 6, "cmd": "audit_list", "params": {}})["data"]["entries"]
        events = [entry["event"] for entry in entries]
        for event in ("job_started", "job_finished", "tool_start"):
            self.assertIn(event, events)
        self.assertEqual([entry["ok"] for entry in entries if entry["event"] == "tool_start"], [False, True])
        with self.daemon.audit_path.open("a") as log:
            log.write('{"ts": "2026')
        self.assertEqual(len(self.daemon.audit_list()["entries"]), len(entries))
        with mock.patch("kuytu_daemon.AUDIT_LIMIT_BYTES", 10):
            self.daemon._audit("next")
        self.assertEqual(self.daemon.audit_list()["total"], 1)


class PracticeTargetTests(unittest.TestCase):
    """Docker itself is replaced; the isolation was measured with a real container."""

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="kuytu-lab-")
        self.addCleanup(self.temp.cleanup)
        self.daemon = kuytu_daemon.KuytuDaemon(pathlib.Path(self.temp.name) / "state", pathlib.Path(self.temp.name) / "data")
        self.addCleanup(self.daemon.shutdown)
        self.entry = self.daemon._lab_catalog()["juice-shop"]
        self.container = None
        self.calls = []
        self.host = {"Privileged": False, "ReadonlyRootfs": True, "CapDrop": ["ALL"], "PortBindings": {},
                     "NetworkMode": "kuytu-lab", "Memory": 1, "PidsLimit": 200, "SecurityOpt": ["no-new-privileges"]}
        self.daemon._docker = self.docker
        self.daemon._local_docker_context = lambda: ("/usr/bin/docker", "default")
        self.daemon.lab_network_create = lambda: {"exists": True}
        self.stopped = []
        self.daemon._stop_containers_later = self.stopped.extend

    def docker(self, *args, timeout=15):
        self.calls.append(args)
        if args[:2] == ("container", "inspect"):
            if not self.container:
                raise RuntimeError("Error response from daemon: No such container: x")
            return json.dumps([self.container])
        if args[0] == "run":
            self.container = {
                "Id": "abc", "Config": {"Labels": {self.daemon.KUYTU_LAB_LABEL: "true"}, "Image": args[-1]},
                "State": {"Running": True}, "HostConfig": self.host,
                "NetworkSettings": {"Networks": {"kuytu-lab": {"IPAddress": "127.0.0.9"}}},
            }
            return "abc"
        if args[0] == "stop":
            self.container = None
        return ""

    def test_start_is_isolated_and_stop_removes_it(self):
        self.assertEqual(self.daemon.lab_target_start("juice-shop")["state"], "starting")
        run = next(call for call in self.calls if call[0] == "run")
        for option in ("--read-only", "--rm", "--pull=never", "no-new-privileges"):
            self.assertIn(option, run)
        for option in ("--publish", "-p", "--privileged", "host"):
            self.assertNotIn(option, run)
        self.assertEqual(run[run.index("--network") + 1], "kuytu-lab")
        self.assertRegex(run[-1], r"@sha256:[0-9a-f]{64}$")
        self.assertEqual(self.daemon._lab_addresses(), {"127.0.0.9"})
        target = self.daemon.lab_target_list()["targets"][0]
        self.assertEqual((target["state"], target["url"]), ("starting", "http://127.0.0.9:3000/"))
        self.daemon.lab_target_stop("juice-shop")
        self.assertEqual(self.daemon.lab_target_list()["targets"][0]["state"], "stopped")

    def test_a_target_without_full_isolation_is_stopped(self):
        self.host["ReadonlyRootfs"] = False
        with self.assertRaisesRegex(RuntimeError, "isolation"):
            self.daemon.lab_target_start("juice-shop")
        self.assertIsNone(self.container)

    def test_foreign_containers_and_unknown_targets_are_left_alone(self):
        self.daemon.lab_target_start("juice-shop")
        self.container["Config"]["Labels"] = {}
        with self.assertRaises(PermissionError):
            self.daemon.lab_target_stop("juice-shop")
        self.assertNotIn("stop", [call[0] for call in self.calls])
        self.assertEqual(self.daemon._lab_addresses(), set())
        with self.assertRaises(ValueError):
            self.daemon.lab_target_start("../x")

    def test_closing_the_browser_stops_the_target(self):
        self.daemon.lab_target_start("juice-shop")
        self.daemon.shutdown()
        self.assertEqual(self.stopped, ["abc"])

    def test_too_little_memory_refuses_the_start(self):
        with mock.patch("kuytu_daemon.pathlib.Path.read_text", return_value="MemAvailable: 600000 kB\n"), \
             mock.patch.object(self.daemon, "_lab_entry", return_value=self.entry):
            with self.assertRaisesRegex(RuntimeError, "free memory"):
                self.daemon.lab_target_start("juice-shop")
        self.assertIsNone(self.container)


if __name__ == "__main__":
    unittest.main()
