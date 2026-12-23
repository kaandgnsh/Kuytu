// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Conservative defaults for the first independent Kuytu profile.
user_pref("browser.shell.checkDefaultBrowser", false);
user_pref("browser.aboutwelcome.enabled", false);
user_pref("browser.startup.homepage", "about:home");
user_pref("browser.newtabpage.enabled", true);
user_pref("browser.uidensity", 0);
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
user_pref("browser.search.suggest.enabled", false);
user_pref("browser.urlbar.suggest.searches", false);
user_pref("privacy.donottrackheader.enabled", true);
user_pref("privacy.globalprivacycontrol.enabled", true);
user_pref("privacy.trackingprotection.enabled", true);
user_pref("toolkit.legacyUserProfileCustomizations.stylesheets", true);
