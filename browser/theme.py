# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Kuytu's native desktop and new-tab visual system."""
from __future__ import annotations

import json


KUYTU_STYLESHEET = """
QMainWindow, QDialog, QWidget {
    background: #101311;
    color: #e7ece8;
    font-family: "Inter", "Noto Sans", sans-serif;
    font-size: 10pt;
}
QMenuBar {
    background: #141916;
    color: #cbd5ce;
    border-bottom: 1px solid #252e28;
    padding: 4px 8px;
}
QMenuBar::item { padding: 7px 11px; border-radius: 6px; background: transparent; }
QMenuBar::item:selected { background: #26342b; color: #f1fff4; }
QMenu {
    background: #171e19;
    color: #e7ece8;
    border: 1px solid #344238;
    padding: 6px;
}
QMenu::item { padding: 8px 28px 8px 12px; border-radius: 5px; }
QMenu::item:selected { background: #294332; color: #ffffff; }
QToolBar {
    background: #141916;
    border: 0;
    spacing: 7px;
    padding: 9px 12px;
}
QToolBar#KuytuNavigationToolbar { border-bottom: 1px solid #252e28; }
QToolButton {
    background: transparent;
    color: #bdc9c0;
    border: 1px solid transparent;
    border-radius: 8px;
    min-width: 32px;
    min-height: 32px;
    padding: 3px 7px;
}
QToolButton:hover { background: #26342b; color: #f1fff4; }
QToolButton:pressed { background: #345640; }
QToolButton:disabled { color: #56635a; }
QComboBox {
    background: #171f19;
    color: #dce7df;
    border: 1px solid #344238;
    border-radius: 8px;
    padding: 6px 10px;
    min-width: 150px;
}
QComboBox:hover { border-color: #58745e; }
QComboBox:focus { border-color: #6caa7b; }
QComboBox QAbstractItemView {
    background: #171e19;
    color: #e7ece8;
    selection-background-color: #294332;
    border: 1px solid #344238;
    padding: 4px;
}
QCheckBox { color: #aebbb1; spacing: 8px; padding: 4px 8px; }
QCheckBox::indicator {
    width: 15px; height: 15px; border-radius: 4px;
    border: 1px solid #536357; background: #0d110e;
}
QCheckBox::indicator:checked { background: #477b58; border-color: #79a984; }
QLabel { color: #93a197; padding: 0 5px; }
QToolBar#KuytuSearchToolbar {
    background: #111713;
    border-bottom: 1px solid #252e28;
    spacing: 8px;
    padding: 5px 13px;
}
QLineEdit {
    background: #0d110e;
    color: #f1f5f2;
    border: 1px solid #344238;
    border-radius: 11px;
    padding: 9px 14px;
    selection-background-color: #477b58;
    min-height: 22px;
}
QLineEdit:focus { border: 1px solid #6caa7b; background: #111813; }
QTabWidget::pane { border: 0; background: #101311; }
QTabBar { background: #141916; }
QTabBar::tab {
    background: #171e19;
    color: #9eaaa2;
    border: 1px solid #252e28;
    border-bottom: 0;
    padding: 9px 18px;
    margin: 4px 3px 0 3px;
    min-width: 92px;
    max-width: 220px;
    border-top-left-radius: 9px;
    border-top-right-radius: 9px;
}
QTabBar::tab:selected {
    background: #202a23;
    color: #f0f6f1;
    border-color: #3a4b3e;
}
QTabBar::tab:hover:!selected { background: #1d2720; color: #dce7df; }
QStatusBar {
    background: #141916;
    color: #9eaaa2;
    border-top: 1px solid #252e28;
}
QStatusBar::item { border: 0; }
QDialog { background: #141916; }
QListWidget {
    background: #0d110e;
    color: #e1e9e3;
    border: 1px solid #303c33;
    border-radius: 9px;
    padding: 5px;
    outline: 0;
}
QListWidget::item { padding: 9px; border-radius: 6px; }
QListWidget::item:selected { background: #294332; color: #ffffff; }
QListWidget::item:hover:!selected { background: #1c261f; }
QPushButton {
    background: #26342b;
    color: #eaf3ec;
    border: 1px solid #3b5141;
    border-radius: 8px;
    padding: 8px 15px;
    min-width: 76px;
}
QPushButton:hover { background: #304b38; border-color: #63846a; }
QPushButton:pressed { background: #1d2a21; }
QPushButton:default { background: #3d704b; color: #ffffff; border-color: #6caa7b; }
QScrollBar:vertical { background: #111713; width: 10px; margin: 0; }
QScrollBar::handle:vertical { background: #3b4b40; min-height: 28px; border-radius: 5px; }
QScrollBar::handle:vertical:hover { background: #5d7a64; }
QScrollBar::add-line:vertical, QScrollBar::sub-line:vertical { height: 0; }
QToolTip {
    background: #202a23;
    color: #f1f5f2;
    border: 1px solid #45584a;
    padding: 5px 8px;
}
"""

