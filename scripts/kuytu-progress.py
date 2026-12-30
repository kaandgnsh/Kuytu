#!/usr/bin/env python3
"""Aesthetic animated terminal progress monitor for Kuytu background tasks (builds, tests, installs)."""
from __future__ import annotations

import os
import re
import sys
import time

SPINNER = "⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏"
STAGES = [
    (r"verify-extension|test_.*\.js", 12, "Eklenti ve JavaScript testleri koşuluyor…"),
    (r"pytest", 22, "Python sözleşme ve daemon testleri koşuluyor…"),
    (r"Building locked Firefox ESR|Applying patch|already applied", 30, "Gecko kaynak ağacı ve yamalar hazırlanıyor…"),
    (r"Kuytu branding prepared|installed browser/base/content", 42, "Kuytu arayüz ve modül dosyaları kopyalanıyor…"),
    (r"Reticulating splines|config\.status|Regenerating backend", 52, "Derleme arka ucu güncelleniyor…"),
    (r"START_jar_maker|chrome\.manifest|kuytu-panel", 68, "Eklenti ve tarayıcı paketleri işleniyor…"),
    (r"START_langpack|en-US\.langpack|browser/installer", 84, "Dil paketi ve kurulum arşivi hazırlanıyor…"),
    (r"Build manifest written|Build completed", 98, "Derleme tamamlandı, manifest yazıldı."),
    (r"PASS: Browser executable|Install verification passed", 100, "Kurulum doğrulaması başarıyla geçti."),
]

# The scripts end with these lines; wait a moment, because a build may be followed by an install.
FINAL_LINE = re.compile(r"^(Build completed|Install verification passed)")
SETTLE_SECONDS = 10


def is_finished(text: str, idle_seconds: float) -> bool:
    lines = text.rstrip().splitlines()
    return bool(lines and FINAL_LINE.match(lines[-1].strip()) and idle_seconds >= SETTLE_SECONDS)


def parse_progress(text: str) -> tuple[int, str, str]:
    """Return (percent, stage_description, status: running|done|error)."""
    pct = 5
    stage = "Arka plan işi başlatılıyor…"
    status = "running"
    for line in text.splitlines():
        s = line.strip()
        if not s:
            continue
        if s.startswith("#BITTI"):
            return 100, "İşlem başarıyla tamamlandı.", "done"
        if s.startswith("#HATA"):
            return pct, f"Hata oluştu: {s[5:].strip() or 'günlüğü kontrol et'}", "error"
        m_pct = re.search(r"(\d{1,3})%", s)
        if m_pct:
            v = int(m_pct.group(1))
            if 0 <= v <= 100 and v > pct:
                pct = v
        for pattern, p, desc in STAGES:
            if re.search(pattern, s):
                if p >= pct:
                    pct = p
                    stage = desc
    return pct, stage, status


def render_bar(pct: int, width: int = 34) -> str:
    filled = max(0, min(width, round(width * pct / 100)))
    return "█" * filled + "░" * (width - filled)


def main() -> int:
    if len(sys.argv) < 2:
        print("Kullanım: kuytu-progress.py <log-dosyasi> [baslik]")
        return 2
    log_path = sys.argv[1]
    title = sys.argv[2] if len(sys.argv) > 2 else "Kuytu Arka Plan İşi"
    start = time.monotonic()
    frame = 0
    try:
        sys.stdout.write("\033[?25l")
        content, seen = "", None
        pct, stage, status = parse_progress(content)
        while True:
            try:
                info = os.stat(log_path)
                if seen != (info.st_mtime_ns, info.st_size):
                    with open(log_path, "r", encoding="utf-8", errors="replace") as f:
                        content = f.read()
                    seen = (info.st_mtime_ns, info.st_size)
                    pct, stage, status = parse_progress(content)
                if status == "running" and is_finished(content, time.time() - info.st_mtime):
                    pct, stage, status = 100, "İşlem başarıyla tamamlandı.", "done"
            except OSError:
                pass
            elapsed = int(time.monotonic() - start)
            mins, secs = divmod(elapsed, 60)
            spin = "✓" if status == "done" else ("✗" if status == "error" else SPINNER[frame % len(SPINNER)])
            color = "\033[38;5;78m" if status == "done" else ("\033[38;5;203m" if status == "error" else "\033[38;5;75m")
            reset = "\033[0m"
            dim = "\033[2m"
            bold = "\033[1m"
            last_lines = [ln.strip()[:90] for ln in content.splitlines() if ln.strip() and not ln.startswith("#")][-3:]

            sys.stdout.write("\033[2J\033[H")
            sys.stdout.write(f"\n  {bold}{color}{spin}  {title}{reset}\n")
            sys.stdout.write(f"  {color}[{render_bar(pct)}]{reset}  {bold}{pct:3d}%{reset}   {dim}Süre: {mins:02d}:{secs:02d}{reset}\n\n")
            sys.stdout.write(f"  {bold}Aşama:{reset} {stage}\n")
            if last_lines:
                sys.stdout.write(f"\n  {dim}Son çıktı:{reset}\n")
                for ln in last_lines:
                    sys.stdout.write(f"  {dim}│ {ln}{reset}\n")
            sys.stdout.flush()

            if status in ("done", "error"):
                time.sleep(2.5)
                return 0 if status == "done" else 1
            frame += 1
            time.sleep(0.15)
    except KeyboardInterrupt:
        return 0
    finally:
        sys.stdout.write("\033[?25h")
        sys.stdout.flush()


if __name__ == "__main__":
    raise SystemExit(main())
