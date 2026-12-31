import test from "node:test";
import assert from "node:assert/strict";
import { indexedDB } from "fake-indexeddb";
import { taskPosition, recordTaskChange, taskUndoProof, reuseUnchangedTaskRows, reuseChildCompletionRow } from "../src/helpers/taskUndoPlan.mjs";
import { undoTaskTransaction } from "../src/repositories/taskUndoTransaction.mjs";

let seq=0;
const open=()=>new Promise((resolve,reject)=>{
 const r=indexedDB.open("task-undo-tx-"+ ++seq,1);
 r.onupgradeneeded=()=>r.result.createObjectStore("todo_lists");
 r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
});
const write=(db,lists)=>new Promise((resolve,reject)=>{
 const tx=db.transaction("todo_lists","readwrite");tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
 for(const [id,list] of Object.entries(lists))tx.objectStore("todo_lists").put(list,id);
});
const read=(db,id)=>new Promise((resolve,reject)=>{
 const r=db.transaction("todo_lists").objectStore("todo_lists").get(id);
 r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
});
const task=(text,listId="20261228")=>({text,listId,checked:false,repeatingEvent:null});

test("transactional completion undo preserves a later title edit and unseen additions",async()=>{
 const db=await open();try {
  const left=task("Left"),row=task("Original"),right=task("Right"),newRow=task("Other tab"),id=row.listId;
  const position=taskPosition([left,row,right],1);
  row.checked=true;const event=recordTaskChange("checked",position,id);
  row.text="Later title";
  const ui={[id]:[left,right,row]},proof=taskUndoProof(event,ui);
  await write(db,{[id]:[newRow,left,right,row]});
  const result=await undoTaskTransaction(db,event,proof);
  assert.deepEqual(result.changes[id].map(x=>[x.text,x.checked]),[["Other tab",false],["Left",false],["Later title",false],["Right",false]]);
  assert.deepEqual(await read(db,id),result.changes[id]);assert.equal(row.checked,true);
 } finally{db.close();}
});
test("move undo reads both latest lists and retains independently added tasks",async()=>{
 const db=await open();try{
  const row=task("Move"),old=row.listId,dest="20261229",sibling=task("Anchor"),sourceNew=task("Source new"),targetNew=task("Target new",dest);
  row.repeatingEvent=42;const position=taskPosition([row,sibling],0);
  row.listId=dest;row.repeatingEvent=null;const event=recordTaskChange("moved",position,old,dest,row);
  const proof=taskUndoProof(event,{[old]:[sibling],[dest]:[row]});
  await write(db,{[old]:[sourceNew,sibling],[dest]:[row,targetNew]});
  const result=await undoTaskTransaction(db,event,proof);
  assert.deepEqual((await read(db,old)).map(x=>x.text),["Source new","Move","Anchor"]);
  assert.equal(result.changes[old][result.index].repeatingEvent,42);assert.deepEqual(await read(db,dest),[targetNew]);
 }finally{db.close();}
});
test("delete undo restores a single row while preserving new independent rows",async()=>{
 const db=await open();try{
  const row=task("Deleted"),other=task("Same"),id=row.listId;
  const event=recordTaskChange("deleted",taskPosition([row,other],0),id);
  const proof=taskUndoProof(event,{[id]:[other]});
  await write(db,{[id]:[task("Other tab"),other]});
  await undoTaskTransaction(db,event,proof);
  assert.deepEqual((await read(db,id)).map(x=>x.text),["Other tab","Deleted","Same"]);
 }finally{db.close();}
});
test("ambiguous or independently changed target and external restoration are rejected without mutation",async()=>{
 const db=await open();try{
  const row=task("Checked"),id=row.listId;const pos=taskPosition([row],0);
  row.checked=true;const event=recordTaskChange("checked",pos,id);
  const proof=taskUndoProof(event,{[id]:[row]});
  for(const disk of [[{...row,text:"Other edit"}],[row,{...row}]]){
   await write(db,{[id]:disk});await assert.rejects(undoTaskTransaction(db,event,proof));assert.deepEqual(await read(db,id),disk);
  }
  const del=recordTaskChange("deleted",taskPosition([row],0),id);
  const dp=taskUndoProof(del,{[id]:[]});
  await write(db,{[id]:[row]});await assert.rejects(undoTaskTransaction(db,del,dp));assert.deepEqual(await read(db,id),[row]);
 }finally{db.close();}
});
test("same complete snapshot allows undoing a specifically selected identical row",async()=>{
 const db=await open();try{
  const row=task("Same"),other=task("Same"),id=row.listId;
  const pos=taskPosition([other,row],1);row.checked=true;other.checked=true;
  const event=recordTaskChange("checked",pos,id,id,row);
  const ui={[id]:[other,row]},proof=taskUndoProof(event,ui);
  await write(db,ui);
  await undoTaskTransaction(db,event,proof);
  assert.deepEqual((await read(db,id)).map(x=>x.checked),[true,false]);
 }finally{db.close();}
});

