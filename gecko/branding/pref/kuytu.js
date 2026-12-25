
// Kuytu protections. The user changes them in Tools > Protections.
pref("kuytu.pasteGuard.enabled", true);
pref("kuytu.addonGuard.enabled", true);
pref("browser.tabs.notes.enabled", true);
pref("kuytu.keys.enabled", false);
pref("kuytu.siteSearch.enabled", true);
pref("kuytu.sync.enabled", false);
// Settings > Appearance. userChrome.css reads it; KuytuLook.sys.mjs turns it off for the strict profile.
pref("kuytu.ui.translucent", true);
// Settings > Cyber security: toolbar button, menu items and panel of the security tools.
pref("kuytu.security.enabled", true);
// Own order and words of the context menus (Settings > Appearance).
pref("kuytu.menus.enabled", true);
// Other programs can read window titles. A private window shows no page title.
pref("privacy.exposeContentTitleInWindow.pbm", false);
// The question whether a certificate was revoked would name the site to its issuer, without
// encryption and outside the proxy of the tab. The list on this computer (CRLite) answers it.
pref("security.OCSP.enabled", 0);
// Kuytu shares links through its own QR panel with a copyable link below it.
pref("kuytu.share.enabled", true);
pref("browser.shareqrcode.enabled", false);
