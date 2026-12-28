/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Which entry of a context menu stands where, and what it is called. kuytu-menus.js applies it.
 * An entry that is not named here (an add-on, a new version of Firefox) stays on the first level. */

export const REST = "kuytu-rest";
export const MORE = "kuytu-more";
/* The submenu "Open in group" of the Kuytu add-on. It knows the connection of the page. */
export const LINK_GROUP = "kuytu_kuytu_local-menuitem-_kuytu-tab-group";

/* first: the groups of the first level. more: the groups of the submenu "More".
 * gone: services of Mozilla, and the "Share" of Firefox, which Kuytu replaces with its own. */
export const LAYOUTS = {
  contentAreaContextMenu: {
    first: [
      ["context-navigation"],
      ["context-viewsource-goToLine", "context-viewsource-wrapLongLines", "context-viewsource-highlightSyntax"],
      ["spell-suggestion", "spell-no-suggestions", "spell-add-to-dictionary", "spell-undo-add-to-dictionary"],
      ["context-openlinkincurrent", "context-openlinkintab", "context-openlinkincontainertab", LINK_GROUP,
        "context-openlinkinsplitview", "context-openlinkinusercontext-menu", "context-openlinkprivate"],
      ["context-copylink", "context-stripOnShareLink", "context-copyemail", "context-copyphone", "context-savelink", "kuytu-context-share-link"],
      ["context-media-play", "context-media-pause", "context-media-mute", "context-media-unmute", "context-media-playbackrate",
        "context-video-fullscreen", "context-leave-dom-fullscreen", "context-video-pictureinpicture"],
      ["context-reloadimage", "context-copyimage-contents", "context-saveimage", "context-viewimage", "context-copyimage", "context-imagetext"],
      ["context-savevideo", "context-copyvideourl", "context-saveaudio", "context-copyaudiourl"],
      ["fill-login", "fill-login-generated-password", "context-reveal-password"],
      ["context-undo", "context-cut", "context-copy", "context-paste", "context-paste-no-formatting", "context-selectall"],
      ["context-pdfjs-undo", "context-pdfjs-redo", "context-pdfjs-cut", "context-pdfjs-copy", "context-pdfjs-paste", "context-pdfjs-delete",
        "context-pdfjs-select-all", "context-pdfjs-comment-selection", "context-pdfjs-highlight-selection"],
      ["context-pdfjs-copy-page", "context-pdfjs-cut-page", "context-pdfjs-delete-page", "context-pdfjs-save-page"],
      ["context-searchselect", "context-translate-selection", "context-ask-chat"],
      ["context-savepage", "kuytu-context-read-later", "kuytu-context-watch", "kuytu-context-share", "kuytu-context-app", "kuytu-context-card"],
      [REST],
      [MORE, "context-inspect"],
    ],
    more: [
      ["context-openlink", "context-previewlink", "context-bookmarklink"],
      ["context-media-loop", "context-media-hidecontrols", "context-media-showcontrols", "context-viewvideo", "context-video-saveimage"],
      ["context-viewimageinfo", "context-viewimagedesc", "context-visual-search", "context-setDesktopBackground"],
      ["context-sendimage", "context-sendvideo", "context-sendaudio"],
      ["context-redo", "context-delete"],
      ["context-searchselect-private", "context-add-engine", "context-copy-link-to-highlight", "context-copy-clean-link-to-highlight",
        "context-remove-highlight", "context-print-selection"],
      ["manage-saved-logins"],
      ["spell-check-enabled", "spell-add-dictionaries-main", "spell-dictionaries", "context-bidi-text-direction-toggle", "context-bidi-page-direction-toggle"],
      ["context-take-screenshot", "frame"],
      ["context-viewpartialsource-selection", "context-viewsource", "context-inspect-a11y", "context-media-eme-learnmore"],
    ],
    gone: ["context-sendlinktodevice", "context-sendpagetodevice", "context-openlinksmartwindow", "use-relay-mask"],
  },
  tabContextMenu: {
    first: [
      ["context_openANewTab"],
      ["context_moveTabToNewGroup", "context_moveSplitViewToNewGroup", "context_moveTabToGroup", "kuytu-tabs-to-group", "kuytu-edit-tab-group",
        "kuytu-sleep-tab-group", "context_ungroupTab", "context_ungroupSplitView"],
      ["context_moveTabToSplitView", "kuytu-tabs-to-split", "kuytu-split-add", "kuytu-split-leave", "context_separateSplitView"],
      ["context_reloadTab", "context_reloadSelectedTabs", "context_playTab", "context_playSelectedTabs", "context_toggleMuteTab",
        "context_toggleMuteSelectedTabs", "context_pinTab", "context_unpinTab", "context_pinSelectedTabs", "context_unpinSelectedTabs",
        "context_unloadTab", "context_duplicateTab", "context_duplicateTabs", "kuytu-tab-read-later", "kuytu-tab-share", "context_reopenInContainer", "kuytu-tab-quiet"],
      [REST],
      [MORE],
      ["context_closeTab", "kuytu-tree-close", "context_closeTabOptions", "context_undoCloseTab"],
      ["context_fullscreenAutohide", "context_fullscreenExit"],
    ],
    more: [
      ["context_reverseSplitView"],
      ["context_bookmarkTab", "context_bookmarkSelectedTabs", "context_addNote", "context_editNote", "context_askChat"],
      ["context_moveTabOptions", "context_selectAllTabs", "context_closeDuplicateTabs"],
    ],
    gone: ["context_sendTabToDevice", "context_shareSelectedTabs", "share-tab-url-item"],
  },
  "toolbar-context-menu": {
    // The same menu serves every button of the toolbars. Only the empty tab bar shows this entry.
    only: "toolbar-context-openANewTab",
    first: [
      ["toolbar-context-openANewTab", "toolbar-context-undoCloseTab"],
      ["kuytu-bar-group", "kuytu-bar-split"],
      ["toolbar-context-selectAllTabs", "toolbar-context-toggle-vertical-tabs"],
      [REST],
      [MORE, "toolbar-context-customize"],
      ["toolbar-context-full-screen-autohide", "toolbar-context-full-screen-exit"],
    ],
    more: [
      ["toolbar-context-reloadSelectedTab", "toolbar-context-reloadSelectedTabs", "toolbar-context-bookmarkSelectedTab", "toolbar-context-bookmarkSelectedTabs"],
      ["toggle_toolbar-menubar", "toggle_PersonalToolbar", "toolbar-context-customize-sidebar"],
    ],
    gone: [],
  },
  placesContext: {
    first: [
      ["placesContext_open", "placesContext_openBookmarkContainer:tabs", "placesContext_openBookmarkLinks:tabs", "placesContext_open:newtab",
        "placesContext_kuytu-group", "placesContext_open:newcontainertab", "placesContext_openContainer:tabs", "placesContext_openLinks:tabs",
        "placesContext_open:newprivatewindow"],
      ["placesContext_createBookmark", "placesContext_new:bookmark", "placesContext_new:folder"],
      ["placesContext_show_bookmark:info", "placesContext_show:info", "placesContext_show_folder:info", "placesContext_deleteBookmark",
        "placesContext_removeTag", "placesContext_deleteFolder", "placesContext_delete", "placesContext_delete_history"],
      [REST],
      [MORE],
    ],
    more: [
      ["placesContext_open:newwindow", "placesContext_showInFolder"],
      ["placesContext_cut", "placesContext_copy", "placesContext_paste_group", "placesContext_paste"],
      ["placesContext_new:separator", "placesContext_sortBy:name", "placesContext_deleteHost"],
      ["toggle_PersonalToolbar", "show-other-bookmarks_PersonalToolbar", "placesContext_showAllBookmarks"],
    ],
    gone: ["contentsharing_sharefolder"],
  },
};

