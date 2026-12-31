import test from "node:test";
import assert from "node:assert/strict";
import { enqueueTaskMutation } from "../src/helpers/taskMutationQueue.mjs";
import { settleTaskAppend } from "../src/helpers/settleTaskAppend.mjs";

test("capture waits for later editor writes and finds the new row in latest storage",async()=>{
 const original={text:"Original"},appended={text:"Capture"},edited={text:"Edited",subTaskList:[{text:"Child"}]};
 const store={getters:{todoLists:{list:[original]}}};
 const before=JSON.stringify([original]);let release;
 const hold=new Promise(r=>release=r);
 store.getters.todoLists.list=[edited];
 enqueueTaskMutation(store,"list",()=>hold);
 let reads=0;
 const result=settleTaskAppend(store,"list",{list:[original,appended],index:1},before,async()=>{reads++;return [edited,appended]});
 await Promise.resolve();assert.equal(reads,0);release();
 assert.deepEqual(await result,{list:[edited,appended],index:1});
});
test("capture identifies unchanged duplicate but refuses stale ambiguous occurrence",async()=>{
 const a={text:"Same"},saved={list:[a,{...a}],index:1};
 const store={getters:{todoLists:{list:[a]}}};
 assert.equal((await settleTaskAppend(store,"list",saved,JSON.stringify([a]),async()=>{throw Error("not needed")})).index,1);
 store.getters.todoLists.list=[a,{text:"Other"}];
 assert.deepEqual(await settleTaskAppend(store,"list",saved,JSON.stringify([a]),async()=>[a,{text:"Other"}]),{list:[a,{text:"Other"}],index:-1});
});
