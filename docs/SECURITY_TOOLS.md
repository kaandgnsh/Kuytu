# Kuytu Security Tools

## Open the panel

The bug button in the toolbar opens the security panel beside a page. The main menu and Settings > Cyber security lead to it as well. The setup card lists what is missing before a test: allowed targets, the permission record, the traffic capture and the HTTPS certificate. The certificate exists after the first capture; install it with **Set up** and restart the pentest mode. Capture, Repeater and scans work only in pentest mode. The tools tab works in every mode.

## Supported environments

The local daemon detects Linux distribution metadata from `/etc/os-release` and selects a package-manager family:

- **Kali / Debian / Ubuntu:** APT.
- **BlackArch / Arch / CachyOS / Manjaro:** Pacman.
- Other distributions: read-only binary discovery remains available; no package command is proposed.

This is detection and command planning, not a promise that every package name exists in every derivative. Package names have separate Debian/Arch overrides for known differences (including Metasploit and DNS utilities). On Arch derivatives Kuytu checks whether a `[blackarch]` section is enabled in `/etc/pacman.conf`; if not, the panel warns that BlackArch-only packages may not resolve. Kuytu does not add repositories, import keys, refresh package databases, invoke sudo, or run a package manager automatically. The user reviews and runs any suggested package command.

## Tool catalogue

The panel discovers installed binaries for network discovery (Nmap, Masscan), packet analysis (Wireshark, tcpdump), web testing (Burp Suite, OWASP ZAP, FFUF, Gobuster, SQLmap, Nikto, WhatWeb), authentication and offline hash auditing (Hydra, John the Ripper, Hashcat), validation and vulnerability checks (Metasploit, Nuclei, Greenbone), TLS/DNS/OSINT (sslscan, testssl.sh, dig, whois, Amass, Subfinder), malware scanning (ClamAV), and isolated runtime support (Docker).

Availability is based on executable discovery in PATH. Where the local dpkg or pacman database has a matching installed package, Kuytu also displays that package's installed version; manually installed binaries without package metadata are shown without a version. A missing binary does not imply the package is available in the configured repositories. Actual binary self-reported version compatibility, GUI launch and service lifecycle remain future work.

## Remote Kali / BlackArch inventory over SSH

The Tools panel can inspect a remote Linux environment through a host alias already defined in the user's `~/.ssh/config`. The local daemon invokes OpenSSH with `BatchMode=yes`, `StrictHostKeyChecking=yes`, a short connection timeout and forwarding disabled. Host aliases are restricted to simple characters; credentials and private keys are never collected or persisted by Kuytu. The remote command is fixed and read-only: it reads `/etc/os-release` and checks whether curated executable names are present in PATH. It does not install packages, launch scanners, execute user-supplied shell text, or create a persistent session.

Example SSH config entry (replace the documentation IP and key path with your own values):

```sshconfig
Host kali-lab
    HostName 192.0.2.10
    User kali
    IdentityFile ~/.ssh/kali_lab_ed25519
    IdentitiesOnly yes
```

Before using the panel, connect once with `ssh kali-lab` and verify the displayed host-key fingerprint against the VM console or another trusted channel. Do not accept an unexpected host-key change.

This is an SSH inventory probe, not a VM manager or interactive remote shell. The user must provision the Kali/BlackArch VM, configure SSH access and verify its host key independently. Remote package installation and remote tool execution remain disabled.

## Tool Assistant

The Tools panel includes a curated helper for Nmap, Masscan, Wireshark, Burp Suite, ZAP, Metasploit, FFUF, Gobuster, SQLmap, Nuclei, Nikto, WhatWeb, SSLScan, testssl.sh, John the Ripper, Hashcat, dig, WHOIS, Amass, Subfinder, Greenbone, ClamAV, tcpdump, Docker and Hydra. It returns short usage notes and a copyable argument-array preview; it never invokes a shell or launches a tool. Network-active examples are pinned to loopback lab services. Masscan is deliberately limited to a help-only preview because it is not a suitable loopback scanner. Passive OSINT examples use the reserved example.com domain. Offline hash examples use explicit local file placeholders and warn that only owned or explicitly authorised hashes may be audited. GUI and console previews do not launch the application. Local file and packet-capture examples are also previews only.

The helper is deliberately a curated starting point, not a complete man-page replacement. It does not yet validate installed versions, dynamically inspect each tool's capabilities, execute jobs, or supervise cancellation and output.

## Scan Center

Scan Center runs the official Nuclei image in Docker. It needs pentest mode, an enabled scope list and an engagement record that is valid today. The first scan downloads the image and the public templates into `nuclei/` under the Kuytu data directory; later scans reuse them. The container runs as the current user, at 20 requests per second with 10 at a time, and leaves out templates tagged DoS, fuzz or intrusive. For a loopback target it uses the host network; otherwise the bridge network. Findings are imported into the Findings list. Verify them by hand. Nuclei ends without an error when a target does not answer; the panel names such targets, because an empty result says nothing about them. A firewall that blocks containers from this computer causes this for its own network addresses; use `127.0.0.1` instead.

A tool that stops idle containers can end a scan early. Exclude containers whose name starts with `kuytu-` in such a tool.

## Access test

The access test looks for missing access checks (broken access control). Sign in to each role in its own container and browse through the capture proxy. The traffic list names the container of each request. Open a request that succeeded, choose the roles and start the test.

Kuytu repeats the request once for each role and once without a session, then compares each answer with the original one:

