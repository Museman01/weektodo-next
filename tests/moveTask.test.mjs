import test from "node:test";
import assert from "node:assert/strict";
import { indexedDB } from "fake-indexeddb";
import { appendTask } from "../src/repositories/appendTask.mjs";
import { taskPosition } from "../src/helpers/taskUndoPlan.mjs";
import { moveTaskBetweenLists } from "../src/repositories/moveTask.mjs";

let seq = 0;
const open = () => new Promise((resolve, reject) => {
  const r = indexedDB.open("move-task-" + ++seq, 1);
  r.onupgradeneeded = () => r.result.createObjectStore("todo_lists");
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});
const read = (db, id) => new Promise((resolve, reject) => {
  const r = db.transaction("todo_lists").objectStore("todo_lists").get(id);
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});

test("moving one row reads both latest lists and preserves unrelated additions", async () => {
  const db = await open();
  try {
    const original = [{ text: "Move", listId: "today", repeatingEvent: "repeat" }];
    await appendTask(db, "today", original[0]);
    const before = taskPosition(original, 0);
    await appendTask(db, "today", { text: "Other tab in source" });
    await appendTask(db, "tomorrow", { text: "Other tab in target" });
    const moved = await moveTaskBetweenLists(db, "today", "tomorrow", before, { draft: {text: "Follow-up"} });
    assert.deepEqual((await read(db, "today")).map(t => t.text), ["Other tab in source"]);
    assert.deepEqual((await read(db, "tomorrow")).map(t => t.text), ["Other tab in target", "Follow-up"]);
    assert.equal(moved.target[moved.index].listId, "tomorrow");
    assert.equal(moved.target[moved.index].repeatingEvent, null);
    assert.equal(moved.before.before.repeatingEvent, "repeat");
  } finally { db.close(); }
});

test("target store failure rolls back source removal", async () => {
  const db = await open();
  try {
    const original = [{ text: "Keep", listId: "today" }];
    await appendTask(db, "today", original[0]);
    await assert.rejects(moveTaskBetweenLists(db, "today", "tomorrow", taskPosition(original, 0), {
      reorder: rows => { rows[0].cannotClone = () => {}; },
    }));
    assert.deepEqual(await read(db, "today"), original);
    assert.equal(await read(db, "tomorrow"), undefined);
  } finally { db.close(); }
});

test("a stale edited row or ambiguous duplicate is never moved silently", async () => {
  const db = await open();
  try {
    const current = { text: "Edited elsewhere", listId: "today" };
    await appendTask(db, "today", current);
    await assert.rejects(moveTaskBetweenLists(db, "today", "list", taskPosition([{...current, text:"old title"}], 0)));
    await appendTask(db, "today", current);
    await assert.rejects(moveTaskBetweenLists(db, "today", "list", taskPosition([current], 0)));
    assert.equal((await read(db, "today")).length, 2);
    assert.equal(await read(db, "list"), undefined);
  } finally { db.close(); }
});
