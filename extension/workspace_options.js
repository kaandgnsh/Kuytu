/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

'use strict';

/* What a workspace has besides its name: the container of its new tabs and its lock.
 * The lock hides tabs from people at this screen. It encrypts nothing. */
(function (root) {
  const KEY = 'kuytu_workspace_options_v1';
  // The browser windows read this list. It is empty at every start.
  const UNLOCKED_KEY = 'kuytu_workspaces_unlocked';
  const FEATURES_KEY = 'kuytu_features';
  const ITERATIONS = 600000;
  const MIN_PASSWORD = 4;
  const DEFAULT_ID = 'main';

  const toBase64 = (bytes) => btoa(String.fromCharCode(...bytes));
  const fromBase64 = (text) => Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));

  async function hashPassword(password, salt, iterations) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-512', salt, iterations }, key, 256);
    return toBase64(new Uint8Array(bits));
  }

  function create({ storage, now = Date.now, iterations = ITERATIONS }) {
    let options = {}; // id -> { cookieStoreId?, lock?: { salt, iterations, hash, idleMinutes } }
    let locksOn = true; // A switch of about:kuytu.
    const unlocked = new Map(); // id -> time of the last use. Never stored, so a restart locks.

    const publish = () => storage.set({ [UNLOCKED_KEY]: [...unlocked.keys()] });
    // Again after a backup or the sync wrote the options.
    const load = async () => {
      const { [KEY]: stored, [FEATURES_KEY]: features } = await storage.get([KEY, FEATURES_KEY]);
      options = stored && typeof stored === 'object' ? stored : {};
      locksOn = features?.locks !== false;
    };
    const ready = load().then(publish);

    async function change(id, values) {
      const next = { ...options[id], ...values };
      for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key];
      options = { ...options, [id]: next };
      if (!Object.keys(next).length) delete options[id];
      await storage.set({ [KEY]: options });
    }

    const lockOf = (id) => (Object.hasOwn(options, id) ? options[id].lock : undefined);
    const isLocked = (id) => locksOn && Boolean(lockOf(id)) && !unlocked.has(id);

    async function isPassword(id, password) {
      const { salt, iterations: count, hash } = lockOf(id);
      return typeof password === 'string' && await hashPassword(password, fromBase64(salt), count) === hash;
    }

    async function setLock(id, password, idleMinutes) {
      await ready;
      // The general workspace takes the tabs that have no other place.
      if (id === DEFAULT_ID || lockOf(id)) return { ok: false, reason: 'state' };
      if (typeof password !== 'string' || password.length < MIN_PASSWORD) return { ok: false, reason: 'short' };
      if (!Number.isInteger(idleMinutes) || idleMinutes < 1 || idleMinutes > 1440) return { ok: false, reason: 'state' };
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const hash = await hashPassword(password, salt, iterations);
      unlocked.set(id, now());
      await publish();
      await change(id, { lock: { salt: toBase64(salt), iterations, hash, idleMinutes } });
      return { ok: true };
    }

    async function removeLock(id, password) {
      await ready;
      if (!lockOf(id)) return { ok: false, reason: 'state' };
      if (!(await isPassword(id, password))) return { ok: false, reason: 'password' };
      await change(id, { lock: undefined });
      unlocked.delete(id);
      await publish();
      return { ok: true };
    }

    async function unlock(id, password) {
      await ready;
      if (!lockOf(id)) return { ok: false, reason: 'state' };
      if (!(await isPassword(id, password))) return { ok: false, reason: 'password' };
      unlocked.set(id, now());
      await publish();
      return { ok: true };
    }

    /* `usedIds` are the workspaces that somebody looks at now. The time is checked first:
     * after a suspend the user is back at once, but the time has passed. */
    function expire(usedIds) {
      const late = [...unlocked].filter(([id, time]) => now() - time >= (lockOf(id)?.idleMinutes ?? 0) * 60000).map(([id]) => id);
      for (const id of usedIds) if (unlocked.has(id) && !late.includes(id)) unlocked.set(id, now());
      return late;
    }

    async function setContainer(id, cookieStoreId) {
      await ready;
      if (id === DEFAULT_ID) return { ok: false };
      await change(id, { cookieStoreId: cookieStoreId || undefined });
      return { ok: true };
    }

    return {
      ready, load, publish, isLocked, setLock, removeLock, unlock, expire, setContainer,
      hasLock: (id) => Boolean(lockOf(id)),
      areLocksOn: () => locksOn,
      idleMinutes: (id) => lockOf(id)?.idleMinutes,
      containerOf: (id) => (Object.hasOwn(options, id) ? options[id].cookieStoreId : undefined),
      usersOf: (cookieStoreId) => Object.keys(options).filter((id) => options[id].cookieStoreId === cookieStoreId),
      // The caller hides the tabs first and then calls publish().
      lock(id) { if (lockOf(id)) unlocked.delete(id); },
      async forget(id) {
        unlocked.delete(id);
        await publish();
        await change(id, { cookieStoreId: undefined, lock: undefined });
      },
    };
  }

  root.KuytuWorkspaceOptions = { create, KEY, UNLOCKED_KEY, MIN_PASSWORD };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.KuytuWorkspaceOptions;
})(typeof globalThis !== 'undefined' ? globalThis : this);
