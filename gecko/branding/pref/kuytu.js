
// Kuytu protections. The user changes them in Tools > Protections.
pref("kuytu.pasteGuard.enabled", true);
pref("kuytu.addonGuard.enabled", true);
pref("browser.tabs.notes.enabled", true);
// Other programs can read window titles. A private window shows no page title.
pref("privacy.exposeContentTitleInWindow.pbm", false);
// The question whether a certificate was revoked would name the site to its issuer, without
// encryption and outside the proxy of the tab. The list on this computer (CRLite) answers it.
pref("security.OCSP.enabled", 0);
// Kuytu shares links through its own QR panel with a copyable link below it.
pref("kuytu.share.enabled", true);
pref("browser.shareqrcode.enabled", false);
