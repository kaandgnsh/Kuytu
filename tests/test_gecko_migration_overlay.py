import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]


class GeckoMigrationOverlayTests(unittest.TestCase):
    def test_migration_module_uses_native_gecko_migrators(self):
        module = (ROOT / "gecko" / "app" / "KuytuMigration.sys.mjs").read_text(encoding="utf-8")
        self.assertIn('resource:///modules/MigrationUtils.sys.mjs', module)
        self.assertIn("MigrationUtils.showMigrationWizard(window)", module)
        self.assertIn("createNullPrincipal({})", module)
        self.assertNotIn("getSystemPrincipal()", module)
        self.assertIn('const MENU_ID = "kuytu-import-browser-data"', module)
        self.assertIn('const MENU_CONTAINER_ID = "kuytu-migration-menu"', module)
        self.assertNotIn("fetch(", module)
        self.assertNotIn("XMLHttpRequest", module)
        self.assertIn("kuytu-import-chromium-session", module)
        self.assertIn("parseChromiumSession(bytes, decryptCommand)", module)
        self.assertIn("parseFirefoxSessionState(JSON.parse(raw))", module)
        self.assertIn("discoverFirefoxProfiles", module)
        self.assertIn("importFirefoxProfileAutomatically", module)
        self.assertIn("discoverChromiumProfiles", module)
        self.assertIn("importChromiumProfileAutomatically", module)
        self.assertIn("IOUtils.getChildren(root)", module)
        self.assertIn("CHROMIUM_AUTO_PROFILE_MENU_IDS", module)
        self.assertIn("const candidates = [root, PathUtils.join(root, \"Default\")]", module)
        self.assertIn("Services.prompt.select(window, \"Firefox profili seç\", \"Aktarılacak Firefox profilini seç:", labels, selected)", module)
        self.assertIn("openAdditionalBrowserWindow", module)
        self.assertIn("sourceWindowId", module)
        self.assertNotIn("labels.length, labels, selected", module)
        self.assertIn('["vivaldi", "Vivaldi"]', module)
        self.assertIn('["opera", "Opera"]', module)
        self.assertIn('["edge", "Microsoft Edge"]', module)
        self.assertIn("sourcePath = null", module)
        self.assertIn("IOUtils.getChildren(root)", module)
        self.assertIn("createNullPrincipal({})", module)
        self.assertIn("upgrade\\.jsonlz4", module)
        self.assertIn("IOUtils.readUTF8(file.path, compressed ? { decompress: true } : {})", module)
        self.assertIn("gBrowser.addTabGroup", module)
        self.assertIn("importLinuxChromiumCookies", module)
        self.assertIn("importLinuxChromiumLogins", module)
        self.assertIn("getLinuxChromiumSafeStorageSecret", module)
        self.assertIn("importFirefoxCookies", module)
        self.assertIn("importFirefoxBookmarks", module)
        self.assertIn("importFirefoxHistory", module)
        self.assertIn("LoginCSVImport.importFromCSV(file.path)", module)
        self.assertIn("CSV dosyasını silmeyi unutma", module)
        places_module = (ROOT / "gecko" / "app" / "KuytuFirefoxPlaces.sys.mjs").read_text(encoding="utf-8")
        self.assertIn("readOnly: true", places_module)
        firefox_cookie_module = (ROOT / "gecko" / "app" / "KuytuFirefoxCookies.sys.mjs").read_text(encoding="utf-8")
        self.assertIn("readOnly: true", firefox_cookie_module)
        self.assertIn("privateBrowsingId", firefox_cookie_module)
        cookie_module = (ROOT / "gecko" / "app" / "KuytuChromiumCookies.sys.mjs").read_text(encoding="utf-8")
        self.assertIn("kwallet-query", cookie_module)
        self.assertIn("secret-tool", cookie_module)
        self.assertIn("readOnly: true", cookie_module)
        self.assertNotIn("peanuts", cookie_module)

    def test_build_overlay_is_applied_before_gecko_compilation(self):
        build = (ROOT / "scripts" / "gecko-build.sh").read_text(encoding="utf-8")
        prepare = (ROOT / "scripts" / "gecko-prepare-migration.py").read_text(encoding="utf-8")
        self.assertIn('gecko-verify-migrators.py" "$source_dir', build)
        self.assertIn('gecko-prepare-migration.py" "$source_dir"', build)
        self.assertIn('browser" / "base" / "content" / "browser.xhtml', prepare)
        self.assertIn('browser/base/content/kuytu-migration.js', prepare)
        self.assertIn('browser/base/content/kuytu-chromium-sessions.sys.mjs', prepare)
        self.assertIn('browser/base/content/kuytu-chromium-cookies.sys.mjs', prepare)
        self.assertIn('browser/base/content/kuytu-firefox-cookies.sys.mjs', prepare)
        self.assertIn('browser/base/content/kuytu-firefox-places.sys.mjs', prepare)
        self.assertIn("release_commit:", (ROOT / "gecko" / "UPSTREAM.lock").read_text(encoding="utf-8"))

    def test_pinned_migrator_verifier_checks_brave_and_documents_session_limit(self):
        verifier = (ROOT / "scripts" / "gecko-verify-migrators.py").read_text(encoding="utf-8")
        self.assertIn("BraveProfileMigrator", verifier)
        self.assertIn('return "brave"', verifier)
        self.assertIn("does not imply open-tab or tab-group import support", verifier)

    def test_migration_overlay_refuses_unexpected_source_or_existing_file(self):
        prepare = (ROOT / "scripts" / "gecko-prepare-migration.py").read_text(encoding="utf-8")
        self.assertIn("Gecko source SHA mismatch", prepare)
        self.assertIn("Refusing to overwrite an unmanaged or locally modified file", prepare)
        self.assertIn(".kuytu-migration-managed-files.json", prepare)
        self.assertIn("managed_hashes.get(relative) != current_hash", prepare)
        self.assertIn("Could not locate the final </window>", prepare)


if __name__ == "__main__":
    unittest.main()
