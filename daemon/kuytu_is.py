#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""The command "kuytu is": put result files into the open client job from the terminal."""

from __future__ import annotations

import datetime
import os
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import client_jobs  # noqa: E402
import result_files  # noqa: E402

USAGE = """Kullanım: kuytu is [komut]
  durum            Açık işi, bulgu sayılarını ve bekleyenleri gösterir (varsayılan)
  ekle DOSYA ...   Sonuç dosyalarını açık işe kopyalar ve okur
  klasor           Sonuç klasörünün yolunu yazar
                   Örnek: nmap -sV -oX "$(kuytu is klasor)/nmap.xml" HEDEF
"""
STATES = {"open": "açık", "back": "yeniden görüldü", "gone": "son kontrolde görülmedi"}
SEVERITIES = {"critical": "kritik", "high": "yüksek", "medium": "orta", "low": "düşük"}


def describe(entry: dict) -> str:
    if entry["state"] == "read":
        parts = [f"{entry['found']} yer", f"{entry.get('new', 0)} yeni bulgu"]
        parts += [f"{entry[name]} {label}" for name, label in (("back", "yeniden görüldü"), ("gone", "artık görülmüyor"), ("outside", "kapsam dışı")) if entry.get(name)]
        return f"{entry['label']}: {', '.join(parts)}"
    return {"attachment": "sonuç dosyası değil, ek olarak saklandı", "empty": "dosya boş", "damaged": f"okunamadı: {entry.get('error', '')}"}.get(entry["state"], entry["state"])


def status(job: client_jobs.Job, state_dir: pathlib.Path) -> None:
    for entry in job.scan(state_dir / "capture.db"):
        print(f"  {entry['name']}: {describe(entry)}")
    issues = [issue for issue in job.issues() if not issue["outside"] and not issue["noise"] and issue["state"] in STATES]
    left = (datetime.date.fromisoformat(job.record["date_to"]) - datetime.date.today()).days
    count = ", ".join(f"{number} {label}" for name, label in SEVERITIES.items() if (number := sum(issue["severity"] == name for issue in issues)))
    print(f"{job.record['client']}  ({', '.join(job.record['targets'][:4])}{' ...' if len(job.record['targets']) > 4 else ''})")
    print(f"  İzin: {'süresi doldu' if left < 0 else f'{left} gün kaldı'}")
    print(f"  Bulgular: {count or 'yok'}; {sum(not issue['seen'] for issue in issues)} yeni")
    for issue in issues[:8]:
        print(f"    {SEVERITIES[issue['severity']]:<8}{client_jobs.headline(issue, 'tr')}{'' if issue['state'] == 'open' else ' – ' + STATES[issue['state']]}")
    print(f"  Klasör: {job.path}")


def main(arguments: list[str]) -> int:
    command, *names = arguments or ["durum"]
    if command in {"-h", "--help", "yardim", "yardım"}:
        print(USAGE, end="")
        return 0
    if command not in {"durum", "ekle", "klasor", "klasör"} or (command == "ekle") != bool(names):
        print(USAGE, end="", file=sys.stderr)
        return 2
    state_dir = pathlib.Path(os.environ.get("XDG_STATE_HOME") or pathlib.Path.home() / ".local/state") / "kuytu"
    try:
        job = client_jobs.Jobs(state_dir).get()
    except LookupError:
        print("Açık iş yok. Güvenlik panelinden yeni iş açın.", file=sys.stderr)
        return 1
    if command == "durum":
        status(job, state_dir)
        return 0
    inbox = job.path / client_jobs.INBOX
    if command != "ekle":
        print(inbox)
        return 0
    failed = 0
    for name in names:
        path = pathlib.Path(name)
        try:
            if path.stat().st_size > result_files.MAX_FILE_BYTES:
                raise OSError("dosya 50 MB'tan büyük")
            copy = client_jobs.write_new(inbox, client_jobs.safe_name(path.name), path.read_bytes())
        except OSError as exc:
            print(f"{name}: eklenemedi: {exc.strerror or exc}", file=sys.stderr)
            failed = 1
            continue
        entry = next((entry for entry in job.scan(settle=0) if entry["name"] == copy), None)
        print(f"{name}: {describe(entry) if entry else 'kopyalandı'}")
    return failed


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
