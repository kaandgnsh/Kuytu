# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
import importlib.util
import json
import re
import tempfile
from pathlib import Path
import subprocess
import unittest


ROOT = Path(__file__).resolve().parents[1]


class GeckoProductScaffoldTests(unittest.TestCase):
    def read(self, relative):
        return (ROOT / relative).read_text(encoding="utf-8")

    def test_mozconfig_uses_firefox_project_and_kuytu_branding(self):
        config = self.read("gecko/mozconfig")
        self.assertIn("--enable-project=browser", config)
        self.assertIn("--with-branding=browser/branding/kuytu", config)
        self.assertIn("--disable-debug-symbols", config)
        self.assertIn("--disable-updater", config)
        self.assertIn("--disable-crashreporter", config)
        self.assertNotIn("--enable-application=browser", config)

    def test_branding_overlay_has_product_identity(self):
        configure = self.read("gecko/branding/configure.sh")
        logo = self.read("gecko/branding/content/about-logo.svg")
        wordmark = self.read("gecko/branding/content/about-wordmark.svg")
        self.assertIn("MOZ_APP_DISPLAYNAME=Kuytu", configure)
        self.assertIn("MOZ_APP_REMOTINGNAME=kuytu", configure)
        self.assertIn("StartupWMClass=kuytu", self.read("packaging/kuytu.desktop"))
        for name in ("brand.ftl", "brand.properties"):
            brand = self.read(f"gecko/branding/locales/en-US/{name}")
            self.assertIn("Kuytu", brand)
            self.assertNotRegex(brand, r"= ?(Nightly|Firefox|Mozilla)")
        self.assertEqual(self.read("icon/kuytu.svg"), logo)
        self.assertIn("KUYTU", wordmark)

    def test_profile_is_separate_and_privacy_defaults_are_present(self):
        prefs = self.read("gecko/branding/pref/kuytu.js")
        launcher = self.read("scripts/gecko-run.sh")
        self.assertIn('privacy.globalprivacycontrol.enabled", true', prefs)
        self.assertIn('privacy.donottrackheader.enabled", true', prefs)
        self.assertIn('browser.tabs.groups.enabled", true', prefs)
        self.assertIn('privacy.userContext.ui.enabled", true', prefs)
        self.assertIn("--profile", launcher)
        self.assertIn("kuytu-private.", launcher)
        self.assertIn("--private-window", launcher)
        self.assertIn("strict", launcher)
        self.assertIn("pentest", launcher)
        self.assertIn("profiles/default", launcher)
        self.assertIn("distribution/policies.json", launcher)
        self.assertIn(".kuytu-upstream-commit", launcher)
        self.assertNotIn(".mozilla/firefox", launcher)
        self.assertNotIn(".librewolf", launcher)

    def test_mode_specific_profiles_are_isolated_and_strict_is_applied(self):
        launcher = self.read("scripts/gecko-run.sh")
        installer = self.read("scripts/gecko-install.sh")
        self.assertIn('normal) profile_dir="$config_root/profiles/default"', launcher)
        self.assertIn('strict) profile_dir="$config_root/profiles/strict"', launcher)
        self.assertIn('pentest) profile_dir="$config_root/profiles/pentest"', launcher)
        # The preset of a mode is applied once by the browser; the launcher must never set values again.
        self.assertNotRegex(launcher, r"(>>?|install|cp)[^\n]*(user|prefs)\.js")
        self.assertIn('kuytu_profile_move.py" "$profile_dir" "$mode"', launcher)
        self.assertIn('profiles/default/chrome', installer)
        self.assertIn('profiles/strict/chrome', installer)
        self.assertIn('profiles/pentest/chrome', installer)
        # Without this, sites get Turkish although the rest of the profile reports English.
        self.assertIn('"privacy.spoof_english": 2, "intl.accept_languages": "en-US, en"', self.read("gecko/app/KuytuFeatures.sys.mjs"))

    def test_static_profile_validator_checks_runtime_staging_contract(self):
        validator = self.read("scripts/verify-gecko-profile.py")
        self.assertIn("css_braces_are_balanced", validator)
        self.assertIn("browser.search.suggest.enabled", validator)
        self.assertIn("installation_mode", validator)
        self.assertIn("is staged by both development launcher and installer", validator)

    def test_native_search_engines_are_declared_without_suggestions(self):
        policy = json.loads(self.read("gecko/distribution/policies.json"))["policies"]
        engines = policy["SearchEngines"]
        self.assertEqual(engines["Default"], "Google")
        names = {engine["Name"] for engine in engines["Add"]}
        self.assertEqual(names, {"DuckDuckGo (AI olmadan)", "Brave Search", "Startpage"})
        # Off by default, but no policy: it is a switch of the user.
        self.assertNotIn("SearchSuggestEnabled", policy)
        for name in ("browser.search.suggest.enabled", "browser.urlbar.suggest.searches"):
            self.assertIn(f'pref("{name}", false);', self.read("gecko/branding/pref/kuytu.js"))
        extensions = policy["ExtensionSettings"]
        self.assertEqual(extensions["uBlock0@raymondhill.net"]["installation_mode"], "normal_installed")
        self.assertEqual(extensions["sponsorBlocker@ajay.app"]["installation_mode"], "normal_installed")
        for addon_id in (
            "{506e023c-7f2b-40a3-8066-bc5deb40aebe}",  # Gesturefy
            "{d07ccf11-c0cd-4938-a265-2a4d6ad01189}",  # Web Archives
            "{21f1ba12-47e1-4a9b-ad4e-3a0260bbeb26}",  # Rein
        ):
            self.assertEqual(extensions[addon_id]["installation_mode"], "normal_installed")
            self.assertIn("addons.mozilla.org/firefox/downloads/latest/", extensions[addon_id]["install_url"])

    def test_launcher_refreshes_kuytu_distribution_policy(self):
        launcher = self.read("scripts/gecko-run.sh")
        self.assertIn('policies="$repo_root/gecko/distribution/policies.json"', launcher)
        self.assertIn('install -D -m 644 "$policies" "$distribution_dir/policies.json"', launcher)

    def test_glass_bar_can_be_switched_off_and_stays_readable(self):
        self.assertIn('pref("kuytu.ui.translucent", true);', self.read("gecko/branding/pref/kuytu.js"))
        css = self.read("gecko/profile/chrome/userChrome.css")
        block = css.split('@media -moz-pref("kuytu.ui.translucent")', 1)[1]
        condition = block.split("{", 1)[0]
        for preference in ("prefers-reduced-transparency: reduce", "prefers-contrast: more", "forced-colors: active"):
            self.assertIn(f"(not ({preference}))", condition)
        self.assertIn(":root:not([privatebrowsingmode])", block)
        # Tabs on the side are in <sidebar-main>, an element without an id.
        self.assertNotIn("#sidebar-main", css)

        def layer(name):
            values = re.search(rf"--kuytu-{name}: light-dark\(rgb\((.*?)\), rgb\((.*?)\)\)", block).groups()
            return [[float(n) for n in re.findall(r"[\d.]+", value)] for value in values]

        def luminance(color):
            r, g, b = (c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in (value / 255 for value in color))
            return 0.2126 * r + 0.7152 * g + 0.0722 * b

        def hexes(text):
            return [[int(color[i:i + 2], 16) for i in (0, 2, 4)] for color in text]

        text = hexes(re.search(r"--kuytu-text: light-dark\(#(\w{6}), #(\w{6})\)", css).groups())
        muted = hexes(re.search(r"--kuytu-muted: light-dark\(#(\w{6}), #(\w{6})\)", block).groups())
        selected = hexes(re.search(r"--tab-selected-textcolor: light-dark\(#(\w{6}), #(\w{6})\)", block).groups())
        # A tab, a tab under the pointer, the selected tab, the toolbar and the address bar.
        for layers, color in (((), muted), (("hover",), muted), (("pill",), selected), (("glass-bar",), text), (("glass-bar", "glass-field"), text)):
            for scheme in (0, 1):
                for desktop in (0, 255):
                    below = [desktop] * 3
                    for red, green, blue, alpha in [layer(name)[scheme] for name in ("glass", *layers)]:
                        below = [c * alpha / 100 + b * (1 - alpha / 100) for c, b in zip((red, green, blue), below, strict=True)]
                    low, high = sorted((luminance(below), luminance(color[scheme])))
                    self.assertGreaterEqual((high + 0.05) / (low + 0.05), 4.5, (layers, scheme, desktop))

    def test_all_modes_use_the_same_policies(self):
        # A policy would replace the filter lists of the user at every start. The modes only switch lists.
        policies = json.loads(self.read("gecko/distribution/policies.json"))["policies"]
        self.assertNotIn("3rdparty", policies)
        self.assertEqual([path.name for path in (ROOT / "gecko/distribution").glob("*.json")], ["policies.json"])
        self.assertIn('lists: ["fanboy-cookiemonster", "ublock-cookies-easylist"]', self.read("gecko/app/KuytuFeatures.sys.mjs"))

    def test_kuytu_addons_become_builtin_once(self):
        spec = importlib.util.spec_from_file_location("prepare_addons", ROOT / "scripts/gecko-prepare-addons.py")
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory)
            build_file = source / "browser/extensions/moz.build"
            build_file.parent.mkdir(parents=True)
            build_file.write_text('DIRS += [\n    "newtab",\n]\n')
            module.prepare(source)
            module.prepare(source)
            for name, (_, files) in module.addon_files().items():
                self.assertEqual(build_file.read_text().count(f'"{name}"'), 1)
                self.assertIn("manifest.json", files)
                jar = (build_file.parent / name / "jar.mn").read_text()
                for file in files:
                    self.assertIn(f"builtin-addons/{name}/{file} ({file})", jar)
                    self.assertTrue((build_file.parent / name / file).is_file())
            build_file.write_text("DIRS += []\n")
            with self.assertRaises(RuntimeError):
                module.prepare(source)

    def test_build_prepares_branding_before_compile(self):
        build = self.read("scripts/gecko-build.sh")
        self.assertLess(build.index("gecko-prepare-branding.sh"), build.index("./mach build"))
        self.assertIn("gecko-run.sh", build)
        self.assertIn("--private", build)
        self.assertIn("gecko-install.sh", build)

    def test_desktop_install_includes_each_profile_mode(self):
        entry = self.read("packaging/kuytu.desktop")
        self.assertIn("Actions=new-window;new-private-window;private-session;strict;pentest;\n", entry)
        self.assertEqual(entry.count("[Desktop Action "), entry.count("\nName[tr]="))
        for start in ("scripts/gecko-install.sh", "scripts/gecko-package.sh", "packaging/stage.sh"):
            # One file for every way to install, so Kuytu stays one application in the menu.
            self.assertIn("kuytu.desktop", self.read(start))
            self.assertNotIn("[Desktop Entry]", self.read(start))
        desktop = self.read("scripts/gecko-install.sh")
        self.assertIn("runtime/scripts/gecko-run.sh", desktop)
        self.assertIn("runtime/gecko/profile", desktop)
        self.assertIn("$bin_dir/kuytu", desktop)
        self.assertIn('cp -RL --preserve=mode,timestamps "$dist_bin/." "$app_dir/"', desktop)
        self.assertIn('KUYTU_FIREFOX_BIN="$app_dir/firefox"', desktop)
        self.assertIn('config_home="${XDG_CONFIG_HOME:-${HOME}/.config}"', desktop)
        self.assertIn('profiles/default/chrome', desktop)
        self.assertIn('profiles/strict/chrome', desktop)
        self.assertIn('profiles/pentest/chrome', desktop)
        self.assertIn('scripts/kuytu_profile_move.py', desktop)

    def test_uninstaller_preserves_user_profiles(self):
        uninstall = self.read("scripts/gecko-uninstall.sh")
        self.assertIn("kuytu/runtime", uninstall)
        self.assertNotIn("profiles", uninstall)
        self.assertIn("Kullanıcı profilleri", uninstall)

    def test_root_installer_targets_gecko_not_legacy_qt(self):
        installer = self.read("install.sh")
        launcher = self.read("kuytu")
        legacy = self.read("scripts/install-legacy-qt.sh")
        uninstall = self.read("uninstall.sh")
        self.assertIn("scripts/gecko-setup.sh", installer)
        self.assertNotIn("PySide6", installer)
        self.assertIn("HOME}/.local/bin/kuytu", launcher)
        self.assertIn("bash install.sh", launcher)
        self.assertNotIn('exec "$ROOT/kuytu-browser"', launcher)
        self.assertIn("VENV=", legacy)
        self.assertIn('pip install --upgrade "$ROOT"', legacy)
        self.assertIn("scripts/gecko-uninstall.sh", uninstall)
        self.assertIn("profiles", uninstall)
        self.assertIn("Gecko kullanıcı profilleri", uninstall)

    def test_one_command_setup_runs_checkout_bootstrap_and_build(self):
        setup = self.read("scripts/gecko-setup.sh")
        self.assertIn("gecko-checkout.sh", setup)
        self.assertIn("./mach bootstrap", setup)
        self.assertIn("gecko-build.sh", setup)
        self.assertIn("Firefox for Desktop", setup)

    def test_branding_helper_is_pinned_and_preserves_upstream_directory(self):
        helper = self.read("scripts/gecko-prepare-branding.sh")
        self.assertIn("git -C", helper)
        self.assertIn("browser/branding/unofficial", helper)
        self.assertIn("browser/branding/kuytu", helper)
        self.assertIn("rsvg-convert", helper)

    def test_blur_correction_is_only_for_kwin_before_the_fix(self):
        lines = self.read("scripts/gecko-run.sh").splitlines()
        check = next(line for line in lines if "KUYTU_KWIN_FRAME_BLUR" in line)
        for version, corrected in {"6.7.6": True, "6.8.4": True, "6.8.5": False, "6.10.0": False, "": False}.items():
            result = subprocess.run(
                ["bash", "-c", f'kwin="{version}"; {check}; echo "${{KUYTU_KWIN_FRAME_BLUR:-}}"'],
                capture_output=True, text=True, check=True, env={"PATH": "/usr/bin:/bin"},
            )
            self.assertEqual(result.stdout.strip() == "1", corrected, version)
        self.assertIn('getenv("KUYTU_KWIN_FRAME_BLUR")', self.read("gecko/patches/glass-background-blur.patch"))

    def test_wayland_protocol_patch_keeps_default_visibility_on_libwayland_symbols(self):
        patch = self.read("gecko/patches/glass-background-blur.patch")
        self.assertIn(
            "+#pragma GCC visibility push(default)\n"
            "+extern const struct wl_interface wl_region_interface;\n"
            "+extern const struct wl_interface wl_surface_interface;\n"
            "+#pragma GCC visibility pop",
            patch,
        )


if __name__ == "__main__":
    unittest.main()
