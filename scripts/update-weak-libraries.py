#!/usr/bin/env python3
"""Write extension/ui/weak_libraries.js from the list of RetireJS (Apache-2.0).

To renew the list, set COMMIT to a newer commit of RetireJS/retire.js, run this script
and copy the checksum that it names into SHA256 after a look at the changes.
"""
import hashlib
import json
import pathlib
import re
import sys
import urllib.request

COMMIT = "75beb5a00463ba2e28acae4de7df6a9cd1b59ed5"
DATE = "2026-12-23"
SHA256 = "0f07fa54e93cd18d8f185182b5bfd1189fcca05476ebec6e494dd6c2c229a95f"
URL = f"https://raw.githubusercontent.com/RetireJS/retire.js/{COMMIT}/repository/jsrepository.json"
TARGET = pathlib.Path(__file__).resolve().parent.parent / "extension/ui/weak_libraries.js"
# The names that extension/content/page_facts.js uses; other libraries keep the name of the list.
NAMES = {
    "jquery": "jQuery", "jquery-ui": "jQuery UI", "jquery-mobile": "jQuery Mobile", "jquery-validation": "jQuery Validation",
    "jquery.datatables": "DataTables", "bootstrap": "Bootstrap", "angularjs": "AngularJS", "@angular/core": "Angular",
    "react": "React", "vue": "Vue", "svelte": "Svelte", "lodash": "Lodash", "underscore.js": "Underscore",
    "moment.js": "Moment.js", "handlebars": "Handlebars", "mustache.js": "Mustache", "nextjs": "Next.js", "threejs": "Three.js",
    "d3": "D3", "ember": "Ember", "backbone.js": "Backbone", "knockout": "Knockout", "axios": "Axios", "ckeditor": "CKEditor",
    "ckeditor5": "CKEditor 5", "tinyMCE": "TinyMCE", "quill": "Quill", "froala": "Froala", "pdf.js": "PDF.js", "chart.js": "Chart.js",
    "highcharts": "Highcharts", "echarts": "ECharts", "highlightjs": "highlight.js", "video.js": "Video.js", "swiper": "Swiper",
    "gsap": "GSAP", "alpinejs": "Alpine.js", "mathjax": "MathJax", "prototypejs": "Prototype", "mootools": "MooTools", "dojo": "Dojo",
    "ExtJS": "Ext JS", "jszip": "JSZip", "ua-parser-js": "UAParser.js",
}
VERSION = r"([0-9][0-9.a-z_\-]+)"
SEVERITY = {"critical": "high"}


def convert(repository: dict) -> dict:
    libraries = {}
    for name, entry in repository.items():
        if name in ("retire-example", "dont check"):
            continue
        weak = []
        for item in entry["vulnerabilities"]:
            ids = item["identifiers"].get("CVE") or [item["identifiers"].get("githubID")]
            # Entries without a public number are mostly remarks about old versions.
            if ids[0]:
                weak.append([item.get("atOrAbove", "0"), item["below"], SEVERITY.get(item["severity"], item["severity"]), ", ".join(ids)])
        extractors = entry.get("extractors", {})
        urls = [*extractors.get("uri", []), *(f"/{pattern}$" for pattern in extractors.get("filename", []))]
        urls = [pattern.replace("(§§version§§)", VERSION) for pattern in urls]
        for pattern in urls:
            re.compile(pattern)
            if VERSION not in pattern:
                raise ValueError(f"{name}: no version in {pattern}")
        if weak:
            libraries[NAMES.get(name, name)] = {"urls": urls, "weak": weak}
    missing = set(NAMES) - set(repository)
    if missing:
        raise ValueError(f"The list has no {', '.join(sorted(missing))}.")
    return libraries


def main() -> None:
    with urllib.request.urlopen(URL, timeout=60) as response:
        data = response.read()
    digest = hashlib.sha256(data).hexdigest()
    if digest != SHA256:
        sys.exit(f"The checksum is {digest}, not {SHA256}.")
    libraries = convert(json.loads(data))
    lines = ",\n".join(f"  {json.dumps(name)}: {json.dumps(value, separators=(',', ':'), ensure_ascii=False)}" for name, value in sorted(libraries.items()))
    TARGET.write_text(
        "/* Written by scripts/update-weak-libraries.py; do not edit.\n"
        f" * Source: RetireJS, commit {COMMIT}, Copyright Erlend Oftedal and contributors, Apache License 2.0:\n"
        " * https://www.apache.org/licenses/LICENSE-2.0 — shortened and brought into another form. */\n"
        f"'use strict';\nconst WEAK_LIBRARIES_DATE = '{DATE}';\n"
        "// name: { urls: patterns with the version, weak: [from, fixed in, severity, numbers] }\n"
        f"const WEAK_LIBRARIES = {{\n{lines}\n}};\n"
        "if (typeof module !== 'undefined') module.exports = { WEAK_LIBRARIES, WEAK_LIBRARIES_DATE };\n", encoding="utf-8")
    print(f"{len(libraries)} libraries, {sum(len(value['weak']) for value in libraries.values())} weaknesses, {TARGET.stat().st_size // 1024} KiB")


if __name__ == "__main__":
    main()
