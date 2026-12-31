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

test("subtask reorder preserves the parent, latest unrelated rows and recurring metadata",async()=>{
 const db=await open();try{
   const original={...entry("Parent"),repeatingEvent:"repeat",subTaskList:[{text:"First",checked:false},{text:"Second",checked:true},{text:"Third",checked:false}]};
   await appendTask(db,"today",original);await appendTask(db,"today",entry("Unseen other tab"));
   const result=await applyTaskRowAction(db,"today",taskPosition([original],0),"reorder-subtasks",{fromIndex:0,toIndex:2});
   assert.deepEqual(result.list[0].subTaskList.map(x=>x.text),["Second","Third","First"]);
   assert.equal(result.list[0].repeatingEvent,"repeat");assert.equal(result.list[0].subTaskList[0].checked,true);
   assert.equal(result.list[1].text,"Unseen other tab");
   assert.deepEqual(await read(db,"today"),result.list);
 }finally{db.close();}
});
test("stale parent, ambiguous rows and invalid child positions never reorder",async()=>{
 const db=await open();try{
   const parent={...entry("Parent"),subTaskList:[{text:"A"},{text:"B"}]};
   await appendTask(db,"today",parent);await appendTask(db,"today",parent);
   await assert.rejects(applyTaskRowAction(db,"today",taskPosition([parent],0),"reorder-subtasks",{fromIndex:0,toIndex:1}));
   await assert.rejects(applyTaskRowAction(db,"today",taskPosition([{...parent,text:"Old"}],0),"reorder-subtasks",{fromIndex:0,toIndex:1}));
   await assert.rejects(applyTaskRowAction(db,"today",taskPosition([parent,parent],0),"reorder-subtasks",{sourceSignature:JSON.stringify([parent,parent]),fromIndex:0,toIndex:7}));
   assert.deepEqual(await read(db,"today"),[parent,parent]);
 }finally{db.close();}
});

test("a deleted identical twin cannot become the surviving target of stale row actions",async()=>{
 const db=await open();try{
   const twin=entry("Same"),anchor=entry("Between"),visible=[twin,anchor,{...twin}],latest=[anchor,{...twin}];
   for(const row of latest)await appendTask(db,"today",row);
   for(const action of ["delete","duplicate","reorder-subtasks"]){
     await assert.rejects(applyTaskRowAction(db,"today",taskPosition(visible,0),action,{sourceSignature:JSON.stringify(visible),fromIndex:0,toIndex:1}));
     assert.deepEqual(await read(db,"today"),latest);
   }
 }finally{db.close();}
});

test("editing a task applies only its draft to latest stored list and preserves unseen rows", async()=>{
 const db=await open();try{
   const original=entry("Original"),neighbor=entry("Neighbor"),newRow=entry("New in another tab"),visible=[original,neighbor];
   for(const row of [...visible,newRow])await appendTask(db,"today",row);
   const draft={text:"Edited",subTaskList:[{text:"Pending child",checked:false,editing:false}]};
   const saved=await applyTaskRowAction(db,"today",taskPosition(visible,0),"edit",{sourceSignature:JSON.stringify(visible),draft});
   assert.deepEqual(saved.list.map(row=>row.text),["Edited","Neighbor","New in another tab"]);
   assert.deepEqual(saved.list[saved.index].subTaskList,draft.subTaskList);
   assert.deepEqual(await read(db,"today"),saved.list);
 }finally{db.close();}
});

test("stale task edits cannot overwrite a remote edit, delete, or identical survivor",async()=>{
 const db=await open();try{
   const old=entry("Original"),anchor=entry("Neighbor"),twin={...old};
   for(const row of [anchor,twin])await appendTask(db,"today",row);
   const visible=[old,anchor,{...old}];
   await assert.rejects(applyTaskRowAction(db,"today",taskPosition(visible,0),"edit",{sourceSignature:JSON.stringify(visible),draft:{text:"Wrong twin"}}));
   await assert.rejects(applyTaskRowAction(db,"today",taskPosition([{...old,text:"Changed elsewhere"}],0),"edit",{sourceSignature:JSON.stringify([{...old,text:"Changed elsewhere"}]),draft:{text:"Stale"}}));
   assert.deepEqual(await read(db,"today"),[anchor,twin]);
 }finally{db.close();}
});
