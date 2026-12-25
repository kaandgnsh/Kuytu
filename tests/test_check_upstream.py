# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""The version check and the engine update, with invented versions and small repositories."""
import fcntl
import importlib.util
import json
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]


def load(name):
    spec = importlib.util.spec_from_file_location(name.replace("-", "_"), ROOT / f"scripts/{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.fixture(autouse=True)
def home(tmp_path, monkeypatch):
    monkeypatch.setenv("HOME", str(tmp_path / "home"))
    monkeypatch.setenv("XDG_CONFIG_HOME", str(tmp_path / "config"))
    monkeypatch.setenv("XDG_DATA_HOME", str(tmp_path / "data"))
    # No desktop notification from a test.
    monkeypatch.setattr(shutil, "which", lambda name: None)
    return tmp_path


def versions(tmp_path, latest):
    path = tmp_path / "versions.json"
    path.write_text(json.dumps({"FIREFOX_ESR": latest, "FIREFOX_ESR_NEXT": ""}), encoding="utf-8")
    return path


def test_versions_are_compared_as_numbers():
    check = load("check-upstream")
    parse = check.parse_version
    assert parse("153.9.0esr") == parse("153.9.0") == (153, 9, 0)
    assert parse("153.10.0esr") > parse("153.9.2esr") > parse("153.9.0esr")
    assert parse("166.0esr") == (166, 0, 0)
    for wrong in ("", "153", "153.9.0.1", "153.9b2", "latest", None):
        with pytest.raises(check.UpstreamError):
            parse(wrong)


def test_check_writes_what_the_browser_shows(tmp_path, monkeypatch, capsys):
    check = load("check-upstream")
    locked = check.lock_value("release_version")
    state = lambda: json.loads(check.state_file().read_text(encoding="utf-8"))
    assert check.main(["--data", str(versions(tmp_path, f"{locked}esr"))]) == 0
    assert state()["latest"] == locked and state()["checkedAt"] and state()["failedAt"] is None
    assert check.main(["--data", str(versions(tmp_path, "153.99.0esr"))]) == check.NEWER
    assert state()["latest"] == "153.99.0"
    assert check.ADVISORIES_URL in capsys.readouterr().out
    # An older answer, for example from a stale copy, is no update.
    assert check.main(["--data", str(versions(tmp_path, "140.1.0esr"))]) == 0
    # A failed check keeps the last answer and says that it failed.
    assert check.main(["--data", str(tmp_path / "missing.json")]) == 1
    assert state()["latest"] == "140.1.0" and state()["failedAt"]
    assert check.main(["--data", str(versions(tmp_path, 5))]) == 1


def test_daily_check_tells_once_and_can_be_off(tmp_path, monkeypatch):
    check = load("check-upstream")
    told = []
    monkeypatch.setattr(shutil, "which", lambda name: name)
    monkeypatch.setattr(subprocess, "run", lambda command, **_: told.append(command))
    data = ["--daily", "--data", str(versions(tmp_path, "153.99.0esr"))]
    assert check.main(data) == check.NEWER
    assert check.main(data) == check.NEWER
    assert len(told) == 1 and "153.99.0" in told[0][-1]
    check.write_state(daily=False, latest=None)
    assert check.main(data) == 0
    assert check.read_state()["latest"] is None


def git(folder, *arguments):
    return subprocess.run(["git", "-C", str(folder), "-c", "user.name=test", "-c", "user.email=test@example.org", *arguments],
                          check=True, capture_output=True, text=True).stdout.strip()


class Setup:
    """A small upstream with two releases, the source tree of Kuytu and its repository."""

    def __init__(self, tmp_path, monkeypatch, breaks_patch=False):
        self.update = load("update-engine")
        self.upstream, self.source, self.root = (tmp_path / name for name in ("upstream", "source", "kuytu"))
        self.upstream.mkdir()
        git(self.upstream, "init", "--quiet")
        for option in ("allowFilter", "allowAnySHA1InWant"):
            git(self.upstream, "config", f"uploadpack.{option}", "true")
        engine = self.upstream / "engine.txt"
        engine.write_text("one\ntwo\nthree\n", encoding="utf-8")
        git(self.upstream, "add", ".")
        git(self.upstream, "commit", "--quiet", "-m", "old")
        git(self.upstream, "tag", "FIREFOX_153_9_0esr_RELEASE")
        subprocess.run(["git", "clone", "--quiet", str(self.upstream), str(self.source)], check=True, capture_output=True)
        self.old = git(self.source, "rev-parse", "HEAD")
        engine.write_text("one\nchanged\nthree\n" if breaks_patch else "one\ntwo\nthree\nfour\n", encoding="utf-8")
        git(self.upstream, "commit", "--quiet", "-am", "new")
        # Mozilla signs its tags, so the tag is an object of its own.
        git(self.upstream, "tag", "-a", "-m", "release", "FIREFOX_153_9_1esr_RELEASE")
        self.new = git(self.upstream, "rev-parse", "HEAD")

        real = self.update.upstream.lock_value("release_commit")
        for name in self.update.VERSION_FILES:
            (self.root / name).parent.mkdir(parents=True, exist_ok=True)
            (self.root / name).write_text((ROOT / name).read_text(encoding="utf-8").replace(real, self.old), encoding="utf-8")
        patches = self.root / "gecko/patches"
        patches.mkdir()
        (self.source / "engine.txt").write_text("one\ntwo, by Kuytu\nthree\n", encoding="utf-8")
        (patches / "words.patch").write_text(git(self.source, "diff") + "\n", encoding="utf-8")
        git(self.root, "init", "--quiet")
        git(self.root, "add", ".")
        git(self.root, "commit", "--quiet", "-m", "kuytu")
        monkeypatch.setattr(self.update, "ROOT", self.root)
        lock = self.root / "gecko/UPSTREAM.lock"
        read = self.update.upstream.lock_value
        monkeypatch.setattr(self.update.upstream, "lock_value", lambda key: read(key, lock))
        monkeypatch.setattr(self.update, "available_memory", lambda: 16.0)
        self.data = versions(tmp_path, "153.9.1esr")
        self.log = tmp_path / "log"

    def run(self, *arguments, build="true", check="true"):
        parse = self.update.argparse.ArgumentParser.parse_args

        def with_commands(parser, given=None):
            options = parse(parser, given)
            options.build_command = ["sh", "-c", f"echo build >> {self.log}; {build}"]
            options.check_command = ["sh", "-c", check]
            options.install_command = ["sh", "-c", f"echo install >> {self.log}"]
            return options

        self.update.argparse.ArgumentParser.parse_args = with_commands
        try:
            return self.update.main(["--source", str(self.source), "--data", str(self.data), *arguments])
        finally:
            self.update.argparse.ArgumentParser.parse_args = parse

    @property
    def steps(self):
        return self.log.read_text(encoding="utf-8").split() if self.log.exists() else []

    def assert_untouched(self):
        assert git(self.source, "rev-parse", "HEAD") == self.old
        assert (self.source / "engine.txt").read_text(encoding="utf-8") == "one\ntwo, by Kuytu\nthree\n"
        assert git(self.root, "status", "--porcelain", "--untracked-files=no") == ""


def test_update_raises_the_lock_builds_and_installs(tmp_path, monkeypatch):
    setup = Setup(tmp_path, monkeypatch)
    assert setup.run("--dry-run") == 0
    assert setup.steps == []
    setup.assert_untouched()

    assert setup.run() == 0
    assert setup.steps == ["build", "install"]
    assert git(setup.source, "rev-parse", "HEAD") == setup.new
    lock = (setup.root / "gecko/UPSTREAM.lock").read_text(encoding="utf-8")
    assert "release_version: 153.9.1\n" in lock and f"release_commit: {setup.new}\n" in lock
    for name in setup.update.VERSION_FILES:
        text = (setup.root / name).read_text(encoding="utf-8")
        assert "FIREFOX_153_9_0esr" not in text and setup.old not in text, name
    # The history in the same file stays true.
    assert "153.9.0 release tag'inden 320 commit" in (setup.root / "gecko/README.md").read_text(encoding="utf-8")


def test_a_patch_that_does_not_fit_stops_before_any_change(tmp_path, monkeypatch, capsys):
    setup = Setup(tmp_path, monkeypatch, breaks_patch=True)
    assert setup.run() == 1
    assert "words.patch" in capsys.readouterr().err
    assert setup.steps == []
    setup.assert_untouched()


def test_a_failed_build_or_check_brings_everything_back(tmp_path, monkeypatch, capsys):
    setup = Setup(tmp_path, monkeypatch)
    assert setup.run(build="echo the compiler is sad; exit 2") == 1
    assert "the compiler is sad" in capsys.readouterr().err
    setup.assert_untouched()
    assert setup.run(check="echo a test failed; exit 1") == 1
    assert "a test failed" in capsys.readouterr().err
    setup.assert_untouched()
    assert setup.steps == ["build", "build"]


def test_an_open_browser_is_not_replaced(tmp_path, monkeypatch, capsys):
    setup = Setup(tmp_path, monkeypatch)
    folder = tmp_path / "data/kuytu"
    folder.mkdir(parents=True)
    # gecko-run.sh holds this lock while the browser runs.
    with (folder / ".lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_SH)
        assert setup.run() == 0
    assert setup.steps == ["build"]
    assert "Kuytu açık" in capsys.readouterr().out


def test_update_refuses_what_it_cannot_do_safely(tmp_path, monkeypatch, capsys):
    setup = Setup(tmp_path, monkeypatch)
    setup.data = versions(tmp_path, "166.1.0esr")
    assert setup.run() == 1
    assert "ana ESR" in capsys.readouterr().err
    setup.data = versions(tmp_path, "153.9.2esr")
    assert setup.run() == 1
    assert "FIREFOX_153_9_2esr_RELEASE" in capsys.readouterr().err
    setup.data = versions(tmp_path, "153.9.0esr")
    assert setup.run() == 0
    setup.data = versions(tmp_path, "153.9.1esr")
    monkeypatch.setattr(setup.update, "available_memory", lambda: 1.0)
    assert setup.run() == 1
    readme = setup.root / "README.md"
    text = readme.read_text(encoding="utf-8")
    readme.write_text(text + "note\n", encoding="utf-8")
    assert setup.run() == 1
    assert "README.md" in capsys.readouterr().err
    readme.write_text(text, encoding="utf-8")
    assert setup.steps == []
    setup.assert_untouched()
