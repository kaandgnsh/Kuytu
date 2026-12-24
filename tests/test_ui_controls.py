"""Every button does something, and the Security Tools pane has an English text for each Turkish one."""

import ast
import json
import re
import shutil
import subprocess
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
    @unittest.skipUnless(shutil.which("node"), "node is not installed")
    def test_button_of_a_tool_works_again_after_it_was_used(self):
        source = (UI / "sidebar.js").read_text()
        function = source[source.index("function labButton("):source.index("function renderLabTarget(")]
        script = """
          const make = () => ({ addEventListener(_type, action) { this.click = action; } });
          const showMessage = () => {}, refreshLabTargets = async () => {}, refreshLabNetwork = async () => {};
          %s
          (async () => {
            for (const action of [async () => {}, async () => { throw new Error("no"); }]) {
              const button = labButton("Open", "secondary", action);
              const done = button.click();
              if (!button.disabled) throw new Error("a second click must wait");
              await done;
              if (button.disabled) throw new Error("the button stays dead");
            }
          })().catch((error) => { console.error(error); process.exit(1); });
        """ % function
        subprocess.run(["node", "-e", script], check=True, timeout=30)

    def test_every_button_has_a_handler(self):
        pages = [*UI.glob("*.html"), ROOT / "gecko" / "newtab" / "newtab.html"]
        for page in pages:
            html = page.read_text(encoding="utf-8")
            script = "".join(
                (page.parent / name).read_text(encoding="utf-8") for name in re.findall(r'<script\b[^>]*\bsrc="([^":]+)"', html)
            )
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

    @unittest.skipUnless(shutil.which("node"), "node is not installed")
    def test_daemon_findings_have_a_turkish_text(self):
        def sample(node):
            """The text a call would produce; every inserted value becomes 7."""
            if isinstance(node, ast.JoinedStr):
                return "".join(part.value if isinstance(part, ast.Constant) else "7" for part in node.values)
            return node.value if isinstance(node, ast.Constant) and isinstance(node.value, str) else ""

        texts = set()
        for node in ast.walk(ast.parse((ROOT / "daemon" / "proxy_addon.py").read_text(encoding="utf-8"))):
            if isinstance(node, ast.Assign) and getattr(node.targets[0], "id", "") == "REQUIRED_SEC_HEADERS":
                texts |= {sample(row.elts[1]) for row in node.value.elts}
            elif isinstance(node, ast.Call):
                name = getattr(node.func, "attr", getattr(node.func, "id", ""))
                if name == "_add_finding":
                    texts |= {sample(arg) for arg in node.args[5:]}
                elif name == "add" and isinstance(node.func, ast.Name):
                    texts |= {sample(arg) for arg in (node.args[2:] or node.args)}
        for node in ast.walk(ast.parse((ROOT / "daemon" / "kuytu_daemon.py").read_text(encoding="utf-8"))):
            if isinstance(node, ast.Tuple) and len(node.elts) == 4 and sample(node.elts[1]).startswith("AZ1-"):
                texts.add(sample(node.elts[2]))
            elif isinstance(node, ast.Assign) and getattr(node.targets[0], "id", "") == "catalog":
                texts |= {sample(row.elts[1]) for row in node.value.elts}
            elif isinstance(node, ast.JoinedStr) and re.search("original answer|Nuclei template", sample(node)):
                texts.add(sample(node))
        texts = sorted(text for text in texts if re.search("[A-Za-z]{3}", text))
        self.assertGreater(len(texts), 70)
        script = "const {findingTr}=require(process.argv[1]);console.log(JSON.stringify(JSON.parse(process.argv[2]).map(findingTr)))"
        output = subprocess.run(
            ["node", "-e", script, str(UI / "findings_tr.js"), json.dumps(texts)],
            check=True, capture_output=True, text=True,
        ).stdout
        for text, turkish in zip(texts, json.loads(output), strict=True):
            with self.subTest(text=text):
                self.assertNotEqual(text, turkish)

    def test_scan_errors_have_a_turkish_text(self):
        # The message, and the part of it that stands in the source of the daemon.
        errors = {
            "PermissionError: Target a.example is outside the active scope guard": "is outside the active scope guard",
            "PermissionError: Target a.example is outside the active engagement authorization": "is outside the active engagement authorization",
            "ValueError: Malformed scan target URL or port": "Malformed scan target URL or port",
            "ValueError: sslscan needs an https:// target": "needs an https:// target",
            "ValueError: subfinder needs a domain name, not an IP address": "needs a domain name, not an IP address",
            "RuntimeError: nmap is not installed on lab": "is not installed on {alias}",
            "TimeoutError: SSH connection to lab timed out": "SSH connection to {alias} timed out",
            "RuntimeError: SSH connection to lab failed: refused": "SSH connection to {alias} failed: ",
            "ValueError: SSH alias must be a simple host alias from your SSH config.": "SSH alias must be a simple host alias from your SSH config.",
            "ValueError: On lab the address localhost is another computer; use the network address of the target":
                "On {alias} the address {host} is another computer; use the network address of the target",
        }
        daemon = "".join((ROOT / "daemon" / name).read_text(encoding="utf-8") for name in ("kuytu_daemon.py", "tool_jobs.py"))
        script = "const {findingTr}=require(process.argv[1]);console.log(JSON.stringify(JSON.parse(process.argv[2]).map(findingTr)))"
        output = subprocess.run(
            ["node", "-e", script, str(UI / "findings_tr.js"), json.dumps(list(errors))],
            check=True, capture_output=True, text=True,
        ).stdout
        for (error, source), turkish in zip(errors.items(), json.loads(output), strict=True):
            with self.subTest(error=error):
                self.assertIn(source, daemon)
                self.assertNotIn("Error", turkish)

    def test_settings_page_shows_no_untranslated_error(self):
        source = (UI / "options.js").read_text(encoding="utf-8")
        self.assertNotRegex(source, r"error: '[A-Z]")
        for key in ("guardOff:", "engagementDateOrder:", "confirmAuthorityRequired:"):
            self.assertEqual(source.count(key), 2, key)


if __name__ == "__main__":
    unittest.main()
