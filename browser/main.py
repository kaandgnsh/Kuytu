# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Kuytu: a standalone desktop browser built on QtWebEngine."""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
from pathlib import Path
from urllib.parse import quote, urlparse

from PySide6.QtCore import QByteArray, QStandardPaths, Qt, QUrl, QSettings, QTimer, QLockFile
from PySide6.QtGui import QAction, QKeySequence, QDesktopServices
from PySide6.QtWidgets import (
    QApplication, QDialog, QDialogButtonBox, QInputDialog, QFileDialog,
    QCheckBox, QComboBox, QLabel, QLineEdit, QListWidget, QListWidgetItem, QMainWindow,
    QMenu, QMessageBox, QSizePolicy, QTabWidget, QToolBar, QVBoxLayout,
)
from PySide6.QtWebEngineCore import (
    QWebEnginePage, QWebEngineProfile, QWebEngineSettings, QWebEnginePermission,
    QWebEngineUrlRequestInterceptor,
)
from PySide6.QtWebEngineWidgets import QWebEngineView

from .storage import BrowserStore
from .theme import KUYTU_STYLESHEET, new_tab_html


APP_NAME = "Kuytu"
APP_VERSION = "0.2.0"
MODE_LABELS = {"normal": "Normal", "strict": "Sıkı", "pentest": "Pentest"}
MODES = tuple(MODE_LABELS)
_PRIVATE_WINDOWS: dict[int, "KuytuWindow"] = {}
_MODE_WINDOWS: dict[int, "KuytuWindow"] = {}
DEFAULT_SEARCH = "https://www.google.com/search?q={query}"
SEARCH_ENGINES = {
    "Google": "https://www.google.com/search?q={query}",
    "DuckDuckGo (AI özelliği olmadan)": "https://html.duckduckgo.com/html/?q={query}",
    "Brave Search": "https://search.brave.com/search?q={query}",
    "Startpage": "https://www.startpage.com/sp/search?query={query}",
}
ALLOWED_SCHEMES = {"http", "https"}


def data_directory() -> Path:
    # Follow the XDG Base Directory specification and keep Kuytu data isolated.
    configured = os.environ.get("XDG_DATA_HOME")
    base = Path(configured).expanduser() if configured else Path.home() / ".local" / "share"
    if not base.is_absolute():
        base = Path.home() / ".local" / "share"
    target = base / "kuytu" / "data"
    target.mkdir(parents=True, exist_ok=True)
    return target


def resolve_input(value: str, search_template: str = DEFAULT_SEARCH) -> QUrl:
    """Resolve user input while refusing executable and local-file URL schemes."""
    value = value.strip()
    if not value:
        return QUrl("about:blank")
    parsed = urlparse(value)
    if parsed.scheme in ALLOWED_SCHEMES and parsed.netloc:
        return QUrl.fromUserInput(value)
    if parsed.scheme == "about" and value.lower() == "about:blank":
        return QUrl("about:blank")
    host_port = re.fullmatch(
        r"(?:localhost|(?:[\w-]+\.)+[\w-]+|"
        r"(?:[0-9]{1,3}\.){3}[0-9]{1,3}|\[[0-9A-Fa-f:]+\])"
        r"(?::[0-9]{1,5})?(?:/[^\s]*)?",
        value,
    )
    if " " not in value and host_port:
        candidate = QUrl.fromUserInput("https://" + value)
        if candidate.scheme() == "https" and candidate.host():
            return candidate
    if re.match(r"^[a-zA-Z][a-zA-Z0-9+.-]*:", value):
        return QUrl(search_template.format(query=quote(value, safe="")))
    return QUrl(search_template.format(query=quote(value, safe="")))


class PrivacyHeaders(QWebEngineUrlRequestInterceptor):
    """Send conservative privacy signals without breaking normal site requests."""

    def interceptRequest(self, info):
        info.setHttpHeader(QByteArray(b"DNT"), QByteArray(b"1"))
        info.setHttpHeader(QByteArray(b"Sec-GPC"), QByteArray(b"1"))


class BrowserPage(QWebEnginePage):
    def __init__(self, profile: QWebEngineProfile, window: "KuytuWindow", parent=None):
        super().__init__(profile, parent)
        self.window = window
        self.permissionRequested.connect(self.window.handle_permission_request)
        self.fullScreenRequested.connect(self.window.handle_fullscreen_request)

    def createWindow(self, _window_type):
        view = self.window.new_tab()
        return view.page()

    def acceptNavigationRequest(self, url: QUrl, navigation_type, is_main_frame: bool) -> bool:
        scheme = url.scheme().lower()
        if scheme in ALLOWED_SCHEMES:
            return True
        if scheme == "file" and url.toString() in self.window.allowed_local_files:
            return True
        if scheme in {"mailto", "tel"}:
            if navigation_type == QWebEnginePage.NavigationType.NavigationTypeLinkClicked:
                QDesktopServices.openUrl(url)
            return False
        if scheme == "about" and url.toString().lower() in {"about:blank", "about:srcdoc"}:
            return True
        # Embedded data/blob documents are normal web content. Keep the stricter
        # scheme policy for top-level navigations, while allowing Chromium's
        # internal PDF viewer page.
        if not is_main_frame and scheme in {"data", "blob", "filesystem", "chrome-extension"}:
            return True
        if scheme in {"blob", "chrome-extension"}:
            return True
        # Do not let top-level web content navigate the browser to file:, data:,
        # javascript: or arbitrary custom schemes.
        self.window.statusBar().showMessage("Güvenlik nedeniyle bu adres engellendi.", 4000)
        return False


class BrowserView(QWebEngineView):
    def __init__(self, profile: QWebEngineProfile, window: "KuytuWindow", parent=None):
        super().__init__(parent)
        self.setPage(BrowserPage(profile, window, self))


class HistoryDialog(QDialog):
    def __init__(self, store: BrowserStore, parent=None):
        super().__init__(parent)
        self.setWindowTitle("Gezinme geçmişi")
        self.resize(760, 520)
        self.store = store
        layout = QVBoxLayout(self)
        self.search = QLineEdit()
        self.search.setPlaceholderText("Geçmişte ara…")
        layout.addWidget(self.search)
        self.items = QListWidget()
        layout.addWidget(self.items)
        buttons = QDialogButtonBox(QDialogButtonBox.StandardButton.Close)
        clear = buttons.addButton("Geçmişi temizle", QDialogButtonBox.ButtonRole.DestructiveRole)
        clear.clicked.connect(self.clear_history)
        buttons.rejected.connect(self.reject)
        layout.addWidget(buttons)
        self.search.textChanged.connect(self.refresh)
        self.refresh()

    def refresh(self):
        self.items.clear()
        rows = self.store.search_history(self.search.text()) if self.search.text() else self.store.history()
        for row in rows:
            title = row["title"] or row["url"]
            item = QListWidgetItem(f"{title}\n{row['url']}")
            item.setData(Qt.ItemDataRole.UserRole, row["url"])
            self.items.addItem(item)

    def clear_history(self):
        answer = QMessageBox.question(
            self, "Geçmişi temizle", "Tüm gezinme geçmişi silinsin mi?",
            QMessageBox.StandardButton.Yes | QMessageBox.StandardButton.No,
            QMessageBox.StandardButton.No,
        )
        if answer == QMessageBox.StandardButton.Yes:
            self.store.clear_history()
            self.refresh()

    def selected_url(self) -> str | None:
        item = self.items.currentItem()
        return item.data(Qt.ItemDataRole.UserRole) if item else None