_NEW_TAB_TEMPLATE = r"""<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>Yeni sekme — Kuytu</title>
<style>
:root { color-scheme: dark; font-family: Inter, "Noto Sans", system-ui, sans-serif; }
* { box-sizing: border-box; }
body {
  margin: 0; min-height: 100vh; display: grid; place-items: center;
  color: #e8eee9; background:
  radial-gradient(ellipse at 50% 28%, rgba(55,91,64,.22), transparent 42%),
  #101411;
}
main { width: min(680px, calc(100vw - 40px)); margin-top: -7vh; }
.brand { display:flex; align-items:center; justify-content:center; gap:14px; margin-bottom:48px; }
.mark {
  width:48px; height:48px; display:grid; place-items:center; border-radius:16px;
  color:#dff2e2; background:linear-gradient(145deg,#345d3e,#1d3324);
  border:1px solid #52765a; box-shadow:0 12px 36px #0008;
  font-size:25px; font-weight:700;
}
.wordmark { font-size:29px; font-weight:650; letter-spacing:.12em; }
.tagline { color:#849389; font-size:12px; letter-spacing:.13em; text-transform:uppercase; margin-top:4px; }
form {
  display:flex; align-items:center; gap:12px; padding:9px 10px 9px 18px;
  border:1px solid #3a4b3e; background:#171f19; border-radius:17px;
  box-shadow:0 18px 55px #0005;
}
form:focus-within { border-color:#75a780; box-shadow:0 0 0 3px #477b5828,0 18px 55px #0005; }
input {
  flex:1; min-width:0; border:0; outline:0; color:#f0f5f1; background:transparent;
  font:inherit; font-size:16px; padding:11px 0;
}
input::placeholder { color:#7e8c82; }
button {
  border:0; border-radius:11px; padding:11px 17px; color:#f4fff5;
  background:#3e704a; font:inherit; font-weight:600; cursor:pointer;
}
button:hover { background:#4d865b; }
.shortcuts { display:flex; justify-content:center; gap:12px; margin-top:34px; flex-wrap:wrap; }
.shortcut {
  display:flex; align-items:center; gap:9px; padding:11px 15px; border-radius:12px;
  color:#b9c6bc; text-decoration:none; border:1px solid #29352d; background:#151c17;
  font-size:13px; transition: .15s ease;
}
.shortcut:hover { color:#f2f7f3; border-color:#55715c; background:#1c2820; transform:translateY(-1px); }
.dot { width:7px; height:7px; border-radius:50%; background:#6d9b74; }
footer { text-align:center; margin-top:62px; color:#68766d; font-size:11px; letter-spacing:.08em; }
@media(max-width:520px) { .brand { margin-bottom:32px; } .wordmark{font-size:25px;} form{padding-left:14px;} button{padding:10px 12px;} }
</style>
</head>
<body>
<main>
  <div class="brand">
    <div class="mark" aria-hidden="true">K</div>
    <div><div class="wordmark">KUYTU</div><div class="tagline">Daha sakin bir web</div></div>
  </div>
  <form id="search-form">
    <input id="query" type="text" placeholder="Web'de ara veya adres yaz…" autocomplete="off" autofocus>
    <button type="submit">Ara</button>
  </form>
  <nav class="shortcuts" aria-label="Hızlı erişim">
    <a class="shortcut" href="https://github.com"><span class="dot"></span>GitHub</a>
    <a class="shortcut" href="https://youtube.com"><span class="dot"></span>YouTube</a>
    <a class="shortcut" href="https://mail.google.com"><span class="dot"></span>Gmail</a>
    <a class="shortcut" href="https://duckduckgo.com"><span class="dot"></span>DuckDuckGo</a>
  </nav>
  <footer>KUYTU · ÖZEL ALANIN, KENDİ WEB'İN</footer>
</main>
<script>
const template = __SEARCH_TEMPLATE__;
document.getElementById('search-form').addEventListener('submit', event => {
  event.preventDefault();
  const value = document.getElementById('query').value.trim();
  if (!value) return;
  const looksLikeAddress = /^(https?:\/\/|localhost(?::\d+)?(?:\/|$)|(?:[\w-]+\.)+[a-z]{2,}(?::\d+)?(?:\/|$))/i.test(value);
  if (looksLikeAddress) {
    location.href = value.includes('://') ? value : 'https://' + value;
    return;
  }
  location.href = template.replace('{query}', encodeURIComponent(value));
});
</script>
</body>
</html>
"""


def new_tab_html(search_template: str) -> str:
    """Return a self-contained, network-independent new-tab page."""
    return _NEW_TAB_TEMPLATE.replace("__SEARCH_TEMPLATE__", json.dumps(search_template))
