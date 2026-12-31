import test from "node:test";
import assert from "node:assert/strict";
import { indexedDB } from "fake-indexeddb";
import tasksHelper from "../src/helpers/tasksHelper.js";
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
  await assert.rejects(moveBatch(db, from, to, [0], JSON.stringify([row("edited before selection")])));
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


test("batch move resolves current selected positions, preserves unseen source and destination changes, and undo restores actual order", async () => {
  const snapshot = [row("first"),row("keep"),row("last",from,{desc:"notes"})];
  const live = [row("unseen first"),snapshot[0],row("updated keep"),snapshot[2],row("unseen last")];
  const db = await setup(live);
  await appendTask(db,to,row("destination",to));
  const result = await moveBatch(db,from,to,[0,2],JSON.stringify(snapshot));
  assert.deepEqual(result.changes[from],[live[0],live[2],live[4]]);
  assert.deepEqual(result.changes[to],[row("destination",to),{...snapshot[0],listId:to},{...snapshot[2],listId:to}]);
  assert.deepEqual(result.undo.selected,[1,3]);
  await undoBatch(db,result.undo);
  assert.deepEqual(await read(db,from),live);
  assert.deepEqual(await read(db,to),[row("destination",to)]);
});

test("changed, missing or ambiguous selected rows abort the entire batch even when other rows match", async () => {
  const snapshot=[row("first"),row("second")];
  for(const live of [[row("first"),row("edited second")],[row("first")],[row("first"),row("second"),row("second")]]){
    const db=await setup(live);
    await assert.rejects(moveBatch(db,from,to,[0,1],JSON.stringify(snapshot)));
    assert.deepEqual(await read(db,from),live);
    assert.equal(await read(db,to),undefined);
  }
  const db=await setup([row("first"),row("second")]);
  await assert.rejects(moveBatch(db,from,to,[1],JSON.stringify([row("first"),row("second"),row("second")])));
  assert.deepEqual(await read(db,from),snapshot);
});


test("batch undo restores contiguous runs near surviving source anchors after other-tab inserts and edits", async () => {
  const rows=[row("A"),row("B"),row("anchor1"),row("C"),row("anchor2"),row("D"),row("E")];
  const db=await setup(rows);
  const moved=await moveBatch(db,from,to,[0,1,3,5,6],JSON.stringify(rows));
  await rescheduleBatch(db,[from],()=>({changes:{[from]:[row("new head"),rows[2],row("new middle"),rows[4],row("new tail")]}}));
  await undoBatch(db,moved.undo);
  assert.deepEqual((await read(db,from)).map(row=>row.text),["new head","A","B","anchor1","new middle","C","anchor2","D","E","new tail"]);
});

test("batch undo handles missing and duplicate anchors without reordering unrelated rows", async () => {
  const rows=[row("first"),row("anchor"),row("second"),row("gone"),row("third")];
  const db=await setup(rows);
  const moved=await moveBatch(db,from,to,[0,2,4],JSON.stringify(rows));
  const live=[row("anchor"),row("unseen"),row("anchor")];
  await rescheduleBatch(db,[from],()=>({changes:{[from]:live}}));
  await undoBatch(db,moved.undo);
  assert.deepEqual(await read(db,from),[...live,rows[0],rows[2],rows[4]]);
});

test("automatically sorted batch move and undo keep later captures in time order", async () => {
  const reorder = tasksHelper.reorderTasksList;
  const rows = [row("early",from,{time:"08:00",checked:false}),row("noon",from,{time:"12:00",checked:false})];
  const destination = [row("late",to,{time:"16:00",checked:false}),row("untimed",to,{time:null,checked:false})];
  const db = await setup(rows);
  for (const task of destination) await appendTask(db,to,task,reorder);
  const moved = await moveBatch(db,from,to,[0,1],JSON.stringify(rows),reorder);
  assert.deepEqual(await read(db,to),[...rows.map(task=>({...task,listId:to})),...destination]);
  const sourceCapture = row("source capture",from,{time:"11:00",checked:false});
  const targetCapture = row("target capture",to,{time:"10:00",checked:false});
  await appendTask(db,from,sourceCapture,reorder);
  await appendTask(db,to,targetCapture,reorder);
  await undoBatch(db,moved.undo,reorder);
  assert.deepEqual(await read(db,from),[rows[0],sourceCapture,rows[1]]);
  assert.deepEqual(await read(db,to),[targetCapture,...destination]);
});

