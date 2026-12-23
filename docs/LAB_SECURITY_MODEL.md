# Kuytu Lab Container Security Contract

> Status: design contract. This document does not claim that container creation, execution, image verification, or runtime isolation has been implemented. The current implementation only creates and manages the empty `kuytu-lab` Docker network.

## 1. Non-negotiable defaults

Every future Kuytu-managed lab container must be created with an explicit, reviewed profile. The daemon must reject a request if any required isolation setting cannot be applied or verified.

- No `--privileged`, host PID/IPC/network namespaces, host devices, Docker socket, or container-runtime socket.
- No host bind mounts by default. A future file-import feature must use a dedicated, user-approved staging directory with read-only access and strict path validation.
- Attach only to the verified Kuytu-managed `kuytu-lab` internal network. Never attach a lab container to the default bridge or another network.
- Publish no ports. Access, if later implemented, must use a narrowly scoped loopback-only proxy and explicit per-lab port mapping; never bind to all host interfaces.
- Drop all Linux capabilities first. Add a capability only when a documented tool requirement exists and the user approves that profile.
- Set `no-new-privileges`, use the runtime's default seccomp profile, and apply AppArmor/SELinux confinement when available. Missing mandatory controls must fail closed rather than silently weakening isolation.
- Use a non-root container user where the image supports it. Do not compensate for a broken image by enabling privileged mode.
- Make the root filesystem read-only. Provide bounded, ephemeral tmpfs locations only where required.
- Set explicit memory, CPU, PID, file-descriptor and log-size limits. Never infer limits from unlimited host capacity.
- Disable automatic restart. Kuytu owns the lifecycle and must be able to stop the process.
- Never execute user-provided shell strings. Container entrypoints, arguments and environment variables must come from a typed, allowlisted profile.

## 2. Image trust and supply chain

A display name or mutable tag is not an image identity.

1. Maintain a small reviewed catalogue with the upstream project, official image namespace, supported architecture, purpose, licence, publication source and review date.
2. Resolve every catalogue entry to an immutable OCI digest. Do not invent, guess, or silently refresh digests.
3. Verify the digest and the image's publisher/provenance using a documented verification mechanism before allowing it into the catalogue. Record what was verified and what could not be verified.
4. Do not pull images during application startup, status checks, or merely by opening the Security Tools panel.
5. Pull only after an explicit user action that displays the image, digest, download size when known, publisher and trust status.
6. Do not run an image whose digest differs from the approved catalogue entry. A tag update must go through catalogue review.
7. Prefer minimal, maintained images. Reject images with unknown provenance, unsupported architecture, or no clear maintenance owner.
8. Image removal must be limited to images explicitly imported or pulled by Kuytu and must refuse removal while containers reference them.

A local image that is not in the reviewed catalogue may be shown as untrusted inventory, but must not be launched as a Kuytu-managed lab profile.

## 3. Network boundaries

**Docker context selection:** before any lab network inspection, creation, removal or host preflight, Kuytu must inspect the selected Docker context endpoint. Only a local `unix://` endpoint is accepted, and each operation must pass the verified context explicitly with `--context`. Remote TCP/SSH endpoints are refused. This avoids silently applying local-lab actions to a remote Docker host; it does not replace host firewall isolation.


The existing `kuytu-lab` network uses Docker's `--internal` option and a Kuytu ownership label. This is a useful baseline, not a complete host-isolation guarantee.

- Before every create/start operation, inspect the network and verify its exact name, ownership label, `Internal=true`, and expected driver.
- Reject a missing, renamed, externally connected, or unowned network. Never auto-adopt a same-named network.
- Do not attach a second network, configure a gateway, publish ports, or enable host networking.
- Treat host services reachable through bridge/gateway paths as a separate threat. The host firewall must deny lab-subnet access to host services except explicitly approved Kuytu endpoints.
- Do not assume that `--internal` blocks access to every service on the host or to the Docker API.
- No DNS forwarding to external resolvers. If a future exercise needs DNS, provide a local lab resolver inside the same isolated network.
- Any future browser-to-lab bridge must bind to loopback, authenticate the local client, validate destination ports, and refuse arbitrary forwarding.

## 4. Resource and storage limits

Initial profile defaults must be conservative and configurable only within hard upper bounds. The exact default values must be selected against supported hardware and documented before implementation; do not silently use host-wide unlimited resources.

