"""Offscreen runtime checks for the real QtWebEngine browser window."""
import os
import tempfile
import unittest

os.environ.setdefault("QTWEBENGINE_CHROMIUM_FLAGS", "--disable-gpu")
os.environ.setdefault("QTWEBENGINE_DISABLE_SANDBOX", "1")

from PySide6.QtCore import QEventLoop, QTimer, QUrl
from PySide6.QtWidgets import QApplication

from browser.main import KuytuWindow, resolve_input


class BrowserRuntimeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        os.environ["XDG_DATA_HOME"] = cls.temp.name
        cls.app = QApplication.instance() or QApplication(["kuytu-tests"])

    @classmethod
    def tearDownClass(cls):
        cls.temp.cleanup()

    def test_address_resolution_rejects_executable_schemes(self):
        self.assertEqual(resolve_input("https://example.com").scheme(), "https")
        self.assertEqual(resolve_input("example.com").host(), "example.com")
        self.assertEqual(resolve_input("localhost:3000").host(), "localhost")
        self.assertEqual(resolve_input("javascript:alert(1)").host(), "html.duckduckgo.com")
        self.assertEqual(resolve_input("file:///etc/passwd").host(), "html.duckduckgo.com")

    def test_private_profile_is_off_the_record_and_has_a_tab(self):
        window = KuytuWindow(private=True)
        self.assertTrue(window.profile.isOffTheRecord())
        self.assertEqual(window.tabs.count(), 1)
        self.assertEqual(window.current_view().url(), QUrl("about:blank"))
        window.close()

    def test_embedded_webengine_renders_a_local_page(self):
        window = KuytuWindow(private=True)
        view = window.current_view()
        loop = QEventLoop()
        view.loadFinished.connect(lambda _ok: loop.quit())
        view.setHtml("<html><head><title>Kuytu smoke</title></head><body>rendered</body></html>")
        QTimer.singleShot(8000, loop.quit)
        loop.exec()
        self.assertEqual(view.title(), "Kuytu smoke")
        window.close()

    def test_normal_profile_is_persistent_and_uses_its_own_storage(self):
        window = KuytuWindow(private=False)
        self.assertFalse(window.profile.isOffTheRecord())
        self.assertTrue(window.store.path.exists())
        self.assertIn("kuytu", str(window.store.path).lower())
        window.close()


if __name__ == "__main__":
    unittest.main()
