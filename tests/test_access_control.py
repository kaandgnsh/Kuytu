"""Roles stay apart in the capture, and the access test tells an open door from a closed one."""

import base64
import datetime
import gzip
import http.server
import json
import pathlib
import sqlite3
import sys
import tempfile
import threading
import unittest
import zlib
from types import SimpleNamespace

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "daemon"))

import kuytu_daemon  # noqa: E402
import proxy_addon  # noqa: E402

ADMIN, USER = "firefox-container-1", "firefox-container-2"


def proxy_auth(text, scheme="Basic"):
    return f"{scheme} {base64.b64encode(text.encode()).decode()}"


class Shop(http.server.BaseHTTPRequestHandler):
    seen = []

    def do_GET(self):
        cookie = self.headers.get("Cookie", "")
        token = self.headers.get("Authorization", "")
        type(self).seen.append((self.command, self.path, dict(self.headers)))
        page = "<h1>Orders of every customer</h1> " + " ".join(f"order{n}" for n in range(60))
        if self.path == "/open":
            return self.answer(200, "The same public page for all")
        if not cookie and not token:
            return self.answer(302, "", {"Location": "/login"})
        if self.path == "/closed" and "role=admin" not in cookie:
            return self.answer(403, "Forbidden")
        if self.path == "/own":
            return self.answer(200, "profile ada 1 2 3 4" if "admin" in cookie else "account bob 9 8 7 6")
        return self.answer(200, f"{page} token{len(cookie)}")

    do_DELETE = do_GET

    def answer(self, status, text, headers=None):
        body = text.encode()
        self.send_response(status)
        for name, value in {"Content-Type": "text/html", "Content-Length": str(len(body)), **(headers or {})}.items():
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_args):
        pass


class AccessTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        root = pathlib.Path(self.temp.name)
        self.daemon = kuytu_daemon.KuytuDaemon(state_dir=root / "state", data_dir=root / "data")
        self.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Shop)
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        Shop.seen = []
        self.daemon._save_proxy_state({"scope_enabled": True, "scope_allowlist": ["127.0.0.1"], "scope_denylist": []})
        today = datetime.date.today()
        self.daemon.set_engagement({
            "name": "Lab", "authoriser": "Owner", "scope": ["127.0.0.1"],
            "date_from": today.isoformat(), "date_to": today.isoformat(),
        })

    def capture(self, flow_id, path, body, method="GET", container=ADMIN, headers=(), status=200, request_body=b"", port=0):
        conn = sqlite3.connect(self.daemon.capture_db)
        conn.execute(
            """INSERT INTO flows (id, ts, method, url, host, req_headers, req_body_b64, req_body_len, status_code,
               resp_headers, resp_body_b64, resp_body_len, container, scheme, port)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'http',?)""",
            (flow_id, 1.0, method, f"http://127.0.0.1:{self.server.server_port}{path}", "127.0.0.1",
             json.dumps([["Host", "x"], ["Cookie", "role=admin"], ["Accept-Encoding", "gzip"], *headers]),
             base64.b64encode(request_body).decode(), len(request_body), status, "[]",
             base64.b64encode(body.encode()).decode(), len(body), container, port or self.server.server_port),
        )
        conn.commit()
        conn.close()

    def verdicts(self, flow_id, **extra):
        reply = self.daemon.authz_test({
            "flow_id": flow_id, "roles": [{"container": USER, "label": "Customer", "cookie": "role=user"}, {"container": ""}], **extra,
        })
        return [item["verdict"] for item in reply["results"]]

    def test_verdicts(self):
        page = "<h1>Orders of every customer</h1> " + " ".join(f"order{n}" for n in range(60)) + " token10"
        self.capture("broken", "/orders", page)
        self.capture("closed", "/closed", page)
        self.capture("own", "/own", "profile ada 1 2 3 4")
        self.capture("open", "/open", "The same public page for all")
        self.assertEqual(self.verdicts("broken"), ["same", "denied"])
        self.assertEqual(self.verdicts("closed"), ["denied", "denied"])
        self.assertEqual(self.verdicts("own"), ["different", "denied"])
        self.assertEqual(self.verdicts("open"), ["same", "same"])
        self.verdicts("broken")
        found = {(f["rule_id"], f["severity"]) for f in self.daemon.list_findings()["findings"]}
        self.assertEqual(found, {("AZ1-ACCESS-CONTROL", "high"), ("AZ1-NO-SESSION", "medium")})
        self.assertEqual(self.daemon.list_findings()["total"], 2)
        # The redaction must not mistake the explanation for a secret.
        details = " ".join(f["detail"] for f in self.daemon.list_findings()["findings"])
        self.assertNotIn("REDACTED", details)
        self.assertIn("signed-out visitor", details)
        self.assertIn("Customer", details)

    def test_a_role_never_carries_the_session_of_another(self):
        self.capture("admin", "/orders", "x", headers=[["Authorization", "Bearer admin"], ["X-Trace", "1"]])
        self.capture("user", "/other", "x", container=USER, headers=[["cookie", "old=1"], ["authorization", "Bearer user"]])
        self.capture("elsewhere", "/other", "x", container=USER, headers=[["authorization", "Bearer other port"]], port=1)
        self.verdicts("admin")
        (_, _, as_user), (_, _, anonymous) = Shop.seen
        self.assertEqual((as_user["Cookie"], as_user["authorization"], as_user["X-Trace"]), ("role=user", "Bearer user", "1"))
        self.assertEqual([name.lower() for name in as_user].count("cookie"), 1)
        self.assertFalse({"cookie", "authorization"} & {name.lower() for name in anonymous})
        self.assertNotIn("gzip", anonymous.get("Accept-Encoding", ""))

    def test_a_request_that_changes_data_needs_a_confirmation(self):
        self.capture("delete", "/orders", "x", method="DELETE")
        with self.assertRaisesRegex(PermissionError, "explicit confirmation"):
            self.verdicts("delete")
        self.assertEqual(Shop.seen, [])
        self.verdicts("delete", allow_changes=True)
        self.assertEqual([command for command, *_ in Shop.seen], ["DELETE", "DELETE"])

    def test_scope_still_applies(self):
        self.capture("page", "/orders", "x")
        self.daemon._save_proxy_state({"scope_enabled": True, "scope_allowlist": ["example.com"], "scope_denylist": []})
        with self.assertRaisesRegex(PermissionError, "outside active scope"):
            self.verdicts("page")
        self.assertEqual(Shop.seen, [])

    def test_a_failed_request_is_no_reference(self):
        self.capture("missing", "/orders", "x", status=404)
        with self.assertRaisesRegex(ValueError, "2xx"):
            self.verdicts("missing")


