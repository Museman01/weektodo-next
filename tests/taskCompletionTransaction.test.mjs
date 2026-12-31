import test from "node:test";
import assert from "node:assert/strict";
import { indexedDB } from "fake-indexeddb";
import { taskPosition } from "../src/helpers/taskUndoPlan.mjs";
import { completeTaskTransaction } from "../src/repositories/taskCompletionTransaction.mjs";

let seq=0;
const open=()=>new Promise((resolve,reject)=>{
 const r=indexedDB.open("quick-check-"+ ++seq,1);
 r.onupgradeneeded=()=>r.result.createObjectStore("todo_lists");
 r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
});
const write=(db,list)=>new Promise((resolve,reject)=>{
 const tx=db.transaction("todo_lists","readwrite");tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
 tx.objectStore("todo_lists").put(list,"20261228");
});
const read=db=>new Promise((resolve,reject)=>{
 const r=db.transaction("todo_lists").objectStore("todo_lists").get("20261228");
 r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
});
const row=text=>({text,listId:"20261228",checked:false,desc:"",subTaskList:[],time:null,alarm:false});

test("quick completion preserves another tab's inserted and edited tasks",async()=>{
 const db=await open();try{
   const item=row("Check"),other=row("Old title"),fresh={...other,text:"Edited in another tab"},added=row("Added externally");
   const visible=[item,other];
   await write(db,[item,fresh,added]);
   const result=await completeTaskTransaction(db,item.listId,taskPosition(visible,0),{checked:true,sourceSignature:JSON.stringify(visible),moveToBottom:true});
   assert.deepEqual(result.list.map(x=>[x.text,x.checked]),[["Edited in another tab",false],["Added externally",false],["Check",true]]);
   assert.equal(result.index,2);assert.deepEqual(await read(db),result.list);assert.equal(item.checked,false);
 }finally{db.close();}
});
test("two serial quick completions retain both changes against the persisted list",async()=>{
 const db=await open();try{
  const a=row("A"),b=row("B"),extra=row("Extra");
  await write(db,[a,b,extra]);
  const visible=[a,b];
  const p1=taskPosition(visible,0),p2=taskPosition(visible,1);
  await Promise.all([completeTaskTransaction(db,a.listId,p1,{checked:true,moveToBottom:true}), completeTaskTransaction(db,b.listId,p2,{checked:true,moveToBottom:true})]);
  assert.deepEqual((await read(db)).map(x=>[x.text,x.checked]),[["Extra",false],["A",true],["B",true]]);
 }finally{db.close();}
});
test("stale or ambiguous quick completion leaves the latest rows unchanged",async()=>{
 const db=await open();try{
  const a=row("A"),p=taskPosition([a],0);
  for(const latest of [[{...a,text:"Changed"}],[a,{...a}]]){
    await write(db,latest);await assert.rejects(completeTaskTransaction(db,a.listId,p,{checked:true}));assert.deepEqual(await read(db),latest);
  }
 }finally{db.close();}
});
test("an exact unchanged duplicate list allows checking the selected index",async()=>{
 const db=await open();try{
  const a=row("Same"),b=row("Same"),list=[a,b];await write(db,list);
  await completeTaskTransaction(db,a.listId,taskPosition(list,1),{checked:true,sourceSignature:JSON.stringify(list)});
  assert.deepEqual((await read(db)).map(x=>x.checked),[false,true]);
 }finally{db.close();}
});
test("successive child completion commits preserve unseen rows and only move parent after last child",async()=>{
 const db=await open();try{
  const a={...row("Parent"),subTaskList:[{text:"A",checked:false},{text:"B",checked:false}]},b=row("Unseen"),visible=[a];
  await write(db,[a,b]);
  const first=await completeTaskTransaction(db,a.listId,taskPosition(visible,0),{checked:false,childChange:{index:0,checked:true,moveToBottom:true}});
  assert.deepEqual(first.list.map(x=>x.text),["Parent","Unseen"]);
  assert.deepEqual(first.list[0].subTaskList.map(x=>[x.text,x.checked]),[["B",false],["A",true]]);
  const second=await completeTaskTransaction(db,a.listId,taskPosition(first.list,0),{checked:true,moveToBottom:true,childChange:{index:0,checked:true,moveToBottom:true}});
  assert.deepEqual(second.list.map(x=>[x.text,x.checked]),[["Unseen",false],["Parent",true]]);
  assert.deepEqual(second.list[1].subTaskList.map(x=>[x.text,x.checked]),[["A",true],["B",true]]);
  assert.deepEqual(await read(db),second.list);
 }finally{db.close();}
});
test("invalid or stale child completion cannot change persisted rows",async()=>{
 const db=await open();try{
  const a={...row("Parent"),subTaskList:[{text:"Child",checked:false}]},p=taskPosition([a],0);
  await write(db,[a]);
  await assert.rejects(completeTaskTransaction(db,a.listId,p,{checked:true,childChange:{index:1,checked:true}}));
  assert.deepEqual(await read(db),[a]);
  const newer={...a,subTaskList:[{text:"Edited elsewhere",checked:false}]};
  await write(db,[newer]);
  await assert.rejects(completeTaskTransaction(db,a.listId,p,{checked:true,childChange:{index:0,checked:true}}));
  assert.deepEqual(await read(db),[newer]);
 }finally{db.close();}
});

test("completion cannot check the surviving twin after the selected identical row disappears",async()=>{
 const db=await open();try{
   const twin=row("Same"),anchor=row("Between"),visible=[twin,anchor,{...twin}],latest=[anchor,{...twin}];
   await write(db,latest);
   await assert.rejects(completeTaskTransaction(db,twin.listId,taskPosition(visible,0),{checked:true,sourceSignature:JSON.stringify(visible),moveToBottom:true}));
   assert.deepEqual(await read(db),latest);
 }finally{db.close();}
});