Required controls:
- memory limit and bounded swap policy;
- CPU quota and/or cpuset policy;
- PID limit;
- bounded writable tmpfs and container writable layer;
- bounded stdout/stderr log rotation;
- wall-clock session timeout and idle timeout;
- maximum concurrent containers and total lab resource budget.

The daemon must reserve capacity before starting a container and release it after confirmed stop/removal. If the Docker daemon cannot confirm state, report an indeterminate state and do not start another job on the assumption that resources were released.

## 5. Lifecycle state machine

Use explicit states: `planned`, `image_pending`, `created`, `running`, `stopping`, `stopped`, `failed`, and `removal_pending`.

- Create and start are separate user-confirmed actions.
- A status refresh must be read-only.
- Stop must target only a container carrying the Kuytu ownership label and a recorded immutable container ID.
- Remove must require a stopped, Kuytu-owned container; never remove by a user-supplied name alone.
- Reconcile daemon restarts against Docker labels and recorded IDs. Unknown or mismatched containers are displayed as unmanaged and are never controlled automatically.
- On daemon shutdown, request graceful stop for Kuytu-owned running jobs, then enforce a bounded timeout and report any container that remains.
- Do not enable automatic restart or silently recreate a lab after reboot.

## 6. Process supervision and audit

Every job must have a generated opaque ID and an append-only lifecycle record containing:
- profile ID and version;
- image digest and verification status;
- container ID;
- approved network identity;
- resource limits applied;
- requesting UI action and explicit confirmation timestamp;
- start/stop timestamps, exit status and stop reason;
- bounded stdout/stderr references and truncation indicators.

Logs must be stored under the user's private Kuytu state directory with restrictive permissions. Apply per-job and total storage quotas. Redact secrets and environment values; never persist passwords, tokens, SSH private keys, or full credential-bearing command lines. Do not stream unbounded output into the Native Messaging channel.

Cancellation must be available from the UI and must target only the recorded Kuytu-owned job. A stop request is not successful until Docker confirms the container is no longer running.

## 7. Scope and authorization integration

Container isolation is not authorization to test a target.

- A lab profile may expose only targets explicitly declared by that profile.
- Scan Center and Repeater must continue enforcing their existing active scope and engagement authorization; lab mode must not bypass either check.
- A future active-tool job must carry a structured authorization record: target, protocol, port, allowed operation, time window and operator confirmation.
- Resolve and validate destination addresses at execution time to prevent DNS rebinding or scope escape.
- Reject targets outside the lab network or the active engagement scope. Do not reinterpret an external target as a lab target.
- Passive inventory and local file analysis should use separate permissions from active network testing.

## 8. Implementation gates

- [x] Empty internal-only Docker network foundation exists.
- [x] Local Docker context is mandatory: Kuytu verifies the selected context endpoint is a Unix socket and pins lab commands to that named context; TCP/SSH/other remote endpoints are refused.
- [x] Read-only Docker host preflight reports daemon, kernel, storage, cgroup and reported security options; it does not change configuration or certify isolation.
- [x] Offline catalogue schema and strict validator reject mutable tags, missing SHA256 digests, unsupported architectures, and absent verification metadata; no network calls or image execution.
- [ ] Add real Kali/BlackArch entries only after independent digest and publisher-provenance verification.
- [ ] Explicit image pull UX; no implicit downloads.
- [ ] Typed, versioned Kali and BlackArch lab profiles.
- [ ] Hardened container create/start/stop/remove implementation.
- [ ] Host firewall policy for bridge-to-host isolation.
- [ ] CPU, memory, PID, storage, log and concurrency quotas.
- [ ] Lifecycle reconciliation and safe daemon-shutdown handling.
- [ ] Structured audit log and bounded output viewer.
- [ ] Scan Center / Repeater authorization adapter for active jobs.
- [ ] Runtime verification on supported CachyOS/Docker configurations.

Until these gates are implemented and verified, Kuytu must describe the lab feature as an isolated network foundation only—not as a secure container sandbox or a ready-to-use Kali/BlackArch lab.


## Current catalogue implementation note

The repository now includes `daemon/lab_image_catalog.json`, an offline validator in `daemon/lab_images.py`, a read-only daemon status route and a Security Tools panel action. The catalogue is intentionally empty until a specific Kali/BlackArch image digest and publisher provenance can be independently verified. The status route never contacts a registry, pulls an image, inspects local images or starts a container. Even a structurally valid test record is marked non-launchable; pull/run are hard-disabled.