test("refreshing after undo retains unique unchanged row identities but never guesses at duplicates",()=>{
 const unchanged=task("Keep"),changed=task("Changed"),same1=task("Same"),same2=task("Same");
 const old=[unchanged,changed,same1,same2];
 const current=[{...changed,checked:true},{...unchanged},{...same1},{...same2},task("New")];
 const result=reuseUnchangedTaskRows(old,current);
 assert.equal(result[0],current[0]);assert.equal(result[1],unchanged);
 assert.equal(result[2],current[2]);assert.equal(result[3],current[3]);assert.equal(result[4],current[4]);
 assert.deepEqual(result,current);
});


test("rich unchanged rows keep their identity with one signature per previous and fresh row",()=>{
 const old=Array.from({length:80},(_,i)=>({text:"Rich fixture "+i,listId:"20261230",checked:false,desc:"notes ".repeat(70),subTaskList:[{text:"one",checked:false}]}));
 const fresh=structuredClone(old);
 const original=JSON.stringify;let calls=0;
 JSON.stringify=function(value,...args){if(value?.text?.startsWith("Rich fixture "))calls++;return original(value,...args)};
 let merged;try{merged=reuseUnchangedTaskRows(old,fresh)}finally{JSON.stringify=original}
 assert.equal(calls,160);assert.ok(merged.every((row,i)=>row===old[i]));
 fresh[34].desc="updated";const edited=reuseUnchangedTaskRows(old,fresh);
 assert.equal(edited[34],fresh[34]);assert.equal(edited[33],old[33]);
});

test("undo automatic parent completion restores the triggering child and original order, preserving later parent fields", async()=>{
 const db=await open();try{
  const row=task("Parent"),id=row.listId,other=task("Other");
  row.subTaskList=[{text:"Last pending",checked:false},{text:"Already done",checked:true}];
  const pos=taskPosition([row,other],0);
  row.subTaskList[0].checked=true;row.subTaskList.push(row.subTaskList.shift());row.checked=true;
  const event=recordTaskChange("checked",pos,id,id,row,{childCompletion:true});
  row.desc="Later parent note";
  const current={[id]:[other,row]},proof=taskUndoProof(event,current);
  await write(db,current);
  const plan=await undoTaskTransaction(db,event,proof),restored=plan.changes[id][0];
  assert.equal(restored.checked,false);assert.equal(restored.desc,"Later parent note");
  assert.deepEqual(restored.subTaskList,pos.before.subTaskList);
  assert.deepEqual(await read(db,id),plan.changes[id]);
  row.subTaskList[0].text="Later child edit";
  assert.equal(taskUndoProof(event,current),null);
 }finally{db.close();}
});

test("standalone child undo preserves parent position and notes, restores exact child identity and rejects changed child",async()=>{
 const db=await open();try{
  const other=task("Other"),row=task("Parent"),newRow=task("New"),id=row.listId;
  const first={text:"Same",checked:false},second={text:"Same",checked:false},third={text:"Last",checked:false};
  row.subTaskList=[first,second,third];
  const pos=taskPosition([other,row],1);
  first.checked=true;row.subTaskList.push(row.subTaskList.shift());
  const childCompletion={index:0,checked:true,moveToBottom:true};
  const event=recordTaskChange("subtask-checked",pos,id,id,row,{childCompletion});
  row.desc="Later note";
  const ui={[id]:[newRow,row,other]},proof=taskUndoProof(event,ui);
  await write(db,ui);
  const result=await undoTaskTransaction(db,event,proof);
  assert.equal(result.index,1,"parent remains at its current position");
  const restored=result.changes[id][1];
  assert.equal(restored.desc,"Later note");assert.equal(restored.checked,false);
  assert.deepEqual(restored.subTaskList,pos.before.subTaskList);
  assert.equal(reuseChildCompletionRow(event,row,restored,proof),row);
  assert.equal(row.subTaskList[0],first);assert.equal(row.subTaskList[1],second);assert.equal(row.subTaskList[2],third);
  assert.equal(first.checked,false);
  // A second undo or later child edit is not allowed to overwrite newer data.
  assert.equal(taskUndoProof(event,ui),null);
 }finally{db.close();}
});
test("standalone reopened child undo restores checked state without moving or changing its parent",async()=>{
 const db=await open();try{
  const row=task("Parent"),id=row.listId;
  const first={text:"First",checked:true},second={text:"Second",checked:false};
  row.subTaskList=[first,second];
  const before=taskPosition([row],0);first.checked=false;
  const event=recordTaskChange("subtask-checked",before,id,id,row,{childCompletion:{index:0,checked:false,moveToBottom:true}});
  const ui={[id]:[row]},proof=taskUndoProof(event,ui);
  await write(db,ui);const result=await undoTaskTransaction(db,event,proof);
  assert.equal(reuseChildCompletionRow(event,row,result.changes[id][0],proof),row);
  assert.equal(row.subTaskList[0],first);assert.equal(first.checked,true);assert.equal(second.checked,false);
 }finally{db.close();}
});

