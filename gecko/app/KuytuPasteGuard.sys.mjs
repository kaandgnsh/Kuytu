/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Stops a page from putting a harmful command on the clipboard ("ClickFix").
 * The engine patch clipboard-write-check.patch reports every clipboard write of
 * a page before it happens, so a page cannot go around this check. The text is
 * checked on this computer and is neither stored nor sent anywhere. */

const ENABLED_PREF = "kuytu.pasteGuard.enabled";
const TOPIC = "kuytu-clipboard-write";
export const PASTE_GUARD_PERMISSION = "kuytu-command-copy";

// shortcut: a longer text is checked at its start and end only; raise it if real attacks pad more.
const MAX_SCAN = 200000;

const REASONS = {
  control: ["Terminali yanıltan görünmez karakterler içeriyor.", "It contains invisible characters that mislead a terminal."],
  fakeCheck: ["“Robot değilim” denetimi gibi görünüyor. Gerçek denetimler komut çalıştırtmaz.", "It poses as a robot check. Real checks never ask you to run a command."],
  remoteShell: ["Bu bilgisayarı uzaktan denetime açıyor.", "It gives someone remote control of this computer."],
  encoded: ["Ne yaptığı gizlenmiş, kodlanmış bir komut çalıştırıyor.", "It runs an encoded command that hides what it does."],
  downloadRun: ["İnternetten indirdiği kodu doğrudan çalıştırıyor.", "It downloads code and runs it directly."],
  hiddenWindow: ["Görünmeyen bir pencerede çalışıyor.", "It runs in a hidden window."],
  systemTool: ["Bir sistem aracını kötüye kullanarak kod çalıştırıyor.", "It misuses a system tool to run code."],
  destructive: ["Dosyalarını geri alınamaz biçimde silebilir.", "It can delete your files for good."],
};

const SHELL = "(?:(?:ba|z|da|k|fi|c|tc|a)?sh)";
const FETCH = "\\b(?:curl|wget|aria2c)(?:\\.exe)?\\b";
// Reads its program from the pipe: a shell without -c, or an interpreter without a script.
const READS_PIPE =
  "\\|\\s*(?:sudo\\s+(?:-\\S+\\s+)*)?(?:(?:env|nohup|command|exec)\\s+)*(?:[\\w./~-]*\\/)?" +
  `(?:${SHELL}\\b(?!\\s+-\\w*c\\b)|(?:python[\\d.]*|perl|ruby|node|php|osascript|pwsh|powershell)(?:\\s+-)?\\s*(?=$|[\\n;&|)"']))`;
const DECODE = "\\b(?:base64\\s+(?:-\\w*[dD]\\w*|--decode)|base32\\s+-d|xxd\\s+-\\w*r|openssl\\b[^\\n]{0,200}\\s-d)\\b";
const POWERSHELL = "\\b(?:powershell|pwsh)(?:\\.exe)?\\b";
const HTTP_OR_SHARE = "(?:https?:|\\\\\\\\\\w)";

