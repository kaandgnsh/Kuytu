/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Judges what extension/leak_test.js saw in a tab. No browser code, so it runs in the tests. */

const family = address => (address.includes(":") ? 6 : 4);
/** Addresses of the own network tell a site nothing about the connection. */
const PRIVATE = /^(?:0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1?$|f[cd]|fe[89ab])/i;

/** `seen` is the result of a tab and `direct` the one of a tab with a direct connection, or
 * null when no tab of the user has one. Returns { state, address, dns, webrtc }: state is "ok",
 * "bad" or "unknown", the others say why: "ok", "same" (equal to the direct connection),
 * "exposed", "not-tor" or "unknown". */
export function judge(seen, direct) {
  if (seen.problem) return { state: "unknown", address: seen.problem, dns: "unknown", webrtc: "unknown" };
  const hidden = seen.route.kind !== "direct";
  const compare = direct && !direct.problem ? direct : null;
  const result = { address: "ok", dns: "ok", webrtc: "ok" };

  if (seen.route.kind === "tor") {
    result.address = seen.isTor === null ? "unknown" : seen.isTor ? "ok" : "not-tor";
  } else if (hidden) {
    result.address = compare ? "ok" : "unknown";
  }
  if (hidden && compare && seen.ip === compare.ip) result.address = "same";

  if (!seen.dns?.length) result.dns = "unknown";
  else if (hidden) {
    const own = compare?.dns?.map(({ ip }) => ip);
    // Tor resolves names at its exit; for a proxy only the comparison can tell.
    if (!own?.length) result.dns = "unknown";
    else if (seen.dns.some(({ ip }) => own.includes(ip))) result.dns = "same";
  }

  if (!seen.webrtc) result.webrtc = "unknown";
  else {
    const others = seen.webrtc.filter(address => address !== seen.ip && !PRIVATE.test(address));
    // A direct connection can have an address of each family, and both belong to the user.
    if (others.some(address => hidden || family(address) === family(seen.ip))) result.webrtc = "exposed";
  }

  const reasons = Object.values(result);
  const state = reasons.some(reason => !["ok", "unknown"].includes(reason)) ? "bad" : reasons.includes("unknown") ? "unknown" : "ok";
  return { state, ...result };
}
