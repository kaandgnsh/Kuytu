/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Search inside of a site from the address bar: type its name and press Tab. The address bar of
 * Firefox can do this for every search engine that it knows, so this only adds common sites.
 * They are normal engines: the user sees, renames and removes them in the search settings. */

import { SearchService } from "moz-src:///toolkit/components/search/SearchService.sys.mjs";

const ENABLED_PREF = "kuytu.siteSearch.enabled";
const ADDED_PREF = "kuytu.siteSearch.added";
const turkish = () => Services.locale.appLocaleAsBCP47.startsWith("tr");

const SITES = {
  "YouTube": "https://www.youtube.com/results?search_query={searchTerms}",
  "GitHub": "https://github.com/search?q={searchTerms}",
  "Reddit": "https://www.reddit.com/search/?q={searchTerms}",
  "Stack Overflow": "https://stackoverflow.com/search?q={searchTerms}",
  "MDN": "https://developer.mozilla.org/en-US/search?q={searchTerms}",
  "ArchWiki": "https://wiki.archlinux.org/index.php?search={searchTerms}",
  "AUR": "https://aur.archlinux.org/packages?K={searchTerms}",
  "PyPI": "https://pypi.org/search/?q={searchTerms}",
  "npm": "https://www.npmjs.com/search?q={searchTerms}",
  "IMDb": "https://www.imdb.com/find/?q={searchTerms}",
  "OpenStreetMap": "https://www.openstreetmap.org/search?query={searchTerms}",
};
const sites = () => ({
  ...SITES,
  ...(turkish()
    ? { "Vikipedi": "https://tr.wikipedia.org/w/index.php?search={searchTerms}", "Ekşi Sözlük": "https://eksisozluk.com/?q={searchTerms}" }
    : { "Wikipedia": "https://en.wikipedia.org/w/index.php?search={searchTerms}" }),
});

// The new tab page leaves these out of its list of engines by the "@".
const aliasOf = name => `@${name.toLowerCase().replaceAll(" ", "")}`;

let started = false;

async function update() {
  await SearchService.init();
  const added = JSON.parse(Services.prefs.getStringPref(ADDED_PREF, "[]"));
  if (Services.prefs.getBoolPref(ENABLED_PREF, true)) {
    for (const [name, url] of Object.entries(sites())) {
      // A site that the user removed or added before stays as it is.
      if (added.includes(name)) continue;
      added.push(name);
      if (SearchService.getEngineByName(name)) continue;
      // The address bar shows its own list of engines below the results. These would flood it.
      (await SearchService.addUserEngine({ name, url, alias: aliasOf(name) })).hideOneOffButton = true;
    }
    Services.prefs.setStringPref(ADDED_PREF, JSON.stringify(added));
    return;
  }
  for (const [name, url] of Object.entries(sites())) {
    const engine = SearchService.getEngineByName(name);
    // An engine that the user changed or uses for everything is not ours any more.
    const same = engine?.isUserEngine !== false && engine?.getSubmission("kuytu")?.uri.spec === url.replace("{searchTerms}", "kuytu");
    if (added.includes(name) && same && engine !== SearchService.defaultEngine) await SearchService.removeEngine(engine);
  }
  Services.prefs.clearUserPref(ADDED_PREF);
}

export const KuytuSiteSearch = {
  pref: ENABLED_PREF,
  start() {
    if (started) return;
    started = true;
    let last = Promise.resolve();
    const run = () => { last = last.then(update).catch(error => console.error("Kuytu: the site search was not set up.", error)); };
    Services.prefs.addObserver(ENABLED_PREF, run);
    run();
  },
};
