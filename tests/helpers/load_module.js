"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

/** Import a module of gecko/app in Node. `fakes` maps the end of an import address to an object
 *  with the imported names, or to the file name of another module that Node can load itself. */
exports.loadModule = (name, fakes = {}) => {
  const folder = path.join(__dirname, "../../gecko/app");
  globalThis.fakeModules ??= [];
  const source = fs.readFileSync(path.join(folder, name), "utf8").replace(/^import (\{[^}]*\}) from "([^"]+)";$/gm, (_all, names, address) => {
    const fake = fakes[Object.keys(fakes).find(end => address.endsWith(end))];
    if (typeof fake === "string") return `import ${names} from "${pathToFileURL(path.join(folder, fake))}";`;
    if (!fake) throw new Error(`No fake for ${address}`);
    return `const ${names.replaceAll(" as ", ": ")} = globalThis.fakeModules[${globalThis.fakeModules.push(fake) - 1}];`;
  });
  return import("data:text/javascript," + encodeURIComponent(source));
};
