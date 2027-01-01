import test from "node:test";
import assert from "node:assert/strict";
import { indexedDB } from "fake-indexeddb";
import { removeRecurringSeries } from "../src/repositories/removeRecurringSeries.mjs";
let seq = 0;
const open = () => new Promise((resolve, reject) => {
  const request = indexedDB.open("series-remove-" + ++seq, 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore("todo_lists");
    request.result.createObjectStore("repeating_events");
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
const write = (db, store, id, value) => new Promise((resolve, reject) => {
  const tx = db.transaction(store, "readwrite");
  tx.oncomplete = resolve; tx.onabort = () => reject(tx.error);
  tx.objectStore(store).put(value, id);
});
const read = (db, store, id) => new Promise((resolve, reject) => {
  const request = db.transaction(store).objectStore(store).get(id);
  request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
});
const series = { text: "Recurring", repeatingEvent: "rule", checked: false };
const independent = { text: "New independent task", repeatingEvent: null, checked: false };
const other = { text: "Other recurrence", repeatingEvent: "other", checked: false };
const today = "20270101";

test("delete a series across latest dated lists, keeping all independent tasks and historical occurrences", async () => {
  const db = await open();
  try {
    await write(db, "repeating_events", "rule", { id: "rule" });
    await write(db, "repeating_events", "other", { id: "other" });
    await write(db, "todo_lists", "20261231", [{ ...series, checked: true }, independent]);
    await write(db, "todo_lists", today, [series, series, independent, other]);
    await write(db, "todo_lists", "20270107", [other, series, independent]);
    await write(db, "todo_lists", "custom", [series, independent]);
    const changed = await removeRecurringSeries(db, "rule", today);
    assert.equal(changed.length, 4);
    assert.equal(await read(db, "repeating_events", "rule"), undefined);
    assert.deepEqual(await read(db, "repeating_events", "other"), { id: "other" });
    assert.deepEqual(await read(db, "todo_lists", "20261231"), [{ ...series, checked: true, repeatingEvent: null }, independent]);
    assert.deepEqual(await read(db, "todo_lists", today), [independent, other]);
    assert.deepEqual(await read(db, "todo_lists", "20270107"), [other, independent]);
    assert.deepEqual(await read(db, "todo_lists", "custom"), [{ ...series, repeatingEvent: null }, independent]);
  } finally { db.close(); }
});

test("a stale tab can refresh its previously affected list after another tab already removed the series", async () => {
  const db = await open();
  try {
    await write(db, "todo_lists", today, [independent, other]);
    const result = await removeRecurringSeries(db, "rule", today, [today]);
    assert.deepEqual(result, [{ id: today, list: [independent, other] }]);
    assert.deepEqual(await read(db, "todo_lists", today), [independent, other]);
  } finally { db.close(); }
});

test("transaction abort rolls back the rule and all occurrence removals", async () => {
  const db = await open();
  try {
    await write(db, "repeating_events", "rule", { id: "rule" });
    await write(db, "todo_lists", today, [series, independent]);
    await write(db, "todo_lists", "20270107", [series, other]);
    let injected = false;
    const adapter = {
      transaction(...args) {
        const tx = db.transaction(...args);
        const lists = tx.objectStore("todo_lists"), openCursor = lists.openCursor.bind(lists);
        lists.openCursor = (...cursorArgs) => {
          const request = openCursor(...cursorArgs);
          request.addEventListener("success", () => {
            const cursor = request.result;
            if (!cursor || injected) return;
            injected = true;
            const update = cursor.update.bind(cursor);
            cursor.update = value => {
              const write = update(value);
              write.addEventListener("success", () => tx.abort(), { once: true });
              return write;
            };
          });
          return request;
        };
        const objectStore = tx.objectStore.bind(tx);
        tx.objectStore = name => name === "todo_lists" ? lists : objectStore(name);
        return tx;
      }
    };
    await assert.rejects(removeRecurringSeries(adapter, "rule", today));
    assert.deepEqual(await read(db, "repeating_events", "rule"), { id: "rule" });
    assert.deepEqual(await read(db, "todo_lists", today), [series, independent]);
    assert.deepEqual(await read(db, "todo_lists", "20270107"), [series, other]);
  } finally { db.close(); }
});

test("stop repeating retains the exact selected future row and preserves all independent tasks", async () => {
  const db=await open();
  try{
    const selected={...series,text:"Selected occurrence",listId:"20270107"};
    await write(db,"repeating_events","rule",{id:"rule"});
    await write(db,"todo_lists",today,[series,independent]);
    await write(db,"todo_lists","20270107",[series,selected,independent]);
    const retain={listId:"20270107",expected:{before:selected,index:1},sourceSignature:JSON.stringify([series,selected])};
    const changed=await removeRecurringSeries(db,"rule",today,[],retain);
    assert.equal(changed.find(v=>v.id==="20270107").retainedIndex,0);
    assert.deepEqual(await read(db,"todo_lists","20270107"),[{...selected,repeatingEvent:null},independent]);
    assert.deepEqual(await read(db,"todo_lists",today),[independent]);
    assert.equal(await read(db,"repeating_events","rule"),undefined);
  }finally{db.close()}
});
test("a stale selected occurrence rolls the entire stop operation back", async () => {
  const db=await open();
  try{
    const changed={...series,text:"Edited from another tab"};
    await write(db,"repeating_events","rule",{id:"rule"});
    await write(db,"todo_lists",today,[changed,independent]);
    await write(db,"todo_lists","20270107",[series,other]);
    const retain={listId:today,expected:{before:series,index:0},sourceSignature:JSON.stringify([series,independent])};
    await assert.rejects(removeRecurringSeries(db,"rule",today,[],retain));
    assert.deepEqual(await read(db,"repeating_events","rule"),{id:"rule"});
    assert.deepEqual(await read(db,"todo_lists",today),[changed,independent]);
    assert.deepEqual(await read(db,"todo_lists","20270107"),[series,other]);
  }finally{db.close()}
});
