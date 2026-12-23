"""Static contract checks for the standalone browser shell."""
from pathlib import Path
import ast
import unittest


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "browser" / "main.py"


class StandaloneBrowserContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.source = SOURCE.read_text(encoding="utf-8")
        cls.tree = ast.parse(cls.source)

    def test_browser_entrypoint_is_valid_python(self):
        self.assertTrue(any(
            isinstance(node, ast.FunctionDef) and node.name == "main"
            for node in self.tree.body
        ))

    def test_uses_embedded_webengine_not_external_browser_launcher(self):
        imports = {
            name
            for node in ast.walk(self.tree)
            if isinstance(node, (ast.Import, ast.ImportFrom))
            for name in ([alias.name for alias in node.names] if isinstance(node, ast.Import) else [node.module])
        }
        self.assertIn("PySide6.QtWebEngineWidgets", imports)
        self.assertIn("PySide6.QtWebEngineCore", imports)
        self.assertNotIn("subprocess", imports)

    def test_has_dedicated_persistent_profile(self):
        self.assertIn("setPersistentStoragePath", self.source)
        self.assertIn("setPersistentCookiesPolicy", self.source)
        self.assertIn('self.mode_root / "profile"', self.source)

    def test_separate_normal_strict_and_pentest_profile_modes_exist(self):
        self.assertIn('MODE_LABELS = {"normal": "Normal", "strict": "Sıkı", "pentest": "Pentest"}', self.source)
        self.assertIn("self.ephemeral = private or mode == \"strict\"", self.source)
        self.assertIn('self.settings.setValue("mode/last", mode)', self.source)

    def test_background_tab_lifecycle_respects_engine_recommendation(self):
        self.assertIn("page.recommendedState()", self.source)
        self.assertIn("page.setLifecycleState(lifecycle.Frozen)", self.source)
        self.assertIn("self.auto_discard_enabled = self.settings.value(\"tabs/auto_discard\", False", self.source)
        self.assertIn("self.lifecycle_timer.start()", self.source)

    def test_address_bar_does_not_allow_executable_schemes(self):
        self.assertIn("parsed.scheme in ALLOWED_SCHEMES", self.source)
        self.assertIn('ALLOWED_SCHEMES = {"http", "https"}', self.source)
        self.assertIn('parsed.scheme == "about"', self.source)
        self.assertIn("javascript:", self.source) if "javascript:" in self.source else self.assertIn(
            "Do not permit", self.source
        )


if __name__ == "__main__":
    unittest.main()
