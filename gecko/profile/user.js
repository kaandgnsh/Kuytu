// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Conservative defaults for the first independent Kuytu profile.
user_pref("browser.shell.checkDefaultBrowser", false);
user_pref("browser.aboutwelcome.enabled", false);
user_pref("browser.newtabpage.enabled", true);
// Menus follow the system language (Turkish and English are included).
user_pref("intl.locale.requested", "");
// No Mozilla experiments or feature roll-outs.
user_pref("nimbus.rollouts.enabled", false);
user_pref("app.shield.optoutstudies.enabled", false);
user_pref("app.normandy.enabled", false);
user_pref("toolkit.telemetry.enabled", false);
user_pref("browser.tabs.insertAfterCurrent", true);
// Predictable tab behavior: new tabs stay in the background and Ctrl+Tab
// follows recently used tabs instead of only the visual tab order.
user_pref("browser.tabs.loadInBackground", true);
user_pref("browser.ctrlTab.recentlyUsedOrder", true);
user_pref("browser.tabs.warnOnClose", true);
user_pref("browser.tabs.warnOnCloseOtherTabs", true);
user_pref("browser.urlbar.trimURLs", true);
user_pref("browser.tabs.groups.enabled", true);
user_pref("browser.tabs.groups.alternateMenu", true);
user_pref("browser.tabs.groups.smart.enabled", false);
user_pref("browser.tabs.groups.smart.userEnabled", false);
user_pref("privacy.userContext.enabled", true);
user_pref("privacy.userContext.ui.enabled", true);
// A permission counts only in the container where it was given. The ones from before stay for tabs
// without a container; inside a container the site asks again.
user_pref("permissions.isolateBy.userContext", true);
// The new sidebar carries vertical tabs; the launcher stays hidden until asked for.
user_pref("sidebar.revamp", true);
user_pref("sidebar.visibility", "hide-sidebar");
// No Firefox promotion card above the vertical tabs.
user_pref("sidebar.verticalTabs.dragToPinPromo.dismissed", true);
// Workspaces live in the session, so the previous session is reopened.
user_pref("browser.startup.page", 3);
// Reject cookie banners where a site offers that choice; do nothing otherwise.
user_pref("cookiebanners.service.mode", 1);
user_pref("cookiebanners.service.mode.privateBrowsing", 1);
user_pref("privacy.fingerprintingProtection", true);
user_pref("browser.search.suggest.enabled", false);
user_pref("browser.urlbar.suggest.searches", false);
user_pref("privacy.donottrackheader.enabled", true);
user_pref("privacy.globalprivacycontrol.enabled", true);
user_pref("privacy.trackingprotection.enabled", true);
user_pref("toolkit.legacyUserProfileCustomizations.stylesheets", true);

// Open the context menu on button release, so a right-button gesture does not leave it open.
user_pref("ui.context_menus.after_mouseup", true);

// Alt+click saves a link with the browser. Firefox ignores such a click by default, so the
// Alt key of the Prism add-on ("let the browser download this") had no effect.
user_pref("browser.altClickSave", true);

// The dangerous site check of Firefox needs a Google key, which Kuytu does not have: its lists stay
// empty, and yet Firefox sends the address and name of each downloaded program to Google.
// uBlock Origin blocks dangerous sites instead.
user_pref("browser.safebrowsing.malware.enabled", false);
user_pref("browser.safebrowsing.phishing.enabled", false);
user_pref("browser.safebrowsing.downloads.enabled", false);
user_pref("browser.safebrowsing.downloads.remote.enabled", false);
user_pref("browser.preferences.config_warning.warningSafeBrowsing.dismissed", true);
