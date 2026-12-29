#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Kuytu AI CLI and stdio MCP server.

Connects to the running Kuytu browser over its mode-0600 Unix socket without
launching a second browser or WebDriver. When Kuytu is closed, read-only
commands (`read`, `links`, `download`) fall back to the lightweight read-only
cookie client in `daemon/ai_bridge.py`.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[1]
DAEMON_DIR = REPO_ROOT / "daemon"
if str(DAEMON_DIR) not in sys.path:
    sys.path.insert(0, str(DAEMON_DIR))

import ai_bridge  # noqa: E402

MCP_PROTOCOL_VERSION = "2024-11-05"
SERVER_INFO = {"name": "kuytu-ai", "version": "0.9.0"}

MCP_TOOLS = [
    {
        "name": "kuytu_status",
        "description": "Report whether the live Kuytu AI bridge socket is active or if lightweight fallback mode will be used.",
        "inputSchema": {"type": "object", "properties": {}},
    },
    {
        "name": "kuytu_tabs",
        "description": "List open tabs in the running Kuytu browser (sensitive tabs are redacted when protection is enabled).",
        "inputSchema": {"type": "object", "properties": {}},
    },
    {
        "name": "kuytu_open",
        "description": "Open a URL in Kuytu (background tab by default).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "url": {"type": "string"},
                "active": {"type": "boolean"},
            },
            "required": ["url"],
        },
    },
    {
        "name": "kuytu_close",
        "description": "Close a tab by tab_id in the running Kuytu browser.",
        "inputSchema": {
            "type": "object",
            "properties": {"tab_id": {"type": "integer"}},
            "required": ["tab_id"],
        },
    },
    {
        "name": "kuytu_read",
        "description": "Read sanitized text from a URL or tab using the user's real Kuytu session (falls back to lightweight cookie HTTP client when Kuytu is closed).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "url": {"type": "string"},
                "tab_id": {"type": "integer"},
                "max_len": {"type": "integer"},
            },
        },
    },
    {
        "name": "kuytu_links",
        "description": "Extract HTTP(S) links from a URL or tab using the user's Kuytu session.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "url": {"type": "string"},
                "tab_id": {"type": "integer"},
                "limit": {"type": "integer"},
            },
        },
    },
    {
        "name": "kuytu_tree",
        "description": "Return interactive elements (links, buttons, non-password inputs) from a tab or URL.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "url": {"type": "string"},
                "tab_id": {"type": "integer"},
                "max_nodes": {"type": "integer"},
            },
        },
    },
    {
        "name": "kuytu_click",
        "description": "Click an element by CSS selector or visible text in Kuytu (refuses on CAPTCHA gates or readonly mode).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "selector": {"type": "string"},
                "text": {"type": "string"},
                "tab_id": {"type": "integer"},
                "url": {"type": "string"},
            },
        },
    },
    {
        "name": "kuytu_type",
        "description": "Type text into an input selected by CSS selector (refuses password fields and readonly mode).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "selector": {"type": "string"},
                "text": {"type": "string"},
                "tab_id": {"type": "integer"},
                "url": {"type": "string"},
            },
            "required": ["selector", "text"],
        },
    },
    {
        "name": "kuytu_download",
        "description": "Download a file using the user's Kuytu session cookies (works both when Kuytu is open and in lightweight fallback mode).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "url": {"type": "string"},
                "dest": {"type": "string"},
            },
            "required": ["url"],
        },
    },
]


def dispatch_action(
    action: str,
    params: dict[str, Any] | None = None,
    *,
    socket_path: Path | None = None,
    profile_dir: Path | None = None,
    force_fallback: bool = False,
    timeout: float = 30.0,
) -> dict[str, Any]:
    params = params or {}
    spath = socket_path or ai_bridge.default_socket_path(profile_dir)
    pdir = profile_dir or ai_bridge.default_profile_dir()

    if action == "status":
        if not force_fallback and spath.exists():
            try:
                res = ai_bridge.send_socket_request("ping", {}, socket_path=spath, timeout=3.0)
                if res.get("ok"):
                    return {"ok": True, "mode": "live", "data": res.get("data", {})}
            except OSError:
                pass
        return {
            "ok": True,
            "mode": "fallback",
            "data": {
                "running": False,
                "socket": str(spath),
                "profile_dir": str(pdir),
                "profile_exists": pdir.exists(),
            },
        }

    # For `download` with explicit `dest` path, lightweight fallback writes directly
    # to the requested destination using live profile cookies.
    if not force_fallback and spath.exists() and not (action == "download" and params.get("dest")):
        try:
            return ai_bridge.send_socket_request(action, params, socket_path=spath, timeout=timeout)
        except OSError:
            pass

    return ai_bridge.fallback_request(action, params, profile_dir=pdir, timeout=timeout)


