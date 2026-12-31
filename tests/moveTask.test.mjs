import test from "node:test";
import assert from "node:assert/strict";
import { indexedDB } from "fake-indexeddb";
import { appendTask } from "../src/repositories/appendTask.mjs";
import { taskPosition } from "../src/helpers/taskUndoPlan.mjs";
import { moveTaskBetweenLists, reorderTaskInList } from "../src/repositories/moveTask.mjs";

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

test("same-list drop preserves unseen tasks, recurring metadata and anchor direction", async () => {
  const db = await open();
  try {
    const a = { text: "A", listId: "today", repeatingEvent: "repeat" };
    const b = { text: "B", listId: "today" };
    const c = { text: "C", listId: "today" };
    for (const row of [a,b,c]) await appendTask(db, "today", row);
    await appendTask(db, "today", { text: "Unseen" });
    const moved = await reorderTaskInList(db, "today", taskPosition([a,b,c],0), { anchor:c, anchorIndex:2, afterAnchor:true, sourceSignature:JSON.stringify([a,b,c]) });
    assert.deepEqual(moved.list.map(row=>row.text),["B","C","A","Unseen"]);
    assert.equal(moved.list[moved.index].repeatingEvent,"repeat");
    assert.equal(moved.nextIndex,0);
    const back = await reorderTaskInList(db,"today",taskPosition(moved.list,2),{anchor:b,anchorIndex:0,afterAnchor:false});
    assert.deepEqual(back.list.map(row=>row.text),["A","B","C","Unseen"]);
    assert.deepEqual(await read(db,"today"),back.list);
  } finally { db.close(); }
});
test("same-list drop fails without modifying storage for stale and ambiguous anchors", async () => {
  const db = await open();
  try {
    const a = {text:"A"}, b = {text:"B"};
    for (const row of [a,b,b]) await appendTask(db,"today",row);
    const before = taskPosition([a,b],0);
    await assert.rejects(reorderTaskInList(db,"today",before,{anchor:b,anchorIndex:1,sourceSignature:JSON.stringify([a,b])}));
    await assert.rejects(reorderTaskInList(db,"today",before,{anchor:{text:"Changed"},anchorIndex:1}));
    assert.deepEqual(await read(db,"today"),[a,b,b]);
    const exact = await reorderTaskInList(db,"today",taskPosition([a,b,b],0),{anchor:b,anchorIndex:2,afterAnchor:true,sourceSignature:JSON.stringify([a,b,b])});
    assert.deepEqual(exact.list,[b,b,a]);
  } finally { db.close(); }
});

test("a stale duplicate cannot move the surviving twin or use it as a dropped anchor",async()=>{
 const db=await open();try{
   const twin={text:"Same",listId:"today"},anchor={text:"Between",listId:"today"},visible=[twin,anchor,{...twin}],latest=[anchor,{...twin}];
   for(const row of latest)await appendTask(db,"today",row);
   const sourceSignature=JSON.stringify(visible);
   await assert.rejects(moveTaskBetweenLists(db,"today","tomorrow",taskPosition(visible,0),{sourceSignature}));
   await assert.rejects(reorderTaskInList(db,"today",taskPosition(visible,0),{sourceSignature,anchor,anchorIndex:1}));
   await assert.rejects(reorderTaskInList(db,"today",taskPosition(visible,1),{sourceSignature,anchor:twin,anchorIndex:0}));
   assert.deepEqual(await read(db,"today"),latest);assert.equal(await read(db,"tomorrow"),undefined);
 }finally{db.close();}
});

test("a queued move into a deleted custom list preserves source and never recreates the target",async()=>{
 const db=await open();try{
   const item={text:"Keep",listId:"today",subTaskList:[]},target="custom-list";
   await appendTask(db,"today",item);await appendTask(db,target,{text:"Old target"});
   let available=true;
   const deleted=new Promise((resolve,reject)=>{
     const tx=db.transaction("todo_lists","readwrite"),table=tx.objectStore("todo_lists");
     tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
     table.get(target).onsuccess=()=>{available=false;table.delete(target)};
   });
   const move=moveTaskBetweenLists(db,"today",target,taskPosition([item],0),{
     sourceSignature:JSON.stringify([item]),validateLists:()=>available,draft:{subTaskList:[{text:"Pending child"}]},
   });
   await deleted;await assert.rejects(move,/list no longer exists/);
   assert.deepEqual(await read(db,"today"),[item]);assert.equal(await read(db,target),undefined);
 }finally{db.close();}
});
