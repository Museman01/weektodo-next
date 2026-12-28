import { rrulestr } from "rrule";
import { canonicalSnapshot, decodeSnapshot, taskSnapshot, snapshotLimit } from "../helpers/syncSnapshot.mjs";
import { readBackup, restoreBackup } from "../helpers/backupData.mjs";
import { withDb } from "../repositories/withDb.js";
import { syncEndpoint, validRevision, authorizationFor } from "../helpers/davTransport.mjs";
import { executeSync } from "../helpers/syncEngine.mjs";
import { profileStorage } from "./workspaceProfile.js";

const key = "syncConfig-v1";
const error = (code) => Object.assign(new Error(code), { code });
function state() {
  try {
    const saved = JSON.parse(profileStorage.getItem(key) || "null");
    return saved?.provider === "webdav" ? saved : null;
  } catch { return null; }
}
export function savedConnection() {
  const saved = state();
  return { address: saved?.address || "", account: saved?.account || "" };
}
// Read only metadata for the exact active folder/account combination.
export function lastSuccessfulSync(address, account = "") {
  try {
    const connection = connectionFrom(address, account);
    const saved = state();
    if (saved?.endpoint !== connection.endpoint || saved.account !== connection.account) return null;
    return Number.isFinite(saved.lastSyncedAt) && saved.lastSyncedAt > 0 ? saved.lastSyncedAt : null;
  } catch { return null; }
}
export function forgetServer() { profileStorage.removeItem(key); }
function remember(connection, baseline) {
  const { address, endpoint, account } = connection;
  profileStorage.setItem(key, JSON.stringify({ address, endpoint, provider: "webdav", account, baseline, lastSyncedAt: Date.now() }));
}
async function digest(snapshot) {
  const bytes = new TextEncoder().encode(canonicalSnapshot(snapshot));
  if (!crypto.subtle) throw error("badAddress");
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)].map((n) => n.toString(16).padStart(2, "0")).join("");
}
async function limitedResponse(response) {
  if (Number(response.headers.get("Content-Length")) > snapshotLimit) throw error("tooLarge");
  const reader = response.body.getReader();
  let size = 0;
  const decoder = new TextDecoder(), parts = [];
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > snapshotLimit) {
      await reader.cancel();
      throw error("tooLarge");
    }
    parts.push(decoder.decode(value, { stream: true }));
  }
  parts.push(decoder.decode());
  return parts.join("");
}
async function request(connection, secret, options = {}) {
  const auth = authorizationFor(connection.account, secret);
  let response;
  try {
    response = await fetch(connection.endpoint, {
      method: options.method || "GET",
      headers: { Authorization: auth, ...(options.headers || {}) },
      body: options.body, cache: "no-store", credentials: "omit", redirect: "error",
      referrerPolicy: "no-referrer", signal: AbortSignal.timeout(12000),
    });
  } catch { throw error("unreachable"); }
  if (response.status === 401 || response.status === 403) throw error("denied");
  if (response.status === 412) throw error("changed");
  if (response.status === 409) throw error("davFolder");
  if (response.status === 413) throw error("tooLarge");
  return response;
}
async function localSnapshot() {
  const backup = await withDb((db) => readBackup(db, profileStorage));
  const snapshot = taskSnapshot(backup);
  return { backup, snapshot, digest: await digest(snapshot) };
}
async function remoteSnapshot(connection, secret) {
  const response = await request(connection, secret);
  if (response.status === 404) return null;
  const etag = response.headers.get("ETag");
  if (!response.ok) throw error("unreachable");
  if (!validRevision(etag)) throw error("davRevision");
  let snapshot;
  try {
    snapshot = JSON.parse(await limitedResponse(response));
    decodeSnapshot(snapshot, {}, rrulestr);
  } catch (e) { throw e.code ? e : error("invalidData"); }
  return { etag, snapshot, digest: await digest(snapshot) };
}
async function push(connection, secret, local, remote) {
  const body = canonicalSnapshot(local.snapshot);
  if (new TextEncoder().encode(body).byteLength > snapshotLimit) throw error("tooLarge");
  const response = await request(connection, secret, {
    method: "PUT", body,
    headers: { "Content-Type": "application/json", ...(remote ? { "If-Match": remote.etag } : { "If-None-Match": "*" }) },
  });
  if (!response.ok) throw error("unreachable");
  // A successful WebDAV PUT need not return a validator. Re-read before recording success.
  const verified = await remoteSnapshot(connection, secret);
  if (!verified || verified.digest !== local.digest) throw error("changed");
  return verified.etag;
}
async function installRemote(local, remote) {
  const check = await localSnapshot();
  if (check.digest !== local.digest) throw error("changed");
  const parsed = decodeSnapshot(remote.snapshot, JSON.parse(check.backup.config || "{}"), rrulestr);
  const expected = canonicalSnapshot(check.snapshot);
  await withDb((db) => restoreBackup(db, profileStorage, parsed, (current) => {
    if (canonicalSnapshot(taskSnapshot(current)) !== expected) throw error("changed");
  }));
}
function connectionFrom(address, account) {
  return { address, account: account.trim(), endpoint: syncEndpoint(address, window.location.hostname) };
}

