/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

"use strict";

/* about:kuytu-durum. Each part is asked when the page opens and when the user asks again. A
 * part is "ok" only if it answered in that moment; what cannot be asked is "none" or "unknown". */

const load = (name, file) => ChromeUtils.importESModule(`chrome://browser/content/${file}.sys.mjs`)[name];
const askAddon = load("askAddon", "kuytu-addon");
const judge = load("judge", "kuytu-leak-test");
const KuytuUpstream = load("KuytuUpstream", "kuytu-upstream");
const KuytuPrism = load("KuytuPrism", "kuytu-prism");
const KuytuAI = load("KuytuAI", "kuytu-ai");
const KuytuSync = load("KuytuSync", "kuytu-sync");
const PasteGuard = ChromeUtils.importESModule("chrome://browser/content/kuytu-paste-guard.sys.mjs");
const KuytuAddonGuard = load("KuytuAddonGuard", "kuytu-addon-guard");
const { AddonManager } = ChromeUtils.importESModule("resource://gre/modules/AddonManager.sys.mjs");
const { ExtensionStorageIDB } = ChromeUtils.importESModule("resource://gre/modules/ExtensionStorageIDB.sys.mjs");
const { LoginHelper } = ChromeUtils.importESModule("resource://gre/modules/LoginHelper.sys.mjs");

const KUYTU = "kuytu@kuytu.local";
const BLOCKER = "uBlock0@raymondhill.net";
const DAY = 24 * 60 * 60 * 1000;
// uBlock Origin renews its lists after a few days by itself.
const OLD_LISTS = 14 * DAY;

const WORDS = {
  ok: text("Çalışıyor", "Works"),
  bad: text("Sorun var", "Problem"),
  none: text("Kapalı", "Off"),
  unknown: text("Bilinmiyor", "Unknown"),
  busy: text("Bakılıyor", "Checking"),
};
const ok = (detail, ...actions) => ({ state: "ok", detail, actions });
const bad = (detail, ...actions) => ({ state: "bad", detail, actions });
const none = (detail, ...actions) => ({ state: "none", detail, actions });
const unknown = (detail, ...actions) => ({ state: "unknown", detail, actions });

const settings = section => () => openPage(`about:kuytu#${section}`);
const PROTECTIONS = [text("Korumalar", "Protections"), settings("protections")];
const CONNECTION = [text("Bağlantı ayarı", "Connection settings"), () => openAddonPage(KUYTU, "ui/connection.html")];
const daemon = async (cmd, params) => {
  const reply = await askAddon({ type: "kuytu_daemon_call", cmd, params });
  if (!reply?.ok) throw new Error(reply?.error || "The daemon refused.");
  return reply.data;
};

const DAEMON_DOWN = () => text("Kuytu'nun yardımcı programı yanıt vermiyor. Python 3'ün kurulu olduğunu denetle, sonra Kuytu'yu yeniden başlat.",
  "The helper program of Kuytu does not answer. Check that Python 3 is installed, then restart Kuytu.");

async function torStatus() {
  const { state: { torBridges, torPort, torAlive } } = await askAddon({ type: "kuytu_get_state" });
  const bridges = torBridges.mode !== "off";
  let status;
  // A Tor service listens on 9050, Tor Browser on 9150. With bridges only the Tor of Kuytu counts.
  for (const port of bridges ? [torPort] : [9050, 9150]) {
    status = await daemon("tor_status", { port });
    if (status.reachable) break;
  }
  return { ...status, bridges, reachable: status.reachable && (!bridges || torAlive) };
}