const RULES = [
  ["remoteShell", "\\/dev\\/(?:tcp|udp)\\/"],
  ["remoteShell", "\\b(?:nc|ncat|netcat)\\b[^\\n]{0,200}\\s-\\w*[ec]\\w*\\s+\\S*(?:sh|cmd)"],
  ["remoteShell", "\\bmkfifo\\b[\\s\\S]{0,300}\\b(?:nc|ncat|netcat|telnet|openssl)\\b"],
  ["remoteShell", "\\bsocat\\b[^\\n]{0,300}\\bexec:"],
  ["remoteShell", "\\bsocket\\b[\\s\\S]{0,400}\\b(?:dup2|pty\\.spawn)\\b"],

  ["encoded", `${DECODE}[^\\n]{0,400}?${READS_PIPE}`],
  ["encoded", `(?:\\beval\\b|\\b${SHELL}\\s+-\\w*c\\b|\\b${SHELL}\\s*<<<|\\b${SHELL}\\s+<\\()[\\s\\S]{0,4000}?${DECODE}`],
  ["encoded", `${POWERSHELL}[^\\n]{0,400}?\\s[-/]e(?:nc?\\w*|c)?\\s+["']?[a-z0-9+/=]{16,}`],
  ["encoded", "\\bfrombase64string\\b"],

  ["downloadRun", `${FETCH}[^\\n]{0,2000}?${READS_PIPE}`],
  ["downloadRun", `(?:\\b${SHELL}\\s+(?:-\\S+\\s+)*|\\bsource\\s+|(?:^|[\\s;&])\\.\\s+)<\\(\\s*${FETCH}`],
  ["downloadRun", `(?:\\beval\\b|\\b(?:${SHELL}|python[\\d.]*|perl|ruby|node|php)\\s+-\\w*[ce]\\b)\\s*["']?\\s*(?:\\$\\(|\`)\\s*${FETCH}`],
  ["downloadRun", `${FETCH}[\\s\\S]{0,800}?(?:&&|;|\\n)\\s*(?:sudo\\s+)?chmod\\s+\\S*(?:x|7\\d\\d)\\S*\\s[^\\n;&]{0,200}(?:&&|;|\\n)\\s*(?:sudo\\s+|nohup\\s+)*["']?(?:\\.\\/|\\/|~\\/|\\$)`],
  ["downloadRun", `${FETCH}[^\\n]{0,800}?(?:&&|;)\\s*(?:sudo\\s+|nohup\\s+)*${SHELL}\\s+["']?[\\w./~$]`],
  ["downloadRun", "\\b(?:iex|invoke-expression)\\b[\\s\\S]{0,1000}?\\b(?:irm|iwr|invoke-webrequest|invoke-restmethod|downloadstring|webclient|curl|wget)\\b"],
  ["downloadRun", "\\b(?:irm|iwr|invoke-webrequest|invoke-restmethod|downloadstring|webclient|curl|wget)\\b[\\s\\S]{0,1000}?\\b(?:iex|invoke-expression)\\b"],

  ["hiddenWindow", `${POWERSHELL}[^\\n]{0,400}?\\s[-/]w(?:i\\w*)?\\s+["']?(?:h(?:i\\w*)?|1)\\b`],
  ["hiddenWindow", "\\bconhost(?:\\.exe)?\\s+--headless\\b"],

  ["systemTool", `\\bmshta(?:\\.exe)?\\s+["']?(?:${HTTP_OR_SHARE}|vbscript:|javascript:|[\\w-]+\\.[\\w.-]+\\/)`],
  ["systemTool", `\\b(?:rundll32|wscript|cscript)(?:\\.exe)?\\b[^\\n]{0,300}?(?:${HTTP_OR_SHARE}|javascript:)`],
  ["systemTool", "\\bregsvr32(?:\\.exe)?\\b[^\\n]{0,300}?\\/i:\\s*https?:"],
  ["systemTool", "\\bmsiexec(?:\\.exe)?\\b[^\\n]{0,300}?\\/(?:i|package)\\s*[\"']?https?:"],
  ["systemTool", "\\bcertutil(?:\\.exe)?\\b[^\\n]{0,300}?[-/](?:urlcache|decode)\\b"],
  ["systemTool", "\\bbitsadmin(?:\\.exe)?\\b[^\\n]{0,300}?\\/transfer\\b"],
  ["systemTool", "\\bcmd(?:\\.exe)?\\s+\\/[ckv]\\b[^\\n]{0,600}?\\b(?:curl|certutil|powershell|mshta|finger|nslookup|bitsadmin)\\b"],
  ["systemTool", "\\\\\\\\[\\w.-]+@(?:ssl|\\d+)(?:@\\d+)?\\\\"],
  ["systemTool", "\\bosascript\\b[\\s\\S]{0,600}?\\bdo shell script\\b"],
  ["systemTool", "\\bxattr\\b[^\\n]{0,200}?com\\.apple\\.quarantine"],

  ["destructive", "\\brm\\s+(?:-\\S+\\s+)*-\\w*r\\w*\\s+(?:-\\S+\\s+)*[\"']?(?:\\/|~\\/?|\\$\\{?home\\}?\\/?)\\*?[\"']?(?=$|[\\s;&|])"],
  ["destructive", ":\\(\\)\\s*\\{\\s*:\\s*\\|\\s*:\\s*&\\s*\\}"],
].map(([reason, source]) => [reason, new RegExp(source, "i")]);

