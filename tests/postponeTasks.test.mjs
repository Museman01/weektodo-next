import test from "node:test";
import assert from "node:assert/strict";
import { indexedDB } from "fake-indexeddb";
import { appendTask } from "../src/repositories/appendTask.mjs";
import { postponeTasks } from "../src/repositories/postponeTasks.mjs";

let seq = 0;
const open = () => new Promise((resolve, reject) => {
  const r = indexedDB.open("postpone-test-" + ++seq, 1);
  r.onupgradeneeded = () => r.result.createObjectStore("todo_lists");
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});
const read = (db, id) => new Promise((resolve, reject) => {
  const r = db.transaction("todo_lists").objectStore("todo_lists").get(id);
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});

test("postpone creates an unloaded tomorrow, moves only unfinished tasks, and preserves order", async () => {
  const db = await open();
  try {
    await appendTask(db, "today", { text: "A", checked: false, listId: "today", repeatingEvent: "r1" });
    await appendTask(db, "today", { text: "B", checked: false, listId: "today" });
    await appendTask(db, "today", { text: "C", checked: true, listId: "today" });
    assert.equal(await read(db, "tomorrow"), undefined);
    const result = await postponeTasks(db, "today", "tomorrow");
    assert.equal(result.changed, 2);
    assert.deepEqual((await read(db, "today")).map(t => t.text), ["C"]);
    const target = await read(db, "tomorrow");
    assert.deepEqual(target.map(t => t.text), ["A", "B"]);
    assert.ok(target.every(t => t.listId === "tomorrow" && t.repeatingEvent === null));
  } finally { db.close(); }
});

test("if the destination write fails, neither list changes", async () => {
  const db = await open();
  try {
    await appendTask(db, "today", { text: "A", checked: false, listId: "today", repeatingEvent: "r1" });
    await appendTask(db, "tomorrow", { text: "B", listId: "tomorrow" });
    const before = await read(db, "today");
    await assert.rejects(postponeTasks(db, "today", "tomorrow", list => { list[0].testFailure = () => {}; }));
    assert.deepEqual(await read(db, "today"), before);
    assert.deepEqual((await read(db, "tomorrow")).map(t => t.text), ["B"]);
  } finally { db.close(); }
});
