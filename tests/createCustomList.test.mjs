import test from "node:test";
import assert from "node:assert/strict";
import { indexedDB } from "fake-indexeddb";
import { createCustomList } from "../src/repositories/createCustomList.mjs";

let seq = 0;
const open = name => new Promise((resolve, reject) => {
  const r = indexedDB.open(name, 1);
  r.onupgradeneeded = () => r.result.createObjectStore("todo_lists");
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});
const write = (db, id, rows) => new Promise((resolve, reject) => {
  const tx = db.transaction("todo_lists", "readwrite");
  tx.oncomplete = resolve; tx.onabort = () => reject(tx.error);
  tx.objectStore("todo_lists").put(rows, id);
});
const read = (db, id) => new Promise((resolve, reject) => {
  const r = db.transaction("todo_lists").objectStore("todo_lists").get(id);
  r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
});
const memory = initial => {
  let value = JSON.stringify(initial);
  return { getItem: () => value, setItem: (key, next) => { value = next; }, removeItem: () => { value = null; } };
};
test("concurrent custom list creation preserves saved descriptors and skips unseen/orphan task keys", async () => {
  const name = "list-create-" + ++seq, a = await open(name), b = await open(name);
  try {
    const seed = "20261229T120000000";
    const saved = [{ listId: seed, listName: "Saved elsewhere", color: "blue" }];
    const storage = memory(saved);
    await write(a, seed + "-1", [{ text: "Orphan task to preserve" }]);
    const [first, second] = await Promise.all([
      createCustomList(a, storage, seed, "First", [], {}),
      createCustomList(b, storage, seed, "Second", [], {}),
    ]);
    assert.deepEqual([first.listId, second.listId], [seed+"-2", seed+"-3"]);
    assert.deepEqual(JSON.parse(storage.getItem()), [...saved, first, second]);
    assert.deepEqual(await read(a, seed+"-1"), [{ text: "Orphan task to preserve" }]);
    assert.deepEqual(await read(a, first.listId), []);
    assert.deepEqual(await read(a, second.listId), []);
  } finally { a.close(); b.close(); }
});
test("failed descriptor save aborts task-store allocation without a phantom list", async () => {
  const db = await open("list-create-" + ++seq);
  try {
    const prior = [{ listId: "other", listName: "Keep" }], storage = memory(prior);
    const set = storage.setItem;
    storage.setItem = () => { throw new Error("Quota"); };
    await assert.rejects(createCustomList(db, storage, "seed", "Failed"), /Quota/);
    assert.equal(await read(db, "seed"), undefined);
    assert.deepEqual(JSON.parse(storage.getItem()), prior);
    storage.setItem = set;
    assert.equal((await createCustomList(db, storage, "seed", "Retry")).listId, "seed");
  } finally { db.close(); }
});
test("transaction abort after metadata write restores the prior descriptors", async () => {
  const db = await open("list-create-" + ++seq);
  try {
    const prior = [{ listId: "other", listName: "Keep" }], storage = memory(prior);
    const set = storage.setItem;
    let active;
    const adapter = { transaction(...args) { active = db.transaction(...args); return active; } };
    storage.setItem = (key, value) => {
      set(key, value);
      if (JSON.parse(value).length > prior.length) active.abort();
    };
    await assert.rejects(createCustomList(adapter, storage, "seed", "Aborted"));
    assert.deepEqual(JSON.parse(storage.getItem()), prior);
    assert.equal(await read(db, "seed"), undefined);
  } finally { db.close(); }
});
