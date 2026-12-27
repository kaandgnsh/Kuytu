
// Kuytu: the defaults of the product. The user can change all of them except the locked ones, and
// that choice stays. The features among them, with their value in the strict and the pentest mode,
// are listed in gecko/app/KuytuFeatures.sys.mjs; the values here are those of the normal mode.

// Start. The previous session is reopened, because the workspaces live in it.
pref("browser.shell.checkDefaultBrowser", false);
pref("browser.aboutwelcome.enabled", false);
pref("browser.startup.page", 3);
// Menus follow the system language (Turkish and English are included).
pref("intl.locale.requested", "");

// Fixed: no experiments, feature roll-outs or remote preference changes of Mozilla.
pref("nimbus.rollouts.enabled", false, locked);
pref("app.shield.optoutstudies.enabled", false, locked);
pref("app.normandy.enabled", false, locked);

// Fixed: the dangerous site check of Firefox needs a Google key, which Kuytu does not have. Its lists
// stay empty, and yet Firefox sends the address and name of each downloaded program to Google.
// uBlock Origin blocks dangerous sites instead.
pref("browser.safebrowsing.malware.enabled", false, locked);
pref("browser.safebrowsing.phishing.enabled", false, locked);
pref("browser.safebrowsing.downloads.enabled", false, locked);
pref("browser.safebrowsing.downloads.remote.enabled", false, locked);
pref("browser.preferences.config_warning.warningSafeBrowsing.dismissed", true);

// Tabs: new ones stay in the background and beside the current one, Ctrl+Tab goes to the last used.
pref("browser.tabs.insertAfterCurrent", true);
pref("browser.tabs.loadInBackground", true);
pref("browser.ctrlTab.sortByRecentlyUsed", true);
pref("browser.tabs.warnOnClose", true);
pref("browser.tabs.warnOnCloseOtherTabs", true);
pref("browser.tabs.groups.enabled", true);
pref("browser.tabs.groups.alternateMenu", true);
pref("browser.tabs.groups.smart.enabled", false);
pref("browser.tabs.groups.smart.userEnabled", false);
pref("browser.tabs.notes.enabled", true);
// Firefox leaves this off on Linux. The tab that costs most is unloaded while less than a tenth of the
// memory is free; Linux gets slow long before the 5 percent of the engine.
pref("browser.tabs.unloadOnLowMemory", true);
pref("browser.low_commit_space_threshold_percent", 10);
pref("kuytu.peek.enabled", true);
pref("kuytu.files.clean", true);
// Services that sort photos by place and date.
pref("kuytu.files.keepSites", "photos.google.com, drive.google.com, icloud.com, dropbox.com, onedrive.live.com");
pref("kuytu.tabTimes.enabled", true);
pref("kuytu.media.enabled", true);
pref("kuytu.watch.enabled", true);
pref("kuytu.tabs.tree", true);
pref("kuytu.focus.minutes", 50);
pref("kuytu.focus.sites", "youtube.com, instagram.com, x.com, twitter.com, facebook.com, tiktok.com, reddit.com, twitch.tv, netflix.com");
pref("kuytu.tabs.warnHeavy", true);
// The new sidebar carries vertical tabs; the launcher stays hidden until asked for, and without the
// promotion card of Firefox.
pref("sidebar.revamp", true);
pref("sidebar.visibility", "hide-sidebar");
pref("sidebar.verticalTabs.dragToPinPromo.dismissed", true);
// The style files of Kuytu in the profile.
pref("toolkit.legacyUserProfileCustomizations.stylesheets", true);
// Open the context menu on button release, so a right-button gesture does not leave it open.
pref("ui.context_menus.after_mouseup", true);
// Alt+click saves a link with the browser. Firefox ignores such a click by default, so the
// Alt key of the Prism add-on ("let the browser download this") had no effect.
pref("browser.altClickSave", true);

// Reject cookie banners where a site offers that choice; do nothing otherwise.
pref("cookiebanners.service.mode", 1);
pref("cookiebanners.service.mode.privateBrowsing", 1);
pref("privacy.trackingprotection.enabled", true);
pref("privacy.fingerprintingProtection", true);
pref("privacy.globalprivacycontrol.enabled", true);
pref("privacy.donottrackheader.enabled", true);
pref("browser.search.suggest.enabled", false);
pref("browser.urlbar.suggest.searches", false);
// The strong fingerprinting protection would ask in a dialog whether to request English pages.
pref("privacy.spoof_english", 1);
pref("privacy.userContext.enabled", true);
pref("privacy.userContext.ui.enabled", true);
pref("kuytu.containers.quietTemporary", true);
// A permission counts only in the container where it was given. The ones from before stay for tabs
// without a container; inside a container the site asks again.
pref("permissions.isolateBy.userContext", true);

pref("kuytu.pasteGuard.enabled", true);
pref("kuytu.addonGuard.enabled", true);
pref("kuytu.keys.enabled", false);
pref("kuytu.siteSearch.enabled", true);
pref("kuytu.sync.enabled", false);
// Tells KRunner about the open tabs and sends pages to a phone.
pref("kuytu.plasma.enabled", false);
// userChrome.css reads it.
pref("kuytu.ui.translucent", true);
// The look that the user gave to a site stays after a restart.
pref("kuytu.look.remember", true);
// Toolbar button, menu items and panel of the security tools.
pref("kuytu.security.enabled", true);
// Own order and words of the context menus.
pref("kuytu.menus.enabled", true);
// Other programs can read window titles. A private window shows no page title.
pref("privacy.exposeContentTitleInWindow.pbm", false);
// The question whether a certificate was revoked would name the site to its issuer, without
// encryption and outside the proxy of the tab. The list on this computer (CRLite) answers it.
pref("security.OCSP.enabled", 0);
// Kuytu shares links through its own QR panel with a copyable link below it.
pref("kuytu.share.enabled", true);
pref("browser.shareqrcode.enabled", false);

// Windows: Firefox puts a private window entry into the Start menu that starts the browser without
// the launcher, so with another profile. The installer of Kuytu makes its own entry.
pref("browser.privateWindowSeparation.enabled", false);