class BookmarksDialog(QDialog):
    def __init__(self, store: BrowserStore, parent=None):
        super().__init__(parent)
        self.store = store
        self.setWindowTitle("Yer imleri")
        self.resize(700, 460)
        layout = QVBoxLayout(self)
        self.items = QListWidget()
        layout.addWidget(self.items)
        buttons = QDialogButtonBox(QDialogButtonBox.StandardButton.Close)
        edit = buttons.addButton("Başlığı düzenle", QDialogButtonBox.ButtonRole.ActionRole)
        remove = buttons.addButton("Sil", QDialogButtonBox.ButtonRole.DestructiveRole)
        edit.clicked.connect(self.edit_selected)
        remove.clicked.connect(self.remove_selected)
        buttons.rejected.connect(self.reject)
        layout.addWidget(buttons)
        self.refresh()

    def refresh(self):
        self.items.clear()
        for row in self.store.bookmarks():
            item = QListWidgetItem(f"{row['title'] or row['url']}\n{row['url']}")
            item.setData(Qt.ItemDataRole.UserRole, row["url"])
            self.items.addItem(item)

    def selected_url(self):
        item = self.items.currentItem()
        return item.data(Qt.ItemDataRole.UserRole) if item else None

    def edit_selected(self):
        url = self.selected_url()
        if not url:
            return
        current = next((row["title"] for row in self.store.bookmarks() if row["url"] == url), "")
        title, ok = QInputDialog.getText(self, "Yer imi başlığı", "Başlık:", text=current)
        if ok:
            self.store.add_bookmark(url, title)
            self.refresh()

    def remove_selected(self):
        url = self.selected_url()
        if url:
            self.store.remove_bookmark(url)
            self.refresh()


class PermissionsDialog(QDialog):
    def __init__(self, profile: QWebEngineProfile, parent=None):
        super().__init__(parent)
        self.profile = profile
        self.setWindowTitle("Site izinleri")
        self.resize(640, 420)
        layout = QVBoxLayout(self)
        self.items = QListWidget()
        layout.addWidget(self.items)
        buttons = QDialogButtonBox(QDialogButtonBox.StandardButton.Close)
        reset = buttons.addButton("Seçili izni sıfırla", QDialogButtonBox.ButtonRole.ActionRole)
        reset.clicked.connect(self.reset_selected)
        reset_all = buttons.addButton("Tüm izinleri sıfırla", QDialogButtonBox.ButtonRole.DestructiveRole)
        reset_all.clicked.connect(self.reset_all)
        buttons.rejected.connect(self.reject)
        layout.addWidget(buttons)
        self.permissions = []
        self.refresh()

    def refresh(self):
        self.items.clear()
        self.permissions.clear()
        for permission in self.profile.listAllPermissions():
            origin = permission.origin().toString()
            feature = getattr(permission.permissionType(), "name", str(permission.permissionType()))
            state = getattr(permission.state(), "name", str(permission.state()))
            item = QListWidgetItem(f"{origin} — {feature} — {state}")
            self.items.addItem(item)
            self.permissions.append(permission)
        if self.items.count() == 0:
            self.items.addItem("Kaydedilmiş site izni yok.")

    def reset_all(self):
        if not self.permissions:
            return
        answer = QMessageBox.question(
            self, "Tüm izinleri sıfırla",
            "Bu profildeki kayıtlı site izinlerinin tamamı sıfırlansın mı?",
            QMessageBox.StandardButton.Yes | QMessageBox.StandardButton.No,
            QMessageBox.StandardButton.No,
        )
        if answer == QMessageBox.StandardButton.Yes:
            for permission in self.permissions:
                if permission.isValid():
                    permission.reset()
            self.refresh()

    def reset_selected(self):
        row = self.items.currentRow()
        permission = self.permissions[row] if 0 <= row < len(self.permissions) else None
        if permission and permission.isValid():
            permission.reset()
            self.refresh()


class DownloadsDialog(QDialog):
    def __init__(self, parent=None, store: BrowserStore | None = None):
        super().__init__(parent)
        self.store = store
        self.setWindowTitle("İndirmeler")
        self.resize(640, 360)
        layout = QVBoxLayout(self)
        self.items = QListWidget()
        self.items.itemDoubleClicked.connect(self.open_download)
        self.items.setContextMenuPolicy(Qt.ContextMenuPolicy.CustomContextMenu)
        self.items.customContextMenuRequested.connect(self.show_download_menu)
        self.download_objects = {}
        layout.addWidget(self.items)
        close = QDialogButtonBox(QDialogButtonBox.StandardButton.Close)
        close.rejected.connect(self.reject)
        layout.addWidget(close)
        self.refresh_saved_downloads()

    def refresh_saved_downloads(self):
        if not self.store:
            return
        for row in self.store.downloads():
            path = Path(row["path"])
            item = QListWidgetItem(
                f"{path.name} — {row['state']} — {row['created_at']}"
            )
            item.setData(Qt.ItemDataRole.UserRole, str(path))
            self.items.addItem(item)

    def add_download(self, download, target: Path):
        item = QListWidgetItem(f"Başlatılıyor: {download.downloadFileName()}")
        item.setData(Qt.ItemDataRole.UserRole, str(target))
        self.items.insertItem(0, item)
        download_id = download.id()
        item.setData(Qt.ItemDataRole.UserRole + 1, download_id)
        self.download_objects[download_id] = download

        def update():
            state = download.state()
            state_name = getattr(state, "name", str(state))
            received = download.receivedBytes()
            total = download.totalBytes()
            if total > 0:
                progress = f"{received * 100 // total}%"
            else:
                progress = f"{received} bayt"
            item.setText(f"{download.downloadFileName()} — {state_name} — {progress}")

        download.receivedBytesChanged.connect(update)
        download.totalBytesChanged.connect(update)
        download.stateChanged.connect(update)
        update()

    def open_download(self, item: QListWidgetItem):
        path = Path(item.data(Qt.ItemDataRole.UserRole) or "")
        if path.is_file():
            QDesktopServices.openUrl(QUrl.fromLocalFile(str(path)))

    def show_download_menu(self, position):
        item = self.items.itemAt(position)
        if item is None:
            return
        download = self.download_objects.get(item.data(Qt.ItemDataRole.UserRole + 1))
        menu = QMenu(self)
        if download is None:
            menu.addAction("Dosyayı aç", lambda: self.open_download(item))
            menu.addAction("Klasörü aç", lambda: self.reveal_download(item))
            menu.exec(self.items.mapToGlobal(position))
            return
        if not download.isFinished():
            if download.isPaused():
                menu.addAction("Devam et", download.resume)
            else:
                menu.addAction("Duraklat", download.pause)
            menu.addAction("İptal et", download.cancel)
        menu.addAction("Dosya konumunu aç", lambda: self.reveal_download(item))
        menu.exec(self.items.mapToGlobal(position))

    def reveal_download(self, item: QListWidgetItem):
        path = Path(item.data(Qt.ItemDataRole.UserRole) or "")
        if path.exists():
            QDesktopServices.openUrl(QUrl.fromLocalFile(str(path.parent)))