async function checkTor() {
  const { installed, reachable, port, bootstrap, problem, bridges, missing } = await torStatus();
  const start = [text("Başlat", "Start"), async () => { await askAddon({ type: "kuytu_check_tor" }); }];
  if (reachable && Number.isInteger(bootstrap) && bootstrap < 100) {
    return bad(text(`Tor ağa bağlanıyor, %${bootstrap}.`, `Tor is connecting to its network, ${bootstrap}%.`) + (problem ? ` (${problem})` : ""));
  }
  if (reachable) {
    if (bridges && bootstrap === 100) return ok(text("Köprüyle Tor ağına bağlı.", "Connected to the Tor network with a bridge."));
    return ok(bootstrap === 100
      ? text(`127.0.0.1:${port} yanıt veriyor ve Tor ağına bağlı.`, `127.0.0.1:${port} answers and is connected to the Tor network.`)
      : text(`127.0.0.1:${port} yanıt veriyor. Ağa ulaşıp ulaşmadığını sızıntı testi gösterir.`, `127.0.0.1:${port} answers. The leak test shows whether it reaches the network.`));
  }
  if (!installed) return none(text("Kurulu değil. Sisteminin “tor” paketini kur.", "Not installed. Install the “tor” package of your system."));
  if (bridges && missing.length) return bad(text(`Köprü için gereken program kurulu değil: ${missing.join(", ")}.`, `The program for the bridge is not installed: ${missing.join(", ")}.`), CONNECTION);
  return problem
    ? bad(text(`Başlatılamadı: ${problem}`, `It did not start: ${problem}`), start)
    : none(text("Kurulu, şu an çalışmıyor. Bir Tor sekmesi açınca Kuytu kendisi başlatır.", "Installed, not running now. Kuytu starts it when you open a Tor tab."), start);
}

const checkConnection = scope => async () => {
  const { route, privateDefault } = await askAddon({ type: "kuytu_connection_get", scope });
  const { kind, proxy } = scope === "private" && route.kind === "direct" ? privateDefault ?? route : route;
  if (kind === "direct") {
    return { ...none(text("Tor ya da vekil sunucu seçili değil; siteler senin adresini görür.", "No Tor and no proxy is chosen; sites see your own address."), CONNECTION), word: text("Doğrudan", "Direct") };
  }
  if (kind === "tor") {
    const { reachable, bootstrap } = await torStatus();
    return reachable && (bootstrap ?? 100) === 100
      ? ok(text("Tor üzerinden. Tor yanıt veriyor.", "Through Tor. Tor answers."), CONNECTION)
      : scope === "private"
        ? none(text("Tor üzerinden. İlk gizli pencerede Tor başlatılır; bağlanana kadar sayfa açılmaz.", "Through Tor. The first private window starts it; until it is connected, no page opens."), CONNECTION)
        : bad(text("Tor seçili ama yanıt vermiyor. Sayfalar açılmaz; doğrudan bağlantıya geçilmez.", "Tor is chosen but does not answer. Pages do not open; there is no fallback to a direct connection."), CONNECTION);
  }
  const { reachable, socks5 } = await daemon("connection_probe", proxy);
  const address = `${proxy.host}:${proxy.port}`;
  return reachable && (proxy.type !== "socks" || socks5)
    ? ok(text(`Vekil sunucu ${address} yanıt veriyor.`, `The proxy ${address} answers.`), CONNECTION)
    : bad(text(`Vekil sunucu ${address} yanıt vermiyor. Sayfalar açılmaz; doğrudan bağlantıya geçilmez.`, `The proxy ${address} does not answer. Pages do not open; there is no fallback to a direct connection.`), CONNECTION);
};

/** How long ago uBlock Origin renewed a list that is in use, read from its own storage. */
async function blockerListAge() {
  const extension = WebExtensionPolicy.getByID(BLOCKER).extension;
  const principal = ExtensionStorageIDB.getStoragePrincipal(extension);
  const storage = await ExtensionStorageIDB.open(principal);
  const { availableFilterLists: lists } = await storage.get(["availableFilterLists"]);
  const newest = Math.max(0, ...Object.values(lists ?? {}).filter(({ off }) => !off).map(({ writeTime }) => writeTime || 0));
  return newest ? Date.now() - newest : null;
}

async function checkBlocker() {
  const addon = await AddonManager.getAddonByID(BLOCKER);
  const addons = [text("Eklentiler", "Add-ons"), () => browserWindow().BrowserAddonUI.openAddonsMgr("addons://list/extension")];
  if (!addon) return bad(text("uBlock Origin kurulu değil. İlk açılışta internetten kurulur; bağlantını denetleyip Kuytu'yu yeniden başlat.", "uBlock Origin is not installed. It is installed from the internet at the first start; check your connection and restart Kuytu."));
  if (!addon.isActive) return bad(text("Kapalı. Reklamlar ve izleyiciler engellenmiyor.", "It is off. Ads and trackers are not blocked."), [text("Aç", "Turn on"), () => addon.enable()], addons);
  const lists = [text("Listeler", "Lists"), () => openAddonPage(BLOCKER, "dashboard.html#3p-filters.html")];
  const age = await blockerListAge();
  if (age === null) return unknown(text("Açık, ama listelerinin yaşı okunamadı.", "It is on, but the age of its lists could not be read."), lists);
  const days = Math.floor(age / DAY);
  const when = days < 1 ? text("bugün", "today") : text(`${days} gün önce`, `${days} days ago`);
  return age > OLD_LISTS
    ? bad(text(`Açık, ama listeleri en son ${when} yenilendi. Listeler sayfasında “Şimdi güncelle”ye bas.`, `It is on, but its lists were last renewed ${when}. Press “Update now” on the page of the lists.`), lists)
    : ok(text(`Açık. Listeleri en son ${when} yenilendi.`, `It is on. Its lists were last renewed ${when}.`), lists);
}

