import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { IDBFactory } from "fake-indexeddb";
import { backupStores, readBackup, restoreBackup } from "../src/helpers/backupData.mjs";
import { canonicalSnapshot, decodeSnapshot, taskSnapshot } from "../src/helpers/syncSnapshot.mjs";
import { executeSync } from "../src/helpers/syncEngine.mjs";
const hash = (snapshot) => createHash("sha256").update(canonicalSnapshot(snapshot)).digest("hex");
const changed = () => Object.assign(new Error("changed"), { code: "changed" });
const connection = { endpoint: "https://test.example/dav/WeekToDo-sync.json", account: "test" };
const fixture = { format: 1, lists: [{ listId: "work", listName: "Work" }], tasks: {}, rules: {}, occurrences: {} };
const copy = (value) => structuredClone(value);
const equalSnapshot = (a, b) => assert.equal(canonicalSnapshot(a), canonicalSnapshot(b));

async function profile(language) {
  const db = await new Promise((resolve, reject) => {
    const req = new IDBFactory().open("weekToDo");
    req.onupgradeneeded = () => Object.values(backupStores).forEach(name => req.result.createObjectStore(name));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const map = new Map([["config", JSON.stringify({ language })]]);
  const storage = {
    getItem: key => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, value),
    removeItem: key => map.delete(key),
  };
  const readLocal = async () => {
    const backup = await readBackup(db, storage), snapshot = taskSnapshot(backup);
    return { backup, snapshot, digest: hash(snapshot) };
  };
  let baseline = null;
  const replace = (snapshot) => restoreBackup(db, storage, decodeSnapshot(snapshot, { language }));
  await replace(fixture);
  return {
    readLocal, replace,
    get baseline() { return baseline; },
    async sync(server, automatic = false, overrides = {}) {
      return executeSync({ connection, baseline, automatic, readLocal,
        readRemote: () => server.read(),
        writeRemote: (local, remote) => server.write(local, remote),
        installRemote: (local, remote) => restoreBackup(db, storage, decodeSnapshot(remote.snapshot, { language }), (current) => {
          if (hash(taskSnapshot(current)) !== local.digest) throw changed();
        }),
        remember: next => { baseline = next; },
        ...overrides,
      });
    },
    close: () => db.close(),
  };
}

function mockServer() {
  let file = null, rev = 0, puts = 0;
  return {
    get puts() { return puts; },
    get file() { return file ? copy(file) : null; },
    read: async () => file ? copy(file) : null,
    putExternal(snapshot) { file = { snapshot: copy(snapshot), digest: hash(snapshot), etag: '"v' + ++rev + '"' }; },
    remove() { file = null; },
    async write(local, remote) {
      // Model If-Match and If-None-Match: *.
      if ((remote?.etag || null) !== (file?.etag || null)) throw changed();
      puts++;
      this.putExternal(local.snapshot);
      return file.etag;
    },
  };
}

async function pair(t) {
  const a = await profile("en"), b = await profile("zh-CN"), server = mockServer();
  t.after(() => { a.close(); b.close(); });
  assert.equal((await a.sync(server)).status, "uploaded");
  assert.equal((await b.sync(server)).status, "current");
  return { a, b, server };
}
const task = text => ({ text, listId: "work", checked: false, subTaskList: [{ text: "subtask", checked: false }] });
const withTasks = (...tasks) => ({ ...copy(fixture), tasks: { work: tasks } });

test("two isolated profiles: upload then download preserves tasks, recurrence and local language", async t => {
  const { a, b, server } = await pair(t);
  const updated = withTasks(task("one"));
  updated.rules.weekly = { id: "weekly", repeating_rule: "DTSTART:20261227T090000Z\nRRULE:FREQ=WEEKLY", data: task("weekly") };
  updated.occurrences["20261227"] = { weekly: true };
  await a.replace(updated);
  assert.equal((await a.sync(server, true)).status, "uploaded");
  const pending = await b.sync(server, true);
  assert.equal(pending.status, "remoteAvailable");
  equalSnapshot((await b.readLocal()).snapshot, fixture);
  assert.equal((await b.sync(server)).status, "downloaded");
  equalSnapshot((await b.readLocal()).snapshot, updated);
  assert.equal(JSON.parse((await b.readLocal()).backup.config).language, "zh-CN");
  assert.equal((await b.sync(server)).status, "current");
  assert.equal(server.puts, 2);
});

test("offline independent edit vs delete, including recurrence exceptions, keeps both copies", async t => {
  const { a, b, server } = await pair(t);
  const initial = withTasks(task("original"));
  initial.rules.weekly = { id: "weekly", repeating_rule: "DTSTART:20261227T090000Z\nRRULE:FREQ=WEEKLY", data: task("weekly") };
  initial.occurrences["20261227"] = { weekly: true };
  await a.replace(initial);
  await a.sync(server);
  await b.sync(server);
  const deleted = copy(initial); deleted.tasks = {}; delete deleted.rules.weekly; deleted.occurrences = {};
  const edited = copy(initial); edited.tasks.work[0].text = "edited elsewhere"; edited.occurrences["20261227"].weekly = false;
  await a.replace(deleted); await b.replace(edited);
  assert.equal((await a.sync(server, true)).status, "uploaded");
  const result = await b.sync(server, true);
  assert.equal(result.status, "conflict");
  equalSnapshot(result.review.remote.snapshot, deleted);
  equalSnapshot(result.review.local.snapshot, edited);
  equalSnapshot((await b.readLocal()).snapshot, edited);
  equalSnapshot(server.file.snapshot, deleted);
  assert.equal(server.puts, 3);
});

test("stale revision, missing remote and concurrent local edits cannot overwrite", async t => {
  const { a, b, server } = await pair(t);
  const originalBaseline = a.baseline;
  await a.replace(withTasks(task("local")));
  await assert.rejects(a.sync(server, true, {
    writeRemote: async (local, remote) => {
      server.putExternal(withTasks(task("remote race")));
      return server.write(local, remote);
    },
  }), { code: "changed" });
  assert.deepEqual(a.baseline, originalBaseline);
  assert.equal(server.file.snapshot.tasks.work[0].text, "remote race");
  assert.equal((await a.sync(server, true)).status, "conflict");
  server.remove();
  assert.equal((await a.sync(server, true)).status, "remoteMissing");
  assert.equal((await b.sync(server)).status, "remoteMissing");
  assert.equal(server.file, null);
  const other = await profile("en"); t.after(() => other.close());
  assert.equal((await other.sync(server, true)).status, "autoNeedsSetup");
  assert.equal(server.file, null);
  await assert.rejects(other.sync(server, false, {
    readRemote: async () => { await other.replace(withTasks(task("new edit"))); return null; },
  }), { code: "changed" });
  assert.equal(server.file, null);
});
