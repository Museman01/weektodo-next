import test from "node:test";
import assert from "node:assert/strict";
import { indexedDB } from "fake-indexeddb";
import { appendTask } from "../src/repositories/appendTask.mjs";

let seq = 0;
const connect = (name) => new Promise((resolve, reject) => {
  const req = indexedDB.open(name, 1);
  req.onerror = () => reject(req.error);
  req.onupgradeneeded = () => req.result.createObjectStore("todo_lists");
  req.onsuccess = () => resolve(req.result);
});
const newPair = async () => {
  const name = "append-test-" + ++seq;
  return [await connect(name), await connect(name)];
};
const read = (db, day) => new Promise((resolve, reject) => {
  const req = db.transaction("todo_lists").objectStore("todo_lists").get(day);
  req.onerror = () => reject(req.error);
  req.onsuccess = () => resolve(req.result);
});

test("simultaneous task creation in separate connections preserves both tasks", async () => {
  const [a, b] = await newPair();
  try {
    await appendTask(a, "today", { text: "base" });
    await Promise.all([
      appendTask(a, "today", { text: "from tab A" }),
      appendTask(b, "today", { text: "from tab B" }),
    ]);
    assert.deepEqual((await read(b, "today")).map(t => t.text), ["base", "from tab A", "from tab B"]);
  } finally { a.close(); b.close(); }
});

test("a failed append keeps saved tasks; successful reorder returns the exact new row", async () => {
  const [a, b] = await newPair();
  try {
    await appendTask(a, "today", { text: "B" });
    await assert.rejects(appendTask(b, "today", { text: "Lost" }, () => { throw Error("write cancelled"); }), /write cancelled/);
    assert.deepEqual((await read(a, "today")).map(t => t.text), ["B"]);
    const saved = await appendTask(b, "today", { text: "A" },
      list => list.sort((x, y) => x.text.localeCompare(y.text)));
    assert.equal(saved.index, 0);
    assert.equal(saved.list[saved.index].text, "A");
    assert.deepEqual((await read(a, "today")).map(t => t.text), ["A", "B"]);
  } finally { a.close(); b.close(); }
});
