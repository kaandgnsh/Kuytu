import importlib.util
from pathlib import Path

SPEC = importlib.util.spec_from_file_location(
    "kuytu_progress", Path(__file__).resolve().parents[1] / "scripts" / "kuytu-progress.py")
progress = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(progress)

BUILD_END = "Build completed. Runtime launch skipped by --build-only.\n"


def test_finished_build_ends_the_monitor():
    assert progress.is_finished("make: done\n" + BUILD_END, 11)
    assert progress.is_finished("Install verification passed. This does not replace testing.\n", 11)


def test_monitor_waits_for_a_following_install():
    assert not progress.is_finished(BUILD_END, 1)
    assert not progress.is_finished(BUILD_END + "Installing Kuytu\n", 60)
    assert not progress.is_finished("", 60)
