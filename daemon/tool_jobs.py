# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Which installed tools Kuytu starts itself, and with exactly which arguments.

The user chooses a tool and a target, never an argument. The daemon checks the
target against the scope and the authorization record before it builds a command.
Tools that guess passwords or exploit a finding are left out on purpose: the panel
only shows an example for those.
"""

from __future__ import annotations

import ipaddress
import shlex
from typing import NamedTuple

# Common services; the port of the target URL is added.
PORTS = (
    "21-23,25,53,80,81,110,111,135,139,143,389,443,445,465,587,636,993,995,1433,1521,2049,2375,"
    "3000,3306,3389,5000,5432,5601,5900,5985,6379,6443,8000,8008,8080,8081,8443,8888,9000,9090,"
    "9200,9443,11211,15672,27017"
)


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


def build_command(tool: str, target: Target) -> list[str]:
    """Return the arguments after the program name; raise ValueError if the target does not fit."""
    policy = POLICIES[tool]
    if policy.needs == "https" and target.scheme != "https":
        raise ValueError(f"{tool} needs an https:// target")
    if policy.needs == "domain" and _is_ip(target.host):
        raise ValueError(f"{tool} needs a domain name, not an IP address")
    ipv6 = ":" in target.address
    if tool == "nmap":
        # A connect scan needs no root rights. The checked address is scanned, not the name.
        ports = [part for part in PORTS.split(",") if part != str(target.port)]
        return ["-sT", "-sV", "-Pn", "-n", "--max-rate", "50", "--max-retries", "2",
                "-p", ",".join([*ports, str(target.port)]), *(["-6"] if ipv6 else []), target.address]
    if tool == "whatweb":
        # shortcut: WhatWeb and Nikto look the name up again after the check; pass the checked
        # address once both can set the TLS name themselves.
        return ["--no-errors", "--color=never", "--aggression=1", "--follow-redirect=never",
                "--max-threads=2", target.url]
    if tool == "nikto":
        # Tuning "x6" runs everything except denial-of-service tests.
        return ["-host", target.host, "-port", str(target.port),
                "-ssl" if target.scheme == "https" else "-nossl",
                "-Tuning", "x6", "-nocheck", "-ask", "no", "-nointeractive", "-timeout", "5", "-maxtime", "20m"]
    if tool == "sslscan":
        address = f"[{target.address}]" if ipv6 else target.address
        return ["--no-colour", f"--sni-name={target.host}", f"{address}:{target.port}"]
    # Subfinder asks public sources about the domain and sends nothing to the target.
    return ["-d", target.host, "-silent", "-duc", "-timeout", "20", "-max-time", "8"]
