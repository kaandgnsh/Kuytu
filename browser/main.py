# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
#!/usr/bin/env python3
"""Kuytu standalone browser shell (QtWebEngine)."""
from __future__ import annotations

import re
import sys
from pathlib import Path
from urllib.parse import quote, urlparse

from PySide6.QtCore import QStandardPaths, QUrl
from PySide6.QtGui import QAction, QKeySequence
from PySide6.QtWidgets import QApplication, QLineEdit, QMainWindow, QMessageBox, QTabWidget, QToolBar
from PySide6.QtWebEngineCore import QWebEnginePage, QWebEngineProfile, QWebEngineSettings
from PySide6.QtWebEngineWidgets import QWebEngineView

APP_NAME = "Kuytu"
SEARCH_TEMPLATE = "https://html.duckduckgo.com/html/?q={query}"


def data_directory() -> Path:
    base = Path(QStandardPaths.writableLocation(QStandardPaths.StandardLocation.AppDataLocation))
    base.mkdir(parents=True, exist_ok=True)
    return base


def resolve_input(value: str) -> QUrl:
    """Resolve an address or search query; block executable/local schemes in the address bar."""
    value = value.strip()
    if not value:
        return QUrl("about:blank")
    parsed = urlparse(value)
    if parsed.scheme in {"http", "https"} and parsed.netloc:
        return QUrl.fromUserInput(value)
    if parsed.scheme == "about":
        return QUrl(value)
    if re.match(r"^[a-zA-Z][a-zA-Z0-9+.-]*:", value):
        return QUrl(SEARCH_TEMPLATE.format(query=quote(value, safe="")))
    if " " not in value and "." in value:
        return QUrl.fromUserInput("https://" + value)
    return QUrl(SEARCH_TEMPLATE.format(query=quote(value, safe="")))


class KuytuPage(QWebEnginePage):
    def __init__(self, profile: QWebEngineProfile, window, parent=None):
        super().__init__(profile, parent)
        self.window = window

    def createWindow(self, _window_type):
        # Route target=_blank / window.open into a new Kuytu tab.
        view = self.window.new_tab()
        return view.page()


class BrowserView(QWebEngineView):
    def __init__(self, profile: QWebEngineProfile, window, parent=None):
        super().__init__(parent)
        self.setPage(KuytuPage(profile, window, self))


