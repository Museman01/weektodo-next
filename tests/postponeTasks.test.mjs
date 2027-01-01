import test from "node:test";
import assert from "node:assert/strict";
import { indexedDB } from "fake-indexeddb";
import { appendTask } from "../src/repositories/appendTask.mjs";
import { postponeTasks, postponeOldTasks } from "../src/repositories/postponeTasks.mjs";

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

test("startup transfer moves only recent unfinished dated tasks as one transaction", async () => {
  const db = await open();
  try {
    for (const [id,text,checked] of [["20261231","Old",false],["20270101","First",false],["20270101","Finished",true],["20270102","Second",false],["20270103","Today",false],["inbox","Custom",false]]) {
      await appendTask(db,id,{text,checked,listId:id,repeatingEvent:"rule"});
    }
    await assert.rejects(postponeOldTasks(db,"20270101","20270103",rows=>{rows[0].invalid=()=>{}}));
    assert.equal((await read(db,"20270101")).length,2);
    assert.equal((await read(db,"20270102")).length,1);
    assert.equal((await read(db,"20270103")).length,1);
    const result=await postponeOldTasks(db,"20270101","20270103");
    assert.equal(result.changed,2);
    assert.deepEqual((await read(db,"20270103")).map(t=>t.text),["First","Second","Today"]);
    assert.ok(result.destination.slice(0,2).every(t=>t.repeatingEvent===null));
    assert.equal((await read(db,"20270101"))[0].text,"Finished");
    assert.equal((await read(db,"20261231"))[0].text,"Old");
    assert.equal((await read(db,"inbox"))[0].text,"Custom");
    assert.equal((await postponeOldTasks(db,"20270101","20270103")).changed,0);
  } finally { db.close(); }
});
