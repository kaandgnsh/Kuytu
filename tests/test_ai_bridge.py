"""Tests for daemon/ai_bridge.py (Unix socket relay + lightweight cookie fallback)."""
from __future__ import annotations

import http.server
import json
import os
import socket
import sqlite3
import stat
import struct
import sys
import threading
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

REPO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT / "daemon"))

import ai_bridge  # noqa: E402


def _make_mozlz4_literal(payload: bytes) -> bytes:
    """Encode small payload (< 15 bytes or arbitrary literal-only block) in mozLz40 format."""
    n = len(payload)
    out = bytearray(b"mozLz40\x00")
    out.extend(struct.pack("<I", n))
    if n < 15:
        out.append(n << 4)
    else:
        out.append(15 << 4)
        rem = n - 15
        while rem >= 255:
            out.append(255)
            rem -= 255
        out.append(rem)
    out.extend(payload)
    return bytes(out)


class AIBridgeTests(unittest.TestCase):
    def test_socket_relay_roundtrip_and_permissions(self):
        with TemporaryDirectory() as td:
            sock_path = Path(td) / "ai-bridge.sock"
            server_ref = {}

            def fake_push(msg):
                assert msg["push"] == "ai_request"
                server_ref["srv"].deliver_response(
                    msg["req_id"],
                    {"ok": True, "data": {"echo": msg["action"], "params": msg["params"]}},
                )

            srv = ai_bridge.AIBridgeServer(fake_push, socket_path=sock_path)
            server_ref["srv"] = srv
            srv.start()
            try:
                mode = stat.S_IMODE(os.stat(sock_path).st_mode)
                self.assertEqual(mode, 0o600)
                res = ai_bridge.send_socket_request("tabs", {"all": True}, socket_path=sock_path, timeout=5.0)
                self.assertTrue(res["ok"])
                self.assertEqual(res["data"]["echo"], "tabs")
                self.assertEqual(res["data"]["params"], {"all": True})
            finally:
                srv.stop()
            self.assertFalse(sock_path.exists())

    def test_stale_socket_is_cleaned_up_on_start(self):
        with TemporaryDirectory() as td:
            sock_path = Path(td) / "ai-bridge.sock"
            # Create a stale socket file with no listener.
            s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
            s.bind(str(sock_path))
            s.close()
            self.assertTrue(sock_path.exists())

            srv = ai_bridge.AIBridgeServer(lambda m: None, socket_path=sock_path)
            srv.start()
            try:
                self.assertTrue(srv.status()["running"])
            finally:
                srv.stop()

    def test_captcha_detection(self):
        self.assertIsNotNone(ai_bridge.detect_captcha("<html>Please verify you are human <div class='cf-turnstile'></div></html>"))
        self.assertIsNotNone(ai_bridge.detect_captcha("<script src='https://www.google.com/recaptcha/api.js'></script>"))
        self.assertIsNotNone(ai_bridge.detect_captcha("<div class='h-captcha'></div>"))
        self.assertIsNone(ai_bridge.detect_captcha("<html><body><h1>Course Notes</h1><p>Week 1</p></body></html>"))

    def test_sensitive_host_blocked_in_fallback(self):
        with TemporaryDirectory() as td:
            res = ai_bridge.fallback_request("read", {"url": "https://www.turkiye.gov.tr/"}, Path(td))
            self.assertFalse(res["ok"])
            self.assertIn("sensitive", res["error"].lower())

    def test_mozlz4_and_cookie_fallback_read_and_download(self):
        with TemporaryDirectory() as td:
            profile = Path(td) / "profile"
            (profile / "sessionstore-backups").mkdir(parents=True)
            # 1) sqlite cookie
            con = sqlite3.connect(profile / "cookies.sqlite")
            con.execute(
                "CREATE TABLE moz_cookies (host TEXT, path TEXT, isSecure INT, expiry INT, name TEXT, value TEXT)"
            )
            con.execute(
                "INSERT INTO moz_cookies VALUES ('127.0.0.1', '/', 0, 2147483647, 'persist_tok', 'ok123')"
            )
            con.commit()
            con.close()
            # 2) sessionstore lz4 cookie
            sess_json = json.dumps({
                "cookies": [{"host": "127.0.0.1", "path": "/", "secure": False, "name": "sess_tok", "value": "live456"}]
            }).encode("utf-8")
            (profile / "sessionstore-backups" / "recovery.jsonlz4").write_bytes(_make_mozlz4_literal(sess_json))

            received_cookies = []

            class Handler(http.server.BaseHTTPRequestHandler):
                def log_message(self, *args):
                    pass

                def do_GET(self):
                    received_cookies.append(self.headers.get("Cookie", ""))
                    if self.path == "/page":
                        body = b"<html><head><title>Test Page</title></head><body><h1>Hello Kuytu</h1><a href='/file'>Download</a></body></html>"
                        self.send_response(200)
                        self.send_header("Content-Type", "text/html; charset=utf-8")
                        self.send_header("Content-Length", str(len(body)))
                        self.end_headers()
                        self.wfile.write(body)
                    elif self.path == "/file":
                        body = b"%PDF-1.7 fake-pdf-bytes"
                        self.send_response(200)
                        self.send_header("Content-Type", "application/pdf")
                        # Deliberately include traversal + mojibake UTF-8 bytes
                        self.send_header("Content-Disposition", 'attachment; filename="../B\xc4\xb0L 109.pdf"')
                        self.send_header("Content-Length", str(len(body)))
                        self.end_headers()
                        self.wfile.write(body)
                    elif self.path == "/captcha":
                        body = b"<html><body><div class='cf-turnstile'></div>Verify you are human</body></html>"
                        self.send_response(200)
                        self.send_header("Content-Type", "text/html; charset=utf-8")
                        self.end_headers()
                        self.wfile.write(body)

            httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
            port = httpd.server_address[1]
            t = threading.Thread(target=httpd.serve_forever, daemon=True)
            t.start()
            try:
                res = ai_bridge.fallback_request("read", {"url": f"http://127.0.0.1:{port}/page"}, profile)
                self.assertTrue(res["ok"], res)
                self.assertEqual(res["data"]["title"], "Test Page")
                self.assertIn("Hello Kuytu", res["data"]["text"])
                self.assertTrue(any("persist_tok=ok123" in c and "sess_tok=live456" in c for c in received_cookies))

                out_dir = Path(td) / "dl"
                dl = ai_bridge.fallback_request("download", {"url": f"http://127.0.0.1:{port}/file", "dest": str(out_dir)}, profile)
                self.assertTrue(dl["ok"], dl)
                saved = Path(dl["data"]["path"])
                self.assertEqual(saved.parent, out_dir)
                self.assertNotIn("..", saved.name)
                self.assertTrue(saved.exists())

                cap = ai_bridge.fallback_request("read", {"url": f"http://127.0.0.1:{port}/captcha"}, profile)
                self.assertFalse(cap["ok"])
                self.assertTrue(cap.get("captcha_detected"))
            finally:
                httpd.shutdown()
                httpd.server_close()

    def test_sanitize_filename_fixes_mojibake_and_traversal(self):
        self.assertEqual(ai_bridge.sanitize_filename("../../evil.pdf"), "evil.pdf")
        self.assertEqual(ai_bridge.sanitize_filename("BÄ°L 109-H8.pdf"), "BİL 109-H8.pdf")


if __name__ == "__main__":
    unittest.main()