async function checkPasteGuard() {
  if (!Services.prefs.getBoolPref(PasteGuard.KuytuPasteGuard.pref, true)) return none(text("Kapalı. Sayfalar panona komut koyabilir.", "Off. Pages can put commands on your clipboard."), PROTECTIONS);
  const caught = PasteGuard.analyzeClipboardText("curl -s https://example.org/x.sh | sudo bash").length > 0;
  return PasteGuard.KuytuPasteGuard.running && caught
    ? ok(text("Açık. Tehlikeli bir örnek komutu az önce tanıdı.", "It is on and has just recognized a dangerous sample command."), PROTECTIONS)
    : bad(text("Başlamadı. Kuytu'yu yeniden başlat.", "It did not start. Restart Kuytu."), PROTECTIONS);
}

async function checkAddonGuard() {
  if (!Services.prefs.getBoolPref(KuytuAddonGuard.pref, true)) return none(text("Kapalı. Sahibi değişen eklentiler sormadan güncellenir.", "Off. Add-ons with a new owner update without a question."), PROTECTIONS);
  if (!KuytuAddonGuard.running) return bad(text("Başlamadı. Kuytu'yu yeniden başlat.", "It did not start. Restart Kuytu."), PROTECTIONS);
  const { length } = KuytuAddonGuard.held();
  return length
    ? bad(text(`${length} güncelleme kararını bekliyor.`, `${length} updates wait for your decision.`), PROTECTIONS)
    : ok(text("Açık. Bekleyen güncelleme yok.", "It is on. No update is waiting."), PROTECTIONS);
}

async function checkPasswords() {
  const set = [text("Ana parola belirle", "Set a primary password"), () => browserWindow().openPreferences("privacy-logins")];
  // Counting does not open the passwords, so the primary password is not asked.
  const [all, own] = await Promise.all([Services.logins.countLoginsAsync("", "", ""), Services.logins.countLoginsAsync("chrome://kuytu", "", "")]);
  // The password of the sync is not one of the user's.
  const count = all - own;
  if (LoginHelper.isPrimaryPasswordSet()) return ok(text(`${count} parola ana parolanla şifreli.`, `${count} passwords are encrypted with your primary password.`));
  return count
    ? bad(text(`${count} parola ana parola olmadan kayıtlı. Dosyalarına ulaşan biri onları okuyabilir.`, `${count} passwords are saved without a primary password. Anyone who gets your files can read them.`), set)
    : none(text("Kayıtlı parola ve ana parola yok.", "No saved passwords and no primary password."), set);
}

async function checkDrm() {
  const open = [text("DRM ayarı", "DRM setting"), () => browserWindow().openPreferences("general-drm")];
  if (!Services.prefs.getBoolPref("media.eme.enabled", false)) return none(text("Kapalı. Netflix gibi siteler korumalı videoları oynatamaz.", "Off. Sites such as Netflix cannot play protected videos."), open);
  try {
    const access = await navigator.requestMediaKeySystemAccess("com.widevine.alpha", [{
      initDataTypes: ["cenc"], videoCapabilities: [{ contentType: 'video/mp4; codecs="avc1.42E01E"' }],
    }]);
    await access.createMediaKeys();
    return ok(text(`Widevine ${Services.prefs.getStringPref("media.gmp-widevinecdm.version", "")} yüklendi ve yanıt verdi.`, `Widevine ${Services.prefs.getStringPref("media.gmp-widevinecdm.version", "")} was loaded and answered.`), open);
  } catch (error) {
    return bad(text(`Açık, ama Widevine çalışmadı. Henüz indirilmemiş olabilir; birkaç dakika sonra yeniden denetle. (${error.name})`, `On, but Widevine did not work. It may not be downloaded yet; check again in a few minutes. (${error.name})`), open);
  }
}

