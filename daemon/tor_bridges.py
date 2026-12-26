"""Tor bridges: checks the lines of the user and writes the settings for Tor.

A bridge is an entrance to the Tor network that is not in the public list. A transport program
makes the traffic look like something else. This is for browsing only; the security tools never
use it.
"""
import ipaddress
import os
import re
import shutil

# The line of the Tor Project for its Snowflake service. The address is a placeholder; the way in is
# the `url`. Copied on 2026-12-25 from
# https://support.torproject.org/little-t-tor/circumvention/using-bridges/
SNOWFLAKE = (
    "snowflake 192.0.2.3:80 2B280B23E1107BB62ABFC40DDCC8824814F80A72 "
    "fingerprint=2B280B23E1107BB62ABFC40DDCC8824814F80A72 url=https://1098762253.rsc.cdn77.org "
    "front=www.phpmyadmin.net,cdn.zk.mk "
    "ice=stun:stun.antisip.com:3478,stun:stun.epygi.com:3478,stun:stun.uls.co.za:3478,"
    "stun:stun.voipgate.com:3478,stun:stun.mixvoip.com:3478,stun:stun.nextcloud.com:3478,"
    "stun:stun.bethesda.net:3478,stun:stun.nextcloud.com:443 utls-imitate=hellorandomizedalpn"
)
# Transport -> the programs that speak it, and the argument without which it cannot work.
TRANSPORTS = {
    "obfs4": (("lyrebird", "obfs4proxy"), "cert"),
    "snowflake": (("snowflake-client", "snowflake-pt-client", "lyrebird"), "url"),
    "webtunnel": (("lyrebird", "webtunnel-client"), "url"),
}
MAX_LINES = 50
# Tor hands the arguments to the transport as the user name and password of SOCKS5.
MAX_ARGUMENTS = 510


class BridgeError(ValueError):
    """A line that is not a bridge. `reason` names the message for the user."""

    def __init__(self, line: int, reason: str) -> None:
        super().__init__(f"bridge line {line}: {reason}")
        self.line = line
        self.reason = reason


def _parse_line(number: int, line: str) -> tuple[str | None, str]:
    # A quote, a backslash, "#" or a control character would change the meaning of the settings file.
    if not re.fullmatch(r"[\x20\x21\x24-\x5b\x5d-\x7e]+", line):
        raise BridgeError(number, "characters")
    words = line.split()
    if words[0].lower() == "bridge":
        words.pop(0)
    transport = None
    if words and re.fullmatch(r"[A-Za-z][A-Za-z0-9_]*", words[0]):
        transport = words.pop(0).lower()
        if transport not in TRANSPORTS:
            raise BridgeError(number, "transport")
    match = re.fullmatch(r"(\[[0-9A-Fa-f:.]+\]|[0-9.]+):(\d{1,5})", words.pop(0) if words else "")
    try:
        address = ipaddress.ip_address(match[1].strip("[]"))
        port = int(match[2])
    except (TypeError, ValueError):
        raise BridgeError(number, "address") from None
    if not 1 <= port <= 65535 or address.is_unspecified or address.is_multicast:
        raise BridgeError(number, "address")
    result = [f"[{address}]:{port}" if address.version == 6 else f"{address}:{port}"]
    if words and "=" not in words[0]:
        if not re.fullmatch(r"[0-9A-Fa-f]{40}", words[0]):
            raise BridgeError(number, "fingerprint")
        result.append(words.pop(0).upper())
    if any(not re.fullmatch(r"[A-Za-z0-9_-]+=.+", word) for word in words) or (words and not transport):
        raise BridgeError(number, "arguments")
    if transport and TRANSPORTS[transport][1] not in {word.split("=", 1)[0] for word in words}:
        raise BridgeError(number, "arguments")
    if len(";".join(words)) > MAX_ARGUMENTS:
        raise BridgeError(number, "arguments")
    return transport, " ".join([*([transport] if transport else []), *result, *words])


def parse(text: str) -> list[tuple[str | None, str]]:
    """Return (transport, line) for every bridge in the text of the user, without repeats."""
    bridges: dict[str, str | None] = {}
    for number, raw in enumerate(str(text).splitlines(), 1):
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        transport, clean = _parse_line(number, line)
        bridges[clean] = transport
        if len(bridges) > MAX_LINES:
            raise BridgeError(number, "count")
    if not bridges:
        raise BridgeError(0, "empty")
    return [(transport, line) for line, transport in bridges.items()]


def bridges_for(settings: dict) -> list[tuple[str | None, str]]:
    """`settings` comes from the add-on: {"mode": "snowflake"} or {"mode": "own", "lines": text}."""
    if settings.get("mode") == "snowflake":
        return parse(SNOWFLAKE)
    if settings.get("mode") == "own":
        return parse(settings.get("lines", ""))
    raise ValueError("unknown bridge mode")


def find_programs(bridges: list[tuple[str | None, str]]) -> tuple[dict[str, str], list[str]]:
    """Return the program of each transport, and the transports that have none."""
    found, missing = {}, []
    bad = r'[\s"#]' if os.name == "nt" else r'[\s"#\\]'
    for transport in sorted({name for name, _line in bridges if name}):
        paths = (shutil.which(name) for name in TRANSPORTS[transport][0])
        # Tor splits the command at spaces.
        path = next((path for path in paths if path and not re.search(bad, path)), None)
        if path:
            found[transport] = path.replace("\\", "/") if os.name == "nt" else path
        else:
            missing.append(transport)
    return found, missing


def torrc(bridges: list[tuple[str | None, str]], programs: dict[str, str]) -> str:
    return "".join([
        "UseBridges 1\n",
        *(f"ClientTransportPlugin {transport} exec {path}\n" for transport, path in programs.items()),
        *(f"Bridge {line}\n" for _transport, line in bridges),
    ])
