# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""The security tools of this computer: which are there, which can be installed, and the installation.

Everything is read without root from the package databases of pacman or apt. Only install() starts something:
the package manager in a terminal window of the user, who answers it and types the password there.
"""

from __future__ import annotations

import os
import pathlib
import re
import shlex
import shutil
import subprocess
import time
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from kuytu_daemon import KuytuDaemon

PACMAN_LOCAL = pathlib.Path("/var/lib/pacman/local")
PACMAN_SYNC = pathlib.Path("/var/lib/pacman/sync")
DPKG_STATUS = pathlib.Path("/var/lib/dpkg/status")
OPT = pathlib.Path("/opt")
NAME = {"arch": re.compile(r"[a-z0-9@_+][a-z0-9@._+-]{0,127}"), "debian": re.compile(r"[a-z0-9][a-z0-9+.-]{1,127}")}
WORD = re.compile(r"[\w@.+ -]{2,64}")
MAX_RESULTS = 60
MAX_NAMES = 60
OLD_DATABASE_DAYS = 3

# Well-known tools, for programs without a package and for packages that the distribution puts into no group
# of security tools. "program=package,package" is for names that differ. Nothing here is ever started.
KNOWN = {category: dict((entry.partition("=")[0], tuple(filter(None, entry.partition("=")[2].split(",")))) for entry in names.split()) for category, names in {
    "recon": "amass subfinder dnsenum dnsrecon fierce theHarvester=theharvester recon-ng whois dig=bind,bind9-dnsutils sublist3r assetfinder gau waybackurls katana dnsx "
             "naabu maltego spiderfoot",
    "scanner": "nmap masscan rustscan nikto nuclei gvm-cli=gvm sslscan sslyze testssl=testssl.sh whatweb wafw00f wpscan",
    "webapp": "burpsuite zaproxy ffuf gobuster feroxbuster dirsearch dirb dirbuster wfuzz sqlmap commix xsser dalfox arjun caido mitmproxy",
    "cracker": "hydra john hashcat medusa ncrack cewl crunch hashid hash-identifier",
    "exploitation": "msfconsole=metasploit,metasploit-framework searchsploit=exploitdb",
    "windows": "netexec crackmapexec evil-winrm enum4linux enum4linux-ng smbmap smbclient responder bloodhound kerbrute impacket=impacket,python3-impacket",
    "wireless": "aircrack-ng kismet wifite reaver",
    "sniffer": "wireshark=wireshark-qt,wireshark tcpdump ettercap=ettercap,ettercap-text-only bettercap",
    "reversing": "ghidra radare2 rizin binwalk apktool jadx",
    "forensic": "volatility3 autopsy sleuthkit foremost",
    "defensive": "clamscan=clamav lynis rkhunter chkrootkit yara",
}.items()}
# These run from containers of their maker or have a download page; a package would not help or does not exist.
ELSEWHERE = {"greenbone": "https://greenbone.github.io/docs/latest/22.4/container/index.html", "gvm": "https://greenbone.github.io/docs/latest/22.4/container/index.html"}
# The names of the groups of Kali for the same categories.
KALI = {"information-gathering": "recon", "vulnerability": "scanner", "web": "webapp", "passwords": "cracker", "sniffing-spoofing": "sniffer", "802-11": "wireless",
        "reverse-engineering": "reversing", "forensics": "forensic", "social-engineering": "social", "windows-resources": "windows", "crypto-stego": "stego", "fuzzing": "fuzzer"}
# Metapackages that only repeat a choice from the others.
KALI_MIXED = {"top10", "headless", "gpu"}
DATA = re.compile(r"(^|-)(mirrorlist|keyring|wordlists?|templates?|seclists|payloads|config)(-|$)|^(rockyou|payloadsallthethings|fuzzdb)$")

# How a tool writes a file that the folder of a job understands. The daemon reads these formats in result_files.py.
RESULT_OPTIONS = {
    "nmap": "-oX {}/nmap.xml", "masscan": "-oX {}/masscan.xml", "nuclei": "-jsonl -o {}/nuclei.jsonl", "nikto": "-Format json -o {}/nikto.json",
    "ffuf": "-of json -o {}/ffuf.json", "whatweb": "--log-json={}/whatweb.json", "sslscan": "--xml={}/sslscan.xml", "testssl": "--jsonfile {}/testssl.json",
    "subfinder": "-o {}/subfinder.txt",
}


def extend_path() -> None:
    """A desktop session often lacks the folders where go, cargo and pipx put programs. They come last."""
    home, path = pathlib.Path.home(), os.environ.get("PATH", os.defpath).split(os.pathsep)
    os.environ["PATH"] = os.pathsep.join(path + [folder for folder in (str(home / ".local/bin"), str(home / "go/bin"), str(home / ".cargo/bin")) if folder not in path])


def _ask(*command: str, timeout: float = 20) -> str:
    """Ask a package database. An unknown name also ends with an error, so only the output counts."""
    try:
        return subprocess.run(command, stdin=subprocess.DEVNULL, capture_output=True, text=True, errors="replace", timeout=timeout, env={**os.environ, "LC_ALL": "C"}).stdout
    except (OSError, subprocess.TimeoutExpired):
        return ""


def _fields(text: str) -> list[dict[str, str]]:
    """Paragraphs of "Name : value" lines, as pacman -Si, apt-cache show and the dpkg status file write them."""
    blocks = []
    for paragraph in re.split(r"\n\s*\n", text):
        block: dict[str, str] = {}
        for line in paragraph.splitlines():
            if line[:1].strip() and ":" in line:
                key, _, value = line.partition(":")
                block.setdefault(key.strip(), value.strip())
        if block:
            blocks.append(block)
    return blocks


# ---- What is installed ----

def _arch_installed() -> dict[str, dict[str, Any]]:
    found = {}
    for path in PACMAN_LOCAL.glob("*/desc"):
        try:
            parts = re.split(r"^%([A-Z0-9]+)%\n", path.read_text(encoding="utf-8", errors="replace"), flags=re.M)
        except OSError:
            continue
        values = dict(zip(parts[1::2], parts[2::2]))
        name = values.get("NAME", "").strip()
        if name:
            groups = values.get("GROUPS", "").split()
            category = next((group[len("blackarch-"):] for group in groups if group.startswith("blackarch-")), "misc" if "blackarch" in groups else None)
            found[name] = {"version": values.get("VERSION", "").strip(), "text": values.get("DESC", "").strip(), "category": category}
    return found


def _debian_installed() -> dict[str, dict[str, Any]]:
    try:
        status = DPKG_STATUS.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return {}
    found = {block["Package"]: {"version": block.get("Version", ""), "text": block.get("Description", ""), "category": None}
             for block in _fields(status) if block.get("Package") and block.get("Status") == "install ok installed"}
    metapackages = [line.split(" ", 1)[0] for line in _ask("apt-cache", "search", "--names-only", "--", "^kali-tools-").splitlines()]
    for block in _fields(_ask("apt-cache", "show", "--no-all-versions", "--", *metapackages)) if metapackages else []:
        category = block.get("Package", "")[len("kali-tools-"):]
        if category in KALI_MIXED:
            continue
        for name in re.findall(r"(?:^|,|\|)\s*([a-z0-9][a-z0-9+.-]+)", f"{block.get('Depends', '')},{block.get('Recommends', '')}"):
            if name in found and not name.startswith("kali-") and not found[name]["category"]:
                found[name]["category"] = KALI.get(category, category)
    return found


def installed(family: str) -> dict[str, dict[str, Any]]:
    return _arch_installed() if family == "arch" else _debian_installed() if family == "debian" else {}


def _program(name: str) -> str | None:
    """Look where programs without a package live too. The desktop session often has a shorter PATH."""
    found = shutil.which(name)
    if found:
        return found
    home = pathlib.Path.home()
    folder = next((entry for entry in (*OPT.glob("*"), *(home / ".local/share/pipx/venvs").glob("*")) if entry.name.lower() == name.lower() and entry.is_dir()), None)
    return str(folder) if folder else None


def _stamp(family: str) -> tuple:
    def changed(path: pathlib.Path) -> int:
        try:
            return path.stat().st_mtime_ns
        except OSError:
            return 0
    database = PACMAN_LOCAL if family == "arch" else DPKG_STATUS
    home = pathlib.Path.home()
    return (family, changed(database), *(changed(path) for path in (OPT, home / ".local/share/pipx/venvs", *map(pathlib.Path, os.environ.get("PATH", "").split(os.pathsep)))))


_cache: tuple[tuple, dict[str, Any]] | None = None


def detect(family: str) -> dict[str, Any]:
    """All security tools of this computer by category. Read again only after a package or program folder changed."""
    global _cache
    stamp = _stamp(family)
    if _cache and _cache[0] == stamp:
        return _cache[1]
    there = installed(family)
    tools, data, owned = [], [], set()
    known_packages = {package: (category, program) for category, programs in KNOWN.items() for program, packages in programs.items() for package in (packages or (program,))}
    for name, entry in there.items():
        category, program = known_packages.get(name, (None, name))
        category = entry["category"] or category
        if not category:
            continue
        owned.add(program)
        row = {"name": name, "program": program, "version": entry["version"], "text": entry["text"][:100], "category": category}
        (data if DATA.search(name) or category == "config" else tools).append(row)
    for category, programs in KNOWN.items():
        for program in programs:
            path = None if program in owned else _program(program)
            if path:
                tools.append({"name": program, "program": program, "version": "", "text": "", "category": category, "path": path})
    found = {"tools": sorted(tools, key=lambda tool: (tool["category"], tool["name"])), "data": sorted(data, key=lambda tool: tool["name"])}
    _cache = (stamp, found)
    return found


# ---- What can be installed ----

def search(family: str, word: Any) -> dict[str, Any]:
    """Look a word up in the package databases of this computer."""
    word = " ".join(str(word or "").split())
    if not WORD.fullmatch(word) or word.startswith("-"):
        raise ValueError("Use 2 to 64 letters, digits, spaces and . + - _ @ for the search")
    rows = []
    if family == "arch":
        # Without the group in brackets. pacman takes every word as an expression.
        output = _ask("pacman", "-Ss", "--", *(re.sub(r"([.+])", r"\\\1", part) for part in word.split()))
        for match in re.finditer(r"^(\S+?)/(\S+) (\S+)([^\n]*)\n(?:    ([^\n]*))?", output, re.M):
            repository, name, version, rest, text = match.groups()
            rows.append({"name": name, "version": version, "repository": repository, "text": (text or "")[:160], "installed": "[installed" in rest})
    elif family == "debian":
        for line in _ask("apt-cache", "search", "--", *word.split()).splitlines():
            name, _, text = line.partition(" - ")
            rows.append({"name": name, "text": text[:160]})
    lower = word.lower()
    # The same package can be in two repositories; the first one is installed.
    unique = list({row["name"]: row for row in reversed(rows)}.values())
    unique.sort(key=lambda row: (row["name"] != lower, not row["name"].startswith(lower), lower not in row["name"], row["name"]))
    shown = unique[:MAX_RESULTS]
    if family == "debian" and shown:
        about = _policy([row["name"] for row in shown])
        shown = [{**row, **about[row["name"]]} for row in shown if row["name"] in about]
    return {"results": shown, "total": len(unique)}


def _policy(names: list[str]) -> dict[str, dict[str, Any]]:
    """Version and repository of each package that apt can install or that is installed."""
    found = {}
    for block in re.split(r"^(?=\S+:\n)", _ask("apt-cache", "policy", "--", *names), flags=re.M):
        name, _, rest = block.partition(":\n")
        now, new = re.search(r"^  Installed: (\S+)", rest, re.M), re.search(r"^  Candidate: (\S+)", rest, re.M)
        is_there = bool(now and now[1] != "(none)")
        if is_there or (new and new[1] != "(none)"):
            # "500 http://http.kali.org/kali kali-rolling/main amd64 Packages"
            origin = re.search(r"^ +\d+ (?:https?|file|mirror\S*):\S* (\S+) ", rest, re.M)
            found[name] = {"version": (now if is_there else new)[1], "repository": origin[1] if origin else "", "installed": is_there}
    return found


def _available(family: str, names: list[str]) -> set[str]:
    if not names:
        return set()
    if family == "arch":
        return {block["Name"] for block in _fields(_ask("pacman", "-Si", "--", *names)) if "Name" in block}
    return set(_policy(names))


def database_age(family: str) -> int | None:
    """Days since the list of packages was renewed."""
    try:
        files = list(PACMAN_SYNC.glob("*.db")) if family == "arch" else list(pathlib.Path("/var/lib/apt/lists").glob("*_Packages*"))
        return int((time.time() - max(path.stat().st_mtime for path in files)) // 86400)
    except (OSError, ValueError):
        return None


def plan(family: str, requested: Any, blackarch: bool | None = None) -> dict[str, Any]:
    """One command for all packages that can be installed, and a reason for each of the others."""
    if family not in NAME:
        raise RuntimeError("Packages can be installed only on Arch, BlackArch, Debian and Kali")
    if not isinstance(requested, list) or not requested or len(requested) > MAX_NAMES:
        raise ValueError(f"Choose between 1 and {MAX_NAMES} packages")
    names, left_out = [], []
    for name in dict.fromkeys(str(name)[:200] for name in requested):
        if name in ELSEWHERE:
            left_out.append({"name": name, "reason": "elsewhere", "link": ELSEWHERE[name]})
        elif NAME[family].fullmatch(name):
            names.append(name)
        else:
            left_out.append({"name": name[:64], "reason": "name"})
    there = installed(family)
    already = [name for name in names if name in there]
    wanted = [name for name in names if name not in there]
    available = _available(family, wanted)
    known = {package for programs in KNOWN.values() for program, packages in programs.items() for package in (packages or (program,))}
    for name in wanted:
        if name not in available:
            left_out.append({"name": name, "reason": "repository" if name in known and blackarch is False else "unknown"})
    packages = sorted(name for name in wanted if name in available)
    start = ["sudo", "pacman", "-S", "--needed", "--"] if family == "arch" else ["sudo", "apt", "install", "--"]
    return {"packages": packages, "command": [*start, *packages] if packages else None, "installed": already, "left_out": left_out,
            "renew": "sudo pacman -Syu" if family == "arch" else "sudo apt update", "old": (database_age(family) or 0) >= OLD_DATABASE_DAYS}


# ---- The installation in the terminal of the user ----

# $1 file for the end, $2 last line, then the command. "script" also keeps what the package manager printed, for the
# reason of a failure; a password is never printed.
RUN = r'''end=$1; bye=$2; shift 2
echo "$$" > "$end.pid"
printf '$ %s\n\n' "$*"
if script --version >/dev/null 2>&1; then script -q -e -c "$*" "$end.log"; else "$@"; fi
echo "$?" > "$end.new" && mv "$end.new" "$end"
printf '\n%s ' "$bye"; read -r _'''
# Options that stand before the program, where it is not "-e".
TERMINALS = {"kitty": [], "foot": [], "wezterm": ["start", "--"], "gnome-terminal": ["--"], "ptyxis": ["--"], "kgx": ["--"], "xfce4-terminal": ["-x"]}


def terminal() -> list[str] | None:
    for name in (os.environ.get("TERMINAL", ""), "kitty", "konsole", "x-terminal-emulator"):
        path = shutil.which(name) if name else None
        if path:
            return [path, *TERMINALS.get(pathlib.PurePath(name).name, ["-e"])]
    return None


_running: dict[str, Any] = {}


def install(family: str, requested: Any, folder: pathlib.Path, *, blackarch: bool | None = None, language: str = "tr") -> dict[str, Any]:
    """Open the terminal with the command of plan(). The names were checked against the database there."""
    if state(family).get("state") == "running":
        raise ValueError("An installation is still running in its terminal")
    prepared = plan(family, requested, blackarch)
    if not prepared["command"]:
        raise ValueError("None of these packages can be installed")
    window = terminal()
    if not window:
        raise ValueError("No terminal program was found; copy the command")
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    for old in folder.glob("end*"):
        old.unlink()
    end = folder / "end"
    bye = "Press Enter to close this window." if language == "en" else "Pencereyi kapatmak için Enter'a bas."
    # The output of the terminal must not reach the channel to the browser.
    process = subprocess.Popen([*window, "/bin/sh", "-c", RUN, "kuytu", str(end), bye, *prepared["command"]], cwd=pathlib.Path.home(),
                               stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
    _running.clear()
    _running.update(process=process, end=end, packages=prepared["packages"], at=time.time())
    return {**prepared, "state": "running"}


def _reason(log: pathlib.Path) -> dict[str, str]:
    """The last thing the package manager complained about."""
    try:
        text = re.sub(r"\x1b\[[0-9;?]*[ -/]*[@-~]", "", log.read_bytes()[-200000:].decode("utf-8", "replace")).replace("\r", "\n")
    except OSError:
        return {}
    lines = [line.strip() for line in text.splitlines() if re.match(r"\s*(error|hata|E|H|sudo): ", line)]
    return {"message": lines[-1][:300] if lines else "", "outdated": bool(re.search(r"\b404\b", text))}


def state(family: str) -> dict[str, Any]:
    """Whether the terminal still works, and afterwards which packages are there now."""
    if not _running:
        return {"state": "none"}
    end, process = _running["end"], _running["process"]
    code = None
    if end.exists():
        code = int(end.read_text().strip() or 1)
    else:
        # Some terminals hand the window to another process and end at once, so the shell inside counts.
        try:
            shell = int(end.with_name("end.pid").read_text())
            alive = pathlib.Path(f"/proc/{shell}").exists()
        except (OSError, ValueError):
            alive = time.time() - _running["at"] < 15 and process.poll() in (None, 0)
        if alive:
            return {"state": "running", "packages": _running["packages"]}
        if end.exists():
            return state(family)
    process.poll()
    there = installed(family)
    done = [{"name": name, "version": there[name]["version"]} for name in _running["packages"] if name in there]
    failed = [name for name in _running["packages"] if name not in there]
    return {"state": "done", "code": code, "closed": code is None, "started": end.with_name("end.pid").exists(), "installed": done, "failed": failed,
            "renew": "sudo pacman -Syu" if family == "arch" else "sudo apt update", **_reason(end.with_name("end.log"))}


# ---- The commands of the panel ----

def _home(daemon: KuytuDaemon, params: dict[str, Any]) -> dict[str, Any]:
    inventory = daemon.tools_inventory()
    family = inventory["family"]
    found = detect(family)
    return {"family": family, "distro": inventory["distro"], "supported": inventory["supported"], "blackarch": inventory["blackarch_repo_configured"], **found,
            "missing": [{"name": tool["package"] or tool["id"], "text": tool["category"], "link": ELSEWHERE.get(tool["id"])} for tool in inventory["tools"] if not tool["installed"]],
            "options": RESULT_OPTIONS, "install": state(family)}


def _of(daemon: KuytuDaemon) -> tuple[str, bool | None]:
    inventory = daemon.tools_inventory()
    return inventory["family"], inventory["blackarch_repo_configured"]


def _install(daemon: KuytuDaemon, params: dict[str, Any]) -> dict[str, Any]:
    family, blackarch = _of(daemon)
    started = install(family, params.get("packages"), daemon.state_dir / "install", blackarch=blackarch, language=str(params.get("language")))
    daemon._audit("packages_install", packages=started["packages"])
    return started


def _plan(daemon: KuytuDaemon, params: dict[str, Any]) -> dict[str, Any]:
    family, blackarch = _of(daemon)
    return plan(family, params.get("packages"), blackarch)


COMMANDS = {
    "packages_home": _home, "packages_plan": _plan, "packages_install": _install,
    "packages_search": lambda daemon, params: search(_of(daemon)[0], params.get("word")),
    "packages_state": lambda daemon, params: state(_of(daemon)[0]),
}
