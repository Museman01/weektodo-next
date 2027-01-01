import test from "node:test";
import assert from "node:assert/strict";
import { indexedDB } from "fake-indexeddb";
import { saveRecurringDefinition, syncRecurringDate } from "../src/repositories/syncRecurringDate.mjs";

let seq = 0;
const open = name => new Promise((resolve, reject) => {
  const request = indexedDB.open(name, 1);
  request.onupgradeneeded = () => {
    for (const name of ["todo_lists", "repeating_events", "repeating_events_by_date"]) request.result.createObjectStore(name);
  };
  request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
});
const write = (db, store, id, value) => new Promise((resolve, reject) => {
  const tx = db.transaction(store,"readwrite");
  tx.oncomplete = resolve; tx.onabort = () => reject(tx.error);
  tx.objectStore(store).put(value,id);
});
const read = (db, store, id) => new Promise((resolve, reject) => {
  const r = db.transaction(store).objectStore(store).get(id);
  r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
});
const today = "20270101", tomorrow = "20270102", yesterday = "20261231";
const event = { id: "rule", data: { text: "Recurring", checked: false, repeatingEvent: "rule" } };
const independent = { text: "Independent future task", checked: false };

test("concurrent recurrence generation preserves unseen tasks and reserves exactly one occurrence", async () => {
  const name = "recurring-date-" + ++seq, a = await open(name), b = await open(name);
  try {
    await saveRecurringDefinition(a, event, today);
    await write(a,"todo_lists",tomorrow,[independent]);
    await Promise.all([syncRecurringDate(a,tomorrow,["rule"],today),syncRecurringDate(b,tomorrow,["rule"],today)]);
    assert.deepEqual(await read(a,"todo_lists",tomorrow),[independent,{...event.data,listId:tomorrow}]);
    assert.deepEqual(await read(a,"repeating_events_by_date",tomorrow),{rule:true});
  } finally { a.close(); b.close(); }
});

test("a stale cached rule that has been removed must not regenerate an occurrence", async () => {
  const db = await open("recurring-date-" + ++seq);
  try {
    await write(db,"todo_lists",tomorrow,[independent]);
    const result = await syncRecurringDate(db,tomorrow,["missing"],today);
    assert.deepEqual(result,{list:[independent],markers:{}});
    assert.deepEqual(await read(db,"todo_lists",tomorrow),[independent]);
  } finally { db.close(); }
});

test("marked deleted occurrences are not regenerated and unmarked existing rows are not duplicated", async () => {
  const db = await open("recurring-date-" + ++seq);
  try {
    await saveRecurringDefinition(db,event,today);
    await write(db,"todo_lists",today,[independent]);
    await syncRecurringDate(db,today,["rule"],today);
    assert.deepEqual(await read(db,"todo_lists",today),[independent]);
    await write(db,"todo_lists",tomorrow,[independent,{...event.data,listId:tomorrow}]);
    const result = await syncRecurringDate(db,tomorrow,["rule"],today);
    assert.equal(result.list.length,2);
    assert.deepEqual(result.markers,{rule:true});
  } finally { db.close(); }
});

test("orphan cleanup keeps past history and unmarked source tasks but removes marked future occurrences", async () => {
  const db = await open("recurring-date-" + ++seq);
  try {
    const marked = { text:"Marked old occurrence",repeatingEvent:"deleted",checked:true };
    const source = { text:"Unmarked interrupted source",repeatingEvent:"failed" };
    await write(db,"todo_lists",tomorrow,[marked,source,independent]);
    await write(db,"repeating_events_by_date",tomorrow,{deleted:true});
    await write(db,"todo_lists",yesterday,[marked,independent]);
    await write(db,"repeating_events_by_date",yesterday,{deleted:true});
    assert.deepEqual((await syncRecurringDate(db,tomorrow,[],today)).list,[{...source,repeatingEvent:null},independent]);
    assert.deepEqual((await syncRecurringDate(db,yesterday,[],today)).list,[{...marked,repeatingEvent:null},independent]);
    assert.deepEqual(await read(db,"todo_lists",tomorrow),[{...source,repeatingEvent:null},independent]);
  } finally { db.close(); }
});

test("new recurrence definitions merge current date markers and collisions cannot overwrite existing definitions", async () => {
  const db = await open("recurring-date-" + ++seq);
  try {
    await write(db,"repeating_events_by_date",today,{previous:true});
    assert.deepEqual(await saveRecurringDefinition(db,event,today),{previous:true,rule:true});
    await assert.rejects(saveRecurringDefinition(db,{...event,data:{text:"Collision"}},tomorrow));
    assert.deepEqual(await read(db,"repeating_events","rule"),event);
    assert.equal(await read(db,"repeating_events_by_date",tomorrow),undefined);
  } finally { db.close(); }
});

