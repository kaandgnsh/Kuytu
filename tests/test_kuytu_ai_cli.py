"""Tests for scripts/kuytu_ai.py (CLI + stdio MCP server)."""
from __future__ import annotations

import io
import json
import subprocess
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

REPO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT / "scripts"))
sys.path.insert(0, str(REPO_ROOT / "daemon"))

import ai_bridge  # noqa: E402
import kuytu_ai  # noqa: E402


class KuytuAiCliTests(unittest.TestCase):
    def test_turkish_help_output(self):
        proc = subprocess.run(
            [sys.executable, str(REPO_ROOT / "scripts/kuytu_ai.py"), "-h"],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(proc.returncode, 0)
        self.assertIn("Kuytu AI köprüsü", proc.stdout)
        self.assertIn("mcp", proc.stdout)

    def test_status_reports_fallback_when_socket_absent(self):
        with TemporaryDirectory() as td:
            res = kuytu_ai.dispatch_action("status", {}, socket_path=Path(td) / "missing.sock", profile_dir=Path(td))
            self.assertTrue(res["ok"])
            self.assertEqual(res["mode"], "fallback")
            self.assertFalse(res["data"]["running"])

    def test_mcp_initialize_list_and_call_live_socket(self):
        with TemporaryDirectory() as td:
            sock_path = Path(td) / "ai-bridge.sock"
            srv_box = {}

            def fake_push(msg):
                srv_box["srv"].deliver_response(msg["req_id"], {"ok": True, "data": {"tabs": [{"id": 7, "title": "Docs"}]}})

            srv = ai_bridge.AIBridgeServer(fake_push, socket_path=sock_path)
            srv_box["srv"] = srv
            srv.start()
            try:
                requests = [
                    {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}},
                    {"jsonrpc": "2.0", "method": "notifications/initialized"},
                    {"jsonrpc": "2.0", "id": 2, "method": "tools/list"},
                    {"jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": {"name": "kuytu_tabs", "arguments": {}}},
                ]
                inp = io.BytesIO(("\n".join(json.dumps(r) for r in requests) + "\n").encode("utf-8"))
                out = io.BytesIO()
                rc = kuytu_ai.serve_mcp(stdin=inp, stdout=out, socket_path=sock_path, profile_dir=Path(td))
                self.assertEqual(rc, 0)
                lines = [json.loads(ln) for ln in out.getvalue().decode("utf-8").splitlines() if ln.strip()]
                self.assertEqual(len(lines), 3)
                self.assertEqual(lines[0]["result"]["serverInfo"]["name"], "kuytu-ai")
                tool_names = {t["name"] for t in lines[1]["result"]["tools"]}
                self.assertIn("kuytu_read", tool_names)
                self.assertIn("kuytu_download", tool_names)
                self.assertFalse(lines[2]["result"]["isError"])
                payload = json.loads(lines[2]["result"]["content"][0]["text"])
                self.assertEqual(payload["data"]["tabs"][0]["id"], 7)
            finally:
                srv.stop()

    def test_screenshot_comes_as_a_picture(self):
        with TemporaryDirectory() as td:
            sock_path = Path(td) / "ai-bridge.sock"
            box = {}
            srv = ai_bridge.AIBridgeServer(
                lambda msg: box["srv"].deliver_response(msg["req_id"], {"ok": True, "data": {"tab_id": 7, "mime": "image/jpeg", "image": "QUJD"}}),
                socket_path=sock_path,
            )
            box["srv"] = srv
            srv.start()
            try:
                call = {"id": 1, "method": "tools/call", "params": {"name": "kuytu_screenshot", "arguments": {"tab_id": 7}}}
                picture, text = kuytu_ai.handle_mcp_message(call, socket_path=sock_path, profile_dir=Path(td))["result"]["content"]
                self.assertEqual(picture, {"type": "image", "data": "QUJD", "mimeType": "image/jpeg"})
                self.assertNotIn("QUJD", text["text"])
                target = Path(td) / "a.jpg"
                self.assertEqual(kuytu_ai.main(["--socket", str(sock_path), "--profile", td, "goruntu", str(target)]), 0)
                self.assertEqual(target.read_bytes(), b"ABC")
            finally:
                srv.stop()


if __name__ == "__main__":
    unittest.main()
