# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import pathlib
import sys
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "daemon"))

from kuytu_daemon import read_linux_power_status  # noqa: E402


class LinuxPowerStatusTests(unittest.TestCase):
    def write_supply(self, root, name, values):
        supply = root / name
        supply.mkdir()
        for key, value in values.items():
            (supply / key).write_text(str(value) + "\n", encoding="ascii")
        return supply

    def test_reports_battery_mode_and_low_capacity(self):
        with tempfile.TemporaryDirectory() as temp:
            root = pathlib.Path(temp)
            self.write_supply(root, "BAT0", {
                "type": "Battery",
                "status": "Discharging",
                "capacity": 19,
            })
            self.write_supply(root, "AC", {"type": "Mains", "online": 0})

            result = read_linux_power_status(root)

        self.assertTrue(result["available"])
        self.assertTrue(result["on_battery"])
        self.assertEqual(result["battery_percent"], 19)
        self.assertFalse(result["charging"])
        self.assertEqual(result["source"], "linux-sysfs")

    def test_reports_external_power_and_charging(self):
        with tempfile.TemporaryDirectory() as temp:
            root = pathlib.Path(temp)
            self.write_supply(root, "BAT0", {
                "type": "Battery",
                "status": "Charging",
                "capacity": 72,
            })
            self.write_supply(root, "AC", {"type": "Mains", "online": 1})

            result = read_linux_power_status(root)

        self.assertTrue(result["available"])
        self.assertFalse(result["on_battery"])
        self.assertTrue(result["external_power"])
        self.assertTrue(result["charging"])
        self.assertEqual(result["battery_percent"], 72)

    def test_no_battery_is_not_guessed_as_battery_mode(self):
        with tempfile.TemporaryDirectory() as temp:
            root = pathlib.Path(temp)
            self.write_supply(root, "AC", {"type": "Mains", "online": 1})
            result = read_linux_power_status(root)

        self.assertFalse(result["available"])
        self.assertFalse(result["on_battery"])
        self.assertIsNone(result["battery_percent"])
        self.assertEqual(result["source"], "no-battery")

    def test_missing_power_supply_directory_is_reported(self):
        with tempfile.TemporaryDirectory() as temp:
            missing = pathlib.Path(temp) / "does-not-exist"
            result = read_linux_power_status(missing)

        self.assertFalse(result["available"])
        self.assertEqual(result["source"], "sysfs-unavailable")

    def test_capacity_is_clamped_to_linux_percentage_range(self):
        with tempfile.TemporaryDirectory() as temp:
            root = pathlib.Path(temp)
            self.write_supply(root, "BAT0", {
                "type": "Battery",
                "status": "Unknown",
                "capacity": 140,
            })
            result = read_linux_power_status(root)

        self.assertEqual(result["battery_percent"], 100)


if __name__ == "__main__":
    unittest.main()
