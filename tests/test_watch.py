"""The daily look at the targets of a client job."""

from __future__ import annotations

import datetime
import pathlib
import sys
import tempfile
import time
import unittest
from unittest import mock

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "daemon"))

import watch  # noqa: E402
from kuytu_daemon import KuytuDaemon  # noqa: E402

DAY = datetime.date(2026, 12, 10)
PAGE = {"status": 200, "secure": True, "location": "", "cert_end": "2027-06-01", "cert_serial": "01",
        "headers": {"server": "nginx/1.18.0", "strict-transport-security": "max-age=31536000"}}


class WatchTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = pathlib.Path(folder.name)
        self.daemon = KuytuDaemon(state_dir=self.root / "state", data_dir=self.root / "data")
        self.daemon.start_tool = mock.Mock()

    def call(self, command, **params):
        answer = self.daemon.handle({"id": 1, "cmd": command, "params": params})
        self.assertTrue(answer["ok"], answer)
        return answer["data"]

    def job(self, start=-1, end=30):
        today = datetime.date.today()
        return self.call("job_save", client="Örnek Ltd.", targets="shop.example\n*.lab.example\n192.0.2.0/24", authoriser="A. B.", folder=str(self.root / "jobs"),
                         date_from=(today + datetime.timedelta(start)).isoformat(), date_to=(today + datetime.timedelta(end)).isoformat())

    def wait(self):
        for _ in range(200):
            if not watch.running:
                return
            time.sleep(0.01)
        self.fail("the look did not end")

    def test_differences(self):
        def what(old, new):
            return [change["what"] for change in watch.compare(old, {**new}, DAY)]
        self.assertEqual(what(None, PAGE), [])
        self.assertEqual(what(PAGE, PAGE), [])
        self.assertEqual(what(None, {**PAGE, "cert_end": "2026-12-15"}), ["cert-ends"])
        self.assertEqual(what({**PAGE, "cert_end": "2026-12-15", "cert_step": 7}, {**PAGE, "cert_end": "2026-12-15"}), [])
        self.assertEqual(what({**PAGE, "cert_end": "2026-12-13", "cert_step": 7}, {**PAGE, "cert_end": "2026-12-13"}), ["cert-ends"])
        self.assertEqual(watch.compare(None, {**PAGE, "cert_end": "2026-12-01"}, DAY)[0]["days"], -9)
        self.assertEqual(what({**PAGE, "cert_serial": "00"}, PAGE), ["cert-new"])
        self.assertEqual(what(PAGE, {**PAGE, "headers": {"server": "nginx/1.29.0", "x-frame-options": "DENY"}}), ["header-gone", "header-new", "header-changed"])
        self.assertEqual(what(PAGE, {**PAGE, "status": 500, "headers": {}}), ["status"])
        self.assertEqual(what(PAGE, {"down": "timeout"}), ["down"])
        self.assertEqual(what({"down": "timeout"}, {"down": "timeout"}), [])
        self.assertEqual(what({"down": "timeout"}, PAGE), ["up"])
        self.assertEqual(what(PAGE, {"status": 200, "secure": False, "location": "", "headers": PAGE["headers"]}), ["plain"])

    def test_off_by_default_and_only_hosts_of_the_job(self):
        self.job()
        with mock.patch.object(watch, "look", side_effect=AssertionError("must not look")):
            self.assertEqual(self.call("watch_tick"), {"on": False, "started": 0})
        shown = self.call("job_home")["open"]["watch"]
        self.assertEqual((shown["on"], [host["host"] for host in shown["hosts"]]), (False, ["shop.example"]))
        for host in ("other.example", "shop.example/x", "--help", "192.0.2.1", ""):
            answer = self.daemon.handle({"id": 1, "cmd": "watch_save", "params": {"on": True, "time": "00:00", "hosts": [{"host": host}]}})
            self.assertFalse(answer["ok"], host)

    def test_runs_once_a_day_and_shows_only_changes(self):
        self.job()
        self.call("watch_save", on=True, time="00:00", hosts=[{"host": "shop.example", "ports": False}, {"host": "a.lab.example"}])
        with mock.patch.object(watch, "look", side_effect=lambda host: {**PAGE, "headers": dict(PAGE["headers"])}) as look:
            self.assertEqual(self.call("watch_tick"), {"on": True, "started": 1})
            self.wait()
            self.assertEqual(self.call("watch_tick")["started"], 0)
        self.assertEqual(look.call_count, 2)
        self.assertEqual(self.call("job_home")["open"]["watch"]["changes"], [])
        self.daemon.start_tool.assert_not_called()
        with mock.patch.object(watch, "look", return_value={**PAGE, "headers": {}}):
            self.call("watch_now")
            self.wait()
        shown = self.call("job_home")["open"]["watch"]["changes"]
        self.assertEqual({change["host"] for change in shown}, {"shop.example", "a.lab.example"})
        self.assertEqual(self.call("watch_seen")["changes"], [])

    def test_waits_for_the_time_of_the_user(self):
        self.job()
        self.call("watch_save", on=True, time="09:30", hosts=[{"host": "shop.example"}])
        today = datetime.datetime.combine(datetime.date.today(), datetime.time())
        with mock.patch.object(watch, "look", return_value=dict(PAGE)):
            self.assertEqual(watch.tick(self.daemon, today.replace(hour=9, minute=29))["started"], 0)
            self.assertEqual(watch.tick(self.daemon, today.replace(hour=18))["started"], 1)
            self.wait()

    def test_never_without_a_valid_permission(self):
        for start, end in ((-30, -1), (1, 30)):
            job = self.job(start, end)["id"]
            self.call("watch_save", on=True, time="00:00", hosts=[{"host": "shop.example", "ports": True}])
            with mock.patch.object(watch, "look", side_effect=AssertionError("must not look")):
                self.assertEqual(self.call("watch_tick"), {"on": False, "started": 0})
                self.assertFalse(self.daemon.handle({"id": 1, "cmd": "watch_now"})["ok"])
            self.call("job_archive", id=job)
        self.job()
        archived = self.call("job_home")["open"]["id"]
        self.call("watch_save", on=True, time="00:00", hosts=[{"host": "shop.example"}])
        self.call("job_archive", id=archived)
        self.assertEqual(self.call("watch_tick"), {"on": False, "started": 0})
        self.daemon.start_tool.assert_not_called()

    def test_port_check_is_the_job_of_the_scan_tab(self):
        self.job()
        self.call("watch_save", on=True, time="00:00", hosts=[{"host": "shop.example", "ports": True}])
        self.daemon.start_tool.side_effect = RuntimeError("only in the pentest mode")
        with mock.patch.object(watch, "look", return_value=dict(PAGE)), mock.patch("sys.stderr"):
            self.call("watch_tick")
            self.wait()
        self.daemon.start_tool.assert_called_once_with({"tool": "nmap", "targets": ["shop.example"]})


if __name__ == "__main__":
    unittest.main()