class KuytuWindow(QMainWindow):
    def __init__(
        self,
        mode: str = "normal",
        private: bool = False,
        initial_urls: list[str] | None = None,
    ):
        super().__init__()
        if mode not in MODES:
            raise ValueError(f"Unknown Kuytu mode: {mode}")
        self.mode = mode
        self.private = private
        self.ephemeral = private or mode == "strict"
        self.profile_lock = None
        if not self.ephemeral:
            lock_dir = data_directory() / "locks"
            lock_dir.mkdir(parents=True, exist_ok=True)
            self.profile_lock = QLockFile(str(lock_dir / f"{mode}.lock"))
            self.profile_lock.setStaleLockTime(30000)
            if not self.profile_lock.tryLock(0):
                raise RuntimeError(f"The Kuytu {mode} profile is already open in another process.")
        self.initial_urls = initial_urls or []
        self.allowed_local_files: set[str] = set()
        self.setWindowTitle(self._window_title("Kuytu"))
        self.resize(1280, 840)
        self.settings = QSettings("Kuytu", "KuytuBrowser")
        if not private:
            self.settings.setValue("mode/last", mode)
        self.root = data_directory()
        self.mode_root = self.root / "profiles" / mode
        self.store = None if self.ephemeral else BrowserStore(self.mode_root / "browser.sqlite3")
        self.closed_tabs: list[str] = []
        self.downloads_dialog = DownloadsDialog(self, self.store)
        self.tab_last_active: dict[BrowserView, float] = {}
        self._last_active_tab: BrowserView | None = None
        self.auto_freeze_enabled = self.settings.value("tabs/auto_freeze", True, type=bool)
        self.freeze_delay_seconds = self.settings.value("tabs/freeze_delay_seconds", 300, type=int)
        self.auto_discard_enabled = self.settings.value("tabs/auto_discard", False, type=bool)
        self.discard_delay_seconds = self.settings.value("tabs/discard_delay_seconds", 1800, type=int)
        self.lifecycle_timer = QTimer(self)
        self.lifecycle_timer.setInterval(15000)
        self.lifecycle_timer.timeout.connect(self.manage_tab_lifecycle)
        download_path = QStandardPaths.writableLocation(
            QStandardPaths.StandardLocation.DownloadLocation
        )
        self.download_directory = Path(download_path) if download_path else Path.home() / "Downloads"
        self.download_directory.mkdir(parents=True, exist_ok=True)

        if self.ephemeral:
            # Strict and private contexts never write cookies or site storage to disk.
            self.profile = QWebEngineProfile(self)
        else:
            profile_dir = self.mode_root / "profile"
            cache_dir = self.mode_root / "cache"
            profile_dir.mkdir(parents=True, exist_ok=True)
            cache_dir.mkdir(parents=True, exist_ok=True)
            self.profile = QWebEngineProfile(f"Kuytu-{mode}", self)
            self.profile.setPersistentStoragePath(str(profile_dir))
            self.profile.setCachePath(str(cache_dir))
            self.profile.setPersistentCookiesPolicy(
                QWebEngineProfile.PersistentCookiesPolicy.ForcePersistentCookies
            )

        permission_policy = QWebEngineProfile.PersistentPermissionsPolicy
        self.profile.setPersistentPermissionsPolicy(
            permission_policy.StoreInMemory if self.ephemeral else permission_policy.StoreOnDisk
        )
        self.interceptor = PrivacyHeaders(self)
        self.profile.setUrlRequestInterceptor(self.interceptor)
        self.profile.setDownloadPath(str(self.download_directory))
        self.profile.downloadRequested.connect(self.on_download_requested)

        web_settings = self.profile.settings()
        web_settings.setAttribute(QWebEngineSettings.WebAttribute.JavascriptCanOpenWindows, False)
        web_settings.setAttribute(QWebEngineSettings.WebAttribute.LocalContentCanAccessRemoteUrls, False)
        web_settings.setAttribute(QWebEngineSettings.WebAttribute.LocalContentCanAccessFileUrls, False)
        # QtWebEngine's built-in PDF viewer is implemented as a Pepper plugin.
        # No third-party plugin bundle is shipped with Kuytu.
        web_settings.setAttribute(QWebEngineSettings.WebAttribute.PluginsEnabled, True)
        web_settings.setAttribute(QWebEngineSettings.WebAttribute.PdfViewerEnabled, True)
        web_settings.setAttribute(QWebEngineSettings.WebAttribute.FullScreenSupportEnabled, True)
        web_settings.setAttribute(QWebEngineSettings.WebAttribute.AllowRunningInsecureContent, False)
        web_settings.setAttribute(QWebEngineSettings.WebAttribute.WebRTCPublicInterfacesOnly, True)
        web_settings.setAttribute(QWebEngineSettings.WebAttribute.DnsPrefetchEnabled, False)
        web_settings.setAttribute(QWebEngineSettings.WebAttribute.HyperlinkAuditingEnabled, False)

        self.tabs = QTabWidget()
        self.tabs.setDocumentMode(True)
        self.tabs.setTabsClosable(True)
        self.tabs.setMovable(True)
        self.tabs.currentChanged.connect(self.on_tab_changed)
        self.tabs.tabCloseRequested.connect(self.close_tab)
        self.tabs.tabBar().setContextMenuPolicy(Qt.ContextMenuPolicy.CustomContextMenu)
        self.tabs.tabBar().customContextMenuRequested.connect(self.show_tab_context_menu)
        self.setCentralWidget(self.tabs)

        self._build_navigation()
        self._build_menus()
        if self.mode == "pentest":
            self.statusBar().showMessage("Pentest profili açık — proxy/kapsam bağlantısı henüz etkin değil.")
        elif self.mode == "strict":
            self.statusBar().showMessage("Sıkı mod açık — oturum verileri bellekte tutulur.")
        else:
            self.statusBar().showMessage("Kuytu hazır")
        self._restore_session()
        self.lifecycle_timer.start()

    def handle_fullscreen_request(self, request):
        if request.toggleOn():
            self.menuBar().hide()
            self.navigation_toolbar.hide()
            self.bookmarks_toolbar.hide()
            self.tabs.tabBar().hide()
            self.statusBar().hide()
            self.showFullScreen()
        else:
            self.showNormal()
            self.menuBar().show()
            self.navigation_toolbar.show()
            self.bookmarks_toolbar.show()
            self.tabs.tabBar().show()
            self.statusBar().show()
        request.accept()

    def _build_navigation(self):
        toolbar = QToolBar("Gezinme")
        toolbar.setObjectName("KuytuNavigationToolbar")
        toolbar.setMovable(False)
        self.navigation_toolbar = toolbar
        self.addToolBar(toolbar)
        self.back_action = QAction("←", self)
        self.back_action.setToolTip("Geri")
        self.back_action.triggered.connect(lambda: self.current_view().back())
        toolbar.addAction(self.back_action)
        self.forward_action = QAction("→", self)
        self.forward_action.setToolTip("İleri")
        self.forward_action.triggered.connect(lambda: self.current_view().forward())
        toolbar.addAction(self.forward_action)
        self.reload_action = QAction("⟳", self)
        self.reload_action.setToolTip("Yenile")
        self.reload_action.triggered.connect(lambda: self.current_view().reload())
        toolbar.addAction(self.reload_action)
        stop = QAction("Durdur", self)
        stop.triggered.connect(lambda: self.current_view().stop())
        toolbar.addAction(stop)
        home = QAction("Ana sayfa", self)
        home.triggered.connect(self.go_home)
        toolbar.addAction(home)

        self.address = QLineEdit()
        self.address.setPlaceholderText("Adres yaz veya ara…")
        self.address.setClearButtonEnabled(True)
        self.address.returnPressed.connect(self.navigate)
        self.address.setMinimumWidth(360)
        self.address.setSizePolicy(QSizePolicy.Policy.Expanding, QSizePolicy.Policy.Fixed)
        toolbar.addWidget(self.address)
        self.bookmark_action = QAction("☆", self)
        self.bookmark_action.setToolTip("Bu sayfayı yer imlerine ekle")
        self.bookmark_action.triggered.connect(self.toggle_bookmark)
        toolbar.addAction(self.bookmark_action)

        self.search_toolbar = QToolBar("Arama tercihleri")
        self.search_toolbar.setObjectName("KuytuSearchToolbar")
        self.search_toolbar.setMovable(False)
        self.addToolBarBreak(Qt.ToolBarArea.TopToolBarArea)
        self.addToolBar(Qt.ToolBarArea.TopToolBarArea, self.search_toolbar)
        self.search_toolbar.addWidget(QLabel("Arama motoru"))
        self.search_engine_combo = QComboBox()
        for engine_name, template in SEARCH_ENGINES.items():
            self.search_engine_combo.addItem(engine_name, template)
        configured_index = self.search_engine_combo.findData(self.search_template())
        if configured_index >= 0:
            self.search_engine_combo.setCurrentIndex(configured_index)
        self.search_engine_combo.setToolTip("Yalnızca bu aramada kullanılacak motor")
        self.search_toolbar.addWidget(self.search_engine_combo)
        self.choose_engine_per_search = QCheckBox("Her aramada motor seç")
        self.choose_engine_per_search.setChecked(
            self.settings.value("search/choose_per_search", False, type=bool)
        )
        self.search_engine_combo.setVisible(self.choose_engine_per_search.isChecked())
        self.choose_engine_per_search.toggled.connect(self.search_engine_combo.setVisible)
        self.choose_engine_per_search.toggled.connect(
            lambda enabled: self.settings.setValue("search/choose_per_search", enabled)
        )
        self.search_toolbar.addWidget(self.choose_engine_per_search)

        self.bookmarks_toolbar = QToolBar("Yer imleri çubuğu")
        self.bookmarks_toolbar.setMovable(False)
        self.addToolBarBreak(Qt.ToolBarArea.TopToolBarArea)
        self.addToolBar(Qt.ToolBarArea.TopToolBarArea, self.bookmarks_toolbar)
        self.refresh_bookmarks_toolbar()

        find = QAction("Bul", self)
        find.setShortcut(QKeySequence.StandardKey.Find)
        find.triggered.connect(self.find_in_page)
        self.addAction(find)

        self._shortcut("Ctrl+L", lambda: self.address.setFocus())
        self._shortcut("Ctrl+T", lambda: self.new_tab())
        self._shortcut("Ctrl+W", lambda: self.close_tab(self.tabs.currentIndex()))
        self._shortcut("Ctrl+Shift+T", self.reopen_closed_tab)
        self._shortcut("Ctrl+Shift+N", self.open_private_window)
        self._shortcut("Ctrl+Tab", self.next_tab)
        self._shortcut("Ctrl+Shift+Tab", self.previous_tab)
        for number in range(1, 9):
            self._shortcut(f"Ctrl+{number}", lambda n=number: self.select_tab(n - 1))
        self._shortcut("Ctrl+9", lambda: self.select_tab(self.tabs.count() - 1))

    def _shortcut(self, sequence: str, callback):
        action = QAction(self)
        action.setShortcut(QKeySequence(sequence))
        action.triggered.connect(callback)
        self.addAction(action)

    def _build_menus(self):
        bar = self.menuBar()
        file_menu = bar.addMenu("Dosya")
        self._menu_action(file_menu, "Yeni sekme", lambda: self.new_tab(), "Ctrl+T")
        self._menu_action(file_menu, "Dosya aç…", self.open_local_file, "Ctrl+O")
        self._menu_action(file_menu, "Yeni gizli pencere", self.open_private_window, "Ctrl+Shift+N")
        self._menu_action(file_menu, "Kapat", self.close, "Alt+F4")

        edit_menu = bar.addMenu("Düzen")
        self._menu_action(edit_menu, "Bul…", self.find_in_page, "Ctrl+F")
        self._menu_action(edit_menu, "Adres çubuğuna git", lambda: self.address.setFocus(), "Ctrl+L")
        self._menu_action(edit_menu, "Sayfayı PDF olarak kaydet…", self.save_page_as_pdf, "Ctrl+Shift+S")

        view_menu = bar.addMenu("Görünüm")
        self._menu_action(view_menu, "Yakınlaştır", lambda: self.change_zoom(0.1), "Ctrl+=")
        self._menu_action(view_menu, "Uzaklaştır", lambda: self.change_zoom(-0.1), "Ctrl+-")
        self._menu_action(view_menu, "Yakınlaştırmayı sıfırla", lambda: self.current_view().setZoomFactor(1.0), "Ctrl+0")

        self.bookmarks_menu = bar.addMenu("Yer imleri")
        self.bookmarks_menu.aboutToShow.connect(self.refresh_bookmarks_menu)
        self._menu_action(self.bookmarks_menu, "Bu sayfayı ekle / kaldır", self.toggle_bookmark)

        mode_menu = bar.addMenu("Mod")
        self._menu_action(mode_menu, "Mod değiştir…", self.choose_mode)

        history_menu = bar.addMenu("Geçmiş")
        self._menu_action(history_menu, "Tüm geçmişi göster", self.show_history, "Ctrl+H")

        tools_menu = bar.addMenu("Araçlar")
        self._menu_action(tools_menu, "İndirmeler", self.show_downloads, "Ctrl+J")
        self._menu_action(tools_menu, "Site izinlerini yönet…", self.show_permissions)
        self._menu_action(tools_menu, "Yer imlerini içe aktar…", self.import_bookmarks)
        self._menu_action(tools_menu, "Yer imlerini dışa aktar…", self.export_bookmarks)
        self.freeze_action = QAction("Arka plan sekmelerini otomatik dondur", self)
        self.freeze_action.setCheckable(True)
        self.freeze_action.setChecked(self.auto_freeze_enabled)
        self.freeze_action.toggled.connect(self.set_auto_freeze)
        tools_menu.addAction(self.freeze_action)
        self.discard_action = QAction("Uzun süre boşta kalan sekmeleri bellekten boşalt", self)
        self.discard_action.setCheckable(True)
        self.discard_action.setChecked(self.auto_discard_enabled)
        self.discard_action.toggled.connect(self.set_auto_discard)
        tools_menu.addAction(self.discard_action)
        self._menu_action(tools_menu, "Dondurma süresini ayarla…", self.choose_freeze_delay)
        self._menu_action(tools_menu, "Bellek boşaltma süresini ayarla…", self.choose_discard_delay)
        self._menu_action(tools_menu, "Arama motoru seç", self.choose_search_engine)
        self._menu_action(tools_menu, "Geçmişi, çerezleri ve önbelleği temizle", self.clear_cookies_and_cache)
        self._menu_action(tools_menu, "Kuytu hakkında", self.about)

    def _menu_action(self, menu: QMenu, text: str, callback, shortcut: str | None = None):
        action = QAction(text, self)
        if shortcut:
            action.setShortcut(QKeySequence(shortcut))
        action.triggered.connect(lambda _checked=False: callback())
        menu.addAction(action)
        return action

    def _window_title(self, page_title: str) -> str:
        label = "Gizli" if self.private else MODE_LABELS[self.mode]
        return f"{page_title} — Kuytu ({label})"

    def _restore_session(self):
        if self.ephemeral:
            opened = False
            for url in self.initial_urls[:20]:
                parsed = urlparse(url)
                if parsed.scheme in ALLOWED_SCHEMES:
                    self.new_tab(QUrl(url))
                    opened = True
                elif parsed.scheme == "file":
                    local_url = QUrl(url)
                    if local_url.isLocalFile():
                        self.allowed_local_files.add(local_url.toString())
                        self.new_tab(local_url)
                        opened = True
            if not opened:
                self.new_tab()
            return
        urls = self.initial_urls or self.settings.value(f"session/{self.mode}/urls", [], type=list)
        restored = [
            u for u in urls
            if isinstance(u, str) and u.startswith(("http://", "https://"))
        ]
        opened = False
        for url in restored[:20]:
            self.new_tab(QUrl(url))
            opened = True
        if self.initial_urls:
            for url in self.initial_urls:
                parsed = urlparse(url)
                if parsed.scheme == "file":
                    local_url = QUrl(url)
                    if local_url.isLocalFile():
                        self.allowed_local_files.add(local_url.toString())
                        self.new_tab(local_url)
                        opened = True
        if not opened:
            self.new_tab()

    def _save_session(self):
        if self.ephemeral:
            return
        urls = []
        for index in range(self.tabs.count()):
            view = self.tabs.widget(index)
            url = view.url().toString()
            if url.startswith(("http://", "https://")):
                urls.append(url)
        self.settings.setValue(f"session/{self.mode}/urls", urls[:20])
        self.settings.setValue("window/geometry", self.saveGeometry())

    def current_view(self) -> BrowserView:
        view = self.tabs.currentWidget()
        if isinstance(view, BrowserView):
            return view
        return self.new_tab()

    def new_tab(self, url: QUrl | None = None):
        view = BrowserView(self.profile, self, self)
        view.urlChanged.connect(lambda current, v=view: self.update_address(current, v))
        view.titleChanged.connect(lambda title, v=view: self.update_title(title, v))
        view.loadFinished.connect(lambda ok, v=view: self.on_load_finished(ok, v))
        view.loadProgress.connect(lambda progress, v=view: self.on_load_progress(progress, v))
        view.page().lifecycleStateChanged.connect(
            lambda _state, v=view: self.update_title(v.title(), v)
        )
        self.tab_last_active[view] = time.monotonic()
        index = self.tabs.addTab(view, "Yeni sekme")
        self.tabs.setCurrentIndex(index)
        if url is None or url.toString() == "about:blank":
            view.setHtml(new_tab_html(self.search_template()))
        else:
            view.setUrl(url)
        view.setFocus()
        return view

    def open_local_file(self):
        path, _selected = QFileDialog.getOpenFileName(self, "Yerel dosya aç", str(Path.home()))
        if path:
            url = QUrl.fromLocalFile(path)
            self.allowed_local_files.add(url.toString())
            self.current_view().setUrl(url)

    def navigate(self):
        template = self.search_template()
        if self.choose_engine_per_search.isChecked():
            template = self.search_engine_combo.currentData() or template
        self.current_view().setUrl(resolve_input(self.address.text(), template))

    def search_template(self) -> str:
        return self.settings.value("search/template", DEFAULT_SEARCH, type=str)

    def go_home(self):
        self.current_view().setHtml(new_tab_html(self.search_template()))

    def update_address(self, url: QUrl, view: BrowserView):
        if view is self.tabs.currentWidget():
            self.address.setText(url.toString())
            self._update_bookmark_button()

    def update_title(self, title: str, view: BrowserView):
        index = self.tabs.indexOf(view)
        if index >= 0:
            state = view.page().lifecycleState()
            state_name = getattr(state, "name", str(state))
            marker = " ❄" if state_name == "Frozen" else (" ↻" if state_name == "Discarded" else "")
            self.tabs.setTabText(index, (title or "Yeni sekme")[:34] + marker)
            if view is self.tabs.currentWidget():
                self.setWindowTitle(self._window_title(title or "Yeni sekme"))

    def on_load_finished(self, ok: bool, view: BrowserView):
        self.update_navigation(view)
        if ok and not self.ephemeral and self.store:
            url = view.url().toString()
            if url.startswith(("http://", "https://")):
                self.store.add_visit(url, view.title())
        if view is self.tabs.currentWidget():
            self.statusBar().showMessage("Yüklendi" if ok else "Sayfa yüklenemedi", 2500)

    def on_load_progress(self, progress: int, view: BrowserView):
        if view is self.tabs.currentWidget():
            self.statusBar().showMessage(f"Yükleniyor… %{progress}")

    def update_navigation(self, view: BrowserView):
        if view is self.tabs.currentWidget():
            self.back_action.setEnabled(view.history().canGoBack())
            self.forward_action.setEnabled(view.history().canGoForward())
            self._update_bookmark_button()

    def on_tab_changed(self, _index: int):
        view = self.tabs.currentWidget()
        now = time.monotonic()
        if self._last_active_tab is not None and self._last_active_tab is not view:
            self.tab_last_active[self._last_active_tab] = now
        if isinstance(view, BrowserView):
            view.page().setLifecycleState(QWebEnginePage.LifecycleState.Active)
            self.tab_last_active[view] = now
            self._last_active_tab = view
            self.address.setText(view.url().toString())
            self.update_navigation(view)
            self.setWindowTitle(self._window_title(view.title() or "Kuytu"))

    def close_tab(self, index: int):
        if index < 0 or index >= self.tabs.count():
            return
        widget = self.tabs.widget(index)
        url = widget.url().toString()
        if url.startswith(("http://", "https://")):
            self.closed_tabs.append(url)
            self.closed_tabs = self.closed_tabs[-10:]
        self.tabs.removeTab(index)
        self.tab_last_active.pop(widget, None)
        if self._last_active_tab is widget:
            self._last_active_tab = None
        widget.deleteLater()
        if self.tabs.count() == 0:
            self.new_tab()

    def reopen_closed_tab(self):
        if self.closed_tabs:
            self.new_tab(QUrl(self.closed_tabs.pop()))

    def next_tab(self):
        if self.tabs.count():
            self.tabs.setCurrentIndex((self.tabs.currentIndex() + 1) % self.tabs.count())

    def previous_tab(self):
        if self.tabs.count():
            self.tabs.setCurrentIndex((self.tabs.currentIndex() - 1) % self.tabs.count())

    def select_tab(self, index: int):
        if 0 <= index < self.tabs.count():
            self.tabs.setCurrentIndex(index)

    def toggle_bookmark(self):
        if self.ephemeral or not self.store:
            self.statusBar().showMessage("Gizli pencerede yer imleri kaydedilmez.", 3000)
            return
        view = self.current_view()
        url = view.url().toString()
        if not url.startswith(("http://", "https://")):
            return
        if self.store.is_bookmarked(url):
            self.store.remove_bookmark(url)
            self.statusBar().showMessage("Yer imi kaldırıldı.", 2500)
        else:
            self.store.add_bookmark(url, view.title())
            self.statusBar().showMessage("Yer imi eklendi.", 2500)
        self._update_bookmark_button()
        self.refresh_bookmarks_toolbar()

    def _update_bookmark_button(self):
        if self.ephemeral or not self.store:
            self.bookmark_action.setText("☆")
            return
        url = self.current_view().url().toString()
        saved = self.store.is_bookmarked(url)
        self.bookmark_action.setText("★" if saved else "☆")
        self.bookmark_action.setToolTip("Yer imlerinden kaldır" if saved else "Yer imlerine ekle")

    def refresh_bookmarks_toolbar(self):
        self.bookmarks_toolbar.clear()
        if self.ephemeral or not self.store:
            self.bookmarks_toolbar.addAction("Gizli pencere — yer imleri kapalı")
            return
        rows = self.store.bookmarks()
        if not rows:
            self.bookmarks_toolbar.addAction("Yer imleri burada görünür")
            return
        for row in rows[:14]:
            label = (row["title"] or row["url"]).strip()[:24]
            action = self.bookmarks_toolbar.addAction(label)
            action.setToolTip(row["url"])
            action.triggered.connect(
                lambda _checked=False, url=row["url"]: self.current_view().setUrl(QUrl(url))
            )

    def show_tab_context_menu(self, position):
        tab_bar = self.tabs.tabBar()
        index = tab_bar.tabAt(position)
        if index < 0:
            return
        menu = QMenu(self)
        tab_view = self.tabs.widget(index)
        page = tab_view.page()
        self._menu_action(menu, "Yenile", tab_view.reload)
        self._menu_action(menu, "Şimdi dondur", lambda: self.freeze_tab(tab_view))
        self._menu_action(menu, "Sekmeyi uyandır", lambda: page.setLifecycleState(QWebEnginePage.LifecycleState.Active))
        if self.auto_discard_enabled:
            self._menu_action(menu, "Belleği boşalt (yeniden yüklenir)", lambda: self.discard_tab(tab_view))
        self._menu_action(
            menu, "Sekmeyi çoğalt",
            lambda: self.new_tab(QUrl(self.tabs.widget(index).url().toString()))
        )
        menu.addSeparator()
        self._menu_action(menu, "Sekmeyi kapat", lambda: self.close_tab(index))
        self._menu_action(
            menu, "Diğer sekmeleri kapat",
            lambda: [self.close_tab(i) for i in reversed(range(self.tabs.count())) if i != index]
        )
        menu.exec(tab_bar.mapToGlobal(position))

    def refresh_bookmarks_menu(self):
        self.bookmarks_menu.clear()
        self._menu_action(self.bookmarks_menu, "Bu sayfayı ekle / kaldır", self.toggle_bookmark)
        self.bookmarks_menu.addSeparator()
        if not self.store:
            return
        for row in self.store.bookmarks():
            title = row["title"] or row["url"]
            self._menu_action(
                self.bookmarks_menu, title[:70],
                lambda url=row["url"]: self.new_tab(QUrl(url))
            )

    def export_bookmarks(self):
        if self.ephemeral or not self.store:
            self.statusBar().showMessage("Bu profilde kalıcı yer imi bulunmuyor.", 3000)
            return
        path, _selected = QFileDialog.getSaveFileName(
            self, "Yer imlerini dışa aktar", str(Path.home() / "kuytu-bookmarks.json"),
            "JSON dosyası (*.json)",
        )
        if not path:
            return
        payload = [
            {"url": row["url"], "title": row["title"]}
            for row in self.store.bookmarks()
        ]
        try:
            Path(path).write_text(
                json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8"
            )
            self.statusBar().showMessage(f"{len(payload)} yer imi dışa aktarıldı.", 4000)
        except OSError as error:
            QMessageBox.critical(self, "Dışa aktarma hatası", str(error))

    def import_bookmarks(self):
        if self.ephemeral or not self.store:
            self.statusBar().showMessage("Bu profilde kalıcı yer imi bulunmuyor.", 3000)
            return
        path, _selected = QFileDialog.getOpenFileName(
            self, "Yer imlerini içe aktar", str(Path.home()),
            "JSON dosyası (*.json)",
        )
        if not path:
            return
        try:
            source = Path(path)
            if source.stat().st_size > 2 * 1024 * 1024:
                raise ValueError("Yer imi dosyası 2 MiB sınırını aşıyor.")
            payload = json.loads(source.read_text(encoding="utf-8"))
            if not isinstance(payload, list):
                raise ValueError("JSON kök değeri bir liste olmalı.")
            imported = 0
            for item in payload[:10000]:
                if not isinstance(item, dict):
                    continue
                url = item.get("url")
                title = item.get("title", "")
                if isinstance(url, str) and isinstance(title, str) and url.startswith(("http://", "https://")):
                    self.store.add_bookmark(url, title)
                    imported += 1
            self.refresh_bookmarks_toolbar()
            self.statusBar().showMessage(f"{imported} yer imi içe aktarıldı.", 4000)
        except (OSError, UnicodeError, json.JSONDecodeError, ValueError) as error:
            QMessageBox.critical(self, "İçe aktarma hatası", str(error))

    def show_history(self):
        if self.ephemeral or not self.store:
            self.statusBar().showMessage("Gizli pencerede geçmiş tutulmaz.", 3000)
            return
        dialog = HistoryDialog(self.store, self)

        def open_history_item(_item):
            url = dialog.selected_url()
            if url:
                self.new_tab(QUrl(url))
                dialog.accept()

        dialog.items.itemDoubleClicked.connect(open_history_item)
        dialog.exec()

    def show_bookmarks(self):
        if self.ephemeral or not self.store:
            self.statusBar().showMessage("Bu profilde kalıcı yer imi bulunmuyor.", 3000)
            return
        dialog = BookmarksDialog(self.store, self)

        def open_bookmark(_item):
            url = dialog.selected_url()
            if url:
                self.current_view().setUrl(QUrl(url))
                dialog.accept()

        dialog.items.itemDoubleClicked.connect(open_bookmark)
        dialog.exec()
        self.refresh_bookmarks_toolbar()
        self.refresh_bookmarks_menu()

    def show_permissions(self):
        dialog = PermissionsDialog(self.profile, self)
        dialog.exec()

    def show_downloads(self):
        self.downloads_dialog.show()
        self.downloads_dialog.raise_()
        self.downloads_dialog.activateWindow()

    def on_download_requested(self, download):
        raw_name = download.downloadFileName()
        filename = Path(raw_name.replace("\\", "/")).name.strip()
        filename = "".join(
            character if character.isprintable() and character not in "/\\\\"
            else "_" for character in filename
        )
        if not filename or filename in {".", ".."}:
            filename = "indirilen-dosya"
        stem, suffix = Path(filename).stem, Path(filename).suffix
        target = self.download_directory / filename
        counter = 1
        while target.exists() or target.is_symlink():
            target = self.download_directory / f"{stem} ({counter}){suffix}"
            counter += 1
        answer = QMessageBox.question(
            self, "İndirme onayı",
            f"Bu dosyayı indirmek istiyor musun?\n\n{target.name}\n{target.parent}",
            QMessageBox.StandardButton.Yes | QMessageBox.StandardButton.No,
            QMessageBox.StandardButton.No,
        )
        if answer != QMessageBox.StandardButton.Yes:
            download.cancel()
            return
        download.setDownloadDirectory(str(target.parent))
        download.setDownloadFileName(target.name)
        download.accept()
        self.downloads_dialog.add_download(download, target)
        if self.store and not self.ephemeral:
            download_id = self.store.record_download(
                download.url().toString(), str(target), "İndiriliyor"
            )
            download.stateChanged.connect(
                lambda state, row_id=download_id: self.store.update_download(
                    row_id, getattr(state, "name", str(state))
                ) if self.store else None
            )

    def handle_permission_request(self, permission: QWebEnginePermission):
        if self.mode == "strict":
            permission.deny()
            return
        origin = permission.origin()
        origin_host = origin.host().lower()
        secure_origin = origin.scheme() == "https" or (
            origin.scheme() == "http"
            and origin_host in {"localhost", "127.0.0.1", "::1"}
        )
        if not secure_origin or not permission.isValid():
            permission.deny()
            return

        feature = permission.permissionType()
        feature_name = getattr(feature, "name", str(feature))
        box = QMessageBox(self)
        box.setWindowTitle("Site izni")
        box.setText(f"{origin.host()} şu izni istiyor:\n{feature_name}")
        box.setInformativeText("İzin yalnızca bu güvenli kaynak için geçerli olur.")
        box.setIcon(QMessageBox.Icon.Question)
        allow = box.addButton("İzin ver", QMessageBox.ButtonRole.AcceptRole)
        deny = box.addButton("Engelle", QMessageBox.ButtonRole.RejectRole)
        box.setDefaultButton(deny)
        box.exec()
        if box.clickedButton() is allow:
            permission.grant()
        else:
            permission.deny()

    def save_page_as_pdf(self):
        path, _selected = QFileDialog.getSaveFileName(
            self, "PDF olarak kaydet", str(Path.home() / "sayfa.pdf"),
            "PDF dosyası (*.pdf)",
        )
        if path:
            if not path.lower().endswith(".pdf"):
                path += ".pdf"
            self.current_view().page().printToPdf(path)
            self.statusBar().showMessage("PDF oluşturma işlemi başlatıldı.", 3000)

    def set_auto_freeze(self, enabled: bool):
        self.auto_freeze_enabled = bool(enabled)
        self.settings.setValue("tabs/auto_freeze", self.auto_freeze_enabled)
        if not enabled:
            for index in range(self.tabs.count()):
                view = self.tabs.widget(index)
                view.page().setLifecycleState(QWebEnginePage.LifecycleState.Active)

    def set_auto_discard(self, enabled: bool):
        self.auto_discard_enabled = bool(enabled)
        self.settings.setValue("tabs/auto_discard", self.auto_discard_enabled)
        self.discard_action.setChecked(self.auto_discard_enabled)

    def choose_freeze_delay(self):
        minutes, ok = QInputDialog.getInt(
            self, "Sekme dondurma", "Boşta kalma süresi (dakika):",
            max(1, self.freeze_delay_seconds // 60), 1, 240, 1,
        )
        if ok:
            self.freeze_delay_seconds = minutes * 60
            self.settings.setValue("tabs/freeze_delay_seconds", self.freeze_delay_seconds)

    def choose_discard_delay(self):
        minutes, ok = QInputDialog.getInt(
            self, "Bellek boşaltma", "Boşta kalma süresi (dakika):",
            max(1, self.discard_delay_seconds // 60), 5, 1440, 5,
        )
        if ok:
            self.discard_delay_seconds = minutes * 60
            self.settings.setValue("tabs/discard_delay_seconds", self.discard_delay_seconds)

    def freeze_tab(self, view: BrowserView):
        if view is self.tabs.currentWidget() or view.page().isLoading():
            self.statusBar().showMessage("Etkin veya yüklenen sekme dondurulamaz.", 3000)
            return
        page = view.page()
        lifecycle = QWebEnginePage.LifecycleState
        if page.recommendedState() == lifecycle.Active:
            self.statusBar().showMessage("Motor bu sekmenin etkin kalmasını öneriyor (medya/işlem olabilir).", 4000)
            return
        page.setLifecycleState(lifecycle.Frozen)

    def discard_tab(self, view: BrowserView):
        if view is self.tabs.currentWidget() or view.page().isLoading():
            self.statusBar().showMessage("Etkin veya yüklenen sekme bellekten boşaltılamaz.", 3000)
            return
        page = view.page()
        if page.recommendedState() != QWebEnginePage.LifecycleState.Discarded:
            self.statusBar().showMessage("Motor bu sekmenin bellekten boşaltılmasını önermiyor.", 4000)
            return
        answer = QMessageBox.question(
            self, "Sekmeyi bellekten boşalt",
            "Bu sekme yeniden seçildiğinde sayfa yeniden yüklenecek. Devam edilsin mi?",
            QMessageBox.StandardButton.Yes | QMessageBox.StandardButton.No,
            QMessageBox.StandardButton.No,
        )
        if answer == QMessageBox.StandardButton.Yes:
            page.setLifecycleState(QWebEnginePage.LifecycleState.Discarded)

    def manage_tab_lifecycle(self):
        if not self.auto_freeze_enabled:
            return
        now = time.monotonic()
        lifecycle = QWebEnginePage.LifecycleState
        for index in range(self.tabs.count()):
            view = self.tabs.widget(index)
            if not isinstance(view, BrowserView) or view is self.tabs.currentWidget():
                continue
            page = view.page()
            if page.isLoading():
                continue
            idle = now - self.tab_last_active.get(view, now)
            recommended = page.recommendedState()
            if recommended == lifecycle.Active or idle < self.freeze_delay_seconds:
                continue
            if (
                self.auto_discard_enabled
                and idle >= self.discard_delay_seconds
                and recommended == lifecycle.Discarded
            ):
                page.setLifecycleState(lifecycle.Discarded)
            elif page.lifecycleState() == lifecycle.Active:
                page.setLifecycleState(lifecycle.Frozen)

    def find_in_page(self):
        text, ok = QInputDialog.getText(self, "Sayfada bul", "Aranacak metin:")
        if ok and text:
            self.current_view().findText(text)

    def change_zoom(self, delta: float):
        view = self.current_view()
        view.setZoomFactor(max(0.5, min(3.0, view.zoomFactor() + delta)))

    def choose_search_engine(self):
        names = list(SEARCH_ENGINES)
        current = next((name for name, template in SEARCH_ENGINES.items()
                        if template == self.search_template()), "Google")
        name, ok = QInputDialog.getItem(self, "Arama motoru", "Varsayılan arama motoru:", names,
                                        names.index(current), False)
        if ok and name:
            template = SEARCH_ENGINES[name]
            self.settings.setValue("search/template", template)
            combo_index = self.search_engine_combo.findData(template)
            if combo_index >= 0:
                self.search_engine_combo.setCurrentIndex(combo_index)
            self.statusBar().showMessage(f"Varsayılan arama motoru: {name}", 3000)

    def choose_mode(self):
        choices = [MODE_LABELS[mode] for mode in MODES]
        current = MODES.index(self.mode)
        selected, ok = QInputDialog.getItem(
            self, "Kuytu modu", "Yeni pencere hangi modda açılsın?",
            choices, current, False,
        )
        if ok and selected:
            selected_mode = MODES[choices.index(selected)]
            if selected_mode != self.mode:
                self.open_mode_window(selected_mode)

    def open_mode_window(self, mode: str):
        urls = []
        for index in range(self.tabs.count()):
            url = self.tabs.widget(index).url().toString()
            if url.startswith(("http://", "https://")):
                urls.append(url)
        try:
            window = KuytuWindow(mode=mode, initial_urls=urls)
        except RuntimeError as error:
            QMessageBox.warning(self, "Kuytu profili kullanımda", str(error))
            return
        window.setAttribute(Qt.WidgetAttribute.WA_DeleteOnClose, True)
        key = id(window)
        _MODE_WINDOWS[key] = window
        window.destroyed.connect(
            lambda _object=None, window_key=key: _MODE_WINDOWS.pop(window_key, None)
        )
        window.show()
        self.close()

    def clear_cookies_and_cache(self):
        answer = QMessageBox.question(
            self, "Site verilerini temizle",
            "Geçmiş, çerezler ve HTTP önbelleği silinsin mi? Oturumlar kapanabilir.",
            QMessageBox.StandardButton.Yes | QMessageBox.StandardButton.No,
            QMessageBox.StandardButton.No,
        )
        if answer == QMessageBox.StandardButton.Yes:
            self.profile.cookieStore().deleteAllCookies()
            self.profile.clearHttpCache()
            if self.store:
                self.store.clear_history()
            self.statusBar().showMessage("Geçmiş, çerezler ve HTTP önbelleği temizlendi.", 4000)

    def open_private_window(self):
        window = KuytuWindow(mode=self.mode, private=True)
        window.setAttribute(Qt.WidgetAttribute.WA_DeleteOnClose, True)
        key = id(window)
        _PRIVATE_WINDOWS[key] = window
        window.destroyed.connect(lambda _object=None, window_key=key: _PRIVATE_WINDOWS.pop(window_key, None))
        window.show()

    def about(self):
        QMessageBox.about(
            self, "Kuytu hakkında",
            f"Kuytu bağımsız masaüstü tarayıcısı {APP_VERSION}\n"
            "QtWebEngine / Chromium tabanlı web motoru\n"
            "Gizli pencereler ayrı, geçici profilde çalışır."
        )

    def closeEvent(self, event):
        self.lifecycle_timer.stop()
        self._save_session()
        if self.store:
            self.store.close()
            self.store = None
        if self.profile_lock and self.profile_lock.isLocked():
            self.profile_lock.unlock()
        event.accept()


def main() -> int:
    parser = argparse.ArgumentParser(prog="kuytu-browser")
    parser.add_argument("--version", action="version", version=f"Kuytu {APP_VERSION}")
    parser.add_argument("--mode", choices=MODES, help="normal, strict or pentest profile")
    parser.add_argument("--private", action="store_true", help="open a temporary private window")
    parser.add_argument("urls", nargs="*", help="URLs or search queries to open")
    args = parser.parse_args(sys.argv[1:])

    app = QApplication(sys.argv[:1])
    app.setApplicationName(APP_NAME)
    app.setOrganizationName("Kuytu")
    app.setOrganizationDomain("kuytu.local")
    app.setStyleSheet(KUYTU_STYLESHEET)
    settings = QSettings("Kuytu", "KuytuBrowser")
    mode = args.mode or settings.value("mode/last", "normal", type=str)
    if mode not in MODES:
        mode = "normal"

    initial_urls = []
    for value in args.urls:
        if not value.strip():
            continue
        candidate = QUrl(value)
        if candidate.isLocalFile():
            initial_urls.append(candidate.toString())
        else:
            initial_urls.append(resolve_input(value).toString())
    try:
        window = KuytuWindow(mode=mode, private=args.private, initial_urls=initial_urls)
    except RuntimeError as error:
        QMessageBox.warning(None, "Kuytu profili kullanımda", str(error))
        return 2
    window.setAttribute(Qt.WidgetAttribute.WA_DeleteOnClose, True)
    geometry = window.settings.value("window/geometry")
    if geometry:
        window.restoreGeometry(geometry)
    window.show()
    return app.exec()


if __name__ == "__main__":
    raise SystemExit(main())