const COMMAND_WORD = /\b(?:curl|wget|powershell|pwsh|mshta|cmd|bash|zsh|sh|python[\d.]*|msiexec|rundll32|osascript|base64|nslookup|finger|sudo)\b/i;
const FAKE_CHECK = /(?:#|;|&|::|\brem\b)[^\n]{0,80}(?:not a robot|robot de[gğ]il|captcha|cloudflare|verification (?:id|code|hash|uid)|human verif|verify (?:you|human)|ray id|do[gğ]rulama (?:kodu|kimli))/i;

/** Returns the reasons why running this text would be dangerous, or an empty list. */
export function analyzeClipboardText(value) {
  const text = value.length > MAX_SCAN
    ? `${value.slice(0, MAX_SCAN / 2)}\n${value.slice(-MAX_SCAN / 2)}`
    : value;
  const found = new Set();
  if (COMMAND_WORD.test(text)) {
    if (/[\u202a-\u202e\u2066-\u2069]/.test(text)) found.add("control");
    if (FAKE_CHECK.test(text)) found.add("fakeCheck");
  }
  if (/[\x03\x04\x08\x1b\x9b]/.test(text)) found.add("control");

  // Joined lines and shell tricks that split a word: cu''rl, c\url, p^ow^ershell, ${IFS}.
  const joined = text
    .replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g, "")
    .replace(/(?:\\|\^|`)\r?\n[ \t]*/g, " ")
    .replace(/\|[ \t]*\r?\n\s*/g, "| ")
    .replace(/\$\{?IFS\}?/g, " ")
    .replace(/[ \t\u00a0]{2,}/g, " ");
  const bare = joined.replace(/["'`^]|\\(?=[a-z])/gi, "");
  for (const [reason, pattern] of RULES) {
    if (pattern.test(joined) || pattern.test(bare)) found.add(reason);
  }
  return Object.keys(REASONS).filter(reason => found.has(reason));
}

/** Makes control characters visible, so that the preview cannot hide them. */
export function previewText(value, limit) {
  const shown = value
    .replace(/[\u202a-\u202e\u2066-\u2069\u200b-\u200f\u2060\ufeff]/g, "\ufffd")
    .replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, char => (char === "\r" ? "" : "\ufffd"));
  return shown.length > limit ? `${shown.slice(0, limit)}…` : shown;
}

const turkish = () => Services.locale.appLocaleAsBCP47.startsWith("tr");
const say = (tr, en) => (turkish() ? tr : en);

function readText(transferable) {
  const data = {};
  try {
    transferable.getTransferData("text/plain", data);
    return data.value.QueryInterface(Ci.nsISupportsString).data;
  } catch {
    return ""; // An image or another flavor without text.
  }
}

function copy(text) {
  // The parent process writes this, so it is not checked again.
  Cc["@mozilla.org/widget/clipboardhelper;1"].getService(Ci.nsIClipboardHelper).copyString(text);
}