/* These entries have a class and no id. */
const CLASSES = ["spell-suggestion", "share-tab-url-item"];
const keyOf = node => node.id || CLASSES.find(name => node.classList.contains(name)) || "";

/**
 * Sorts the entries of a menu.
 *
 * @param {Element[]} nodes The entries, and an element with the id MORE for the submenu.
 * @param {object} layout One of LAYOUTS.
 * @param {string[]} demoted Entries of the first level that this click does not need there.
 * @returns {{first: Element[][], more: Element[][], gone: Element[]}} "gone" also holds the old separators.
 */
export function plan(nodes, layout, demoted = []) {
  const known = new Set([...layout.first, ...layout.more, layout.gone].flat());
  const entries = nodes.filter(node => node.localName !== "menuseparator");
  const find = id => entries.filter(node => (id === REST ? !known.has(keyOf(node)) : keyOf(node) === id));
  const place = groups => groups.map(ids => ids.flatMap(find));
  return {
    first: place(layout.first.map(ids => ids.filter(id => !demoted.includes(id)))),
    more: place([demoted, ...layout.more]),
    gone: nodes.filter(node => !entries.includes(node) || layout.gone.includes(keyOf(node))),
  };
}

/* The name of a text in Firefox -> Turkish, English, and both again for several tabs. "&" stands
 * before the access key. A text without an entry keeps the words of Firefox. */
