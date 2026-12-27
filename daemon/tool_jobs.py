# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Which installed tools Kuytu starts itself, and with exactly which arguments.

The user chooses a tool, a target, one of the fixed speed levels, and for Nmap
optionally a validated port list; arbitrary flags are never accepted. The daemon
checks the target against the scope before it builds a command. Tools that guess
passwords or exploit a finding are left out on purpose: the panel only shows an
example for those.
"""

from __future__ import annotations

import ipaddress
import re
import shlex
from typing import NamedTuple

# Common services; the port of the target URL is added.
PORTS = (
    "21-23,25,53,80,81,110,111,135,139,143,389,443,445,465,587,636,993,995,1433,1521,2049,2375,"
    "3000,3306,3389,5000,5432,5601,5900,5985,6379,6443,8000,8008,8080,8081,8443,8888,9000,9090,"
    "9200,9443,11211,15672,27017"
)

SPEEDS = ("careful", "normal", "fast")
NMAP_RATES = {"careful": "50", "normal": "300", "fast": "2000"}
WHATWEB_SPEEDS = {
    "careful": ("--aggression=1", "--max-threads=2"),
    "normal": ("--aggression=3", "--max-threads=10"),
    "fast": ("--aggression=3", "--max-threads=25"),
}
MAX_PORT_TEXT_LEN = 1000
MAX_PORT_PARTS = 200


class Target(NamedTuple):
    url: str
    scheme: str
    host: str
    port: int
    address: str


class ToolPolicy(NamedTuple):
    version: tuple[str, ...]  # arguments that only print something
    minutes: int
    needs: str = ""  # "https" or "domain"


POLICIES = {
    "nmap": ToolPolicy(("--version",), 20),
    "whatweb": ToolPolicy(("--version",), 5),
    "nikto": ToolPolicy(("-Version",), 25),
    "sslscan": ToolPolicy(("--version",), 5, "https"),
    "subfinder": ToolPolicy(("-version", "-duc"), 10, "domain"),
    "httpx": ToolPolicy(("-version",), 10),
    "dnsx": ToolPolicy(("-version",), 5, "domain"),
    "testssl": ToolPolicy(("--version",), 15, "https"),
    "wafw00f": ToolPolicy(("--version",), 5),
    "katana": ToolPolicy(("-version",), 10),
    "whois": ToolPolicy(("--version",), 3),
    "dig": ToolPolicy(("-v",), 3, "domain"),
}

# Runs a tool on another computer. The tool must not outlive the job: when the connection ends,
# the input of this script ends too, and the watcher stops the tool.
REMOTE_SCRIPT = '''exec 3<&0
{command} </dev/null &
tool=$!
{{ cat <&3; kill "$tool"; }} >/dev/null 2>&1 &
watcher=$!
wait "$tool"
code=$?
kill "$watcher" 2>/dev/null
exit "$code"'''

# Programs with a window of their own. They start without a target.
WINDOW_TOOLS = ("wireshark", "burpsuite", "zaproxy")


def _is_ip(host: str) -> bool:
    try:
        ipaddress.ip_address(host)
        return True
    except ValueError:
        return False


def program(path: str) -> list[str]:
    """Return how to start the installed tool at path."""
    try:
        with open(path, "rb") as file:
            wrapper = file.read(500)
    except OSError:
        return [path]
    # BlackArch starts WhatWeb 0.6.4 through Bundler with a gem folder that its package lacks.
    # The script itself runs with the gems of the system.
    if b"cd /usr/share/whatweb\nexec bundle exec ruby whatweb" in wrapper:
        return ["/usr/bin/ruby", "/usr/share/whatweb/whatweb"]
    return [path]


def remote_command(command: list[str]) -> str:
    """Return the text that ssh hands to the login shell of the other computer."""
    return "exec sh -c " + shlex.quote(REMOTE_SCRIPT.format(command=shlex.join(command)))


def parse_ports(text: str) -> str:
    """Validate and normalize a user-supplied port list for Nmap."""
    if not isinstance(text, str):
        raise ValueError("Port list must be a string")
    if len(text) > MAX_PORT_TEXT_LEN:
        raise ValueError(f"Port list is too long (at most {MAX_PORT_TEXT_LEN} characters)")
    cleaned = text.strip()
    if not cleaned:
        return ""
    if cleaned.lower() == "all":
        return "1-65535"
    if not re.fullmatch(r"[0-9,\-\s]+", cleaned, re.ASCII):
        raise ValueError("Port list may only contain digits, hyphens, commas, spaces, or 'all'")
    parts = [part for part in re.split(r"[\s,]+", cleaned, flags=re.ASCII) if part]
    if not parts:
        raise ValueError("Port list contains no ports")
    if len(parts) > MAX_PORT_PARTS:
        raise ValueError(f"Port list has too many entries (at most {MAX_PORT_PARTS})")
    normalized: list[str] = []
    for part in parts:
        match = re.fullmatch(r"([0-9]+)(?:-([0-9]+))?", part)
        if not match:
            raise ValueError(f"Invalid port entry: {part}")
        start = int(match.group(1))
        end = int(match.group(2)) if match.group(2) is not None else start
        if not (1 <= start <= 65535 and 1 <= end <= 65535):
            raise ValueError("Ports must be between 1 and 65535")
        if start > end:
            raise ValueError(f"Port range start must not exceed end: {start}-{end}")
        normalized.append(str(start) if start == end else f"{start}-{end}")
    return ",".join(dict.fromkeys(normalized))


def _covers_port(spec: str, port: int) -> bool:
    for part in spec.split(","):
        if "-" in part:
            start, end = part.split("-", 1)
            if int(start) <= port <= int(end):
                return True
        elif int(part) == port:
            return True
    return False


def job_minutes(tool: str, ports: str = "") -> int:
    """Return the time limit in minutes for a tool run."""
    if tool == "nmap" and isinstance(ports, str) and ports.strip():
        return 120
    return POLICIES[tool].minutes


def build_command(tool: str, target: Target, speed: str = "careful", ports: str = "") -> list[str]:
    """Return the arguments after the program name; raise ValueError if inputs do not fit."""
    policy = POLICIES[tool]
    if not isinstance(speed, str) or speed not in SPEEDS:
        raise ValueError("Scan speed must be careful, normal or fast")
    if not isinstance(ports, str):
        raise ValueError("Port list must be a string")
    if ports.strip() and tool != "nmap":
        raise ValueError("Custom ports are only supported for nmap")
    custom_ports = parse_ports(ports) if tool == "nmap" else ""
    if policy.needs == "https" and target.scheme != "https":
        raise ValueError(f"{tool} needs an https:// target")
    if policy.needs == "domain" and _is_ip(target.host):
        raise ValueError(f"{tool} needs a domain name, not an IP address")
    ipv6 = ":" in target.address
    if tool == "nmap":
        # A connect scan needs no root rights. The checked address is scanned, not the name.
        if custom_ports:
            port_arg = custom_ports if _covers_port(custom_ports, target.port) else f"{custom_ports},{target.port}"
        else:
            default_ports = [part for part in PORTS.split(",") if part != str(target.port)]
            port_arg = ",".join([*default_ports, str(target.port)])
        return ["-sT", "-sV", "-Pn", "-n", "--max-rate", NMAP_RATES[speed], "--max-retries", "2",
                "-p", port_arg, *(["-6"] if ipv6 else []), target.address]
    if tool == "whatweb":
        # shortcut: WhatWeb and Nikto look the name up again after the check; pass the checked
        # address once both can set the TLS name themselves.
        aggression, threads = WHATWEB_SPEEDS[speed]
        return ["--no-errors", "--color=never", aggression, "--follow-redirect=never",
                threads, target.url]
    if tool == "nikto":
        # Tuning "x6" runs everything except denial-of-service tests.
        return ["-host", target.host, "-port", str(target.port),
                "-ssl" if target.scheme == "https" else "-nossl",
                "-Tuning", "x6", "-nocheck", "-ask", "no", "-nointeractive", "-timeout", "5", "-maxtime", "20m"]
    if tool == "sslscan":
        address = f"[{target.address}]" if ipv6 else target.address
        return ["--no-colour", f"--sni-name={target.host}", f"{address}:{target.port}"]
    if tool == "httpx":
        rate = {"careful": "20", "normal": "60", "fast": "150"}[speed]
        return ["-silent", "-no-color", "-status-code", "-title", "-tech-detect",
                "-web-server", "-cdn", "-rl", rate, "-u", target.url]
    if tool == "dnsx":
        return ["-silent", "-no-color", "-a", "-aaaa", "-cname", "-mx", "-txt", "-ns", "-caa",
                "-resp", "-d", target.host]
    if tool == "testssl":
        return ["--color", "0", "--quiet", "--fast", f"{target.host}:{target.port}"]
    if tool == "wafw00f":
        return [target.url]
    if tool == "katana":
        depth = {"careful": "1", "normal": "2", "fast": "3"}[speed]
        return ["-u", target.url, "-d", depth, "-jc", "-silent", "-nc"]
    if tool == "whois":
        return [target.host]
    if tool == "dig":
        return ["+noall", "+answer", target.host, "ANY"]
    # Subfinder asks public sources about the domain and sends nothing to the target.
    return ["-d", target.host, "-silent", "-duc", "-timeout", "20", "-max-time", "8"]