async function review(win, blocked) {
  const { text, reasons, site, principal } = blocked;
  const { prompt } = Services;
  const flags =
    prompt.BUTTON_POS_0 * prompt.BUTTON_TITLE_IS_STRING +
    prompt.BUTTON_POS_1 * prompt.BUTTON_TITLE_IS_STRING +
    prompt.BUTTON_POS_1_DEFAULT +
    prompt.BUTTON_DELAY_ENABLE;
  const message = [
    say(`${site} şunu panoya koymak istedi:`, `${site} wanted to put this on the clipboard:`),
    previewText(text, 1200),
    reasons.map(reason => `• ${REASONS[reason][turkish() ? 0 : 1]}`).join("\n"),
    say(
      "Bir site senden bunu terminale veya Çalıştır penceresine yapıştırmanı istiyorsa bu bir saldırıdır. Yalnızca ne yaptığını bildiğin bir komutu kopyala.",
      "If a site asks you to paste this into a terminal or a Run window, it is an attack. Copy only a command that you understand."
    ),
  ].join("\n\n");
  // A frame without its own address cannot be trusted by name.
  const canTrust = ["http", "https"].some(scheme => principal.schemeIs(scheme));
  const result = await prompt.asyncConfirmEx(
    win.browsingContext,
    prompt.MODAL_TYPE_INTERNAL_WINDOW,
    say("Tehlikeli olabilecek komut", "Possibly dangerous command"),
    message,
    flags,
    say("Yine de kopyala", "Copy anyway"),
    say("Vazgeç", "Cancel"),
    null,
    canTrust ? say(`${site} için bir daha sorma`, `Do not ask again for ${site}`) : null,
    false
  );
  if (result.get("buttonNumClicked") !== 0) return false;
  if (canTrust && result.get("checked")) {
    Services.perms.addFromPrincipal(principal, PASTE_GUARD_PERMISSION, Services.perms.ALLOW_ACTION);
  }
  copy(text);
  return true;
}

async function warn(windowGlobal, blocked) {
  const browser = windowGlobal.browsingContext.top.embedderElement;
  const win = browser?.documentGlobal?.gBrowser
    ? browser.documentGlobal
    : Services.wm.getMostRecentWindow("navigator:browser");
  if (!win) return;
  const inTab = win.gBrowser.getTabForBrowser?.(browser);
  const box = inTab ? win.gBrowser.getNotificationBox(browser) : win.gNotificationBox;
  const NAME = "kuytu-paste-guard";
  const previous = box.getNotificationWithValue(NAME);
  if (previous) box.removeNotification(previous);
  await box.appendNotification(
    NAME,
    {
      label: say(
        `Kuytu bir kopyalamayı durdurdu. ${blocked.site} panoya tehlikeli olabilecek bir komut koymak istedi: ${previewText(blocked.text, 120).replace(/\s+/g, " ")}`,
        `Kuytu stopped a copy. ${blocked.site} wanted to put a possibly dangerous command on the clipboard: ${previewText(blocked.text, 120).replace(/\s+/g, " ")}`
      ),
      priority: box.PRIORITY_WARNING_HIGH,
    },
    [
      {
        label: say("İncele…", "Review…"),
        callback: bar => {
          review(win, blocked)
            .then(copied => copied && box.removeNotification(bar))
            .catch(console.error);
          return true; // Keep the bar until the user decides.
        },
      },
    ]
  );
}

function onClipboardWrite(transferable, windowId) {
  if (!Services.prefs.getBoolPref(ENABLED_PREF, true)) return;
  const windowGlobal = WindowGlobalParent.getByInnerWindowId(Number(windowId));
  const principal = windowGlobal?.documentPrincipal;
  // Kuytu's own pages and the add-ons the user installed are not web pages.
  if (!principal || principal.isSystemPrincipal || principal.schemeIs("moz-extension")) return;
  const text = readText(transferable);
  const reasons = text ? analyzeClipboardText(text) : [];
  if (!reasons.length) return;
  if (Services.perms.testPermissionFromPrincipal(principal, PASTE_GUARD_PERMISSION) === Services.perms.ALLOW_ACTION) return;

  for (const flavor of transferable.flavorsTransferableCanExport()) transferable.removeDataFlavor(flavor);
  let site = say("Bu sayfa", "This page");
  try {
    site = principal.host || site;
  } catch {
    // data: and sandboxed frames have no host.
  }
  warn(windowGlobal, { text, reasons, site, principal }).catch(console.error);
}

const observer = {
  observe(subject, _topic, data) {
    onClipboardWrite(subject.QueryInterface(Ci.nsITransferable), data);
  },
};
let started = false;

export const KuytuPasteGuard = {
  pref: ENABLED_PREF,
  get running() {
    return started;
  },
  start() {
    if (started) return;
    started = true;
    Services.obs.addObserver(observer, TOPIC);
  },
};