def handle_mcp_message(
    msg: dict[str, Any],
    *,
    socket_path: Path | None = None,
    profile_dir: Path | None = None,
) -> dict[str, Any] | None:
    method = msg.get("method")
    msg_id = msg.get("id")
    params = msg.get("params") if isinstance(msg.get("params"), dict) else {}

    if method == "notifications/initialized":
        return None
    if method == "ping":
        return {"jsonrpc": "2.0", "id": msg_id, "result": {}}
    if method == "initialize":
        return {
            "jsonrpc": "2.0",
            "id": msg_id,
            "result": {
                "protocolVersion": MCP_PROTOCOL_VERSION,
                "capabilities": {"tools": {}},
                "serverInfo": SERVER_INFO,
            },
        }
    if method == "tools/list":
        return {"jsonrpc": "2.0", "id": msg_id, "result": {"tools": MCP_TOOLS}}
    if method == "tools/call":
        name = str(params.get("name") or "")
        args = params.get("arguments") if isinstance(params.get("arguments"), dict) else {}
        if not name.startswith("kuytu_"):
            return {
                "jsonrpc": "2.0",
                "id": msg_id,
                "result": {"content": [{"type": "text", "text": f"Bilinmeyen araç: {name}"}], "isError": True},
            }
        action = name.removeprefix("kuytu_")
        res = dispatch_action(action, args, socket_path=socket_path, profile_dir=profile_dir)
        return {
            "jsonrpc": "2.0",
            "id": msg_id,
            "result": {
                "content": [{"type": "text", "text": json.dumps(res, ensure_ascii=False, indent=2)}],
                "isError": not bool(res.get("ok")),
            },
        }
    if msg_id is None:
        return None
    return {
        "jsonrpc": "2.0",
        "id": msg_id,
        "error": {"code": -32601, "message": f"Method not found: {method}"},
    }


