# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""The report of a client job: one plain part for the owner, one technical part.

A second report shows only what changed since the first one. The page has no script and loads
nothing; it prints on A4 and can be saved as PDF.
"""

from __future__ import annotations

import base64
import csv
import datetime
import io
import json
import time
from collections import Counter
from html import escape
from typing import Any

import proxy_addon
from client_jobs import EVIDENCE, REPORTS, TEXTS, Job, headline, severity_rank, write_new
from result_files import CHECKS, SEVERITIES

MAX_PICTURES = 20
DONE = {"fixed", "gone", "accepted", "false"}
TOOLS = {"nmap": "Nmap", "nikto": "Nikto", "sslscan": "SSLScan", "testssl": "testssl.sh", "whatweb": "WhatWeb", "ffuf": "ffuf", "nuclei": "Nuclei",
         "subfinder": "Subfinder", "burp": "Burp Suite", "zap": "ZAP", "har": "HAR", "passive": "Kuytu", "authz": "Kuytu", "manual": "Kuytu"}
WORDS: dict[str, dict[str, Any]] = {
    "tr": {
        "title": "Güvenlik inceleme raporu", "followup": "Kontrol raporu", "client": "Müşteri", "period": "Çalışma tarihleri", "date": "Rapor tarihi",
        "author": "Hazırlayan", "summary": "Kısa özet", "owner_intro": "Bu bölüm teknik bilgi gerektirmez. Ayrıntılar ikinci bölümdedir.",
        "none": "Düzeltilmesi gereken bir sorun bulunmadı.", "urgent": "Hemen ilgilenilmesi gereken {n} konu var.", "calm": "Acil bir sorun görülmedi.",
        "total": "Toplam {n} bulgu: {list}.", "first": "Yapılacaklar, önem sırasıyla", "do": "Ne zaman", "finding": "Bulgu", "ask": "Teknik karşılığı: Bölüm 2, bulgu {n}",
        "scope": "Kapsam ve yöntem", "targets": "İncelenen adresler", "permission": "İzni veren", "valid": "İzin süresi", "tools": "Kullanılan araçlar",
        "method": "İnceleme yalnızca yukarıdaki adreslerde yapıldı. Araçların sonuçları birleştirildi, yinelenenler ayıklandı ve bulgular önem sırasına kondu. "
                  "Bir sürüm numarasının eşleşmesi tek başına açık olduğunu kanıtlamaz; bu tür bulgularda bunun altı çizildi.",
        "technical": "Teknik bölüm", "part": "Bölüm", "places": "Nerede", "what": "Açıklama", "effect": "Etki", "evidence": "Kanıt", "fix": "Çözüm", "refs": "Kaynaklar",
        "why": "Neden bu derece", "note": "Not", "state": "Durum", "due": "Hedef tarih", "owner": "Sorumlu", "more": "ve {n} adres daha",
        "clean": "Aranan ama bulunmayan sorunlar", "minor": "Küçük notlar", "minor_intro": "Tek başına risk oluşturmayan bilgiler.", "work": "Yapılan işler",
        "attached": "Kanıt dosyaları", "nothing": "Yok", "omitted": "Resim boyutu nedeniyle eklenmedi",
        "changes": "Son rapordan bu yana", "since": "Karşılaştırılan rapor: {date}", "s_done": "Çözülenler", "s_back": "Yeniden görülenler", "s_new": "Yeni bulgular",
        "s_accepted": "Kabul edilen riskler", "s_open": "Değişmeyenler (hâlâ açık)", "gone_note": "Son kontrolde görülmedi", "fixed_note": "Düzeltildi",
        "sum_change": "{done} bulgu kapandı, {back} bulgu yeniden görüldü, {new} yeni bulgu var, {open} bulgu hâlâ açık.",
        "severity": {"critical": "Kritik", "high": "Yüksek", "medium": "Orta", "low": "Düşük", "info": "Bilgi"},
        "when": {"critical": "Hemen", "high": "Hemen", "medium": "Bu ay içinde", "low": "Uygun olduğunda", "info": "İsteğe bağlı"},
        "states": {"open": "Açık", "fixed": "Düzeltildi", "accepted": "Risk kabul edildi", "false": "Yanlış alarm", "back": "Yeniden görüldü", "gone": "Son kontrolde görülmedi"},
        "events": {"created": "İş açıldı", "watched": "Günlük izleme değişiklik buldu", "changed": "İş bilgileri değişti", "imported": "{tool} sonucu işlendi", "attachment": "Dosya eklendi", "evidence": "Kanıt alındı",
                   "note": "Bulguya not yazıldı", "finding": "Elle bulgu eklendi", "state": "Bulgu durumu güncellendi", "report": "Rapor hazırlandı"},
        "csv": ["No", "Bulgu", "Derece", "Durum", "Adres", "Araçlar", "Hedef tarih", "Sorumlu", "İlk görülme", "Son görülme"],
    },
    "en": {
        "title": "Security review report", "followup": "Follow-up report", "client": "Client", "period": "Dates of the work", "date": "Date of the report",
        "author": "Prepared by", "summary": "Short summary", "owner_intro": "This part needs no technical knowledge. The details are in the second part.",
        "none": "No problem that needs a fix was found.", "urgent": "{n} points need attention right away.", "calm": "No urgent problem was seen.",
        "total": "{n} findings in total: {list}.", "first": "What to do, most important first", "do": "When", "finding": "Finding", "ask": "Technical details: part 2, finding {n}",
        "scope": "Scope and method", "targets": "Addresses that were reviewed", "permission": "Permission given by", "valid": "Permission valid", "tools": "Tools used",
        "method": "Only the addresses above were reviewed. The results of the tools were merged, duplicates removed and the findings sorted by importance. "
                  "A matching version number alone does not prove a weakness; such findings say so.",
        "technical": "Technical part", "part": "Part", "places": "Where", "what": "Description", "effect": "Effect", "evidence": "Evidence", "fix": "Fix", "refs": "References",
        "why": "Why this rating", "note": "Note", "state": "State", "due": "Target date", "owner": "Responsible", "more": "and {n} more addresses",
        "clean": "Problems looked for and not found", "minor": "Small notes", "minor_intro": "Information that is no risk by itself.", "work": "Work done",
        "attached": "Evidence files", "nothing": "None", "omitted": "Picture left out because of its size",
        "changes": "Since the last report", "since": "Compared with the report of {date}", "s_done": "Solved", "s_back": "Came back", "s_new": "New findings",
        "s_accepted": "Accepted risks", "s_open": "Unchanged (still open)", "gone_note": "Not seen in the last check", "fixed_note": "Fixed",
        "sum_change": "{done} findings were closed, {back} came back, {new} are new and {open} are still open.",
        "severity": {"critical": "Critical", "high": "High", "medium": "Medium", "low": "Low", "info": "Info"},
        "when": {"critical": "Right away", "high": "Right away", "medium": "Within a month", "low": "When convenient", "info": "Optional"},
        "states": {"open": "Open", "fixed": "Fixed", "accepted": "Risk accepted", "false": "False alarm", "back": "Came back", "gone": "Not seen in the last check"},
        "events": {"created": "Job opened", "watched": "The daily look found a change", "changed": "Details of the job changed", "imported": "Result of {tool} read", "attachment": "File added", "evidence": "Evidence taken",
                   "note": "Note added to a finding", "finding": "Finding added by hand", "state": "State of a finding updated", "report": "Report written"},
        "csv": ["No", "Finding", "Severity", "State", "Address", "Tools", "Target date", "Responsible", "First seen", "Last seen"],
    },
}
STYLE = """
@page { size: A4; margin: 18mm 16mm; }
* { box-sizing: border-box; }
body { max-width: 180mm; margin: 0 auto; padding: 12mm 4mm; background: #fff; color: #1b1e23; font: 10.5pt/1.55 "Noto Sans", "Segoe UI", system-ui, sans-serif; }
header { display: flex; align-items: flex-start; justify-content: space-between; gap: 10mm; border-bottom: 1px solid #c9ced6; padding-bottom: 6mm; }
header img { max-width: 48mm; max-height: 24mm; }
h1 { margin: 0 0 1mm; font-size: 21pt; line-height: 1.2; } h2 { margin: 10mm 0 3mm; font-size: 14.5pt; } h3 { margin: 0; font-size: 11.5pt; }
h2, h3, h4 { break-after: avoid; } h4 { margin: 3mm 0 .5mm; font-size: 9.5pt; color: #4b525c; } p { margin: 0 0 2mm; }
.lead { font-size: 12.5pt; } .quiet { color: #565d68; } .facts { display: grid; grid-template-columns: 42mm 1fr; gap: 1mm 4mm; margin: 5mm 0 0; }
.facts dt { color: #565d68; } .facts dd { margin: 0; overflow-wrap: anywhere; }
.task, .finding { margin: 0 0 4mm; padding: 0 0 0 4mm; border-left: 3px solid var(--mark, #8a919c); } .task { break-inside: avoid; }
.finding { margin-bottom: 8mm; } .head { display: flex; gap: 3mm; justify-content: space-between; align-items: baseline; break-inside: avoid; }
.tag { flex: none; padding: 0 2mm; border: 1px solid var(--mark, #8a919c); border-radius: 3px; font-size: 8.5pt; font-weight: 600; }
.critical { --mark: #8b1030; } .high { --mark: #c02626; } .medium { --mark: #a86a00; } .low { --mark: #35679a; } .info { --mark: #8a919c; }
ul { margin: 0 0 2mm; padding-left: 5mm; } li, td, code { overflow-wrap: anywhere; } code { font: 9pt/1.45 "JetBrains Mono", "Noto Sans Mono", monospace; }
.proof { margin: 1mm 0; padding: 2mm 3mm; background: #f4f5f7; } .proof p { margin: 0; } figure { margin: 3mm 0; break-inside: avoid; }
figure img { max-width: 100%; max-height: 120mm; border: 1px solid #c9ced6; } figcaption { font-size: 8.5pt; color: #565d68; overflow-wrap: anywhere; }
table { width: 100%; border-collapse: collapse; } td, th { padding: 1.2mm 2mm; border-bottom: 1px solid #dfe2e7; text-align: left; vertical-align: top; }
tr { break-inside: avoid; } th { font-size: 9pt; color: #565d68; } td:first-child { white-space: nowrap; } a { color: inherit; } .new-page { break-before: page; }
"""


def day(value: float | str) -> str:
    date = datetime.date.fromisoformat(value) if isinstance(value, str) else datetime.datetime.fromtimestamp(value).date()
    return f"{date:%d.%m.%Y}"


def texts_for(issue: dict[str, Any], language: str) -> dict[str, Any]:
    """Our own text, or what the tool wrote, or a draft that the user accepted."""
    own = TEXTS.get(issue["kind"], TEXTS["other"])
    texts = {**own[language], "title": headline(issue, language), "refs": list(own.get("refs", []))}
    if own["severity"] is None:
        given = next((row["text"] for row in issue["sightings"] if row["text"]), {})
        texts["what"], texts["fix"] = given.get("description") or texts["what"], given.get("fix") or texts["fix"]
        texts["refs"] = given.get("refs") or texts["refs"]
    draft = (issue["draft"] or {}).get("accepted") and issue["draft"].get(language)
    texts.update({name: draft[name] for name in ("owner", "what", "effect", "fix") if draft and draft.get(name)})
    return texts


def collect(job: Job, language: str) -> dict[str, Any]:
    """Everything that the three forms of the report show."""
    issues = [issue for issue in job.issues() if not issue["outside"] and issue["state"] != "false"]
    for issue in issues:
        if not issue["noise"]:
            issue.update({key: value for key, value in job.issue(issue["id"]).items() if key in {"sightings", "note_list", "evidence_list"}})
        issue["texts"] = texts_for(issue, language) if not issue["noise"] else {**TEXTS.get(issue["kind"], TEXTS["other"])[language], "title": headline(issue, language)}
    tools = [row["tool"] for row in job.rows("SELECT tool, MIN(time) AS first FROM runs GROUP BY tool ORDER BY first")]
    seen = {issue["kind"] for issue in issues}
    clean = list(dict.fromkeys(kind for tool in tools for kind in CHECKS.get(tool, ()) if kind not in seen))
    days: dict[str, Counter[str]] = {}
    for entry in job.rows("SELECT at, event, detail, minutes FROM log ORDER BY at"):
        detail = json.loads(entry["detail"] or "{}")
        label = WORDS[language]["events"].get(entry["event"], "").format(tool=str(detail.get("tool", "")).rsplit(" ", 1)[0])
        if entry["event"] == "hand":
            label = str(detail.get("text", ""))
        if label:
            days.setdefault(day(entry["at"]), Counter())[label] += 1
    return {
        "findings": [issue for issue in issues if not issue["noise"]], "minor": [issue for issue in issues if issue["noise"]],
        "tools": list(dict.fromkeys(TOOLS.get(tool, tool) for tool in tools)), "clean": clean,
        "work": [(date, [label + (f" ({count})" if count > 1 else "") for label, count in labels.items()]) for date, labels in days.items()],
        "evidence": job.rows("SELECT * FROM evidence WHERE outside = 0 ORDER BY at"),
    }


def compare(findings: list[dict[str, Any]], before: dict[str, Any]) -> dict[str, list[dict[str, Any]]]:
    """Sort the findings by what happened to them since the earlier report."""
    parts: dict[str, list[dict[str, Any]]] = {name: [] for name in ("done", "back", "new", "accepted", "open")}
    for issue in findings:
        old = before.get(str(issue["id"]))
        if issue["state"] in {"fixed", "gone"}:
            if old and old["state"] not in DONE:
                parts["done"].append(issue)
        elif issue["state"] == "accepted":
            if not old or old["state"] != "accepted":
                parts["accepted"].append(issue)
        elif issue["state"] == "back" and not (old and old["state"] == "back"):
            parts["back"].append(issue)
        elif not old:
            parts["new"].append(issue)
        else:
            parts["open"].append(issue)
    return parts


def _counts(findings: list[dict[str, Any]], words: dict[str, Any]) -> str:
    count = Counter(issue["severity"] for issue in findings)
    return ", ".join(f"{count[name]} {words['severity'][name].lower()}" for name in SEVERITIES if count[name])


def _places(issue: dict[str, Any]) -> list[str]:
    here = [place["place"] for place in issue["places"] if not place["gone"]] if issue["state"] != "gone" else []
    return here or [place["place"] for place in issue["places"]]


def _proof(issue: dict[str, Any]) -> list[tuple[str, str]]:
    rows = [(row["place"], f"{TOOLS.get(row['tool'], row['tool'])}: {row['detail'] or row['title']}") for row in issue["sightings"]
            if not row["outside"] and row["tool"] != "manual" and (not row["gone"] or issue["state"] == "gone")]
    return rows[:12]


def _finding_html(issue: dict[str, Any], number: int, job: Job, words: dict[str, Any], budget: list[int]) -> str:
    texts, out = issue["texts"], []
    severity = words["severity"][issue["severity"]]
    out.append(f'<section class="finding {issue["severity"]}"><div class="head"><h3>{number}. {escape(texts["title"])}</h3><span class="tag">{severity}</span></div>')
    out.append(f'<p class="quiet">{words["state"]}: {words["states"][issue["state"]]}'
               + (f' · {words["owner"]}: {escape(issue["owner"])}' if issue["owner"] else "") + (f' · {words["due"]}: {day(issue["due"])}' if issue["due"] else "") + "</p>")
    places = _places(issue)
    out.append(f'<h4>{words["places"]}</h4><ul>' + "".join(f"<li><code>{escape(place)}</code></li>" for place in places[:12])
               + (f'<li>{words["more"].format(n=len(places) - 12)}</li>' if len(places) > 12 else "") + "</ul>")
    manual = issue["kind"] == "manual"
    for name in () if manual else ("what", "effect"):
        if texts.get(name):
            out.append(f"<h4>{words[name]}</h4><p>{escape(texts[name])}</p>")
    for note in issue["note_list"]:
        text = escape(proxy_addon.redact_text(note["text"])).replace("\n", "<br>")
        out.append(f'<h4>{words["what"] if manual else words["note"]}</h4><p>{text}</p>')
    proof = _proof(issue)
    if proof or issue["evidence_list"]:
        out.append(f'<h4>{words["evidence"]}</h4>' + "".join(f'<div class="proof"><p><code>{escape(place)}</code></p><p>{escape(detail)}</p></div>' for place, detail in proof))
    for item in issue["evidence_list"]:
        out.append(_picture(item, job, words, budget))
    if not manual:
        out.append(f'<h4>{words["fix"]}</h4><p>{escape(texts["fix"])}</p><h4>{words["why"]}</h4><p>{escape(texts["why"])}</p>')
    if texts["refs"] and not manual:
        out.append(f'<h4>{words["refs"]}</h4><ul>' + "".join(f'<li><a href="{escape(link)}" rel="noreferrer">{escape(link)}</a></li>' for link in texts["refs"][:8] if link.startswith("https://")) + "</ul>")
    return "".join(out) + "</section>"


def _picture(item: dict[str, Any], job: Job, words: dict[str, Any], budget: list[int]) -> str:
    caption = f"{escape(item['url'])} · {datetime.datetime.fromtimestamp(item['at'], datetime.timezone.utc):%Y-%m-%d %H:%M:%S} UTC · SHA-256 {item['sha256']}"
    shown = f"<code>{escape(item['file'])}</code>"
    if item["file"].endswith(".png"):
        try:
            data = (job.path / EVIDENCE / item["file"]).read_bytes()
        except OSError:
            data = b""
        if data and len(data) <= 6_000_000 and budget[0] > 0:
            budget[0] -= 1
            shown = f'<img alt="{escape(item["title"] or item["url"])}" src="data:image/png;base64,{base64.b64encode(data).decode()}">'
        else:
            shown += f" ({words['omitted']})"
    return f"<figure>{shown}<figcaption>{caption}</figcaption></figure>"


def _page(title: str, language: str, body: str) -> str:
    return (f'<!DOCTYPE html><html lang="{language}"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" '
            "content=\"default-src 'none'; img-src data:; style-src 'unsafe-inline'\"><meta name=\"viewport\" content=\"width=device-width\">"
            f"<title>{escape(title)}</title><style>{STYLE}</style></head><body>{body}</body></html>\n")


def _top(job: Job, profile: dict[str, Any], words: dict[str, Any], title: str) -> str:
    record = job.record
    author = "<br>".join(escape(part) for part in (profile.get("name"), profile.get("title"), *str(profile.get("contact") or "").splitlines()) if part)
    logo = f'<img alt="" src="{escape(profile["logo"])}">' if profile.get("logo") else ""
    facts = [(words["client"], escape(record["client"])), (words["date"], day(time.time())), (words["author"], author)]
    return (f'<header><div><h1>{title}</h1><p class="lead">{escape(record["client"])}</p></div>{logo}</header>'
            '<dl class="facts">' + "".join(f"<dt>{name}</dt><dd>{value}</dd>" for name, value in facts if value) + "</dl>")


def _scope(job: Job, data: dict[str, Any], words: dict[str, Any]) -> list[tuple[str, str]]:
    record = job.record
    return [(words["targets"], ", ".join(record["targets"])), *([(words["permission"], record["authoriser"])] if record["authoriser"] else []),
            (words["valid"], f"{day(record['date_from'])} – {day(record['date_to'])}"), (words["tools"], ", ".join(data["tools"]) or words["nothing"])]


def _tasks(findings: list[dict[str, Any]], numbers: dict[int, int], words: dict[str, Any]) -> str:
    return "".join(f'<div class="task {issue["severity"]}"><div class="head"><h3>{escape(issue["texts"]["title"])}</h3><span class="tag">{words["when"][issue["severity"]]}</span></div>'
                   f'<p>{escape(issue["texts"]["owner"])}</p><p class="quiet">{words["ask"].format(n=numbers[issue["id"]])}</p></div>' for issue in findings)


def _names(findings: list[dict[str, Any]], words: dict[str, Any]) -> str:
    return "<ul>" + "".join(f'<li>{escape(issue["texts"]["title"])} <span class="quiet">({words["severity"][issue["severity"]]}'
                            + (f', {words["gone_note"] if issue["state"] == "gone" else words["fixed_note"]}' if issue["state"] in {"gone", "fixed"} else "") + ")</span></li>" for issue in findings) + "</ul>"


def _work(data: dict[str, Any], words: dict[str, Any], start: int = 0) -> str:
    rows = data["work"][start:]
    return f'<h2>{words["work"]}</h2><table>' + "".join(f"<tr><td>{date}</td><td>{escape('; '.join(labels))}</td></tr>" for date, labels in rows) + "</table>"


def build_html(job: Job, profile: dict[str, Any], language: str, data: dict[str, Any], before: dict[str, Any] | None) -> str:
    words, budget = WORDS[language], [MAX_PICTURES]
    title = words["followup" if before else "title"]
    out = [_top(job, profile, words, title)]
    if before:
        parts = compare(data["findings"], before["issues"])
        detailed = [*parts["back"], *parts["new"]]
        out.append(f'<h2>{words["changes"]}</h2><p class="lead">{words["sum_change"].format(**{name: len(items) for name, items in parts.items()})}</p>'
                   f'<p class="quiet">{words["since"].format(date=day(before["at"]))}</p>')
        numbers = {issue["id"]: number for number, issue in enumerate(detailed, 1)}
        for name in ("done", "back", "new", "accepted", "open"):
            if parts[name]:
                out.append(f'<h2>{words["s_" + name]}</h2>' + (_tasks(parts[name], numbers, words) if name in {"back", "new"} else _names(parts[name], words)))
        if detailed:
            out.append(f'<h2 class="new-page">{words["part"]} 2 · {words["technical"]}</h2>')
    else:
        detailed = [issue for issue in data["findings"] if issue["state"] not in {"fixed", "gone", "accepted"}]
        closed = [issue for issue in data["findings"] if issue not in detailed]
        urgent = sum(issue["severity"] in {"critical", "high"} for issue in detailed)
        numbers = {issue["id"]: number for number, issue in enumerate(detailed, 1)}
        lead = words["none"] if not detailed else (words["urgent"].format(n=urgent) if urgent else words["calm"]) + " " + words["total"].format(n=len(detailed), list=_counts(detailed, words))
        out.append(f'<h2>{words["part"]} 1 · {words["summary"]}</h2><p class="lead">{lead}</p><p class="quiet">{words["owner_intro"]}</p>')
        if detailed:
            out.append(f'<h2>{words["first"]}</h2>{_tasks(detailed, numbers, words)}')
        if closed:
            out.append(f'<h2>{words["s_done"]}</h2>{_names(closed, words)}')
        out.append(f'<h2 class="new-page">{words["part"]} 2 · {words["technical"]}</h2><h3>{words["scope"]}</h3><dl class="facts">'
                   + "".join(f"<dt>{name}</dt><dd>{escape(value)}</dd>" for name, value in _scope(job, data, words)) + f'</dl><p style="margin-top:4mm">{words["method"]}</p>')
    out += [_finding_html(issue, numbers[issue["id"]], job, words, budget) for issue in detailed]
    if not before:
        if data["clean"]:
            out.append(f'<h2>{words["clean"]}</h2><ul>' + "".join(f"<li>{escape(TEXTS[kind][language]['title'])}</li>" for kind in data["clean"]) + "</ul>")
        if data["minor"]:
            out.append(f'<h2>{words["minor"]}</h2><p class="quiet">{words["minor_intro"]}</p><table>' + "".join(
                f'<tr><td>{escape(issue["texts"]["title"])}</td><td>{escape(", ".join(place["place"] for place in issue["places"][:15]))}'
                + (f' {words["more"].format(n=len(issue["places"]) - 15)}' if len(issue["places"]) > 15 else "") + "</td></tr>" for issue in data["minor"]) + "</table>")
    loose = [item for item in data["evidence"] if item["issue"] is None and (not before or item["at"] > before["at"])]
    if loose:
        out.append(f'<h2>{words["attached"]}</h2>' + "".join(_picture(item, job, words, budget) for item in loose))
    first_day = 0 if not before else next((index for index, (date, _labels) in enumerate(data["work"]) if date == day(before["at"])), 0)
    out.append(_work(data, words, first_day))
    return _page(f"{title} – {job.record['client']}", language, "".join(out))


def _md(text: Any) -> str:
    """Text for Markdown: a page of the target must not add links, pictures or HTML."""
    return "".join("\\" + char if char in "\\`*_[]<>#|!" else char for char in str(text).replace("\n", " "))


def build_markdown(job: Job, profile: dict[str, Any], language: str, data: dict[str, Any], before: dict[str, Any] | None) -> str:
    words = WORDS[language]
    out = [f"# {words['followup' if before else 'title']}", "", f"- {words['client']}: {_md(job.record['client'])}", f"- {words['date']}: {day(time.time())}"]
    out += [f"- {name}: {_md(value)}" for name, value in [(words["author"], profile.get("name") or ""), *_scope(job, data, words)] if value]
    findings = [issue for issue in data["findings"] if issue["state"] not in DONE]
    if before:
        parts = compare(data["findings"], before["issues"])
        out += ["", words["sum_change"].format(**{name: len(items) for name, items in parts.items()})]
        for name in ("done", "back", "new", "accepted", "open"):
            if parts[name]:
                out += ["", f"## {words['s_' + name]}", "", *(f"- {_md(issue['texts']['title'])} ({words['severity'][issue['severity']]})" for issue in parts[name])]
        findings = [*parts["back"], *parts["new"]]
    for number, issue in enumerate(findings, 1):
        texts = issue["texts"]
        out += ["", f"## {number}. {_md(texts['title'])}", "", f"**{words['severity'][issue['severity']]}** · {words['states'][issue['state']]}", "", _md(texts["owner"])]
        out += ["", f"### {words['places']}", "", *(f"- {_md(place)}" for place in _places(issue)[:30])]
        for name in ("what", "effect", "fix", "why") if issue["kind"] != "manual" else ():
            out += ["", f"### {words[name]}", "", _md(texts.get(name, ""))]
        out += [f"\n> {_md(proxy_addon.redact_text(note['text']))}" for note in issue["note_list"]]
        out += ["", f"### {words['evidence']}", "", *(f"- {_md(place)}: {_md(detail)}" for place, detail in _proof(issue)),
                *(f"- {_md(item['file'])}, SHA-256 {item['sha256']}" for item in issue["evidence_list"])]
        if texts["refs"]:
            out += ["", f"### {words['refs']}", "", *(f"- <{link}>" for link in texts["refs"][:8])]
    if not before:
        out += ["", f"## {words['clean']}", "", *(f"- {TEXTS[kind][language]['title']}" for kind in data["clean"])]
    return "\n".join(out) + "\n"


def build_csv(language: str, data: dict[str, Any]) -> str:
    """One line for each address. Excel in Turkish expects a semicolon."""
    words, stream = WORDS[language], io.StringIO()
    writer = csv.writer(stream, delimiter=";" if language == "tr" else ",")
    # A spreadsheet runs a cell that begins with one of these signs as a formula.
    safe = lambda value: "'" + value if value[:1] in ("=", "+", "-", "@", "\t", "\r") else value
    writer.writerow(words["csv"])
    for number, issue in enumerate(sorted([*data["findings"], *data["minor"]], key=lambda item: severity_rank(item["severity"])), 1):
        for place in issue["places"]:
            state = "gone" if place["gone"] and issue["state"] in {"open", "back"} else issue["state"]
            writer.writerow([safe(str(value or "")) for value in (
                number, issue["texts"]["title"], words["severity"][issue["severity"]], words["states"][state], place["place"],
                ", ".join(TOOLS.get(tool, tool) for tool in issue["tools"]), issue["due"], issue["owner"], day(place["first"]), day(place["last"]))])
    return "\ufeff" + stream.getvalue()


def write_report(job: Job, profile: dict[str, Any], language: str, followup: bool = False) -> dict[str, Any]:
    """Write the report as HTML, Markdown and CSV into the folder of the job."""
    before = None
    if followup:
        rows = job.rows("SELECT at, snapshot FROM reports WHERE kind = 'full' ORDER BY id DESC LIMIT 1")
        if not rows:
            raise ValueError("There is no earlier report to compare with")
        before = {"at": rows[0]["at"], "issues": json.loads(rows[0]["snapshot"])}
    data = collect(job, language)
    stem = f"{'kontrol' if followup else 'rapor'}-{datetime.date.today().isoformat()}-{language}"
    page = write_new(job.path / REPORTS, stem + ".html", build_html(job, profile, language, data, before).encode())
    stem = page.removesuffix(".html")
    for suffix, text in ((".md", build_markdown(job, profile, language, data, before)), (".csv", build_csv(language, data))):
        write_new(job.path / REPORTS, stem + suffix, text.encode())
    snapshot = {str(issue["id"]): {"state": issue["state"], "severity": issue["severity"]} for issue in data["findings"]}
    kind = "followup" if followup else "full"
    with job.database() as db:
        number = db.execute("INSERT INTO reports (at, kind, language, name, snapshot) VALUES (?,?,?,?,?)", (time.time(), kind, language, page, json.dumps(snapshot))).lastrowid
        job.log("report", name=page, kind=kind)
    return {"id": number, "name": page, "path": str(job.path / REPORTS / page), "kind": kind, "findings": len(data["findings"])}