class ContainerCaptureTest(unittest.TestCase):
    def test_header(self):
        read = proxy_addon.container_from_proxy_auth
        self.assertEqual(read(proxy_auth("kuytu:firefox-container-12")), "firefox-container-12")
        self.assertEqual(read(proxy_auth("kuytu:firefox-default")), "firefox-default")
        for bad in (None, "", "Basic", "Basic %%%", proxy_auth("ada:secret"), proxy_auth("kuytu:<b>"),
                    proxy_auth("kuytu:firefox-default", "Bearer"), "Basic /w=="):
            with self.subTest(bad=bad):
                self.assertEqual(read(bad), "")

    def test_old_capture_gets_the_column(self):
        with tempfile.TemporaryDirectory() as folder:
            path = pathlib.Path(folder) / "capture.db"
            old = sqlite3.connect(path)
            old.executescript(proxy_addon.SCHEMA_SQL.replace(",\n    container TEXT DEFAULT ''", ""))
            old.close()
            for _ in range(2):
                conn = proxy_addon.init_db(path)
                self.assertIn("container", {row[1] for row in conn.execute("PRAGMA table_info(flows)")})
                conn.close()

    def test_a_small_compressed_body_cannot_fill_the_memory(self):
        def body(raw, encoding):
            return proxy_addon.readable_body(SimpleNamespace(raw_content=raw, headers={"content-encoding": encoding}))
        bomb = b"0" * (proxy_addon.MAX_BODY_BYTES * 8)
        self.assertEqual(len(body(gzip.compress(bomb), "gzip")), proxy_addon.MAX_BODY_BYTES + 1)
        self.assertEqual(body(zlib.compress(b"text")[2:-4], "deflate"), b"text")
        self.assertEqual(body(b"not gzip", "gzip"), b"not gzip")
        self.assertEqual(body(b"plain", ""), b"plain")
        self.assertEqual(body(b"", "gzip"), b"")
        if proxy_addon.http is not None:
            from mitmproxy.net.encoding import encode
            for encoding in ("br", "zstd"):
                with self.subTest(encoding=encoding):
                    self.assertEqual(body(encode(b"text", encoding), encoding), b"text")
                    self.assertLessEqual(len(body(encode(bomb, encoding), encoding)), proxy_addon.MAX_BODY_BYTES * 2)

    @unittest.skipIf(proxy_addon.http is None, "mitmproxy is not installed")
    def test_the_site_never_sees_the_container_and_bodies_are_readable(self):
        from unittest.mock import patch
        from mitmproxy.test import tflow, tutils
        with tempfile.TemporaryDirectory() as folder:
            path = pathlib.Path(folder) / "capture.db"
            with patch.object(proxy_addon, "DB_PATH", path), patch.object(proxy_addon, "STATE_PATH", path.with_suffix(".json")):
                addon = proxy_addon.KuytuProxyAddon()
                plain = tflow.tflow(resp=tutils.tresp(content=gzip.compress(b"hello role")))
                plain.response.headers["content-encoding"] = "gzip"
                plain.request.headers["Proxy-Authorization"] = proxy_auth(f"kuytu:{USER}")
                addon.request(plain)
                self.assertNotIn("Proxy-Authorization", plain.request.headers)
                addon.response(plain)

                # Over HTTPS only the CONNECT request names the container.
                tunnel, inner = tflow.tflow(), tflow.tflow(resp=True)
                tunnel.request.headers["Proxy-Authorization"] = proxy_auth(f"kuytu:{ADMIN}")
                inner.client_conn = tunnel.client_conn
                addon.http_connect(tunnel)
                self.assertNotIn("Proxy-Authorization", tunnel.request.headers)
                addon.request(inner)
                addon.response(inner)
                addon.client_disconnected(tunnel.client_conn)
                self.assertNotIn(tunnel.client_conn.id, addon._containers)
                rows = addon.conn.execute("SELECT container, resp_body_b64 FROM flows ORDER BY rowid").fetchall()
                addon.conn.close()
        self.assertEqual([row[0] for row in rows], [USER, ADMIN])
        self.assertEqual(base64.b64decode(rows[0][1]), b"hello role")


if __name__ == "__main__":
    unittest.main()
