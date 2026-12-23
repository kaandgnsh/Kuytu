const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(
  path.join(__dirname, "..", "gecko", "app", "kuytu-migration-dialog.js"),
  "utf8"
);
const checkboxes = [];
const alerts = [];
const documentStub = {
  getElementById(id) {
    if (!this[id]) {
      this[id] = {
        textContent: "",
        appendChild(child) {
          (this.children ||= []).push(child);
        },
      };
    }
    return this[id];
  },
  createXULElement(name) {
    return {
      name,
      attrs: {},
      setAttribute(key, value) {
        this.attrs[key] = value;
      },
      getAttribute(key) {
        return this.attrs[key];
      },
      appendChild(child) {
        (this.children ||= []).push(child);
      },
    };
  },
  querySelectorAll() {
    return checkboxes;
  },
};
const windowStub = {
  arguments: [
    {
      title: "Brave profilini aktar",
      profile: "Profile 1",
      items: [
        { id: "bookmarks", label: "Yer imleri", available: true, checked: true },
        { id: "cookies", label: "Çerezler", available: true, checked: false },
        { id: "passwords", label: "Parolalar", available: false, checked: false, unavailableDetail: "CSV" },
      ],
    },
    {},
  ],
};
const listeners = {};
windowStub.addEventListener = (type, listener) => (listeners[type] = listener);
documentStub.addEventListener = (type, listener) => (listeners[type] = listener);
const ServicesStub = {
  prompt: {
    alert(_window, _title, message) {
      alerts.push(message);
    },
  },
};
const dialog = new Function(
  "Services",
  "window",
  "document",
  source + "\nreturn KuytuMigrationDialog;"
)(ServicesStub, windowStub, documentStub);

const createElement = documentStub.createXULElement.bind(documentStub);
documentStub.createXULElement = name => {
  const element = createElement(name);
  if (name === "checkbox") {
    const setAttribute = element.setAttribute.bind(element);
    element.setAttribute = (key, value) => {
      setAttribute(key, value);
      if (key === "data-kuytu-id") checkboxes.push(element);
    };
  }
  return element;
};

listeners.load();
assert.equal(documentStub.title, "Brave profilini aktar");
assert.equal(checkboxes.length, 3);
assert.equal(checkboxes[0].checked, true);
assert.equal(checkboxes[1].checked, false);
assert.equal(checkboxes[2].disabled, true);
assert.equal(dialog.accept(), true);
assert.deepEqual(windowStub.arguments[1].selected, ["bookmarks"]);

checkboxes[0].checked = false;
let prevented = false;
listeners.dialogaccept({ preventDefault: () => (prevented = true) });
assert.equal(prevented, true);
assert.equal(alerts.length, 1);

console.log("Kuytu migration dialog tests passed.");
