"""Tests for Kuytu's independent SQLite browser store."""
import tempfile
import unittest
from pathlib import Path

from browser.storage import BrowserStore


class BrowserStoreTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.store = BrowserStore(Path(self.tmp.name) / "profile" / "browser.sqlite3")

    def tearDown(self):
        self.store.close()
        self.tmp.cleanup()

    def test_history_only_accepts_http_and_https(self):
        self.store.add_visit("https://example.com", "Example")
        self.store.add_visit("file:///etc/passwd", "local")
        self.store.add_visit("javascript:alert(1)", "script")
        rows = self.store.history()
        self.assertEqual([row["url"] for row in rows], ["https://example.com"])

    def test_bookmark_upsert_remove_and_lookup(self):
        self.store.add_bookmark("https://example.com", "Old")
        self.store.add_bookmark("https://example.com", "Example")
        self.assertTrue(self.store.is_bookmarked("https://example.com"))
        self.assertEqual(self.store.bookmarks()[0]["title"], "Example")
        self.store.remove_bookmark("https://example.com")
        self.assertFalse(self.store.is_bookmarked("https://example.com"))

    def test_history_search_treats_wildcards_as_literal_text(self):
        self.store.add_visit("https://example.com/a_b", "A_B title")
        self.store.add_visit("https://example.com/axb", "AXB title")
        rows = self.store.search_history("_")
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["title"], "A_B title")

    def test_permission_roundtrip(self):
        self.store.save_permission("https://example.com", 4, 1)
        self.assertEqual(self.store.permission("https://example.com", 4), 1)
        self.assertIsNone(self.store.permission("https://other.example", 4))

    def test_history_can_be_cleared(self):
        self.store.add_visit("https://example.com", "Example")
        self.store.clear_history()
        self.assertEqual(self.store.history(), [])

    def test_download_records(self):
        self.store.record_download("https://example.com/file", "/tmp/file", "completed")
        self.assertEqual(self.store.downloads()[0]["state"], "completed")


if __name__ == "__main__":
    unittest.main()
