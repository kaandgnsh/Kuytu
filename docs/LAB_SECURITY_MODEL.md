# Practice targets: security model

The Security Tools panel can run reviewed practice targets, which are deliberately weak applications, in Docker on this computer. These limits hold the weak application, not you: they keep an application that anybody can break into away from this computer and the internet. They do not apply to your own tools, targets or client jobs.

This document says which limits apply, where they are enforced, and what they do not cover.

## 1. What Kuytu enforces

| Limit | Where |
|---|---|
| Only an image from the reviewed catalogue, named by its SHA-256 digest | `daemon/lab_images.py` refuses tags and incomplete records; the container starts with `--pull=never` |
| No download or start without a click on that target | `lab_target_download`, `lab_target_start`; opening the panel only reads |
| Only a local Docker socket | `_local_docker_context` refuses TCP and SSH contexts, and every lab command names the checked context |
| No internet access | The network `kuytu-lab` is created with `--internal`; a network with that name and without the Kuytu label is refused |
| No published port, no host network, no host folder, no Docker socket | The command contains none of them |
| No Linux capability, `no-new-privileges`, default seccomp profile | `--cap-drop ALL`, `--security-opt no-new-privileges` |
| Read-only root file system | `--read-only`; the folders that the application must write are anonymous volumes, and `/tmp` is a 64 MB tmpfs with `noexec` |
| Limited memory, CPU, processes and log size | 768 MB without swap, 1.5 CPUs, 200 processes, 5 MB of log |
| Enough free memory | The start is refused when less than the limit plus 512 MB is free |
| No automatic restart, nothing left behind | `--rm` deletes the container and its volumes; the target stops when the browser closes |
| Only containers that Kuytu started are stopped | Name, label and image must match |

Docker can ignore an option that a system does not support. After the start Kuytu therefore reads the settings back, and stops the target if one of them is missing.

## 2. Measured, not only configured

Measured on 2026-12-24 with OWASP Juice Shop 20.5.0, Docker 29 and Linux 7.3 (CachyOS):

- From inside the container `1.1.1.1` could not be reached, names were not resolved, and the gateway address of the host did not answer.
- The host reached the application at the address of the container.
- The application used about 180 MB of memory and 11 processes.

This is one computer. Whether a container can reach services of the host through the bridge depends on the firewall of that host; Kuytu does not change the firewall.

## 3. Trust in an image

An entry needs the upstream project, the publisher, the licence, the digest, the review date and a text that says what was checked. Juice Shop is the only entry. Its build record names the commit of the release tag and the release run of the project on GitHub, and both agree. The record is **not signed**, so it proves as much as the accounts of the publisher.

To change a version, repeat these checks and edit `daemon/lab_image_catalog.json`. Kuytu never looks for a newer tag by itself.

There is no Kali or BlackArch image in the catalogue. Tools run from the installation of the user; see [SECURITY_TOOLS.md](SECURITY_TOOLS.md).

## 4. A practice target is not an exception

A target in the lab network passes the same checks as any other: pentest mode and the list of allowed targets. **Add as target** only fills in the list. Nuclei uses the host network for lab addresses, because the bridge network cannot reach `kuytu-lab`.

## 5. Not covered

- A weakness in the kernel or in Docker itself. A container is not a virtual machine, and membership in the `docker` group is as good as root.
- Disk quotas: the anonymous volumes have no size limit of their own.
- A time limit: a target runs until it is stopped or the browser closes. If the daemon is killed, the container keeps running; the panel shows it and can stop it.
- An independent review of these limits.