test("aborting marker persistence also rolls back the generated row", async () => {
  const db = await open("recurring-date-" + ++seq);
  try {
    await saveRecurringDefinition(db,event,today);
    await write(db,"todo_lists",tomorrow,[independent]);
    const adapter = {
      transaction(...args) {
        const tx = db.transaction(...args), get = tx.objectStore.bind(tx), dates = get("repeating_events_by_date");
        const put = dates.put.bind(dates);
        dates.put = (...args) => {const request=put(...args);request.addEventListener("success",()=>tx.abort(),{once:true});return request;};
        tx.objectStore = name => name === "repeating_events_by_date" ? dates : get(name);
        return tx;
      }
    };
    await assert.rejects(syncRecurringDate(adapter,tomorrow,["rule"],today));
    assert.deepEqual(await read(db,"todo_lists",tomorrow),[independent]);
    assert.equal(await read(db,"repeating_events_by_date",tomorrow),undefined);
  } finally { db.close(); }
});

test("rule end dates keep the existing serialized representation rather than cloning locale functions", async () => {
  const db = await open("recurring-date-" + ++seq);
  try {
    const end = { locale: { format() {} }, toJSON() { return "2027-01-08T00:00:00.000Z"; } };
    const rule = {...event, start_date: new Date("2027-01-01T00:00:00Z"), end_date: end};
    await saveRecurringDefinition(db,rule,today);
    assert.deepEqual(await read(db,"repeating_events","rule"),JSON.parse(JSON.stringify(rule)));
  } finally { db.close(); }
});

test("creating a recurring rule updates the exact source and fresh independent rows atomically", async () => {
  const db=await open("recurring-date-" + ++seq);
  try{
    const source={text:"Source",checked:false,listId:today,repeatingEvent:null};
    const options={expected:{before:source,index:0},sourceSignature:JSON.stringify([source])};
    await write(db,"todo_lists",today,[source,independent]);
    const result=await saveRecurringDefinition(db,event,today,options);
    assert.equal(result.index,0);
    assert.deepEqual(await read(db,"todo_lists",today),[{...source,repeatingEvent:"rule"},independent]);
    assert.deepEqual((await read(db,"repeating_events","rule")).data,{...source,repeatingEvent:"rule"});
    assert.deepEqual(await read(db,"repeating_events_by_date",today),{rule:true});
  }finally{db.close()}
});
test("source write abort rolls back the rule, marker and source together, permitting retry", async () => {
  const db=await open("recurring-date-" + ++seq);
  try{
    const source={text:"Source",checked:false,listId:today,repeatingEvent:null};
    const options={expected:{before:source,index:0},sourceSignature:JSON.stringify([source])};
    await write(db,"todo_lists",today,[source]);
    const adapter={transaction(...args){
      const tx=db.transaction(...args),objectStore=tx.objectStore.bind(tx),tasks=objectStore("todo_lists"),put=tasks.put.bind(tasks);
      tasks.put=(...args)=>{const request=put(...args);request.addEventListener("success",()=>tx.abort(),{once:true});return request;};
      tx.objectStore=name=>name==="todo_lists"?tasks:objectStore(name);return tx;
    }};
    await assert.rejects(saveRecurringDefinition(adapter,event,today,options));
    assert.deepEqual(await read(db,"todo_lists",today),[source]);
    assert.equal(await read(db,"repeating_events","rule"),undefined);
    assert.equal(await read(db,"repeating_events_by_date",today),undefined);
    await saveRecurringDefinition(db,event,today,options);
    assert.equal((await read(db,"todo_lists",today))[0].repeatingEvent,"rule");
  }finally{db.close()}
});
test("a concurrently edited source cannot create a ghost recurrence", async () => {
  const db=await open("recurring-date-" + ++seq);
  try{
    const source={text:"Source",checked:false,listId:today,repeatingEvent:null};
    const options={expected:{before:source,index:0},sourceSignature:JSON.stringify([source])};
    const changed={...source,text:"Changed from another tab"};
    await write(db,"todo_lists",today,[changed]);
    await assert.rejects(saveRecurringDefinition(db,event,today,options));
    assert.deepEqual(await read(db,"todo_lists",today),[changed]);
    assert.equal(await read(db,"repeating_events","rule"),undefined);
    assert.equal(await read(db,"repeating_events_by_date",today),undefined);
  }finally{db.close()}
});
