"""Offscreen runtime checks for the real QtWebEngine browser window."""
import os
import tempfile
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from threading import Thread
from pathlib import Path

os.environ.setdefault("QTWEBENGINE_CHROMIUM_FLAGS", "--disable-gpu")
os.environ.setdefault("QTWEBENGINE_DISABLE_SANDBOX", "1")

from PySide6.QtCore import QEventLoop, QTimer, QUrl
from PySide6.QtWidgets import QApplication

from browser.main import KuytuWindow, resolve_input


class BrowserRuntimeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        cls.original_home = os.environ.get("HOME")
        cls.original_xdg_data = os.environ.get("XDG_DATA_HOME")
        cls.original_xdg_config = os.environ.get("XDG_CONFIG_HOME")
        os.environ["HOME"] = cls.temp.name
        os.environ["XDG_DATA_HOME"] = str(Path(cls.temp.name) / ".local" / "share")
        os.environ["XDG_CONFIG_HOME"] = str(Path(cls.temp.name) / ".config")
        cls.app = QApplication.instance() or QApplication(["kuytu-tests"])

    @classmethod
    def tearDownClass(cls):
        if cls.original_home is None:
            os.environ.pop("HOME", None)
        else:
            os.environ["HOME"] = cls.original_home
        if cls.original_xdg_data is None:
            os.environ.pop("XDG_DATA_HOME", None)
        else:
            os.environ["XDG_DATA_HOME"] = cls.original_xdg_data
        if cls.original_xdg_config is None:
            os.environ.pop("XDG_CONFIG_HOME", None)
        else:
            os.environ["XDG_CONFIG_HOME"] = cls.original_xdg_config
        cls.temp.cleanup()

    def test_address_resolution_rejects_executable_schemes(self):
        self.assertEqual(resolve_input("https://example.com").scheme(), "https")
        self.assertEqual(resolve_input("example.com").host(), "example.com")
        self.assertEqual(resolve_input("örnek.com").scheme(), "https")
        self.assertEqual(resolve_input("weather").host(), "html.duckduckgo.com")
        self.assertEqual(resolve_input("localhost:3000").host(), "localhost")
        self.assertEqual(resolve_input("javascript:alert(1)").host(), "html.duckduckgo.com")
        self.assertEqual(resolve_input("file:///etc/passwd").host(), "html.duckduckgo.com")

    def test_normal_strict_and_pentest_profiles_are_separate(self):
        normal = KuytuWindow(mode="normal")
        strict = KuytuWindow(mode="strict")
        pentest = KuytuWindow(mode="pentest")
        try:
            self.assertFalse(normal.profile.isOffTheRecord())
            self.assertTrue(strict.profile.isOffTheRecord())
            self.assertFalse(pentest.profile.isOffTheRecord())
            self.assertIsNone(strict.store)
            self.assertNotEqual(normal.store.path, pentest.store.path)
        finally:
            normal.close()
            strict.close()
            pentest.close()

    def test_persistent_profile_lock_prevents_second_process_instance(self):
        window = KuytuWindow(mode="normal")
        try:
            with self.assertRaises(RuntimeError):
                KuytuWindow(mode="normal")
        finally:
            window.close()

    def test_profile_permission_management_api_is_available(self):
        window = KuytuWindow(mode="normal")
        try:
            self.assertTrue(hasattr(window.profile, "listAllPermissions"))
            self.assertTrue(hasattr(window.profile, "setPersistentPermissionsPolicy"))
        finally:
            window.close()

    def test_tab_lifecycle_api_is_available(self):
        window = KuytuWindow(private=True)
        try:
            page = window.current_view().page()
            self.assertTrue(hasattr(page, "recommendedState"))
            self.assertTrue(hasattr(page, "setLifecycleState"))
            state = page.lifecycleState()
            self.assertEqual(getattr(state, "name", str(state)), "Active")
        finally:
            window.close()

    def test_private_and_strict_modes_open_requested_urls(self):
        private = KuytuWindow(private=True, initial_urls=["https://example.com"])
        strict = KuytuWindow(mode="strict", initial_urls=["https://example.org"])
        try:
            self.assertEqual(private.current_view().url().host(), "example.com")
            self.assertEqual(strict.current_view().url().host(), "example.org")
            self.assertTrue(private.profile.isOffTheRecord())
            self.assertTrue(strict.profile.isOffTheRecord())
        finally:
            private.close()
            strict.close()

    def test_private_profile_is_off_the_record_and_has_a_tab(self):
        window = KuytuWindow(private=True)
        try:
            self.assertTrue(window.profile.isOffTheRecord())
            self.assertEqual(window.tabs.count(), 1)
            self.assertEqual(window.current_view().url(), QUrl("about:blank"))
        finally:
            window.close()

    def test_embedded_webengine_renders_a_local_page(self):
        window = KuytuWindow(private=True)
        view = window.current_view()
        loop = QEventLoop()

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                body = b"<html><head><title>Kuytu smoke</title></head><body>rendered</body></html>"
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

            def log_message(self, *_args):
                pass

        server = HTTPServer(("127.0.0.1", 0), Handler)
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            def finish_local_page(ok):
                if ok and view.url().host() == "127.0.0.1":
                    loop.quit()

            view.loadFinished.connect(finish_local_page)
            view.setUrl(QUrl(f"http://127.0.0.1:{server.server_port}/"))
            QTimer.singleShot(8000, loop.quit)
            loop.exec()
            self.assertEqual(view.title(), "Kuytu smoke")
        finally:
            server.shutdown()
            server.server_close()
            window.close()

    def test_normal_profile_is_persistent_and_uses_its_own_storage(self):
        window = KuytuWindow(private=False)
        self.assertFalse(window.profile.isOffTheRecord())
        self.assertTrue(window.store.path.exists())
        self.assertIn("kuytu", str(window.store.path).lower())
        window.close()


if __name__ == "__main__":
    unittest.main()