const WORDS = {
  "main-context-menu-open-link": ["Bağlantıyı &aç", "&Open link"],
  "main-context-menu-open-link-new-tab": ["Yeni &sekmede aç", "Open in new &tab"],
  "main-context-menu-open-link-in-container-tab": ["Yeni &sekmede aç", "Open in new &tab"],
  "main-context-menu-open-link-split-view": ["&Yan yana aç", "Open side &by side"],
  "main-context-menu-open-link-container-tab": ["&Konteynerde aç", "Open in &container"],
  "main-context-menu-open-link-new-window": ["Yeni pen&cerede aç", "Open in new &window"],
  "main-context-menu-open-link-new-private-window": ["Gi&zli pencerede aç", "Open in &private window"],
  "main-context-menu-copy-link-simple": ["&Bağlantıyı kopyala", "Copy &link"],
  "main-context-menu-copy-clean-link": ["&Takip kodu olmadan kopyala", "Copy without trac&kers"],
  "main-context-menu-save-link": ["Bağlantıyı kay&det…", "&Save link…"],
  "main-context-menu-bookmark-link-2": ["Yer i&mlerine ekle…", "&Bookmark link…"],
  "main-context-menu-preview-link": ["Bağlantıyı ö&n izle", "Pre&view link"],
  "main-context-menu-copy-email": ["E-posta adresini kop&yala", "Copy email &address"],
  "main-context-menu-copy-phone": ["Telefon numarasını kop&yala", "Copy phone &number"],
  "main-context-menu-media-video-fullscreen": ["&Tam ekran", "&Full screen"],
  "main-context-menu-media-video-leave-fullscreen": ["&Tam ekrandan çık", "Exit &full screen"],
  "main-context-menu-media-hide-controls": ["&Düğmeleri gizle", "Hide &controls"],
  "main-context-menu-media-show-controls": ["&Düğmeleri göster", "Show &controls"],
  "main-context-menu-media-watch-pip": ["Kü&çük pencerede izle", "Watch in a small &window"],
  "main-context-menu-image-reload": ["Resmi &yenile", "&Reload image"],
  "main-context-menu-image-view-new-tab": ["Resmi yeni sekmede &aç", "Open image in &new tab"],
  "main-context-menu-image-copy": ["Resmi k&opyala", "Cop&y image"],
  "main-context-menu-image-copy-link": ["Resim adresini kopya&la", "Copy image a&ddress"],
  "main-context-menu-image-save-as": ["Resm&i kaydet…", "Sa&ve image…"],
  "main-context-menu-image-set-image-as-background": ["&Masaüstü arka planı yap…", "Set as desktop &background…"],
  "main-context-menu-image-copy-text": ["Resimdeki &metni kopyala", "Copy te&xt from image"],
  "main-context-menu-image-info": ["Resim &bilgileri", "Image &info"],
  "main-context-menu-image-desc": ["Resmin &açıklaması", "Image &description"],
  "main-context-menu-image-email": ["Resmi &e-posta ile gönder…", "&Email image…"],
  "main-context-menu-video-email": ["Videoyu &e-posta ile gönder…", "&Email video…"],
  "main-context-menu-audio-email": ["Sesi &e-posta ile gönder…", "&Email audio…"],
  "main-context-menu-video-view-new-tab": ["&Videoyu yeni sekmede aç", "Open &video in new tab"],
  "main-context-menu-video-copy-link": ["Video adresini kopya&la", "Copy video a&ddress"],
  "main-context-menu-video-save-as": ["V&ideoyu kaydet…", "Sa&ve video…"],
  "main-context-menu-video-take-snapshot": ["Görüntüyü resi&m olarak kaydet…", "Save this pict&ure…"],
  "main-context-menu-audio-copy-link": ["Ses adresini kopya&la", "Copy audio a&ddress"],
  "main-context-menu-audio-save-as": ["Ses&i kaydet…", "Sa&ve audio…"],
  "main-context-menu-page-save": ["Sayfayı kay&det…", "&Save page…"],
  "main-context-menu-suggest-strong-password": ["Güçlü pa&rola öner…", "Su&ggest a strong password…"],
  "main-context-menu-manage-passwords": ["&Parolaları yönet", "&Manage passwords"],
  "main-context-menu-reveal-password": ["Parolayı g&öster", "Sho&w password"],
  "main-context-menu-translate-selection": ["Seçimi çe&vir…", "Tra&nslate selection…"],
  "main-context-menu-print-selection-2": ["Seçimi ya&zdır…", "Pr&int selection…"],
  "main-context-menu-add-engine": ["Arama &motoru ekle", "Add search &engine"],
  "main-context-menu-take-screenshot": ["&Ekran görüntüsü al", "&Take screenshot"],
  "main-context-menu-inspect-a11y-properties": ["Erişile&bilirliği incele", "Inspect &accessibility"],
  "genai-menu-no-provider-2": ["Yapay ze&kâya sor", "As&k AI"],
  "genai-menu-ask-generic-2": ["Yapay ze&kâya sor", "As&k AI"],
  "text-action-select-all": ["T&ümünü seç", "Select &all"],
  "text-action-copy-link-to-highlight": ["Seçime giden bağ&lantıyı kopyala", "Copy &link to selection"],
  "text-action-copy-clean-link-to-highlight": ["Aynısını &takip kodu olmadan kopyala", "Copy it without t&rackers"],
  "text-action-remove-highlight": ["V&urgulamayı kaldır", "Remove &highlight"],
  "text-action-spell-check-toggle": ["&Yazımı denetle", "&Check spelling"],
  "text-action-spell-add-to-dictionary": ["Sözlüğ&e ekle", "Add to dicti&onary"],
  "text-action-spell-undo-add-to-dictionary": ["Sözlüğ&e eklemeyi geri al", "Take back from dicti&onary"],
  "text-action-spell-add-dictionaries": ["Sözl&ük ekle…", "Add d&ictionaries…"],
  "text-action-paste-no-formatting": ["Düz &metin olarak yapıştır", "Paste as plain te&xt"],
  "main-context-menu-view-page-source": ["Sayfanın kayna&ğı", "Page &source"],
  "main-context-menu-view-selection-source": ["Seçimin kayna&ğı", "&Source of the selection"],
  "main-context-menu-inspect": ["İ&ncele", "&Inspect"],

  "tab-context-new-tab-open": ["Sağa &yeni sekme", "&New tab to the right"],
  "tab-context-new-tab-open-vertical": ["Alta &yeni sekme", "&New tab below"],
  "tab-context-move-tab-to-new-group": ["Yeni &gruba ekle", "Add to new &group"],
  "tab-context-move-tab-to-group": ["&Gruba ekle", "Add to &group"],
  "tab-context-move-split-view-to-new-group": ["Yeni &gruba ekle", "Add to new &group"],
  "tab-context-move-split-view-to-group": ["&Gruba ekle", "Add to &group"],
  "tab-context-ungroup-tab": ["G&ruptan çıkar", "Remove &from group"],
  "tab-context-add-split-view": ["Ayrık &görünüm aç", "Open a split &view"],
  "tab-context-open-in-split-view": ["Yan yana &aç", "Open side by s&ide"],
  "tab-context-separate-split-view": ["Ayrık görünümü &bitir", "&End the split view"],
  "tab-context-reverse-split-view": ["Bölmelerin &sırasını çevir", "&Swap the panes"],
  "reload-tab": ["Yeni&le", "&Reload"],
  "reload-tabs": ["Yeni&le", "&Reload"],
  "tab-context-play-tab": ["&Oynat", "Pl&ay"],
  "tab-context-play-tabs": ["&Oynat", "Pl&ay"],
  "tabbrowser-context-mute-tab": ["Sesi ka&pat", "&Mute"],
  "tabbrowser-context-unmute-tab": ["Sesi a&ç", "Un&mute"],
  "tabbrowser-context-mute-selected-tabs": ["Sesi ka&pat", "&Mute"],
  "tabbrowser-context-unmute-selected-tabs": ["Sesi a&ç", "Un&mute"],
  "pin-tab": ["Sabi&tle", "&Pin"],
  "unpin-tab": ["Sabi&tlemeyi kaldır", "Un&pin"],
  "pin-selected-tabs": ["Sabi&tle", "&Pin"],
  "unpin-selected-tabs": ["Sabi&tlemeyi kaldır", "Un&pin"],
  "duplicate-tab": ["Ç&oğalt", "&Duplicate"],
  "duplicate-tabs": ["Ç&oğalt", "&Duplicate"],
  "tab-context-open-in-new-container-tab": ["Ko&nteynerde aç", "&Open in container"],
  "tab-context-bookmark-tab": ["Yer i&mlerine ekle…", "&Bookmark…"],
  "bookmark-selected-tabs": ["Yer i&mlerine ekle…", "&Bookmark…"],
  "tab-context-unload-n-tabs": ["&Uyut", "Put to sl&eep"],
  "tab-context-move-tabs": ["&Taşı", "Mo&ve"],
  "select-all-tabs": ["Tüm sekmeleri &seç", "&Select all tabs"],
  "tab-context-close-duplicate-tabs": ["&Yinelenen sekmeleri kapat", "Close duplicate &tabs"],
  "tab-context-close-n-tabs": ["&Kapat", "&Close", "{n} sekmeyi &kapat", "&Close {n} tabs"],
  "tab-context-close-multiple-tabs": ["&Ötekileri kapat", "Close ot&hers"],
  "close-tabs-to-the-start": ["S&oldakiler", "To the &left"],
  "close-tabs-to-the-end": ["S&ağdakiler", "To the &right"],
  "close-tabs-to-the-start-vertical": ["Ü&sttekiler", "&Above"],
  "close-tabs-to-the-end-vertical": ["A&lttakiler", "&Below"],
  "close-other-tabs": ["Öteki sek&melerin hepsi", "All &other tabs"],
  "tab-context-reopen-closed-tabs": ["Kapatılan sekmeyi geri a&ç", "Reopen closed &tab", "Kapatılan sekmeleri geri a&ç", "Reopen closed &tabs"],

  "tab-context-add-note": ["&Not ekle", "&Add note"],
  "tab-context-unload-n-tabs": ["Sekmeyi &uyut", "&Sleep tab", "{n} sekmeyi &uyut", "&Sleep {n} tabs"],

  "toolbar-context-menu-new-tab": ["&Yeni sekme", "&New tab"],
  "toolbar-context-menu-view-customize-toolbar-2": ["Araç çubuğunu &düzenle…", "&Customize the toolbar…"],
  "toolbar-context-menu-reload-selected-tab": ["Sekmeyi yeni&le", "&Reload tab"],
  "toolbar-context-menu-reload-selected-tabs": ["Seçili sekmeleri yeni&le", "&Reload selected tabs"],
  "toolbar-context-menu-bookmark-selected-tab": ["Sekmeyi yer i&mlerine ekle…", "&Bookmark tab…"],
  "toolbar-context-menu-bookmark-selected-tabs": ["Seçili sekmeleri yer i&mlerine ekle…", "&Bookmark selected tabs…"],
  "toolbar-context-menu-select-all-tabs": ["Tüm sekmeleri &seç", "&Select all tabs"],
  "toolbar-context-menu-reopen-closed-tabs": ["Kapatılan sekmeyi geri a&ç", "Reopen closed &tab", "Kapatılan sekmeleri geri a&ç", "Reopen closed &tabs"],
  "toolbar-context-turn-on-vertical-tabs": ["Dikey sekmelere &geç", "Use &vertical tabs"],
  "toolbar-context-turn-off-vertical-tabs": ["Yatay sekmelere &geç", "Use &horizontal tabs"],
  "toolbar-context-customize-sidebar": ["&Kenar çubuğunu düzenle", "Customize the side ba&r"],

  "places-open-all-bookmarks": ["&Tümünü aç", "Open &all"],
  "places-open-all-in-tabs": ["&Tümünü aç", "Open &all"],
  "places-open-in-tab": ["Yeni &sekmede aç", "Open in new &tab"],
  "places-open-in-container-tab": ["&Konteynerde aç", "Open in &container"],
  "places-open-in-window": ["Yeni pen&cerede aç", "Open in new &window"],
  "places-open-in-private-window": ["Gi&zli pencerede aç", "Open in &private window"],
  "places-edit-bookmark": ["&Düzenle…", "&Edit…"],
  "places-edit-folder2": ["&Düzenle…", "&Edit…"],
  "places-delete-bookmark": ["Si&l", "&Delete"],
  "places-delete-folder": ["Si&l", "&Delete"],
  "places-delete-page": ["Ge&çmişten sil", "&Delete from history"],
  "places-add-bookmark": ["&Yer imi ekle…", "Add &bookmark…"],
  "places-add-folder-contextmenu": ["Klasö&r ekle…", "Add &folder…"],

  "places-untag-bookmark": ["&Etiketi kaldır", "Remove ta&g"],
  "places-show-in-folder": ["&Klasörde göster", "Show in &folder"],
  "places-add-separator": ["&Ayraç ekle", "Add &separator"],
  "places-sortby-name": ["Ada göre sı&rala", "So&rt by name"],
  "places-forget-domain-data": ["Bu siteyi &unut…", "Forget this s&ite…"],
  "places-create-bookmark": ["Yer i&mlerine ekle…", "Boo&kmark…"],
  "places-manage-bookmarks": ["Yer imlerini yö&net", "&Manage bookmarks"],

  "tab-group-editor-title-edit": ["Sekme grubu", "Tab group"],
  "tab-group-editor-action-save": ["Kaydet ve kapat", "Save and close"],
  "tab-group-editor-action-new-window": ["Yeni pencereye taşı", "Move to new window"],
  "tab-group-editor-action-ungroup": ["Grubu dağıt", "Ungroup"],
  "tab-group-editor-action-delete": ["Grubu ve sekmelerini kapat", "Close the group and its tabs"],
};