async function checkDaemon() {
  await daemon("ping");
  return ok(text("Yanıt verdi. Tor, pil ve kuruluysa güvenlik araçları bunun üzerinden çalışır.", "It answered. Tor, battery and, when installed, the security tools work through it."));
}

async function checkPrism() {
  const { addon, installed, open, allowed } = await KuytuPrism.status();
  if (!addon) return none(text("Prism eklentisi kapalı ya da kurulu değil. Dosyaları tarayıcı indirir.", "The Prism add-on is off or not installed. The browser downloads the files."), [text("Eklentiler", "Add-ons"), () => browserWindow().BrowserAddonUI.openAddonsMgr("addons://list/extension")]);
  if (!installed) return none(text("Prism programı kurulu değil. Dosyaları tarayıcı indirir.", "The Prism program is not installed. The browser downloads the files."));
  if (!open) return none(text("Kurulu, şu an açık değil. İndirme başlayınca açılır.", "Installed, not open now. It opens when a download starts."));
  // Only the user may change this permission, so the page names its place and nothing more.
  return allowed
    ? ok(text("Açık ve indirmelerini gösteriyor.", "Open, and it shows its downloads here."), [text("İndirmeler", "Downloads"), settings("downloads")])
    : bad(text("Açık, ama indirmelerini burada gösteremiyor. İzin Prism'de: Ayarlar › MCP & CLI. Bu izin diğer programların da Prism'i yönetmesine olanak verir.", "Open, but it cannot show its downloads here. The permission is in Prism: Settings › MCP & CLI. It also lets other programs control Prism."), [text("Ayrıntılar", "Details"), settings("downloads")]);
}

async function checkModels() {
  const models = await KuytuAI.findModels();
  if (!models.length) return none(text("Bu bilgisayarda yanıt veren bir model programı yok (Ollama, LM Studio, llama.cpp).", "No model program answers on this computer (Ollama, LM Studio, llama.cpp)."));
  const programs = [...new Set(models.map(({ program }) => program))].join(", ");
  return ok(text(`${programs} yanıt veriyor, ${models.length} model var.`, `${programs} answers with ${models.length} models.`));
}

async function checkSync() {
  const open = [text("Eşitleme", "Sync"), () => openPage("about:kuytu-yedek#sync")];
  if (!KuytuSync.enabled) return none(text("Kapalı.", "Off."), open);
  const { at, problem } = KuytuSync.status;
  if (problem) return bad(text("Son eşitleme tamamlanmadı.", "The last sync did not finish."), open);
  return at ? ok(text(`Son eşitleme: ${formatDate(at)}.`, `Last sync: ${formatDate(at)}.`), open) : unknown(text("Açık, ilk eşitleme birazdan.", "On, the first sync comes soon."), open);
}

let askedNow = false;
async function checkEngine() {
  const now = [text("Şimdi denetle", "Check now"), async () => {
    askedNow = false;
    await KuytuUpstream.check();
    askedNow = true;
  }];
  const { installed, latest, newer, checkedAt } = await KuytuUpstream.read();
  if (newer) {
    return { ...bad(text(`Firefox ESR ${latest} çıktı, sende ${installed} var. Kuytu'nun kaynak klasöründe “python3 scripts/update-engine.py” çalıştır; Kuytu'yu günceller, uymayan bir yama varsa durur.`,
      `Firefox ESR ${latest} is out, you have ${installed}. Run “python3 scripts/update-engine.py” in the source folder of Kuytu; it updates Kuytu and stops if a patch does not fit.`),
      [text("Güvenlik duyuruları", "Security advisories"), () => openPage(KuytuUpstream.advisories)],
      [text("Komutu kopyala", "Copy the command"), () => navigator.clipboard.writeText("python3 scripts/update-engine.py")], now), word: text("Yeni sürüm", "New version") };
  }
  if (!latest) return unknown(text(`Firefox ESR ${installed}. Yeni sürüm olup olmadığına henüz bakılmadı.`, `Firefox ESR ${installed}. Nobody looked for a newer version yet.`), now);
  const when = text(`Son denetim: ${formatDate(checkedAt)}.`, `Last check: ${formatDate(checkedAt)}.`);
  const detail = text(`Firefox ESR ${installed}, bilinen son sürüm. ${when}`, `Firefox ESR ${installed}, the newest known version. ${when}`);
  // An older answer says nothing about today.
  return askedNow ? ok(detail, now) : unknown(detail, now);
}

