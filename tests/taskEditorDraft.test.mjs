import { test } from "node:test";
import assert from "node:assert/strict";
import { taskEditorMoveDraft, subtaskMarkupMap } from "../src/helpers/taskEditorDraft.mjs";

test("moving with a child editor and pending new child produces a snapshot without mutating source",()=>{
  const task={text:"Old",desc:"Old note",subTaskList:[{text:"One",checked:true,editing:false},{text:"Two",checked:false,editing:false}]};
  const original=structuredClone(task);
  const result=taskEditorMoveDraft(task,{title:"New\n title",notes:"New note",editingIndex:1,subtaskText:"  Edited  ",newSubtaskText:"  Added  "});
  assert.deepEqual(result,{text:"New  title",desc:"New note",subTaskList:[{text:"One",checked:true,editing:false},{text:"Edited",checked:false,editing:false},{text:"Added",checked:false,editing:false}]});
  assert.deepEqual(task,original);
  result.subTaskList[0].text="Mutated snapshot";
  assert.deepEqual(task,original);
});

test("empty subtask edit preserves existing text and blank new child is ignored",()=>{
  const task={text:"Keep",subTaskList:[{text:"Child",checked:false,editing:false}]};
  const input={title:" ",notes:"",editingIndex:0,subtaskText:"  ",newSubtaskText:"  "};
  assert.deepEqual(taskEditorMoveDraft(task,input),{text:"Keep",desc:"",subTaskList:task.subTaskList});
  assert.deepEqual(taskEditorMoveDraft(task,{...input,editingIndex:-1}),{text:"Keep",desc:""});
});


test("subtask markup is derived from unique text and changes when that text changes",()=>{
  const entries=[{text:"https://example.com",checked:false},{text:"plain",checked:true},{text:"https://example.com",checked:true}];
  const calls=[];
  const render=text=>{calls.push(text);return `rendered:${text}`};
  const first=subtaskMarkupMap(entries,render);
  assert.deepEqual([...first.keys()],["https://example.com","plain"]);
  assert.equal(first.get(entries[2].text),"rendered:https://example.com");
  assert.deepEqual(calls,["https://example.com","plain"]);
  entries[1].text="edited";
  const updated=subtaskMarkupMap(entries,render);
  assert.equal(updated.get("edited"),"rendered:edited");
  assert.equal(updated.has("plain"),false);
  assert.equal(first.has("plain"),true);
  assert.equal(subtaskMarkupMap(null,render).size,0);
});
