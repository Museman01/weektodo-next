import test from "node:test";
import assert from "node:assert/strict";
import { indexedDB } from "fake-indexeddb";
import { removeCustomList } from "../src/repositories/removeCustomList.mjs";

let seq = 0;
const open = () => new Promise((resolve, reject) => {
  const request = indexedDB.open("list-remove-" + ++seq, 1);
  request.onupgradeneeded = () => request.result.createObjectStore("todo_lists");
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
const write = (db, id, rows) => new Promise((resolve, reject) => {
  const tx = db.transaction("todo_lists", "readwrite");
  tx.oncomplete = resolve; tx.onabort = () => reject(tx.error);
  tx.objectStore("todo_lists").put(rows, id);
});
const read = (db, id) => new Promise((resolve, reject) => {
  const request = db.transaction("todo_lists").objectStore("todo_lists").get(id);
  request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
});
const memory = initial => {
  let value = JSON.stringify(initial);
  return { getItem: () => value, setItem: (_key, next) => { value = next; }, removeItem: () => { value = null; } };
};
const target = { listId: "target", listName: "Target" }, keep = { listId: "keep", listName: "Keep" };
const rows = [{ text: "Keep target on failure" }], otherRows = [{ text: "Independent task" }];

test("deleting one custom list preserves the latest independent descriptors and task rows, repeated deletion is a no-op", async () => {
  const db = await open();
  try {
    const external = { listId: "external", listName: "New elsewhere" };
    const storage = memory([target, keep, external]);
    await write(db, "target", rows); await write(db, "keep", otherRows); await write(db, "external", [{ text: "External task" }]);
    assert.equal(await removeCustomList(db, storage, "target"), true);
    assert.deepEqual(JSON.parse(storage.getItem()), [keep, external]);
    assert.equal(await read(db, "target"), undefined);
    assert.deepEqual(await read(db, "keep"), otherRows);
    assert.deepEqual(await read(db, "external"), [{ text: "External task" }]);
    assert.equal(await removeCustomList(db, storage, "target"), false);
    assert.deepEqual(JSON.parse(storage.getItem()), [keep, external]);
  } finally { db.close(); }
});

test("a failed descriptor write aborts deletion, keeps task rows and supports retry", async () => {
  const db = await open();
  try {
    const storage = memory([target, keep]), set = storage.setItem;
    await write(db, "target", rows); await write(db, "keep", otherRows);
    storage.setItem = () => { throw new Error("Quota"); };
    await assert.rejects(removeCustomList(db, storage, "target"), /Quota/);
    assert.deepEqual(JSON.parse(storage.getItem()), [target, keep]);
    assert.deepEqual(await read(db, "target"), rows);
    assert.deepEqual(await read(db, "keep"), otherRows);
    storage.setItem = set;
    assert.equal(await removeCustomList(db, storage, "target"), true);
    assert.equal(await read(db, "target"), undefined);
  } finally { db.close(); }
});

test("transaction abort after metadata write restores the descriptor and task rows", async () => {
  const db = await open();
  try {
    const storage = memory([target, keep]), set = storage.setItem;
    await write(db, "target", rows);
    let active;
    const adapter = { transaction(...args) { active = db.transaction(...args); return active; } };
    storage.setItem = (key, value) => {
      set(key, value);
      if (!JSON.parse(value).some(list => list.listId === target.listId)) active.abort();
    };
    await assert.rejects(removeCustomList(adapter, storage, "target"));
    assert.deepEqual(JSON.parse(storage.getItem()), [target, keep]);
    assert.deepEqual(await read(db, "target"), rows);
  } finally { db.close(); }
});

test("rollback restores only the removed descriptor if independent metadata changed while deletion was pending", async () => {
  const db = await open();
  try {
    const storage = memory([target, keep]), set = storage.setItem;
    const renamed = { ...keep, listName: "New name" }, external = { listId: "external", listName: "External" };
    await write(db, "target", rows);
    let active;
    const adapter = { transaction(...args) { active = db.transaction(...args); return active; } };
    storage.setItem = (key, value) => {
      set(key, value);
      if (!JSON.parse(value).some(list => list.listId === target.listId)) {
        set(key, JSON.stringify([external, renamed]));
        active.abort();
      }
    };
    await assert.rejects(removeCustomList(adapter, storage, "target"));
    assert.deepEqual(JSON.parse(storage.getItem()), [external, target, renamed]);
    assert.deepEqual(await read(db, "target"), rows);
  } finally { db.close(); }
});

test("an absent descriptor does not delete a leftover task record or any independent list", async () => {
  const db = await open();
  try {
    const storage = memory([keep]);
    await write(db, "target", rows);
    assert.equal(await removeCustomList(db, storage, "target"), false);
    assert.deepEqual(JSON.parse(storage.getItem()), [keep]);
    assert.deepEqual(await read(db, "target"), rows);
  } finally { db.close(); }
});