test("quick move undo atomically restores an active task draft while preserving independent additions",async()=>{
 const db=await open();try{
  const row={...task("Moved"),desc:"",subTaskList:[]},source=row.listId,target="20261229",other=task("Other",target);
  const position=taskPosition([row],0);
  row.listId=target;
  const record=recordTaskChange("moved",position,source,target,row);
  const ui={[source]:[],[target]:[other,row]},proof=taskUndoProof(record,ui);
  const patch={text:"Edited moved",desc:"Draft note",subTaskList:[{text:"Unsubmitted child",checked:false}]};
  const editor={index:1,signature:JSON.stringify(row),sourceSignature:JSON.stringify(ui[target]),patch};
  const later=task("Later",target);
  await write(db,{[source]:[],[target]:[later,other,row]});
  await undoTaskTransaction(db,record,proof,editor);
  assert.deepEqual(await read(db,source),[{...row,...patch,listId:source}]);
  assert.deepEqual(await read(db,target),[later,other]);
 }finally{db.close();}
});

test("parent completion undo saves the active draft without reapplying its completed state",async()=>{
 const db=await open();try{
  const row={...task("Parent"),desc:"",subTaskList:[]},id=row.listId,other=task("Other");
  const position=taskPosition([row,other],0);row.checked=true;
  const record=recordTaskChange("checked",position,id,id,row);
  const ui={[id]:[other,row]},proof=taskUndoProof(record,ui);
  const patch={text:row.text,desc:"Unsubmitted note",subTaskList:[{text:"Unsubmitted child",checked:false}]};
  const editor={index:1,signature:JSON.stringify(row),sourceSignature:JSON.stringify(ui[id]),patch};
  await write(db,ui);
  await undoTaskTransaction(db,record,proof,editor);
  assert.deepEqual(await read(db,id),[{...row,...patch,checked:false},other]);
 }finally{db.close();}
});

test("move undo rejects ambiguous unrelated draft and never transfers a unique unrelated draft",async()=>{
 const db=await open();try{
  const row=task("Same"),source=row.listId,target="20261229",position=taskPosition([row],0);
  row.listId=target;const twin={...row},other=task("Other",target);
  const record=recordTaskChange("moved",position,source,target,row);
  const ui={[source]:[],[target]:[twin,other,row]},proof=taskUndoProof(record,ui);
  const editor=(index)=>({index,signature:JSON.stringify(ui[target][index]),sourceSignature:JSON.stringify(ui[target]),patch:{subTaskList:[{text:"Not moved"}]}});
  await write(db,ui);
  await assert.rejects(undoTaskTransaction(db,record,proof,editor(0)));
  assert.deepEqual(await read(db,source),[]);assert.deepEqual(await read(db,target),ui[target]);
  await undoTaskTransaction(db,record,proof,editor(1));
  assert.deepEqual(await read(db,source),[{...row,listId:source}]);assert.deepEqual(await read(db,target),[twin,other]);
 }finally{db.close();}
});

test("undo deleting a twin saves the pending draft only to the exact existing survivor",async()=>{
 const db=await open();try{
  const erased={...task("Same"),subTaskList:[]},anchor=task("Anchor"),survivor={...erased},id=erased.listId;
  const record=recordTaskChange("deleted",taskPosition([erased,anchor,survivor],0),id);
  const ui={[id]:[anchor,survivor]},proof=taskUndoProof(record,ui);
  const editor={index:1,signature:JSON.stringify(survivor),sourceSignature:JSON.stringify(ui[id]),patch:{subTaskList:[{text:"Survivor draft",checked:false}]}};
  await write(db,ui);const plan=await undoTaskTransaction(db,record,proof,editor);
  assert.deepEqual(plan.editorResult,{listId:id,index:2});
  assert.deepEqual(await read(db,id),[erased,anchor,{...survivor,...editor.patch}]);
 }finally{db.close();}
});

test("undo deleting a distinct row leaves the unique survivor draft in its live editor",async()=>{
 const db=await open();try{
  const erased=task("Deleted"),survivor=task("Survivor"),id=erased.listId;
  const record=recordTaskChange("deleted",taskPosition([erased,survivor],0),id);
  const ui={[id]:[survivor]},proof=taskUndoProof(record,ui);
  const editor={index:0,signature:JSON.stringify(survivor),sourceSignature:JSON.stringify(ui[id]),patch:{subTaskList:[{text:"Still local"}]}};
  await write(db,ui);const plan=await undoTaskTransaction(db,record,proof,editor);
  assert.equal(plan.editorResult,undefined);assert.deepEqual(await read(db,id),[erased,survivor]);
 }finally{db.close();}
});
