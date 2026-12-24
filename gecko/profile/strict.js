// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Initial strict profile. This is not yet certified as stricter than LibreWolf.
user_pref("privacy.resistFingerprinting", true);
user_pref("network.cookie.cookieBehavior", 5);
user_pref("privacy.partition.network_state", true);
user_pref("privacy.trackingprotection.pbmode.enabled", true);
user_pref("media.peerconnection.ice.default_address_only", true);
user_pref("media.peerconnection.ice.no_host", true);
user_pref("geo.enabled", false);
user_pref("dom.battery.enabled", false);
user_pref("browser.search.suggest.enabled", false);
user_pref("browser.urlbar.suggest.searches", false);
user_pref("dom.security.https_only_mode", true);
// Report English to sites instead of asking about it in a dialog on first start.
user_pref("privacy.spoof_english", 2);
// Firefox sets this itself only when the line above changes while it runs.
user_pref("intl.accept_languages", "en-US, en");
// Other programs can read window titles, so they show only the browser name.
user_pref("privacy.exposeContentTitleInWindow", false);
user_pref("privacy.exposeContentTitleInWindow.pbm", false);