| Result | Meaning |
|---|---|
| Got the same answer | 95% or more of the words match. An access check may be missing; Kuytu adds a finding. |
| Got a similar answer | 60–95% match. Compare it by hand. |
| Got a different answer | Less than 60% match. |
| Access denied | Any answer other than 2xx, such as a redirect to the sign-in page. |
| Server error | 5xx. The result is unclear. |

The cookies of a role come from its container. Token headers (`Authorization`, `X-Api-Key`, `X-Auth-Token`) come from the latest captured request of that container to the same host. Anti-CSRF tokens in a request body are sent unchanged, so a role can be refused for that reason alone.

The limits are those of Repeater: pentest mode, an enabled scope list and a valid engagement record. A method other than GET, HEAD or OPTIONS needs a confirmation each time, because it runs on the target once for each role.

Only the proxy of Kuytu learns the container name. The browser sends it in `Proxy-Authorization`, and the proxy removes it before the request leaves the computer. Burp, ZAP, Caido and other proxies never get it.

## Hydra Lab Helper

The current helper is deliberately a **command preview only**. It accepts loopback addresses only (`127.0.0.1`, `::1`, `localhost`), a bounded service allowlist and a valid port. It inserts placeholders for the lab username and wordlist; the HTTP POST form option also includes an editable sample login path, form fields and failure marker. It never executes Hydra. It is intended for an isolated local training target, not real accounts or external hosts.

The helper is not a credential testing engine. For approved engagement work, use the separate authorization record and scope controls already enforced by Scan Center and Repeater; those controls do not turn this loopback helper into a remote password-guessing interface.

## Next engineering gates

- [x] Add distro-specific package overrides for known Debian/Arch package-name differences.
- [x] Detect a configured BlackArch repository and warn when it is absent.
- [x] Add strict, read-only SSH inventory for configured Kali/BlackArch hosts.
- [ ] Validate the full catalogue against live Kali and BlackArch repositories.
- [x] Read installed package versions from local dpkg/pacman databases without invoking external commands.
- [ ] Add safe GUI launch adapters and lifecycle supervision for supported tools.
- [ ] Add VM/container lab profiles with explicit network isolation.
- [ ] Add structured job output, cancellation and audit logs.
- [x] Add curated tool-specific usage guidance and loopback-only network command previews.
- [ ] Add tool-specific authorization policies before any active tool can run.
- [x] Runtime-test Native Messaging on an Arch-based system.
- [ ] Runtime-test Native Messaging on Kali and BlackArch.

No tool is considered runtime-integrated merely because it appears in the catalogue.


## Kuytu-managed isolated lab network

The Security Tools panel can create, inspect and remove a dedicated Docker bridge network named `kuytu-lab`. Creation uses Docker's `--internal` flag, so the network has no external network connectivity. Kuytu labels the network with `io.kuytu.managed=true` and verifies both that label and the Docker `Internal` property before allowing removal. A same-named network without both properties is never adopted or removed. Removal is refused while containers remain attached; the operator must stop and detach them explicitly.

This is a network foundation only. It does not pull images, create containers, mount host paths, expose ports, or start vulnerable targets. Container lifecycle, lab templates, resource quotas and per-container audit logs remain future work. Docker daemon access is controlled by the host operating system; membership in the Docker group is effectively privileged and should be treated accordingly.


## Container laboratory security boundary

The current `kuytu-lab` feature manages an empty Docker internal network only. It does not yet create or run Kali/BlackArch containers and must not be described as a complete sandbox. Docker's `--internal` network option blocks ordinary external routing, but it is not by itself proof that a container cannot reach host services through bridge/gateway paths. Host firewall enforcement, hardened container settings, immutable image verification, resource quotas, lifecycle supervision and Scope/engagement integration are still required before launching any lab image. The full implementation contract is in [LAB_SECURITY_MODEL.md](LAB_SECURITY_MODEL.md).


## Docker environment preflight

The Security Tools panel can run a read-only `docker info --format` inspection and display the daemon/server version, kernel, storage driver, cgroup configuration, and whether Docker reports rootless, seccomp and AppArmor security options. It does not change daemon settings, pull images, or create/start containers. Missing indicators are shown as review warnings, not as proof that the host is insecure: distributions may enforce other controls, and Docker's reported options are not a complete security audit. A successful preflight does not certify container isolation or make the current lab network a sandbox. Mock-based regression tests cover the parser, warning cases, missing Docker CLI and UI wiring.

The lab network controls and host preflight now refuse Docker contexts whose endpoint is not a local Unix socket. Commands are pinned to the verified context with `--context`, so a configured SSH/TCP Docker context is not silently used for Kuytu lab operations.


## Kuytu lab image catalogue (metadata foundation)

The daemon exposes a read-only catalogue status command backed by `daemon/lab_image_catalog.json`. The catalogue currently contains **zero approved images** on purpose: no Kali or BlackArch digest and publisher-provenance record has been independently verified for this release. Kuytu does not guess digests or treat mutable tags such as `:latest` as trusted identities.

The offline validator rejects mutable tags, malformed/non-pinned references, unsupported architectures, missing publisher/digest verification flags, non-HTTPS source URLs and invalid review dates. A passing record is still marked `launchable: false`; image pull and container execution remain disabled. The validator makes no network request and does not itself prove that the recorded evidence is genuine. A human review process and independently reproducible provenance verification are still required before adding an entry.
