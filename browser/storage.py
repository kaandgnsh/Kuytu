# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Small SQLite store for Kuytu's own browser data (never shared with other browsers)."""
from __future__ import annotations

import sqlite3
from pathlib import Path

class BrowserStore:
    def __init__(self, database: str | Path):
        self.path = Path(database)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.connection = sqlite3.connect(self.path)
        self.connection.row_factory = sqlite3.Row
        self.connection.execute("PRAGMA foreign_keys = ON")
        self.connection.execute("PRAGMA journal_mode = WAL")
        self._initialize()

    def _initialize(self) -> None:
        with self.connection:
            self.connection.executescript(
                """
                CREATE TABLE IF NOT EXISTS history (
                    id INTEGER PRIMARY KEY,
                    url TEXT NOT NULL,
                    title TEXT NOT NULL DEFAULT '',
                    visited_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
                );
                CREATE INDEX IF NOT EXISTS history_visited_at ON history(visited_at DESC);
                CREATE INDEX IF NOT EXISTS history_url ON history(url);
                CREATE TABLE IF NOT EXISTS bookmarks (
                    id INTEGER PRIMARY KEY,
                    url TEXT NOT NULL UNIQUE,
                    title TEXT NOT NULL DEFAULT '',
                    added_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
                );
                CREATE TABLE IF NOT EXISTS downloads (
                    id INTEGER PRIMARY KEY,
                    url TEXT NOT NULL,
                    path TEXT NOT NULL,
                    state TEXT NOT NULL,
                    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
                );
                CREATE TABLE IF NOT EXISTS permissions (
                    origin TEXT NOT NULL,
                    feature INTEGER NOT NULL,
                    policy INTEGER NOT NULL,
                    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
                    PRIMARY KEY(origin, feature)
                );
                """
            )

    def add_visit(self, url: str, title: str = "") -> None:
        if not url.startswith(("http://", "https://")):
            return
        with self.connection:
            self.connection.execute(
                "INSERT INTO history(url, title) VALUES (?, ?)", (url, title[:500])
            )

    def history(self, limit: int = 500) -> list[sqlite3.Row]:
        return list(self.connection.execute(
            "SELECT id, url, title, visited_at FROM history ORDER BY id DESC LIMIT ?",
            (max(1, min(int(limit), 5000)),),
        ))

    def search_history(self, query: str, limit: int = 100) -> list[sqlite3.Row]:
        pattern = "%" + query.replace("%", "\\%").replace("_", "\\_") + "%"
        return list(self.connection.execute(
            "SELECT id, url, title, visited_at FROM history "
            "WHERE title LIKE ? ESCAPE '\\' OR url LIKE ? ESCAPE '\\' "
            "ORDER BY id DESC LIMIT ?",
            (pattern, pattern, max(1, min(int(limit), 1000))),
        ))

    def clear_history(self) -> None:
        with self.connection:
            self.connection.execute("DELETE FROM history")

    def add_bookmark(self, url: str, title: str = "") -> None:
        if not url.startswith(("http://", "https://")):
            return
        with self.connection:
            self.connection.execute(
                "INSERT INTO bookmarks(url, title) VALUES (?, ?) "
                "ON CONFLICT(url) DO UPDATE SET title=excluded.title",
                (url, title[:500]),
            )

    def remove_bookmark(self, url: str) -> None:
        with self.connection:
            self.connection.execute("DELETE FROM bookmarks WHERE url = ?", (url,))

    def is_bookmarked(self, url: str) -> bool:
        return self.connection.execute(
            "SELECT 1 FROM bookmarks WHERE url = ?", (url,)
        ).fetchone() is not None

    def bookmarks(self) -> list[sqlite3.Row]:
        return list(self.connection.execute(
            "SELECT id, url, title, added_at FROM bookmarks ORDER BY title COLLATE NOCASE, url"
        ))

    def save_permission(self, origin: str, feature: int, policy: int) -> None:
        with self.connection:
            self.connection.execute(
                "INSERT INTO permissions(origin, feature, policy) VALUES (?, ?, ?) "
                "ON CONFLICT(origin, feature) DO UPDATE SET "
                "policy=excluded.policy, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')",
                (origin, int(feature), int(policy)),
            )

    def permission(self, origin: str, feature: int) -> int | None:
        row = self.connection.execute(
            "SELECT policy FROM permissions WHERE origin=? AND feature=?",
            (origin, int(feature)),
        ).fetchone()
        return int(row["policy"]) if row else None

    def record_download(self, url: str, path: str, state: str) -> int:
        with self.connection:
            cursor = self.connection.execute(
                "INSERT INTO downloads(url, path, state) VALUES (?, ?, ?)",
                (url, path, state[:80]),
            )
        return int(cursor.lastrowid)

    def update_download(self, download_id: int, state: str) -> None:
        with self.connection:
            self.connection.execute(
                "UPDATE downloads SET state=? WHERE id=?", (state[:80], int(download_id))
            )

    def downloads(self, limit: int = 200) -> list[sqlite3.Row]:
        return list(self.connection.execute(
            "SELECT id, url, path, state, created_at FROM downloads "
            "ORDER BY id DESC LIMIT ?", (max(1, min(int(limit), 1000)),)
        ))

    def close(self) -> None:
        self.connection.close()