test("sorted batch undo identifies the original moved positions even with identical destination tasks", async () => {
  const reorder = tasksHelper.reorderTasksList;
  const same = row("same",from,{time:"08:00",checked:false});
  const late = row("late",from,{time:"12:00",checked:false});
  const rows = [same,late];
  const destination = [{...same,listId:to},row("same-time anchor",to,{time:"08:00",checked:false}),row("untimed",to,{time:null,checked:false})];
  const db = await setup(rows);
  for (const task of destination) await appendTask(db,to,task,reorder);
  const moved = await moveBatch(db,from,to,[0,1],JSON.stringify(rows),reorder);
  assert.deepEqual(await read(db,to),[destination[0],destination[1],{...same,listId:to},{...late,listId:to},destination[2]]);
  await undoBatch(db,moved.undo,reorder);
  assert.deepEqual(await read(db,from),rows);
  assert.deepEqual(await read(db,to),destination);
  const again = await moveBatch(db,from,to,[0,1],JSON.stringify(rows),reorder);
  const newTask = row("another",to,{time:"10:00",checked:false});
  await appendTask(db,to,newTask,reorder);
  const before = await read(db,to);
  await assert.rejects(undoBatch(db,again.undo,reorder));
  assert.deepEqual(await read(db,from),[]);
  assert.deepEqual(await read(db,to),before);
});

test("batch undo atomically restores a moved task with its exact editor draft", async () => {
  const rows = [row("first",from,{subTaskList:[]}),row("second",from,{subTaskList:[]})];
  const db = await setup(rows);
  const prior = row("existing",to,{subTaskList:[]});
  await appendTask(db,to,prior);
  const moved = await moveBatch(db,from,to,[0,1],JSON.stringify(rows));
  const target = moved.changes[to], editor = { index: 1, signature: JSON.stringify(target[1]),
    sourceSignature: JSON.stringify(target), patch: {text:"first edited",subTaskList:[{text:"draft",checked:false}]} };
  await undoBatch(db,moved.undo,undefined,editor);
  assert.deepEqual(await read(db,from),[{...rows[0],...editor.patch},rows[1]]);
  assert.deepEqual(await read(db,to),[prior]);
});

test("batch undo never attaches a draft to an identical unrelated destination row", async () => {
  const task = row("same",from,{subTaskList:[]});
  const existing = {...task,listId:to};
  const db = await setup([task]);await appendTask(db,to,existing);
  const moved = await moveBatch(db,from,to,[0],JSON.stringify([task]));
  const target = moved.changes[to], snapshot = JSON.stringify(target);
  const editor = {index:0,signature:JSON.stringify(target[0]),sourceSignature:snapshot,patch:{subTaskList:[{text:"unsubmitted"}]}};
  await assert.rejects(undoBatch(db,moved.undo,undefined,editor));
  assert.deepEqual(await read(db,from),[]);
  assert.deepEqual(await read(db,to),target);
  await undoBatch(db,moved.undo,undefined,{...editor,index:1});
  assert.deepEqual(await read(db,from),[{...task,...editor.patch}]);
  assert.deepEqual(await read(db,to),[existing]);
});

test("batch undo leaves an unrelated unique draft untouched and aborts on unclear editor identity", async () => {
  const task = row("moved",from,{subTaskList:[]}), existing = row("other",to,{subTaskList:[]});
  const db = await setup([task]);await appendTask(db,to,existing);
  const moved = await moveBatch(db,from,to,[0],JSON.stringify([task]));
  const target = moved.changes[to];
  const editor = {index:0,signature:JSON.stringify(existing),sourceSignature:JSON.stringify(target),patch:{subTaskList:[{text:"other draft"}]}};
  await assert.rejects(undoBatch(db,moved.undo,undefined,{...editor,index:1}));
  assert.deepEqual(await read(db,from),[]);
  assert.deepEqual(await read(db,to),target);
  await undoBatch(db,moved.undo,undefined,editor);
  assert.deepEqual(await read(db,from),[task]);
  assert.deepEqual(await read(db,to),[existing]);
});