/** Splits "&Open" into the label and its access key. */
export function parse(text) {
  const at = text.indexOf("&");
  return { label: text.replace("&", ""), accesskey: at < 0 ? "" : text[at + 1] };
}

/** The words of Kuytu for a text of Firefox, or null. */
export function wordsFor(id, args, turkish) {
  const words = Object.hasOwn(WORDS, id) ? WORDS[id] : null;
  if (!words) return null;
  const n = Object.values(args ?? {}).find(Number.isInteger) ?? 1;
  const text = (n > 1 && words[turkish ? 2 : 3]) || words[turkish ? 0 : 1];
  return parse(text.replace("{n}", n));
}

export const WORD_IDS = Object.keys(WORDS);

/** Whether the panel may show a tab. The tabs of other and of locked workspaces are hidden. */
export function canChoose(tab) {
  return !!tab.isOpen && !tab.hidden && !tab.hasAttribute("customizemode")
    && tab.linkedBrowser?.currentURI?.spec !== "about:opentabs";
}

/** The new choice after a click on `tab`. The tabs of a split view join a group together.
 * The order is the order of the clicks. */
export function toggle(chosen, tab, { max = Infinity, together = false } = {}) {
  const partners = (together && tab.splitview?.tabs) || [tab];
  if (chosen.includes(tab)) return chosen.filter(other => !partners.includes(other));
  const next = [...chosen, ...partners.filter(other => !chosen.includes(other))];
  return next.length > max ? chosen : next;
}
