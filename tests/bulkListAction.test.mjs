import test from "node:test";
import assert from "node:assert/strict";
import { indexedDB } from "fake-indexeddb";
import { bulkListAction } from "../src/repositories/bulkListAction.mjs";
let seq = 0;
const open = () => new Promise((resolve, reject) => {
  const request = indexedDB.open("bulk-list-" + ++seq, 1);
  request.onupgradeneeded = () => request.result.createObjectStore("todo_lists");
  request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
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
const a = { text: "Alpha", checked: false }, b = { text: "Beta", checked: false }, external = { text: "Unseen", checked: false };

test("complete visible rows without deleting or completing a newer unseen task", async () => {
  const db = await open();
  try {
    await write(db, "list", [a, external, b]);
    const result = await bulkListAction(db, "list", "complete", JSON.stringify([a, b]));
    assert.deepEqual(result, [{ ...a, checked: true }, external, { ...b, checked: true }]);
    assert.deepEqual(await read(db, "list"), result);
  } finally { db.close(); }
});

test("a modified visible row aborts full completion without losing independent tasks", async () => {
  const db = await open();
  try {
    const saved = [{ ...a, text: "Renamed elsewhere" }, b, external];
    await write(db, "list", saved);
    await assert.rejects(bulkListAction(db, "list", "complete", JSON.stringify([a, b])), /changed/);
    assert.deepEqual(await read(db, "list"), saved);
  } finally { db.close(); }
});

test("unchanged duplicate rows can both complete; ambiguous changed lists are rejected", async () => {
  const db = await open();
  try {
    await write(db, "list", [a, a]);
    assert.deepEqual(await bulkListAction(db, "list", "complete", JSON.stringify([a, a])), [{ ...a, checked: true }, { ...a, checked: true }]);
    await write(db, "list", [a, a, external]);
    await assert.rejects(bulkListAction(db, "list", "complete", JSON.stringify([a, a])), /changed/);
    assert.deepEqual(await read(db, "list"), [a, a, external]);
  } finally { db.close(); }
});

test("reorder sorts latest persisted rows rather than replacing with old rows", async () => {
  const db = await open();
  try {
    await write(db, "list", [external, b, a]);
    const sorted = await bulkListAction(db, "list", "reorder", JSON.stringify([a, b]), list => list.sort((x,y)=>x.text.localeCompare(y.text)));
    assert.deepEqual(sorted, [a, b, external]);
    assert.deepEqual(await read(db, "list"), sorted);
  } finally { db.close(); }
});

test("bulk action rejects an unavailable custom list without recreating it", async () => {
  const db = await open();
  try {
    await write(db, "list", [a, b]);
    await assert.rejects(bulkListAction(db, "list", "complete", JSON.stringify([a, b]), undefined, () => false), /no longer exists/);
    assert.deepEqual(await read(db, "list"), [a,b]);
  } finally { db.close(); }
});