class KuytuWindow(QMainWindow):
    def __init__(self):
        super().__init__()
        self.setWindowTitle("Kuytu")
        self.resize(1280, 820)
        root = data_directory()
        profile_dir = root / "profile"
        cache_dir = root / "cache"
        profile_dir.mkdir(parents=True, exist_ok=True)
        cache_dir.mkdir(parents=True, exist_ok=True)

        self.profile = QWebEngineProfile("Kuytu", self)
        self.profile.setPersistentStoragePath(str(profile_dir))
        self.profile.setCachePath(str(cache_dir))
        self.profile.setPersistentCookiesPolicy(
            QWebEngineProfile.PersistentCookiesPolicy.ForcePersistentCookies
        )
        self.profile.setDownloadPath(
            QStandardPaths.writableLocation(QStandardPaths.StandardLocation.DownloadLocation)
        )
        self.profile.downloadRequested.connect(self.on_download_requested)

        settings = self.profile.settings()
        settings.setAttribute(QWebEngineSettings.WebAttribute.JavascriptCanOpenWindows, False)
        settings.setAttribute(QWebEngineSettings.WebAttribute.LocalContentCanAccessRemoteUrls, False)
        settings.setAttribute(QWebEngineSettings.WebAttribute.LocalContentCanAccessFileUrls, False)
        settings.setAttribute(QWebEngineSettings.WebAttribute.PluginsEnabled, False)
        settings.setAttribute(QWebEngineSettings.WebAttribute.FullScreenSupportEnabled, False)

        self.tabs = QTabWidget()
        self.tabs.setDocumentMode(True)
        self.tabs.setTabsClosable(True)
        self.tabs.setMovable(True)
        self.tabs.currentChanged.connect(self.on_tab_changed)
        self.tabs.tabCloseRequested.connect(self.close_tab)
        self.setCentralWidget(self.tabs)

        nav = QToolBar("Gezinme")
        nav.setMovable(False)
        self.addToolBar(nav)
        self.back_action = QAction("←", self)
        self.back_action.setToolTip("Geri")
        self.back_action.triggered.connect(lambda: self.current_view().back())
        nav.addAction(self.back_action)
        self.forward_action = QAction("→", self)
        self.forward_action.setToolTip("İleri")
        self.forward_action.triggered.connect(lambda: self.current_view().forward())
        nav.addAction(self.forward_action)
        self.reload_action = QAction("⟳", self)
        self.reload_action.setToolTip("Yenile")
        self.reload_action.triggered.connect(lambda: self.current_view().reload())
        nav.addAction(self.reload_action)
        self.home_action = QAction("⌂", self)
        self.home_action.setToolTip("Yeni sekme")
        self.home_action.triggered.connect(lambda _checked=False: self.new_tab())
        nav.addAction(self.home_action)

        self.address = QLineEdit()
        self.address.setPlaceholderText("Adres veya ara…")
        self.address.setClearButtonEnabled(True)
        self.address.returnPressed.connect(self.navigate)
        nav.addWidget(self.address)

        new_tab_action = QAction("+", self)
        new_tab_action.setToolTip("Yeni sekme")
        new_tab_action.setShortcut(QKeySequence.StandardKey.AddTab)
        new_tab_action.triggered.connect(lambda _checked=False: self.new_tab())
        self.addAction(new_tab_action)
        close_action = QAction(self)
        close_action.setShortcut(QKeySequence.StandardKey.Close)
        close_action.triggered.connect(lambda: self.close_tab(self.tabs.currentIndex()))
        self.addAction(close_action)
        self.new_tab()

    def current_view(self) -> BrowserView:
        view = self.tabs.currentWidget()
        if isinstance(view, BrowserView):
            return view
        return self.new_tab()

    def new_tab(self, url: QUrl | None = None):
        view = BrowserView(self.profile, self, self)
        view.urlChanged.connect(lambda current, v=view: self.update_address(current, v))
        view.titleChanged.connect(lambda title, v=view: self.update_title(title, v))
        view.loadFinished.connect(lambda _ok, v=view: self.update_navigation(v))
        index = self.tabs.addTab(view, "Yeni sekme")
        self.tabs.setCurrentIndex(index)
        view.setUrl(url or QUrl("about:blank"))
        view.setFocus()
        return view

    def navigate(self):
        self.current_view().setUrl(resolve_input(self.address.text()))

    def update_address(self, url: QUrl, view: BrowserView):
        if view is self.tabs.currentWidget():
            self.address.setText(url.toString())

    def update_title(self, title: str, view: BrowserView):
        index = self.tabs.indexOf(view)
        if index >= 0:
            self.tabs.setTabText(index, (title or "Yeni sekme")[:32])

    def update_navigation(self, view: BrowserView):
        if view is self.tabs.currentWidget():
            self.back_action.setEnabled(view.history().canGoBack())
            self.forward_action.setEnabled(view.history().canGoForward())

    def on_tab_changed(self, _index: int):
        view = self.tabs.currentWidget()
        if isinstance(view, BrowserView):
            self.address.setText(view.url().toString())
            self.update_navigation(view)

    def close_tab(self, index: int):
        if index < 0:
            return
        widget = self.tabs.widget(index)
        self.tabs.removeTab(index)
        widget.deleteLater()
        if self.tabs.count() == 0:
            self.new_tab()

    def on_download_requested(self, download):
        # Never trust a server-provided path; keep only the suggested basename.
        filename = Path(download.downloadFileName()).name.strip()
        if not filename or filename in {".", ".."}:
            filename = "indirilen-dosya"
        target = Path(self.profile.downloadPath()) / filename
        if target.exists():
            QMessageBox.warning(
                self, "İndirme",
                "Aynı isimde dosya zaten var. Üzerine yazma güvenlik nedeniyle engellendi."
            )
            download.cancel()
            return
        answer = QMessageBox.question(
            self, "İndirme onayı",
            "Bu dosyayı indirmek istiyor musun?\\n\\n" + filename,
            QMessageBox.StandardButton.Yes | QMessageBox.StandardButton.No,
            QMessageBox.StandardButton.No,
        )
        if answer != QMessageBox.StandardButton.Yes:
            download.cancel()
            return
        download.setDownloadDirectory(str(target.parent))
        download.setDownloadFileName(target.name)
        download.accept()

    def closeEvent(self, event):
        try:
            self.profile.downloadRequested.disconnect(self.on_download_requested)
        except (RuntimeError, TypeError):
            pass
        event.accept()


def main() -> int:
    app = QApplication(sys.argv)
    app.setApplicationName(APP_NAME)
    app.setOrganizationName("Kuytu")
    window = KuytuWindow()
    window.show()
    return app.exec()


if __name__ == "__main__":
    raise SystemExit(main())