export async function checkSyncConnection(address, secret, account = "") {
  const connection = connectionFrom(address, account);
  const remote = await remoteSnapshot(connection, secret);
  return remote ? "connectionReady" : "davConnectionEmpty";
}

function baselineFor(connection) {
  const saved = state();
  if (saved?.endpoint !== connection.endpoint || saved.account !== connection.account) return null;
  const baseline = saved.baseline;
  if (!validRevision(baseline?.etag) || !/^[a-f0-9]{64}$/.test(baseline?.digest || "")) {
    throw error("changed");
  }
  return baseline;
}
export function hasSyncBaseline(address, account = "") {
  try { return Boolean(baselineFor(connectionFrom(address, account))); }
  catch { return false; }
}

// Serialize manual / automatic sync and review acceptance for this origin.
// Where Web Locks are unavailable, still prevent overlapping calls in this tab.
let syncing = false;
export async function withSyncLock(operation) {
  if (syncing) throw error("syncBusy");
  syncing = true;
  try {
    if (typeof navigator !== "undefined" && navigator.locks) {
      return await navigator.locks.request("weektodo-webdav-sync", { ifAvailable: true }, (lock) => {
        if (!lock) throw error("syncBusy");
        return operation();
      });
    }
    return await operation();
  } finally { syncing = false; }
}

export function runSync(address, secret, account = "", { automatic = false } = {}) {
  const connection = connectionFrom(address, account);
  return withSyncLock(() => executeSync({
    connection, baseline: baselineFor(connection), automatic,
    readLocal: localSnapshot,
    readRemote: () => remoteSnapshot(connection, secret),
    writeRemote: (local, remote) => push(connection, secret, local, remote),
    installRemote,
    remember: (baseline) => remember(connection, baseline),
  }));
}
export function downloadSnapshot(backup, filename) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function saveRemoteBackup(review) {
  const data = review.remote.snapshot;
  downloadSnapshot({
    config: review.local.backup.config, customTodoListIds: JSON.stringify(data.lists),
    todoLists: data.tasks, repeating_events: data.rules, repeating_events_by_date: data.occurrences,
  }, "WeekToDo-server-backup.wtdb");
}
export async function acceptRemote(review, token) {
  return withSyncLock(async () => {
    const fresh = await remoteSnapshot(review.connection, token);
    if (!fresh || fresh.etag !== review.remote.etag || fresh.digest !== review.remote.digest) throw error("changed");
    await installRemote(review.local, fresh);
    remember(review.connection, { etag: fresh.etag, digest: fresh.digest });
  });
}
