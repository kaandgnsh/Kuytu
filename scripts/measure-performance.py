#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Measure how long Kuytu needs to start and to restore a session, and how much memory it uses.

Every run uses a temporary profile, never one of the user. The numbers come from the browser
itself. It needs a display, because a browser without a window never paints. To compare with another Firefox under the same conditions:

    python3 scripts/measure-performance.py
    python3 scripts/measure-performance.py --binary /usr/bin/firefox --plain
"""

import argparse
import json
import os
import pathlib
import shutil
import socket
import statistics
import subprocess
import tempfile
import time

ROOT = pathlib.Path(__file__).resolve().parents[1]
INSTALLED = pathlib.Path.home() / ".local/share/kuytu/app/kuytu"
STARTUP = """
const done = arguments[arguments.length - 1];
(async () => {
  const window = Services.wm.getMostRecentWindow("navigator:browser");
  let info;
  do {
    await new Promise(next => window.setTimeout(next, 100));
    info = Services.startup.getStartupInfo();
  } while (!info.sessionRestored || !info.firstPaint);
  await new Promise(next => window.setTimeout(next, 3000));
  const main = await ChromeUtils.requestProcInfo();
  const memory = [main, ...main.children].reduce((sum, { memory }) => sum + memory, 0);
  done({ paint: info.firstPaint - info.process, restored: info.sessionRestored - info.process,
    memory: memory / 1048576, tabs: window.gBrowser.tabs.length });
})().catch(error => done({ error: String(error) }));
"""
OPEN_TABS = """
const [urls, done] = arguments;
const window = Services.wm.getMostRecentWindow("navigator:browser");
Promise.all(urls.map(url => new Promise(loaded => {
  const tab = window.gBrowser.addTrustedTab(url);
  const listener = { onStateChange(browser, _progress, _request, flags) {
    if (browser === tab.linkedBrowser && flags & Ci.nsIWebProgressListener.STATE_STOP && browser.currentURI.spec === url) {
      window.gBrowser.removeTabsProgressListener(listener);
      loaded();
    }
  } };
  window.gBrowser.addTabsProgressListener(listener);
}))).then(() => done(window.gBrowser.tabs.length));
"""


class Browser:
    """One start of the browser, controlled through its own remote protocol (Marionette)."""

    def __init__(self, binary: pathlib.Path, profile: pathlib.Path):
        with socket.socket() as free:
            free.bind(("127.0.0.1", 0))
            port = free.getsockname()[1]
        with (profile / "user.js").open("a", encoding="utf-8") as prefs:
            prefs.write(f'\nuser_pref("marionette.port", {port});\n')
        command = [str(binary), "--profile", str(profile), "--no-remote", "--marionette", "--remote-allow-system-access"]
        self.process = subprocess.Popen(command, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                        env={**os.environ, "MOZ_REMOTE_ALLOW_SYSTEM_ACCESS": "1"})
        try:
            self.connect(port)
        except BaseException:
            self.process.kill()
            raise

    def __enter__(self):
        return self

    def __exit__(self, *_error) -> None:
        # Does nothing after a normal end; after an error the browser must not stay open.
        self.process.kill()
        self.process.wait()

    def connect(self, port: int) -> None:
        end = time.monotonic() + 60
        while True:
            try:
                self.socket = socket.create_connection(("127.0.0.1", port), 60)
                break
            except OSError:
                if time.monotonic() > end or self.process.poll() is not None:
                    raise RuntimeError("the browser did not start") from None
                time.sleep(0.05)
        self.stream = self.socket.makefile("rb")
        self.count = 0
        self.read()
        self.call("WebDriver:NewSession", capabilities={})
        self.call("WebDriver:SetTimeouts", script=90000)
        self.call("Marionette:SetContext", value="chrome")

    def read(self):
        length = b""
        while (byte := self.stream.read(1)) != b":":
            if not byte:
                raise RuntimeError("the browser closed the connection")
            length += byte
        return json.loads(self.stream.read(int(length)))

    def call(self, name: str, **params):
        self.count += 1
        message = json.dumps([0, self.count, name, params]).encode()
        self.socket.sendall(str(len(message)).encode() + b":" + message)
        _kind, _id, error, result = self.read()
        if error:
            raise RuntimeError(error["message"])
        return result

    def run(self, script: str, *args):
        value = self.call("WebDriver:ExecuteAsyncScript", script=script, args=list(args), sandbox="system")["value"]
        if isinstance(value, dict) and "error" in value:
            raise RuntimeError(value["error"])
        return value

    def quit(self) -> None:
        self.call("Marionette:Quit", flags=["eAttemptQuit"])
        self.socket.close()
        try:
            self.process.wait(60)
        except subprocess.TimeoutExpired:
            raise RuntimeError("the browser did not quit") from None


def measure(binary: pathlib.Path, profile: pathlib.Path, runs: int) -> list[dict]:
    results = []
    for _run in range(runs):
        with Browser(binary, profile) as browser:
            results.append(browser.run(STARTUP))
            browser.quit()
    return results


def report(name: str, results: list[dict]) -> None:
    parts = []
    for key, label, unit in (("paint", "first paint", "ms"), ("restored", "session ready", "ms"), ("memory", "memory", "MB")):
        values = [result[key] for result in results]
        parts.append(f"{label} {statistics.median(values):.0f} {unit} ({min(values):.0f}-{max(values):.0f})")
    print(f"{name}: " + ", ".join(parts), flush=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--binary", type=pathlib.Path, default=INSTALLED)
    parser.add_argument("--runs", type=int, default=7)
    parser.add_argument("--tabs", type=int, default=20)
    parser.add_argument("--plain", action="store_true", help="do not use the profile files of Kuytu")
    args = parser.parse_args()
    if not args.binary.exists():
        parser.error(f"{args.binary} does not exist")

    with tempfile.TemporaryDirectory(prefix="kuytu-measure-") as folder:
        profile = pathlib.Path(folder, "profile")
        if args.plain:
            profile.mkdir()
        else:
            shutil.copytree(ROOT / "gecko/profile", profile)
        with (profile / "user.js").open("a", encoding="utf-8") as prefs:
            # Nothing may be fetched for the first start, and nothing may ask a question.
            prefs.write('\nuser_pref("browser.shell.checkDefaultBrowser", false);\n'
                        'user_pref("browser.aboutwelcome.enabled", false);\n'
                        'user_pref("datareporting.policy.dataSubmissionEnabled", false);\n'
                        'user_pref("browser.warnOnQuit", false);\n')
        # The first start creates the profile and fills the caches; it is not counted.
        measure(args.binary, profile, 1)
        report("Start", measure(args.binary, profile, args.runs))

        urls = []
        for number in range(args.tabs):
            page = pathlib.Path(folder, f"page-{number}.html")
            page.write_text(f"<!doctype html><title>Page {number}</title>" + "<p>Some text for this page.</p>" * 2000)
            urls.append(page.as_uri())
        with (profile / "user.js").open("a", encoding="utf-8") as prefs:
            prefs.write('user_pref("browser.startup.page", 3);\n')
        with Browser(args.binary, profile) as browser:
            browser.run(OPEN_TABS, urls)
            browser.quit()
        results = measure(args.binary, profile, args.runs)
        if min(result["tabs"] for result in results) < args.tabs:
            raise RuntimeError("the session was not restored")
        report(f"Start with {args.tabs} saved tabs", results)


if __name__ == "__main__":
    main()
