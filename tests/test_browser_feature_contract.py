# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import json
import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
EXT = ROOT / "extension"


class BrowserFeatureContractTests(unittest.TestCase):
    def test_manifest_registers_all_local_feature_assets(self):
        manifest = json.loads((EXT / "manifest.json").read_text(encoding="utf-8"))
        scripts = {
            name
            for entry in manifest.get("content_scripts", [])
            for name in entry.get("js", [])
        }
        css = {
            name
            for entry in manifest.get("content_scripts", [])
            for name in entry.get("css", [])
        }
        self.assertIn("content/gestures.js", scripts)
        self.assertIn("content/energy-saver.js", scripts)
        self.assertIn("content/sponsorblock.js", scripts)
        self.assertIn("content/energy-saver.css", css)
        for relative in scripts | css:
            self.assertTrue((EXT / relative).is_file(), relative)

    def test_extension_identity_and_popup_are_turkish_by_default(self):
        manifest = json.loads((EXT / "manifest.json").read_text(encoding="utf-8"))
        self.assertEqual(manifest["name"], "Kuytu")
        self.assertIn("Gizlilik odaklı", manifest["description"])
        self.assertEqual(manifest["browser_action"]["default_title"], "Kuytu Denetimleri")
        self.assertEqual(manifest["sidebar_action"]["default_title"], "Güvenlik paneli")

        popup = (EXT / "ui" / "popup.js").read_text(encoding="utf-8")
        self.assertIn("energyBattery:'Pil: {percent}'", popup)
        self.assertIn("energyExternal:'Harici güç: {percent}'", popup)
        self.assertNotIn("%{percent}", popup)

    def test_settings_and_sidebar_runtime_errors_are_localized(self):
        settings = (EXT / "ui" / "options.js").read_text(encoding="utf-8")
        sidebar = (EXT / "ui" / "sidebar.js").read_text(encoding="utf-8")
        self.assertIn("confirmAuthorityRequired:", settings)
        self.assertIn("engagementFieldsRequired:", settings)
        self.assertIn("t('scopeUpdateFailed')", settings)
        self.assertIn("t('daemonFailed')", sidebar)


    def test_sponsorblock_is_opt_in_and_uses_prefix_hash_api(self):
        source = (EXT / "content" / "sponsorblock.js").read_text(encoding="utf-8")
        self.assertIn("enabled: false", source)
        self.assertIn("digest('SHA-256'", source)
        self.assertIn(".slice(0, 4)", source)
        self.assertIn("const API = 'https://sponsor.ajay.app/api/skipSegments/'", source)
        self.assertIn("credentials: 'omit'", source)
        self.assertIn("referrerPolicy: 'no-referrer'", source)
        self.assertIn("actionTypes: JSON.stringify(['skip'])", source)
        self.assertIn("window.fetch(API + prefix", source)
        self.assertNotIn("globalThis.content.fetch", source)
        self.assertIn("videoDuration: Number(item.videoDuration) || null", source)
        self.assertIn("difference < 1 || (difference < 5 && (difference / segmentLength) < 0.05)", source)
        self.assertNotIn("videoID: videoId", source)

    def test_sponsorblock_targets_youtube_only(self):
        manifest = json.loads((EXT / "manifest.json").read_text(encoding="utf-8"))
        entry = next(
            item for item in manifest["content_scripts"]
            if "content/sponsorblock.js" in item.get("js", [])
        )
        self.assertTrue(all("youtube" in match for match in entry["matches"]))
        self.assertIn("*://youtube.com/*", entry["matches"])
        self.assertIn("*://*.youtube.com/*", entry["matches"])

    def test_sponsorblock_hostname_checks_reject_suffix_spoofing(self):
        source = (EXT / "content" / "sponsorblock.js").read_text(encoding="utf-8")
        self.assertIn("host === 'youtube.com' || host.endsWith('.youtube.com')", source)
        self.assertIn("host === 'youtube-nocookie.com' || host.endsWith('.youtube-nocookie.com')", source)


    def test_sponsorblock_refreshes_when_enabled_or_categories_change_on_same_video(self):
        source = (EXT / "content" / "sponsorblock.js").read_text(encoding="utf-8")
        self.assertIn("loadedSettingsSignature", source)
        self.assertIn("settings.categories.slice().sort().join('|')", source)
        self.assertIn("if (videoId === loadedVideoId && signature === loadedSettingsSignature)", source)
        self.assertIn("scheduleRefresh();", source)


    def test_sponsorblock_skip_notifications_follow_ui_language(self):
        source = (EXT / "content" / "sponsorblock.js").read_text(encoding="utf-8")
        self.assertIn("SponsorBlock bölümü bulundu", source)
        self.assertIn("SponsorBlock segments found", source)
        self.assertIn("stored.kuytu_ui_lang === 'en'", source)
        self.assertIn("changes.kuytu_ui_lang", source)

    def test_energy_saver_never_discards_active_pinned_audible_or_dirty_tabs(self):
        source = (ROOT / "extension" / "background.js").read_text(encoding="utf-8")
        for guard in (
            "tab.active",
            "tab.pinned",
            "tab.audible",
            "tab.discarded",
            "dirtyTabs.has(tab.id)",
            "tab.lastAccessed > cutoff",
            "browser.tabs.discard(tab.id)",
        ):
            self.assertIn(guard, source)

    def test_energy_saver_status_updates_live_and_formats_percentages(self):
        settings = (EXT / "ui" / "options.js").read_text(encoding="utf-8")
        self.assertIn("function renderEnergyStatus(active, power)", settings)
        self.assertIn("browser.storage.onChanged.addListener", settings)
        self.assertIn("energyBattery:'Pil: {percent}'", settings)
        self.assertIn("energyExternal:'Harici güç: {percent}'", settings)

    def test_energy_saver_defaults_to_automatic_local_linux_status(self):
        routing = (EXT / "routing.js").read_text(encoding="utf-8")
        daemon = (ROOT / "daemon" / "kuytu_daemon.py").read_text(encoding="utf-8")
        self.assertIn("mode: 'auto'", routing)
        self.assertIn("callDaemon('power_status'", (ROOT / "extension" / "background.js").read_text(encoding="utf-8"))
        self.assertIn('elif cmd == "power_status":', daemon)
        self.assertIn('"/sys/class/power_supply"', daemon)

    def test_dirty_form_tabs_are_persisted_and_not_cleared_on_navigation(self):
        source = (ROOT / "extension" / "background.js").read_text(encoding="utf-8")
        self.assertIn("kuytu_energy_dirty_tabs", source)
        self.assertIn("await dirtyTabsReady", source)
        self.assertIn("await persistDirtyTabs()", source)
        self.assertNotIn("browser.tabs.onUpdated.addListener((tabId, changeInfo) =>", source)

    def test_split_workspace_has_four_sandboxed_panes_and_only_http_urls(self):
        html = (EXT / "ui" / "split.html").read_text(encoding="utf-8")
        script = (EXT / "ui" / "split.js").read_text(encoding="utf-8")
        self.assertEqual(html.count('class="pane" data-pane='), 4)
        self.assertIn('sandbox="allow-forms allow-scripts allow-same-origin allow-popups allow-downloads"', html)
        self.assertIn("['http:', 'https:'].includes(parsed.protocol)", script)
        self.assertIn("kuytu_open_routed_url", script)

    def test_split_workspace_is_bilingual_and_all_pane_controls_are_localized(self):
        html = (EXT / "ui" / "split.html").read_text(encoding="utf-8")
        script = (EXT / "ui" / "split.js").read_text(encoding="utf-8")
        self.assertEqual(html.count('class="go" data-i18n="go"'), 4)
        self.assertEqual(html.count('data-i18n-title="openTab"'), 4)
        self.assertEqual(html.count('data-i18n-aria="address"'), 4)
        self.assertIn("Multi-pane workspace", script)
        self.assertIn("Çoklu çalışma alanı", script)
        self.assertIn("browser.storage.onChanged.addListener", script)

    def test_archive_actions_are_routed_through_the_source_tab(self):
        source = (ROOT / "extension" / "background.js").read_text(encoding="utf-8")
        self.assertIn("https://web.archive.org/save/", source)
        self.assertIn("https://web.archive.org/web/*/", source)
        self.assertIn("browser.contextMenus.onClicked", source)
        self.assertIn("openArchivePage('versions'", source)

    def test_archive_context_menus_and_notifications_follow_ui_language(self):
        source = (ROOT / "extension" / "background.js").read_text(encoding="utf-8")
        self.assertIn("kuytu_ui_lang", source)
        self.assertIn("View archived versions", source)
        self.assertIn("Arşivlenmiş sürümleri gör", source)
        self.assertIn("Click this notification to view the Wayback Machine archive.", source)

    def test_dead_pages_offer_wayback_without_sending_a_lookup_until_clicked(self):
        source = (ROOT / "extension" / "background.js").read_text(encoding="utf-8")
        self.assertIn("browser.webRequest.onCompleted.addListener", source)
        self.assertIn("details.statusCode === 404 || details.statusCode === 410", source)
        self.assertIn("browser.webRequest.onErrorOccurred.addListener", source)
        self.assertIn("browser.notifications.onClicked.addListener", source)
        self.assertNotIn("delete options.cookieStoreId", source)
        self.assertIn("openArchivePage('versions', target.url, sourceTab)", source)
        self.assertIn("browser.tabs.create(options)", source)


    def test_gestures_ignore_editable_fields_and_have_rocker_actions(self):
        source = (EXT / "content" / "gestures.js").read_text(encoding="utf-8")
        self.assertIn("input, textarea, select, [contenteditable", source)
        self.assertIn("dispatch('back')", source)
        self.assertIn("dispatch('forward')", source)
        self.assertIn("kuytu_gesture_enabled", source)
        self.assertIn("BUTTON_CODES = Object.freeze({ left: 0, middle: 1, right: 2 })", source)
        self.assertIn("document.addEventListener('wheel'", source)
        self.assertIn("WHEEL_THRESHOLD", source)
        self.assertIn("kuytu_gesture_button", source)
        self.assertIn("kuytu_gesture_wheel_enabled", source)
        self.assertIn("browser.tabs.setZoom", (ROOT / "extension" / "background.js").read_text(encoding="utf-8"))
        self.assertIn("close-other-tabs", source)

    def test_gesture_map_is_user_configurable_and_validated(self):
        content = (EXT / "content" / "gestures.js").read_text(encoding="utf-8")
        settings = (EXT / "ui" / "options.js").read_text(encoding="utf-8")
        self.assertIn("kuytu_gesture_map", content)
        self.assertIn("cleanCommandMap", content)
        self.assertIn("ALLOWED_COMMANDS.has(action)", content)
        self.assertIn("save-gestures", settings)
        self.assertIn("^[LRUD]{1,4}$", settings)
        self.assertIn("kuytu_gesture_map: result", settings)

    def test_gesture_activator_and_wheel_settings_are_user_selectable(self):
        content = (EXT / "content" / "gestures.js").read_text(encoding="utf-8")
        settings = (EXT / "ui" / "options.js").read_text(encoding="utf-8")
        markup = (EXT / "ui" / "options.html").read_text(encoding="utf-8")
        self.assertIn("BUTTON_CODES = Object.freeze({ left: 0, middle: 1, right: 2 })", content)
        self.assertIn("document.addEventListener('wheel'", content)
        self.assertIn("kuytu_gesture_button", content)
        self.assertIn("kuytu_gesture_wheel_enabled", content)
        self.assertIn('id="gesture-button"', markup)
        self.assertIn('id="gesture-wheel"', markup)
        self.assertIn("kuytu_gesture_button: $('gesture-button').value", settings)
        self.assertIn("kuytu_gesture_wheel_enabled: $('gesture-wheel').checked", settings)

    def test_default_gesture_sequences_do_not_repeat_adjacent_directions(self):
        source = (EXT / "content" / "gestures.js").read_text(encoding="utf-8")
        block = source.split("const DEFAULT_COMMANDS = Object.freeze({", 1)[1].split("});", 1)[0]
        import re
        patterns = re.findall(r"^\s*([LRUD]{1,4}):", block, re.MULTILINE)
        self.assertTrue(patterns)
        self.assertTrue(all(not any(a == b for a, b in zip(key, key[1:])) for key in patterns))
        self.assertIn("LUR: 'split-workspace'", block)
        self.assertIn("RDL: 'open-archive'", block)

    def test_gesture_commands_are_backed_by_browser_actions(self):
        content = (EXT / "content" / "gestures.js").read_text(encoding="utf-8")
        background = (ROOT / "extension" / "background.js").read_text(encoding="utf-8")
        self.assertIn("'zoom-in'", content)
        self.assertIn("'close-other-tabs'", content)
        self.assertIn("browser.tabs.setZoom", background)
        self.assertIn("browser.tabs.update(tab.id, { pinned: !tab.pinned })", background)
        self.assertIn("await openSplitWorkspace(tab)", background)
        self.assertIn("await openArchivePage('versions', tab.url, tab)", background)



    def test_newtab_wikipedia_search_and_artwork_default_on_contract(self):
        root = ROOT / "gecko" / "newtab"
        manifest = json.loads((root / "manifest.json").read_text(encoding="utf-8"))
        html = (root / "newtab.html").read_text(encoding="utf-8")
        script = "".join((root / name).read_text(encoding="utf-8") for name in ("artwork.js", "background.js", "newtab.js"))
        styles = (root / "newtab.css").read_text(encoding="utf-8")
        opensearch = (root / "wikipedia-opensearch.xml").read_text(encoding="utf-8")
        self.assertIn("https://commons.wikimedia.org/*", manifest["permissions"])
        self.assertIn("https://upload.wikimedia.org/*", manifest["permissions"])
        self.assertIn("img-src 'self' blob: data: https://upload.wikimedia.org", manifest["content_security_policy"])
        self.assertIn('id="artwork-enabled"', html)
        self.assertIn('id="artwork-credit"', html)
        self.assertIn('id="artwork-image"', html)
        self.assertIn('id="search-engine"', html)
        self.assertIn('rel="search"', html)
        self.assertIn("Google Art Project works by Claude Monet", script)
        self.assertIn('shuffled([...files])', script)
        self.assertIn("DEFAULT_ARTWORK_ENABLED = true", script)
        self.assertIn("browser.search.get()", script)
        self.assertIn('https://${isTurkish ? "tr" : "en"}.wikipedia.org/w/', script)
        self.assertIn('WIKIPEDIA + "index.php?search="', script)
        for language in ("tr", "en"):
            self.assertIn(f"https://{language}.wikipedia.org/*", manifest["permissions"])
            self.assertIn(f"https://{language}.wikipedia.org", manifest["content_security_policy"])
        self.assertIn('credentials: "omit"', script)
        self.assertIn('referrerPolicy: "no-referrer"', script)
        self.assertIn("upload.wikimedia.org", script)
        for host in ("upload.wikimedia.org", "thumb.wikimedia.org"):
            self.assertIn(f'"{host}"', script)
            self.assertIn(f"https://{host}/*", manifest["permissions"])
            self.assertIn(f"https://{host}", manifest["content_security_policy"])
        self.assertIn("LicenseShortName", script)
        self.assertIn("body.has-artwork", styles)
        self.assertIn("Wikipedia", opensearch)
        package_script = (ROOT / "scripts" / "package-newtab.py").read_text(encoding="utf-8")
        self.assertIn("wikipedia-opensearch.xml", package_script)


    def test_newtab_local_artwork_picker_preserves_original_quality_and_profile_local(self):
        root = ROOT / "gecko" / "newtab"
        html = (root / "newtab.html").read_text(encoding="utf-8")
        script = "".join((root / name).read_text(encoding="utf-8") for name in ("artwork.js", "background.js", "newtab.js"))
        manifest = json.loads((root / "manifest.json").read_text(encoding="utf-8"))
        self.assertIn('id="artwork-file"', html)
        self.assertIn('accept="image/jpeg,image/png,image/webp"', html)
        self.assertIn('id="artwork-reset"', html)
        self.assertIn("MAX_LOCAL_IMAGE_BYTES = 15 * 1024 * 1024", script)
        self.assertIn("MAX_LOCAL_IMAGE_DATA_URL_LENGTH = 21 * 1024 * 1024", script)
        self.assertIn("reader.readAsDataURL(file)", script)
        self.assertIn("resolve(dataUrl)", script)
        self.assertNotIn("canvas.toDataURL", script)
        self.assertIn("renderLocalArtwork(dataUrl)", script)
        self.assertIn("unlimitedStorage", manifest["permissions"])
        self.assertIn("kuytu_artwork_custom_image", script)
        self.assertIn("browser.storage.local.remove", script)
        self.assertIn("img-src 'self' blob: data: https://upload.wikimedia.org", manifest["content_security_policy"])

    def test_newtab_wikipedia_suggestions_and_artwork_navigation(self):
        root = ROOT / "gecko" / "newtab"
        manifest = json.loads((root / "manifest.json").read_text(encoding="utf-8"))
        html = (root / "newtab.html").read_text(encoding="utf-8")
        script = "".join((root / name).read_text(encoding="utf-8") for name in ("artwork.js", "background.js", "newtab.js"))
        styles = (root / "newtab.css").read_text(encoding="utf-8")
        self.assertIn("https://tr.wikipedia.org/*", manifest["permissions"])
        self.assertIn("https://tr.wikipedia.org", manifest["content_security_policy"])
        self.assertIn('id="search-suggestions"', html)
        self.assertIn('id="artwork-prev"', html)
        self.assertIn('id="artwork-next"', html)
        self.assertIn("action: \"opensearch\"", script)
        self.assertIn("AbortController", script)
        self.assertIn("suggestionController.abort()", script)
        self.assertIn("clearTimeout(suggestionTimer)", script)
        self.assertIn("aria-activedescendant", script)
        self.assertIn("(direction > 0 ? 0 : suggestionItems.length - 1)", script)
        self.assertIn("function renderArtwork(index)", script)
        self.assertIn("await fetchFeaturedPaintings", script)
        self.assertIn("artworkItems = items.length ? items : [FIRST_ARTWORK];", script)
        self.assertIn('$("artwork-prev").addEventListener("click"', script)
        self.assertIn('$("artwork-next").addEventListener("click"', script)
        self.assertIn("artworkIndex - 1", script)
        self.assertIn("artworkIndex + 1", script)
        self.assertIn("artwork-ready", styles)
        self.assertIn("search-suggestions[hidden]", styles)


    def test_newtab_custom_artwork_and_preferences_contract(self):
        root = ROOT / "gecko" / "newtab"
        html = (root / "newtab.html").read_text(encoding="utf-8")
        script = "".join((root / name).read_text(encoding="utf-8") for name in ("artwork.js", "background.js", "newtab.js"))
        self.assertEqual(html.count('id="artwork-file"'), 1)
        self.assertIn('id="artwork-category"', html)
        self.assertIn('id="artwork-refresh"', html)
        self.assertIn('id="artwork-reset"', html)
        self.assertIn("function readOriginalLocalImage(file)", script)
        self.assertIn("no canvas, resize, conversion, or re-encoding", script)
        self.assertNotIn("canvas.toDataURL", script)
        self.assertIn("function chooseLocalArtwork(file)", script)
        self.assertIn("function renderLocalArtwork(dataUrl)", script)
        self.assertIn("if (stored.kuytu_artwork_custom_image)", script)
        self.assertIn("kuytu_artwork_custom_image", script)
        self.assertIn("MAX_LOCAL_IMAGE_BYTES", script)
        self.assertIn("MAX_LOCAL_IMAGE_DATA_URL_LENGTH", script)
        self.assertIn('browser.storage.local.remove("kuytu_artwork_custom_image")', script)
        self.assertIn("renderLocalArtwork(stored.kuytu_artwork_custom_image);", script)
        self.assertNotIn("CUSTOM_ARTWORK_DB", script)
        self.assertNotIn("handleCustomArtwork", script)
        self.assertNotIn("artwork-clear-custom", html)
        self.assertIn("Featured pictures of landscapes", script)
        self.assertIn("Featured pictures of architecture", script)
        self.assertIn("Quality images of nature", script)
        manifest = json.loads((root / "manifest.json").read_text(encoding="utf-8"))
        self.assertIn("data:", manifest["content_security_policy"])


    def test_newtab_custom_search_engine_validation_and_management(self):
        root = ROOT / "gecko" / "newtab"
        manifest = json.loads((root / "manifest.json").read_text(encoding="utf-8"))
        html = (root / "newtab.html").read_text(encoding="utf-8")
        script = "".join((root / name).read_text(encoding="utf-8") for name in ("artwork.js", "background.js", "newtab.js"))
        self.assertIn('id="custom-engine-form"', html)
        self.assertIn('id="custom-engine-name"', html)
        self.assertIn('id="custom-engine-template"', html)
        self.assertIn('id="custom-engine-list"', html)
        self.assertIn('id="custom-engine-status"', html)
        self.assertIn('id="custom-engine-cancel"', html)
        self.assertIn("function beginEditCustomSearchEngine(engine)", script)
        self.assertIn("function cancelEditCustomSearchEngine()", script)
        self.assertIn("async function updateCustomSearchEngine(id, name, template)", script)
        self.assertIn("Değişiklikleri kaydet", script)
        self.assertIn("Özel arama motoru güncellendi.", script)
        self.assertIn(".custom-engine-actions", (root / "newtab.css").read_text(encoding="utf-8"))
        self.assertIn("function validateCustomSearchEngine(name, template)", script)
        self.assertIn('parsed.protocol !== "https:"', script)
        self.assertIn("matches.length !== 1", script)
        self.assertIn("customSearchEngines", script)
        self.assertIn('selected.startsWith("custom:")', script)
        self.assertIn('encodeURIComponent(query)', script)
        self.assertIn("En fazla 12 özel arama motoru", script)
        self.assertIn("while (select.options.length > 1) select.remove(1)", script)
        self.assertIn("kuytu_search_engine_selected", script)
        self.assertIn("savedEngineValue", script)
        self.assertIn('addEventListener("change", async () =>', script)
        self.assertIn('if ($("search-engine").value === "custom:" + engine.id)', script)
        self.assertIn('$("search-engine").value = "default"', script)
        self.assertIn('const savedEngineValue = typeof preference.kuytu_search_engine_selected', script)
        self.assertIn('availableValues.has(savedEngineValue)', script)
        self.assertEqual(script.count('$("artwork-reset").addEventListener("click"'), 1)
        self.assertIn('unlimitedStorage', manifest["permissions"])
        self.assertIn("https://commons.wikimedia.org/*", manifest["permissions"])
        self.assertIn("https://upload.wikimedia.org/*", manifest["permissions"])
        self.assertIn("https://tr.wikipedia.org/*", manifest["permissions"])


    def test_newtab_packager_enforces_manifest_csp_and_document_contract(self):
        package_script = (ROOT / "scripts" / "package-newtab.py").read_text(encoding="utf-8")
        self.assertIn("EXPECTED_PERMISSIONS", package_script)
        self.assertIn("class DocumentContract(HTMLParser)", package_script)
        self.assertIn("document.duplicates", package_script)
        self.assertIn("document.remote_scripts", package_script)
        self.assertIn("document.inline_scripts", package_script)
        self.assertIn("validate_source(manifest)", package_script)
        self.assertIn("date_time=(1980, 1, 1, 0, 0, 0)", package_script)
        self.assertIn("archive.writestr(entry, path.read_bytes()", package_script)
        self.assertIn('source.count(\'$("artwork-reset").addEventListener("click"\') != 1', package_script)


    def test_ci_publishes_newtab_xpi_as_a_build_artifact(self):
        workflow = (ROOT / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")
        self.assertIn("name: Upload validated new-tab XPI", workflow)
        self.assertIn("name: kuytu-newtab-xpi", workflow)
        self.assertIn("path: dist/kuytu-newtab.xpi", workflow)
        self.assertIn("if-no-files-found: error", workflow)


    def test_newtab_has_isolated_ci_validation_and_artifact_workflow(self):
        workflow = (ROOT / ".github" / "workflows" / "newtab-validation.yml").read_text(encoding="utf-8")
        self.assertIn("name: New Tab Validation", workflow)
        self.assertIn("node --check gecko/newtab/newtab.js", workflow)
        self.assertIn("python3 scripts/verify-gecko-profile.py", workflow)
        self.assertIn("python3 scripts/package-newtab.py", workflow)
        self.assertIn('test_browser_feature_contract.py', workflow)
        self.assertIn("name: kuytu-newtab-xpi", workflow)
        for job in ("package-script-syntax:", "profile-script-syntax:", "test-script-syntax:", "javascript-syntax:", "profile:", "package:", "contract-tests:"):
            self.assertIn(job, workflow)


    def test_gecko_profile_verifier_checks_script_sources_not_plaintext_urls(self):
        verifier = (ROOT / "scripts" / "verify-gecko-profile.py").read_text(encoding="utf-8")
        html = (ROOT / "gecko" / "newtab" / "newtab.html").read_text(encoding="utf-8")
        self.assertIn("class NewTabHTMLContract(HTMLParser)", verifier)
        self.assertIn("html_contract.script_sources == [\"english.js\", \"artwork.js\", \"newtab.js\"]", verifier)
        self.assertIn("html_contract.inline_scripts == 0", verifier)
        self.assertIn("https://example.com/search?q={searchTerms}", html)
        self.assertNotIn('"https://" not in newtab_html', verifier)


if __name__ == "__main__":
    unittest.main()
