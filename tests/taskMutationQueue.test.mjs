import test from "node:test";
import assert from "node:assert/strict";
import { enqueueTaskMutation, pendingTaskMutation, waitForTaskMutations } from "../src/helpers/taskMutationQueue.mjs";

test("Undo waits for every queued edit in order, including a later queued row mutation",async()=>{
 const store={},order=[];
 let release;
 const hold=new Promise(resolve=>{release=resolve});
 enqueueTaskMutation(store,"list",async()=>{await hold;order.push("title")});
 enqueueTaskMutation(store,"list",async()=>{order.push("child")});
 const undo=waitForTaskMutations(store,["list"]).then(()=>order.push("undo"));
 enqueueTaskMutation(store,"list",async()=>{order.push("last edit")});
 await Promise.resolve();assert.deepEqual(order,[]);
 await enqueueTaskMutation(store,"other",async()=>{order.push("other list")});
 release();await undo;
 assert.deepEqual(order,["other list","title","child","last edit","undo"]);
 assert.equal(pendingTaskMutation(store,"list"),undefined);
});
test("independent store and failed work cannot leave a blocked queue",async()=>{
 const store={},other={},events=[];
 await assert.rejects(enqueueTaskMutation(store,"list",()=>{throw Error("failed")}));
 await enqueueTaskMutation(other,"list",()=>events.push("other"));
 await enqueueTaskMutation(store,"list",()=>events.push("next"));
 await waitForTaskMutations(store,["list"]);
 assert.deepEqual(events,["other","next"]);
 assert.equal(pendingTaskMutation(store,"list"),undefined);
});
