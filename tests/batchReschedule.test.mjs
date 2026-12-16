import test from "node:test";
import assert from "node:assert/strict";
import { indexedDB } from "fake-indexeddb";
import { appendTask } from "../src/repositories/appendTask.mjs";
import { moveBatch, undoBatch, rescheduleBatch } from "../src/repositories/batchReschedule.mjs";

const from = "20261216", to = "20261217";
let next = 0;
async function setup(rows) {
  const db = await new Promise(resolve => {
    const req = indexedDB.open("batch-" + next++, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("todo_lists");
    req.onsuccess = () => resolve(req.result);
  });
  for (const row of rows) await appendTask(db, from, row);
  return db;
}
const row = (text, id = from, extra = {}) => ({ text, listId: id, ...extra });
const read = (db, id) => new Promise(resolve => {
  const req = db.transaction("todo_lists").objectStore("todo_lists").get(id);
  req.onsuccess = () => resolve(req.result);
});

test("moves only selected rows with task details; one undo restores positions and keeps later destination additions", async () => {
  const rows = [row("first", from, { time: "08:30", alarm: true, subTaskList: [{text: "sub"}] }), row("keep"), row("last", from, {checked:true})];
  const db = await setup(rows);
  await appendTask(db, to, row("already here", to));
  const { undo } = await moveBatch(db, from, to, [2, 0], JSON.stringify(rows));
  assert.deepEqual(await read(db, from), [rows[1]]);
  assert.deepEqual(await read(db, to), [row("already here", to), {...rows[0], listId: to}, {...rows[2], listId: to}]);
  await appendTask(db, to, row("later", to));
  await undoBatch(db, undo);
  assert.deepEqual(await read(db, from), rows);
  assert.deepEqual(await read(db, to), [row("already here", to), row("later", to)]);
});

test("stale selection, recurring occurrences and write failure cannot partially move", async () => {
  const rows = [row("ordinary"), row("recurring", from, { repeatingEvent: "series" })];
  const db = await setup(rows);
  await assert.rejects(moveBatch(db, from, to, [0], JSON.stringify([rows[0]])));
  await assert.rejects(moveBatch(db, from, to, [0, 1], JSON.stringify(rows)));
  await assert.rejects(rescheduleBatch(db, [from,to], () => ({changes:{[from]:[], [to]:[()=>{}]}})));
  assert.deepEqual(await read(db, from), rows);
  assert.equal(await read(db, to), undefined);
});

test("duplicate rows are reversible in an unchanged target, but undo never guesses after a target change", async () => {
  const rows = [row("same"),row("same")];
  const db = await setup(rows);
  const first = await moveBatch(db, from, to, [0, 1], JSON.stringify(rows));
  await undoBatch(db, first.undo);
  assert.deepEqual(await read(db, from), rows);
  const second = await moveBatch(db, from, to, [0, 1], JSON.stringify(rows));
  await appendTask(db, to, row("later", to));
  await assert.rejects(undoBatch(db, second.undo));
  assert.deepEqual(await read(db, from), []);
  assert.equal((await read(db, to)).length, 3);
});