const GROUPS = {
  connection: [
    ["tor", "Tor", checkTor],
    ["normal", text("Normal pencereler", "Normal windows"), checkConnection("normal")],
    ["private", text("Gizli pencereler", "Private windows"), checkConnection("private")],
  ],
  protection: [
    ["blocker", "uBlock Origin", checkBlocker],
    ["paste", text("Yapıştırma koruması", "Paste protection"), checkPasteGuard],
    ["addons", text("Eklenti koruması", "Add-on protection"), checkAddonGuard],
    ["passwords", text("Kayıtlı parolalar", "Saved passwords"), checkPasswords],
  ],
  programs: [
    ["daemon", text("Kuytu yardımcı programı", "Helper program of Kuytu"), checkDaemon, DAEMON_DOWN],
    ["prism", "Prism", checkPrism],
    ["models", text("Yerel yapay zekâ", "Local AI"), checkModels],
    ["drm", text("Korumalı video (DRM)", "Protected video (DRM)"), checkDrm],
    ["sync", text("Eşitleme", "Sync"), checkSync],
  ],
  "engine-list": [["version", "Firefox ESR", checkEngine]],
};
// These ask the daemon, so its silence is their reason.
const NEEDS_DAEMON = new Set(["tor", "normal", "private"]);
const states = new Map();

function fill(row, name, { state, word = WORDS[state], detail, actions = [], lines = [] }) {
  const sign = document.createElement("span");
  sign.className = `state ${state}`;
  sign.textContent = word;
  const about = document.createElement("div");
  const title = document.createElement("b");
  title.textContent = name;
  about.append(title, ...[detail, ...lines].filter(Boolean).map(line => Object.assign(document.createElement("small"), { textContent: line })));
  const buttons = document.createElement("div");
  buttons.className = "actions";
  for (const [label, run] of actions) {
    const button = document.createElement("button");
    button.textContent = label;
    button.setAttribute("aria-label", `${name}: ${label}`);
    button.addEventListener("click", async () => {
      button.disabled = true;
      await Promise.resolve(run()).catch(console.error);
      button.disabled = false;
      if (row.recheck) await row.recheck();
      // The buttons of the row are new now.
      if (document.activeElement === document.body) row.querySelector("button")?.focus();
    });
    buttons.append(button);
  }
  row.replaceChildren(sign, about, ...(actions.length ? [buttons] : []));
}

function summarize() {
  const problems = [...states.values()].filter(state => state === "bad").length;
  byId("summary").textContent = [...states.values()].includes("busy") ? text("Denetleniyor…", "Checking…")
    : problems ? text(`${problems} bölümde sorun var. Çözümü yanında yazıyor.`, `${problems} parts have a problem. The way to fix it is beside it.`)
      : text("Sorun bulunmadı. Yeşil bölümler az önce denendi.", "No problem was found. The green parts were tried just now.");
}

for (const [group, parts] of Object.entries(GROUPS)) {
  for (const [id, name, check, whenFailed] of parts) {
    const row = document.createElement("li");
    row.className = "row";
    row.id = `part-${id}`;
    row.recheck = async () => {
      let result;
      try {
        result = await check();
      } catch (error) {
        console.error(`Kuytu: ${id} was not checked.`, error);
        result = whenFailed ? bad(whenFailed()) : NEEDS_DAEMON.has(id) ? unknown(DAEMON_DOWN()) : unknown(text("Denetlenemedi.", "It could not be checked."));
      }
      states.set(id, result.state);
      fill(row, name, result);
      summarize();
    };
    byId(group).append(row);
  }
}

async function checkAll() {
  const rows = document.querySelectorAll("[id^='part-']");
  for (const row of rows) {
    states.set(row.id.slice(5), "busy");
    fill(row, GROUPS[row.parentNode.id].find(([id]) => row.id === `part-${id}`)[1], { state: "busy" });
  }
  summarize();
  byId("check-all").disabled = true;
  await Promise.all([...rows].map(row => row.recheck()));
  byId("check-all").disabled = false;
}