def serve_mcp(
    stdin=None,
    stdout=None,
    *,
    socket_path: Path | None = None,
    profile_dir: Path | None = None,
) -> int:
    in_stream = stdin or sys.stdin.buffer
    out_stream = stdout or sys.stdout.buffer
    while True:
        first = in_stream.readline()
        if not first:
            break
        stripped = first.strip()
        if not stripped:
            continue
        framed = False
        if stripped.lower().startswith(b"content-length:"):
            framed = True
            length = int(stripped.split(b":", 1)[1].strip())
            while True:
                hdr = in_stream.readline()
                if not hdr or hdr in (b"\r\n", b"\n"):
                    break
            body = in_stream.read(length)
        else:
            body = stripped
        try:
            msg = json.loads(body.decode("utf-8"))
        except Exception:
            continue
        reply = handle_mcp_message(msg, socket_path=socket_path, profile_dir=profile_dir)
        if reply is None:
            continue
        encoded = json.dumps(reply, ensure_ascii=False).encode("utf-8")
        if framed:
            out_stream.write(f"Content-Length: {len(encoded)}\r\n\r\n".encode("ascii"))
            out_stream.write(encoded)
        else:
            out_stream.write(encoded + b"\n")
        out_stream.flush()
    return 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        prog="kuytu ai",
        description="Kuytu AI köprüsü: açık Kuytu oturumunu sıfır ek RAM ve WebDriver izi olmadan kullanır; kapalıyken hafif çerezli yedekle okur/indirir.",
    )
    p.add_argument("--socket", type=Path, default=None, help="Özel Unix soket yolu")
    p.add_argument("--profile", type=Path, default=None, help="Kuytu profil dizini")
    p.add_argument("--fallback", action="store_true", help="Doğrudan hafif çerezli yedek istemciyi kullan")
    sub = p.add_subparsers(dest="cmd", required=True)

    sub.add_parser("status", aliases=["durum"], help="AI köprüsü durumunu göster")
    sub.add_parser("tabs", aliases=["sekmeler"], help="Açık sekmeleri listele")

    p_open = sub.add_parser("open", aliases=["ac"], help="Yeni sekmede adres aç")
    p_open.add_argument("url", help="Açılacak http(s) adresi")
    p_open.add_argument("--active", action="store_true", help="Sekmeyi öne getir")

    p_close = sub.add_parser("close", aliases=["kapat"], help="Sekmeyi kapat")
    p_close.add_argument("tab_id", type=int, help="Sekme kimliği")

    p_read = sub.add_parser("read", aliases=["oku"], help="Sayfa metnini oku")
    p_read.add_argument("url", nargs="?", help="Okunacak adres (boşsa aktif sekme)")
    p_read.add_argument("--tab", type=int, dest="tab_id", help="Hedef sekme kimliği")
    p_read.add_argument("--max-len", type=int, default=12000, help="En fazla karakter sayısı")

    p_links = sub.add_parser("links", aliases=["baglantilar"], help="Sayfadaki bağlantıları listele")
    p_links.add_argument("url", nargs="?", help="Hedef adres (boşsa aktif sekme)")
    p_links.add_argument("--tab", type=int, dest="tab_id", help="Hedef sekme kimliği")
    p_links.add_argument("--limit", type=int, default=120, help="En fazla bağlantı sayısı")

    p_tree = sub.add_parser("tree", aliases=["agac"], help="Etkileşimli öğe ağacını listele")
    p_tree.add_argument("url", nargs="?", help="Hedef adres (boşsa aktif sekme)")
    p_tree.add_argument("--tab", type=int, dest="tab_id", help="Hedef sekme kimliği")

    p_click = sub.add_parser("click", aliases=["tikla"], help="Sayfadaki öğeye tıkla")
    p_click.add_argument("--selector", help="CSS seçici")
    p_click.add_argument("--text", help="Görünür metin")
    p_click.add_argument("--tab", type=int, dest="tab_id", help="Hedef sekme kimliği")
    p_click.add_argument("--url", help="Hedef adres")

    p_type = sub.add_parser("type", aliases=["yaz"], help="Giriş alanına metin yaz (parola alanları engelli)")
    p_type.add_argument("--selector", required=True, help="CSS seçici")
    p_type.add_argument("--text", required=True, help="Yazılacak metin")
    p_type.add_argument("--tab", type=int, dest="tab_id", help="Hedef sekme kimliği")
    p_type.add_argument("--url", help="Hedef adres")

    p_dl = sub.add_parser("download", aliases=["indir"], help="Kuytu oturum çerezleriyle dosya indir")
    p_dl.add_argument("url", help="İndirilecek adres")
    p_dl.add_argument("--dest", help="Hedef dosya veya klasör yolu")

    sub.add_parser("mcp", help="Stdio MCP sunucusunu başlat (AI ajanları için)")
    return p


ALIAS_TO_ACTION = {
    "durum": "status",
    "sekmeler": "tabs",
    "ac": "open",
    "kapat": "close",
    "oku": "read",
    "baglantilar": "links",
    "agac": "tree",
    "tikla": "click",
    "yaz": "type",
    "indir": "download",
}


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    action = ALIAS_TO_ACTION.get(args.cmd, args.cmd)
    if action == "mcp":
        return serve_mcp(socket_path=args.socket, profile_dir=args.profile)

    params: dict[str, Any] = {}
    for key in ("url", "tab_id", "active", "max_len", "limit", "selector", "text", "dest"):
        if hasattr(args, key):
            val = getattr(args, key)
            if val is not None:
                params[key] = val

    res = dispatch_action(
        action,
        params,
        socket_path=args.socket,
        profile_dir=args.profile,
        force_fallback=bool(args.fallback),
    )
    print(json.dumps(res, ensure_ascii=False, indent=2))
    return 0 if res.get("ok") else 1


if __name__ == "__main__":
    sys.exit(main())
