"""Every button does something, and the Security Tools pane has an English text for each Turkish one."""

import ast
import re
import unittest
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
UI = ROOT / "extension" / "ui"
TURKISH = re.compile("[çğıöşüÇĞİÖŞÜ]")


class ToolsPaneText(HTMLParser):
    """Collects the visible text inside #tools-pane."""

    def __init__(self):
        super().__init__()
        self.depth = 0
        self.texts = []

    def handle_starttag(self, tag, attrs):
        if self.depth and tag == "section" or dict(attrs).get("id") == "tools-pane":
            self.depth += 1

    def handle_endtag(self, tag):
        if self.depth and tag == "section":
            self.depth -= 1

    def handle_data(self, data):
        if self.depth and data.strip():
            self.texts.append(data.strip())


class UiControlTests(unittest.TestCase):
    def test_every_button_has_a_handler(self):
        pages = [*UI.glob("*.html"), ROOT / "gecko" / "newtab" / "newtab.html"]
        for page in pages:
            html = page.read_text(encoding="utf-8")
            script = page.with_suffix(".js").read_text(encoding="utf-8")
            for tag in re.findall(r"<button\b[^>]*>", html):
                name = re.search(r'\bid="([^"]+)"', tag)
                if not name or 'type="submit"' in tag:
                    continue
                with self.subTest(page=page.name, button=name[1]):
                    self.assertRegex(
                        script,
                        rf"""\(?['"]#?{re.escape(name[1])}['"]\)?\)?\??\.(addEventListener|onclick)""",
                    )

    def test_tools_pane_is_fully_translated(self):
        source = (UI / "tools_en.js").read_text(encoding="utf-8")
        known = {a or b for a, b in re.findall(r"""^  (?:'([^'\n]*)'|"([^"\n]*)"): '""", source, re.M)}
        pane = ToolsPaneText()
        pane.feed((UI / "sidebar.html").read_text(encoding="utf-8"))
        self.assertGreater(len(pane.texts), 20)
        daemon = ast.parse((ROOT / "daemon" / "kuytu_daemon.py").read_text(encoding="utf-8"))
        daemon_texts = [n.value for n in ast.walk(daemon) if isinstance(n, ast.Constant) and isinstance(n.value, str)]
        script = (UI / "sidebar.js").read_text(encoding="utf-8")
        script_texts = re.findall(r"'([^'\n]*)'", script[script.index("async function refreshLabNetwork"):])
        for text in filter(TURKISH.search, pane.texts + daemon_texts + script_texts):
            with self.subTest(text=text):
                self.assertIn(text, known)


if __name__ == "__main__":
    unittest.main()
