import { test } from "node:test";
import assert from "node:assert/strict";
import { indexedDB } from "fake-indexeddb";
import { appendTask } from "../src/repositories/appendTask.mjs";
import { applyTaskRowAction } from "../src/repositories/taskRowAction.mjs";
import { taskPosition } from "../src/helpers/taskUndoPlan.mjs";

let serial=0;
const open=()=>new Promise((resolve,reject)=>{
 const r=indexedDB.open("row-action-"+ ++serial,1);
 r.onupgradeneeded=()=>r.result.createObjectStore("todo_lists");
 r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
});
const read=(db,id)=>new Promise((resolve,reject)=>{
 const r=db.transaction("todo_lists").objectStore("todo_lists").get(id);
 r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
});
const entry=(text)=>({text,listId:"today",checked:false,desc:"",subTaskList:[],color:"none",priority:0,tags:[],time:null,alarm:false,repeatingEvent:null});
const seed=async db=>{const row=entry("Original");await appendTask(db,"today",row);return row;};

test("duplicate applies pending draft and preserves an unseen addition",async()=>{
 const db=await open();try{
   const original=await seed(db);
   await appendTask(db,"today",entry("Other tab"));
   const children=[{text:"Pending child",checked:false,editing:false}];
   const result=await applyTaskRowAction(db,"today",taskPosition([original],0),"duplicate",{draft:{text:"Edited",subTaskList:children}});
   assert.deepEqual(result.list.map(row=>row.text),["Edited","Other tab","Edited"]);
   assert.deepEqual(result.list[0].subTaskList,children);assert.deepEqual(result.list[result.index].subTaskList,children);
   result.list[result.index].subTaskList[0].text="Clone only";assert.equal(result.list[0].subTaskList[0].text,"Pending child");
   assert.deepEqual((await read(db,"today")).map(row=>row.text),["Edited","Other tab","Edited"]);
 }finally{db.close();}
});
test("delete reads the current list and returns a snapshot with the pending draft for undo",async()=>{
 const db=await open();try{
   const original=await seed(db);
   await appendTask(db,"today",entry("Unseen addition"));
   const result=await applyTaskRowAction(db,"today",taskPosition([original],0),"delete",{draft:{desc:"Unsaved note"}});
   assert.deepEqual((await read(db,"today")).map(row=>row.text),["Unseen addition"]);
   assert.equal(result.before.before.desc,"Unsaved note");
   assert.equal(result.before.next.text,"Unseen addition");
 }finally{db.close();}
});
test("ambiguous duplicates and stale task records leave persisted rows untouched",async()=>{
 const db=await open();try{
   const original=await seed(db);
   await appendTask(db,"today",original);
   const rows=await read(db,"today");
   await assert.rejects(applyTaskRowAction(db,"today",taskPosition([original],0),"delete"));
   await assert.rejects(applyTaskRowAction(db,"today",taskPosition([{...original,text:"Stale"}],0),"duplicate"));
   assert.deepEqual(await read(db,"today"),rows);
   // Same exact full-list snapshot makes the selected duplicate position unambiguous.
   const result=await applyTaskRowAction(db,"today",taskPosition(rows,1),"delete",{sourceSignature:JSON.stringify(rows)});
   assert.equal(result.before.index,1);assert.equal((await read(db,"today")).length,1);
 }finally{db.close();}
});
