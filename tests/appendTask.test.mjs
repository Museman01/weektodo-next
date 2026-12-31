import test from "node:test";
import assert from "node:assert/strict";
import { indexedDB } from "fake-indexeddb";
import { reuseRowsAfterAppend } from "../src/helpers/taskUndoPlan.mjs";
import { appendTask } from "../src/repositories/appendTask.mjs";

let seq = 0;
const connect = (name) => new Promise((resolve, reject) => {
  const req = indexedDB.open(name, 1);
  req.onerror = () => reject(req.error);
  req.onupgradeneeded = () => req.result.createObjectStore("todo_lists");
  req.onsuccess = () => resolve(req.result);
});
const newPair = async () => {
  const name = "append-test-" + ++seq;
  return [await connect(name), await connect(name)];
};
const read = (db, day) => new Promise((resolve, reject) => {
  const req = db.transaction("todo_lists").objectStore("todo_lists").get(day);
  req.onerror = () => reject(req.error);
  req.onsuccess = () => resolve(req.result);
});

test("simultaneous task creation in separate connections preserves both tasks", async () => {
  const [a, b] = await newPair();
  try {
    await appendTask(a, "today", { text: "base" });
    await Promise.all([
      appendTask(a, "today", { text: "from tab A" }),
      appendTask(b, "today", { text: "from tab B" }),
    ]);
    assert.deepEqual((await read(b, "today")).map(t => t.text), ["base", "from tab A", "from tab B"]);
  } finally { a.close(); b.close(); }
});

test("a failed append keeps saved tasks; successful reorder returns the exact new row", async () => {
  const [a, b] = await newPair();
  try {
    await appendTask(a, "today", { text: "B" });
    await assert.rejects(appendTask(b, "today", { text: "Lost" }, () => { throw Error("write cancelled"); }), /write cancelled/);
    assert.deepEqual((await read(a, "today")).map(t => t.text), ["B"]);
    const saved = await appendTask(b, "today", { text: "A" },
      list => list.sort((x, y) => x.text.localeCompare(y.text)));
    assert.equal(saved.index, 0);
    assert.equal(saved.list[saved.index].text, "A");
    assert.deepEqual((await read(a, "today")).map(t => t.text), ["A", "B"]);
  } finally { a.close(); b.close(); }
});

test("append reconciliation preserves existing identities, even for a newly identical row", () => {
  const a={text:"A"}, b={text:"B"}, duplicate={text:"A"};
  const saved={list:[{...a},{...b},duplicate],index:2};
  const next=reuseRowsAfterAppend([a,b],saved);
  assert.equal(next[0],a);assert.equal(next[1],b);assert.equal(next[2],duplicate);
  const otherA={text:"A"};
  const existingDuplicate=reuseRowsAfterAppend([a,otherA],{list:[{...a},{...a},{text:"C"}],index:2});
  assert.equal(existingDuplicate[0],a);assert.equal(existingDuplicate[1],otherA);
});
test("append reconciliation preserves other-tab changes and stable sorted tasks without guessing duplicates", () => {
  const a={text:"A"}, b={text:"B"}, c={text:"C"};
  const changed={...b,text:"Edited elsewhere"}, unseen={text:"Unseen"};
  const next=reuseRowsAfterAppend([a,b,c],{list:[{text:"New"},{...c},changed,unseen,{...a}],index:0});
  assert.equal(next[1],c);assert.equal(next[2],changed);assert.equal(next[3],unseen);assert.equal(next[4],a);
  const original={text:"A"}, copy={text:"A"};
  const ambiguous=reuseRowsAfterAppend([original,copy],{list:[{text:"A"},unseen,{text:"A"},{text:"New"}],index:3});
  assert.notEqual(ambiguous[0],original);assert.notEqual(ambiguous[2],copy);
});

test("destination is revalidated when a queued append reaches its write transaction", async () => {
  const [a,b] = await newPair();
  try {
    const id = "custom-list";
    await appendTask(a,id,{text:"existing"});
    let available = true;
    const deletion = new Promise((resolve,reject)=>{
      const tx=a.transaction("todo_lists","readwrite");
      tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
      const store=tx.objectStore("todo_lists"),get=store.get(id);
      get.onsuccess=()=>{
        available=false;
        store.delete(id);
      };
    });
    const attempt=appendTask(b,id,{text:"pending capture"},undefined,()=>available);
    await deletion;
    await assert.rejects(attempt,/selected list no longer exists/);
    assert.equal(await read(a,id),undefined,"append must not recreate the deleted row");
    await appendTask(b,"surviving-list",{text:"pending capture"},undefined,()=>true);
    assert.deepEqual(await read(a,"surviving-list"),[{text:"pending capture"}]);
  } finally { a.close(); b.close(); }
});
