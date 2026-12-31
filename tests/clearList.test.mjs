import test from "node:test";
import assert from "node:assert/strict";
import { indexedDB } from "fake-indexeddb";
import { clearList } from "../src/repositories/clearList.mjs";

let seq = 0;
const open = () => new Promise((resolve, reject) => {
  const request = indexedDB.open("clear-list-" + ++seq, 1);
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

test("clearing an existing list empties only its latest stored rows", async () => {
  const db = await open();
  try {
    await write(db, "target", [{ text: "Original" }, { text: "Latest addition" }]);
    await write(db, "keep", [{ text: "Independent task" }]);
    assert.equal(await clearList(db, "target", () => true), "cleared");
    assert.deepEqual(await read(db, "target"), []);
    assert.deepEqual(await read(db, "keep"), [{ text: "Independent task" }]);
  } finally { db.close(); }
});

test("a stale deleted custom list must not be recreated by clear", async () => {
  const db = await open();
  try {
    await write(db, "keep", [{ text: "Keep" }]);
    assert.equal(await clearList(db, "removed", () => false), "missing");
    assert.equal(await read(db, "removed"), undefined);
    assert.deepEqual(await read(db, "keep"), [{ text: "Keep" }]);
  } finally { db.close(); }
});

test("an aborted list clear preserves original rows and independent lists", async () => {
  const db = await open();
  try {
    const original = [{ text: "Retain this" }];
    await write(db, "target", original);
    await write(db, "keep", [{ text: "Keep" }]);
    const adapter = {
      transaction(...args) {
        const tx = db.transaction(...args), getStore = tx.objectStore.bind(tx), store = getStore("todo_lists");
        const put = store.put.bind(store);
        store.put = (...args) => {
          const request = put(...args);
          request.addEventListener("success", () => tx.abort(), { once: true });
          return request;
        };
        tx.objectStore = () => store;
        return tx;
      }
    };
    await assert.rejects(clearList(adapter, "target"));
    assert.deepEqual(await read(db, "target"), original);
    assert.deepEqual(await read(db, "keep"), [{ text: "Keep" }]);
    assert.equal(await clearList(db, "target"), "cleared");
    assert.deepEqual(await read(db, "target"), []);
  } finally { db.close(); }
});

test("metadata read failure aborts instead of clearing a potentially stale list", async () => {
  const db = await open();
  try {
    const original = [{ text: "Keep if metadata fails" }];
    await write(db, "target", original);
    await assert.rejects(clearList(db, "target", () => { throw Error("metadata failure"); }), /metadata failure/);
    assert.deepEqual(await read(db, "target"), original);
  } finally { db.close(); }
});
