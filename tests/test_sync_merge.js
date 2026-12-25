"use strict";
// Two or more computers that change the same data without knowing of each other.
const assert = require("node:assert/strict");

(async () => {
  const { difference, keepNewFields, lostParents, mergeItem, mergeStates, noteChanges, pair, rename, stable } = await import("../gecko/app/KuytuMerge.sys.mjs");
  const link = (title, parent = "toolbar_____", url = `https://example.org/${title}`) => ({ type: "bookmark", parent, title, url });
  const folder = (title, parent = "toolbar_____") => ({ type: "folder", parent, title });

  /* A computer: `values` is its browser, `items` its last sync, `clock` can be wrong. */
  class Computer {
    constructor(name, clock = () => 1000) { Object.assign(this, { name, clock, values: {}, items: null, lost: [] }); }
    async sync(...others) {
      const { items } = noteChanges(this.items ?? {}, this.values, this.name, { now: this.clock(), joins: !this.items && others.some(other => other.items) });
      const merged = await mergeStates(items, others.map(other => other.items).filter(Boolean));
      for (const [id, value] of Object.entries(difference(merged.items, this.values))) {
        if (value === null) delete this.values[id];
        else this.values[id] = value;
      }
      this.items = merged.items;
      this.lost.push(...merged.lost);
    }
  }
  const pairOf = async (values, clocks = []) => {
    const a = new Computer("a", clocks[0]);
    const b = new Computer("b", clocks[1]);
    a.values = structuredClone(values);
    await a.sync(b);
    await b.sync(a);
    await a.sync(b);
    assert.deepEqual(b.values, values);
    return [a, b];
  };
  const settle = async (...all) => {
    for (let round = 0; round < 3; round++) for (const one of all) await one.sync(...all.filter(other => other !== one));
    for (const one of all) assert.equal(stable(one.values), stable(all[0].values), "the computers differ");
  };
  const BASE = { "bookmark:aaaaaaaaaaaa": link("one"), "bookmark:bbbbbbbbbbbb": link("two"), "pref:browser.uidensity": 0 };

  // Changes on both sides in different places.
  let [a, b] = await pairOf(BASE);
  a.values["bookmark:cccccccccccc"] = link("from a");
  b.values["bookmark:dddddddddddd"] = link("from b");
  b.values["pref:browser.uidensity"] = 1;
  await settle(a, b);
  assert.equal(Object.keys(a.values).length, 5);
  assert.equal(a.values["pref:browser.uidensity"], 1);
  assert.deepEqual([...a.lost, ...b.lost], []);

  // A deletion reaches the other computer and does not come back, also not from an old file.
  const old = { items: structuredClone(b.items) };
  delete a.values["bookmark:aaaaaaaaaaaa"];
  await settle(a, b);
  assert.ok(!("bookmark:aaaaaaaaaaaa" in b.values));
  await a.sync(b, old);
  assert.ok(!("bookmark:aaaaaaaaaaaa" in a.values), "an old file brought a deleted bookmark back");
  // Adding it again after the deletion works.
  b.values["bookmark:aaaaaaaaaaaa"] = link("one again");
  await settle(a, b);
  assert.equal(a.values["bookmark:aaaaaaaaaaaa"].title, "one again");

  // Deleted here, changed there: the change stays.
  for (const [first, second] of [[0, 1], [1, 0]]) {
    const both = await pairOf(BASE);
    delete both[first].values["bookmark:aaaaaaaaaaaa"];
    both[second].values["bookmark:aaaaaaaaaaaa"] = link("still used");
    await settle(...both);
    assert.equal(both[0].values["bookmark:aaaaaaaaaaaa"].title, "still used");
  }
  // Deleted on both.
  [a, b] = await pairOf(BASE);
  delete a.values["bookmark:aaaaaaaaaaaa"];
  delete b.values["bookmark:aaaaaaaaaaaa"];
  await settle(a, b);
  assert.ok(!("bookmark:aaaaaaaaaaaa" in a.values));

  // The same setting changed on both: the later one wins and the other one is reported.
  [a, b] = await pairOf(BASE, [() => 5000, () => 9000]);
  a.values["pref:browser.uidensity"] = 1;
  b.values["pref:browser.uidensity"] = 2;
  await settle(a, b);
  assert.equal(a.values["pref:browser.uidensity"], 2);
  assert.deepEqual([...a.lost, ...b.lost], [{ id: "pref:browser.uidensity", value: 1, kept: 2 }]);

  // Two new addresses for one bookmark: both stay, once.
  [a, b] = await pairOf(BASE);
  a.values["bookmark:aaaaaaaaaaaa"] = link("one", "toolbar_____", "https://a.example/");
  b.values["bookmark:aaaaaaaaaaaa"] = link("one", "toolbar_____", "https://b.example/");
  // Each one reads the file that the other wrote before it knew of the conflict.
  const files = [a, b].map(one => ({ items: noteChanges(one.items, one.values, one.name, { now: one.clock() }).items }));
  await a.sync(files[1]);
  await b.sync(files[0]);
  await settle(a, b);
  const urls = Object.values(a.values).map(value => value.url).filter(url => /[ab]\.example/.test(url));
  assert.deepEqual(urls.sort(), ["https://a.example/", "https://b.example/"]);

  // Wrong clocks. What was changed after seeing the other change wins, whatever the time says.
  for (const clocks of [[() => 9e12, () => 0], [() => 0, () => 9e12], [() => -5, () => -5]]) {
    [a, b] = await pairOf(BASE, clocks);
    a.values["pref:browser.uidensity"] = 1;
    await settle(a, b);
    b.values["pref:browser.uidensity"] = 2;
    await settle(a, b);
    assert.equal(a.values["pref:browser.uidensity"], 2);
    a.values["bookmark:aaaaaaaaaaaa"] = link("renamed");
    await settle(a, b);
    assert.equal(b.values["bookmark:aaaaaaaaaaaa"].title, "renamed");
    delete b.values["bookmark:aaaaaaaaaaaa"];
    await settle(a, b);
    assert.ok(!("bookmark:aaaaaaaaaaaa" in a.values));
  }

  // A computer that joins brings its data along, but its defaults do not replace the shared settings.
  [a, b] = await pairOf({ ...BASE, "newtab:shortcuts": ["mine"] });
  const c = new Computer("c", () => 9e12);
  c.values = { "bookmark:eeeeeeeeeeee": link("three"), "newtab:shortcuts": ["default"], "pref:browser.uidensity": 2 };
  await c.sync(a, b);
  await settle(a, b, c);
  assert.deepEqual(a.values["newtab:shortcuts"], ["mine"]);
  assert.equal(a.values["pref:browser.uidensity"], 0);
  assert.ok(a.values["bookmark:eeeeeeeeeeee"] && c.values["bookmark:aaaaaaaaaaaa"]);
  assert.equal(c.lost.length, 2);

  // Both have the same bookmark since another day: no conflict, and no change that comes back every time.
  a = new Computer("a");
  b = new Computer("b");
  a.values = { "bookmark:aaaaaaaaaaaa": { ...link("one"), added: 1000 } };
  b.values = { "bookmark:aaaaaaaaaaaa": { ...link("one"), added: 2000 } };
  for (const one of [a, b, a, b]) await one.sync(one === a ? b : a);
  assert.deepEqual([...a.lost, ...b.lost], []);
  assert.deepEqual([a.values["bookmark:aaaaaaaaaaaa"].added, b.values["bookmark:aaaaaaaaaaaa"].added], [1000, 2000]);
  const quiet = [stable(a.items), stable(b.items)];
  for (const one of [a, b, a, b]) await one.sync(one === a ? b : a);
  assert.deepEqual([stable(a.items), stable(b.items)], quiet, "the date of a bookmark changes at every sync");

  // Three computers and random changes: they always end up alike, and no added bookmark is lost.
  let seed = 7;
  const random = limit => (seed = (seed * 48271) % 2147483647) % limit;
  for (let run = 0; run < 60; run++) {
    const all = ["a", "b", "c"].map(name => new Computer(name, () => random(1e6)));
    all[0].values = structuredClone(BASE);
    await settle(...all);
    const added = [];
    for (let step = 0; step < 12; step++) {
      const one = all[random(3)];
      const ids = Object.keys(one.values).filter(id => id.startsWith("bookmark:"));
      const id = ids[random(ids.length)];
      const what = random(4);
      if (what === 0) {
        const fresh = `bookmark:${String(run).padStart(4, "0")}${String(step).padStart(8, "x")}`;
        one.values[fresh] = link(fresh);
        added.push(fresh);
      } else if (what === 1 && id && !added.includes(id)) delete one.values[id];
      else if (what === 2 && id) one.values[id] = { ...one.values[id], title: `t${step}` };
      else if (what === 3) await one.sync(all[random(3)]);
    }
    await settle(...all);
    for (const id of added) assert.ok(all[0].values[id], `run ${run} lost ${id}`);
  }

  // Merging in another order gives the same result.
  const one = { v: { a: 1 }, at: 1, value: "x" }, two = { v: { b: 1 }, at: 2, value: "y" }, three = { v: { c: 1 }, at: 2, value: "z" };
  const joined = (...items) => stable(items.reduce((left, right) => mergeItem(left, right).item));
  assert.equal(joined(one, two, three), joined(three, one, two));
  assert.equal(joined(one, two, three), joined(two, three, one));
  // Two copies of one profile can count alike.
  assert.equal(joined({ v: { a: 2 }, at: 1, value: "x" }, { v: { a: 2 }, at: 1, value: "y" }), joined({ v: { a: 2 }, at: 1, value: "y" }, { v: { a: 2 }, at: 1, value: "x" }));

  // An item of a newer Kuytu is passed on and not deleted.
  const newer = { "pref:kuytu.future": { v: { a: 1 }, at: 1, value: true } };
  const noted = noteChanges(newer, {}, "b", { now: 1, knows: () => false });
  assert.deepEqual(noted.items, newer);
  assert.deepEqual(difference(newer, {}, () => false), {});
  // The same for a new field of a known item. A known field that is gone was deleted.
  const stored = { "workspace:w": { v: { a: 1 }, at: 1, value: { name: "Work", container: "container:1", mood: "calm" } } };
  const fields = { workspace: ["name", "container"] };
  assert.deepEqual(keepNewFields({ "workspace:w": { name: "Job" } }, stored, fields), { "workspace:w": { name: "Job", mood: "calm" } });
  assert.deepEqual(keepNewFields({ "workspace:w": { name: "Job" } }, {}, fields), { "workspace:w": { name: "Job" } });
  assert.equal(noteChanges({ "bookmark:x": { v: { a: 1 }, at: 1, value: link("x") } }, {}, "a", { now: 1 }).deleted, 1);

  // A folder that is gone and folders that were moved into each other.
  assert.deepEqual(lostParents({ "bookmark:x": link("x", "gone") }), { "bookmark:x": "unfiled_____" });
  assert.deepEqual(lostParents({ "bookmark:f": folder("f"), "bookmark:g": folder("g", "f"), "bookmark:x": link("x", "g") }), {});
  assert.equal(Object.keys(lostParents({ "bookmark:f": folder("f", "g"), "bookmark:g": folder("g", "f"), "bookmark:x": link("x", "g") })).length, 1);
  assert.deepEqual(lostParents({ "bookmark:f": folder("f", "f") }), { "bookmark:f": "unfiled_____" });

  // The same bookmarks and containers under other ids are found, and nothing else.
  const local = {
    "bookmark:l1": folder("Work"), "bookmark:l2": link("mail", "l1"), "bookmark:l3": link("only here", "l1"),
    "order:toolbar_____": ["l1"], "order:l1": ["l2", "l3"], "container:firefox-container-6": { name: "Bank" },
  };
  const foreign = {
    "bookmark:f1": folder("Work"), "bookmark:f2": { ...link("mail", "f1"), title: "Post" }, "bookmark:f3": link("only there", "f1"),
    "order:f1": ["f3", "f2"], "container:77": { name: "Bank" }, "container:78": { name: "Games" },
  };
  const names = pair(local, foreign);
  assert.deepEqual(names, { "container:firefox-container-6": "container:77", "bookmark:l1": "bookmark:f1", "bookmark:l2": "bookmark:f2" });
  const renamed = rename(local, names);
  assert.equal(renamed["bookmark:f2"].parent, "f1");
  assert.deepEqual(renamed["order:f1"], ["f2", "l3"]);
  assert.deepEqual(renamed["order:toolbar_____"], ["f1"]);
  assert.deepEqual(rename({ "site:a.example": { container: "container:firefox-container-6" } }, names), { "site:a.example": { container: "container:77" } });
  // Two equal bookmarks in one folder stay two.
  assert.equal(Object.keys(pair({ "bookmark:p": link("x"), "bookmark:q": link("x") }, { "bookmark:r": link("x") })).length, 1);
  console.log("sync merge tests passed");
})().catch(error => { console.error(error); process.exit(1); });