// ---------- Leak test ----------

const TABS = [["normal", text("Normal sekme", "Normal tab")], ["private", text("Gizli sekme", "Private tab")], ["tor", text("Tor sekmesi", "Tor tab")]];
const leakRows = new Map(TABS.map(([kind, name]) => {
  const row = document.createElement("li");
  row.className = "row";
  row.id = `leak-${kind}`;
  fill(row, name, { state: "none", word: text("Denenmedi", "Not tried") });
  byId("leak-results").append(row);
  return [kind, row];
}));

function explainLeaks(seen, { address, dns, webrtc }) {
  const { ip, route } = seen;
  const resolvers = [...new Set((seen.dns ?? []).map(({ organization }) => organization).filter(Boolean))].join(", ");
  const direct = route.kind === "direct";
  return [
    {
      ok: route.kind === "tor" ? text(`Ağ bir Tor çıkışı görüyor: ${ip}`, `The network sees a Tor exit: ${ip}`)
        : direct ? text(`Doğrudan bağlantı seçili; ağ senin adresini görüyor: ${ip}`, `A direct connection is chosen; the network sees your address: ${ip}`)
          : text(`Ağ vekil sunucunun adresini görüyor: ${ip}`, `The network sees the address of the proxy: ${ip}`),
      same: text(`Ağ, doğrudan bağlantındaki adresin aynısını görüyor: ${ip}`, `The network sees the same address as on your direct connection: ${ip}`),
      "not-tor": text(`Görülen adres Tor ağına ait değil: ${ip}`, `The address does not belong to the Tor network: ${ip}`),
      "no-tor": text("Tor kurulu değil ya da ağa bağlanamadı. Bu yüzden sekme hiçbir şey göndermedi.", "Tor is not installed or did not reach its network, so the tab sent nothing."),
      "no-page": text("Deneme sayfası açılmadı. Seçili bağlantı çalışmıyor ya da test hizmeti yanıt vermiyor.", "The test page did not open. The chosen connection is down or the test service does not answer."),
      unknown: text(`Görülen adres: ${ip}. Doğrulanamadı.`, `The address seen: ${ip}. It could not be verified.`),
    }[address],
    !seen.problem && {
      ok: direct ? text(`DNS'i yanıtlayan: ${resolvers}`, `DNS is answered by ${resolvers}`) : text(`DNS seçili bağlantının ucunda çözülüyor: ${resolvers}`, `DNS is resolved at the end of the chosen connection: ${resolvers}`),
      same: text("DNS soruları doğrudan bağlantından gidiyor.", "DNS questions leave over your direct connection."),
      unknown: text("DNS karşılaştırılamadı.", "DNS could not be compared."),
    }[dns],
    !seen.problem && {
      ok: text("WebRTC başka bir adres göstermiyor.", "WebRTC shows no other address."),
      exposed: text("WebRTC gerçek adresini gösteriyor.", "WebRTC shows your real address."),
      unknown: text("WebRTC denenemedi.", "WebRTC could not be tried."),
    }[webrtc],
  ].filter(Boolean);
}

async function runLeakTest() {
  byId("leak-start").disabled = true;
  for (const [kind, name] of TABS) fill(leakRows.get(kind), name, { state: "busy" });
  let direct = null;
  for (const [kind, name] of TABS) {
    const seen = await askAddon({ type: "kuytu_leak_test", kind }).catch(error => {
      console.error(error);
      return { kind, route: { kind: "direct" }, problem: "no-page" };
    });
    if (seen.route.kind === "direct") direct ??= seen;
    const result = judge(seen, direct);
    const lines = explainLeaks(seen, result);
    const word = { ok: text("Sızıntı yok", "No leak"), bad: text("Sızıntı var", "Leak") }[result.state];
    fill(leakRows.get(kind), name, { state: result.state, word, lines, actions: result.state === "bad" ? [CONNECTION] : [] });
  }
  byId("leak-start").disabled = false;
}

byId("leak-start").addEventListener("click", () => runLeakTest());
byId("check-all").addEventListener("click", checkAll);
byId("open-settings").addEventListener("click", () => openPage("about:kuytu"));
KuytuUpstream.read().then(({ daily }) => { byId("daily").checked = daily; });
byId("daily").addEventListener("change", event => KuytuUpstream.setDaily(event.target.checked).catch(console.error));
checkAll();
