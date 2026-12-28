import test from "node:test";
import assert from "node:assert/strict";
import { IDBFactory } from "fake-indexeddb";
import { backupStores, clearProfileData, parseBackup, readBackup, restoreBackup } from "../src/helpers/backupData.mjs";

const currentTask = { text: "原有任务", listId: "20261215", subTaskList: [] };
const targetTask = {
  text: "核对计划", listId: "研究", desc: "本地笔记", checked: false,
  subTaskList: [{ text: "核对图表", checked: true }],
};
const rule = "DTSTART:20261216T090000Z\nRRULE:FREQ=WEEKLY";
const modern = {
  config: JSON.stringify({ version: "2.2.0", language: "zh-CN" }),
  customTodoListIds: JSON.stringify([{ listId: "研究", listName: "研究" }]),
  todoLists: { "研究": [targetTask], "20261216": [] },
  repeating_events: { weekly: { id: "weekly", repeating_rule: rule, data: targetTask } },
  repeating_events_by_date: { "20261216": { weekly: true } },
};

function openDb() {
  return new Promise((resolve, reject) => {
    const request = new IDBFactory().open("weekToDo");
    request.onupgradeneeded = () => {
      for (const name of Object.values(backupStores)) request.result.createObjectStore(name);
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

async function setup() {
  const db = await openDb();
  const values = new Map([["unrelated", "keep me"]]);
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
    keys: () => [...values.keys()],
  };
  await restoreBackup(db, storage, parseBackup(JSON.stringify({
    config: '{"language":"en"}',
    todoLists: { "20261215": [currentTask] },
  })));
  return { db, storage };
}

test("v2.2 backup round-trips lists, settings, subtasks, notes and recurrence", async () => {
  const { db, storage } = await setup();
  let validated = 0;
  const parsed = parseBackup(JSON.stringify(modern), (ruleText) => {
    assert.equal(ruleText, rule);
    validated++;
  });
  assert.equal(validated, 1);
  await restoreBackup(db, storage, parsed);
  const exported = JSON.parse(JSON.stringify(await readBackup(db, storage)));
  const restoredConfig = JSON.parse(exported.config);
  assert.deepEqual(restoredConfig, { version: "2.2.0", language: "zh-CN", importing: true });
  exported.config = modern.config;
  assert.deepEqual(exported, modern);
  assert.equal(storage.getItem("unrelated"), "keep me");
  db.close();
});

test("legacy backups without recurrence tables are accepted and clear old recurrence data", async () => {
  const { db, storage } = await setup();
  await restoreBackup(db, storage, parseBackup(JSON.stringify(modern)));
  await restoreBackup(db, storage, parseBackup('{"config":"{}","todoLists":{}}'));
  assert.deepEqual(JSON.parse(JSON.stringify(await readBackup(db, storage))), {
    config: '{"importing":true}', customTodoListIds: "[]", todoLists: {},
    repeating_events: {}, repeating_events_by_date: {},
  });
  db.close();
});

test("invalid JSON, missing tables, and malformed settings, tasks and recurring rules are rejected", () => {
  for (const payload of [
    "{", "null", '{"config":"{}"}',
    JSON.stringify({ ...modern, config: "[]" }),
    JSON.stringify({ ...modern, customTodoListIds: "{}" }),
    JSON.stringify({ ...modern, todoLists: { list: [{ text: 123 }] } }),
    JSON.stringify({ config: modern.config, todoLists: {} }),
    JSON.stringify({ ...modern, repeating_events: undefined }),
    JSON.stringify({ ...modern, repeating_events: null }),
    JSON.stringify({ ...modern, repeating_events_by_date: { "20261216": [] } }),
  ]) assert.throws(() => parseBackup(payload));
  assert.throws(() => parseBackup(JSON.stringify(modern), () => { throw Error("invalid recurrence"); }));
});

test("a failed database write rolls back clears and preserves old settings", async () => {
  const { db, storage } = await setup();
  const before = await readBackup(db, storage);
  const backup = parseBackup(JSON.stringify(modern));
  // Inject a write failure after other transaction requests have already been queued.
  backup.stores.repeating_events.weekly.data.inMemoryOnly = () => {};
  await assert.rejects(restoreBackup(db, storage, backup), { name: "DataCloneError" });
  assert.deepEqual(await readBackup(db, storage), before);
  db.close();
});

test("a settings write failure aborts the database transaction and restores old settings", async () => {
  const { db, storage } = await setup();
  const before = await readBackup(db, storage);
  const setItem = storage.setItem;
  storage.setItem = (key, value) => {
    if (key === "customTodoListIds") throw new Error("storage quota");
    setItem(key, value);
  };
  await assert.rejects(restoreBackup(db, storage, parseBackup(JSON.stringify(modern))), /storage quota/);
  assert.deepEqual(await readBackup(db, storage), before);
  assert.equal(storage.getItem("unrelated"), "keep me");
  db.close();
});

test("clearing the selected profile rolls back storage and all three database tables on failure", async () => {
  const { db, storage } = await setup();
  await restoreBackup(db, storage, parseBackup(JSON.stringify(modern)));
  storage.setItem("syncConfig-v1", "existing connection");
  const before = await readBackup(db, storage);
  const removeItem = storage.removeItem;
  storage.removeItem = key => {
    if (key === "customTodoListIds") throw Error("storage unavailable");
    removeItem(key);
  };
  await assert.rejects(clearProfileData(db, storage), /storage unavailable/);
  assert.deepEqual(await readBackup(db, storage), before);
  assert.equal(storage.getItem("unrelated"), "keep me");
  assert.equal(storage.getItem("syncConfig-v1"), "existing connection");
  storage.removeItem = removeItem;
  // Another profile is outside storage.keys(), so it must not be cleared.
  storage.setItem("another-profile", "keep");
  const keys = storage.keys;
  storage.keys = () => keys().filter(key => key !== "another-profile");
  await clearProfileData(db, storage);
  assert.deepEqual(JSON.parse(JSON.stringify(await readBackup(db, storage))), {
    config: null, customTodoListIds: null, todoLists: {},
    repeating_events: {}, repeating_events_by_date: {},
  });
  assert.equal(storage.getItem("syncConfig-v1"), null);
  assert.equal(storage.getItem("another-profile"), "keep");
  db.close();
});

test("queued backup reads capture list metadata after the pending write", async () => {
  const { db, storage } = await setup();
  const tx = db.transaction(backupStores.todoLists, "readwrite");
  const write = tx.objectStore(backupStores.todoLists).put([targetTask], "研究");
  write.onsuccess = () => storage.setItem("customTodoListIds", modern.customTodoListIds);
  const exported = await readBackup(db, storage);
  assert.equal(exported.customTodoListIds, modern.customTodoListIds);
  assert.deepEqual(exported.todoLists["研究"], [targetTask]);
  db.close();
});

test("a failed queued restore preserves preferences changed after it was requested", async () => {
  const { db, storage } = await setup();
  const tx = db.transaction(backupStores.todoLists, "readwrite");
  const req = tx.objectStore(backupStores.todoLists).count();
  const newerConfig = '{"language":"en","darkTheme":true}';
  req.onsuccess = () => storage.setItem("config", newerConfig);
  const setItem = storage.setItem;
  storage.setItem = (key, value) => {
    if (key === "customTodoListIds") throw Error("storage quota");
    setItem(key, value);
  };
  await assert.rejects(restoreBackup(db, storage, parseBackup(JSON.stringify(modern))), /storage quota/);
  const current = await readBackup(db, storage);
  assert.equal(current.config, newerConfig);
  assert.deepEqual(current.todoLists["20261215"], [currentTask]);
  db.close();
});

test("task-only restore never writes device settings and keeps concurrent preferences", async () => {
  const { db, storage } = await setup();
  const newerConfig = '{"language":"en","darkTheme":true}';
  const results = await readBackup(db, storage);
  const setItem = storage.setItem;
  storage.setItem = (key, value) => {
    if (key === "config" && value !== newerConfig) throw Error("task sync must not write config");
    setItem(key, value);
  };
  await restoreBackup(db, storage, parseBackup(JSON.stringify(modern)), current => {
    assert.deepEqual(current.todoLists, results.todoLists);
    storage.setItem("config", newerConfig);
  }, { preserveConfig: true });
  const exported = await readBackup(db, storage);
  assert.equal(exported.config, newerConfig);
  assert.deepEqual(exported.todoLists["研究"], [targetTask]);
  assert.equal(exported.customTodoListIds, modern.customTodoListIds);
  db.close();
});

test("duplicate custom list IDs and unsafe dictionary keys are rejected, equal names and legacy data stay valid", () => {
  const lists = JSON.parse(modern.customTodoListIds);
  assert.throws(() => parseBackup(JSON.stringify({ ...modern, customTodoListIds: JSON.stringify([...lists, { ...lists[0], listName: "Duplicate" }]) })), /Invalid WeekToDo backup/);
  const sameName = [...lists, { listId: "另一份", listName: lists[0].listName }];
  assert.deepEqual(parseBackup(JSON.stringify({ ...modern, customTodoListIds: JSON.stringify(sameName) })).lists, sameName);
  for (const key of ["__proto__", "constructor", "prototype", "toString", "hasOwnProperty"]) {
    for (const part of [
      { customTodoListIds: JSON.stringify([{ listId: key, listName: "Invalid" }]) },
      { todoLists: { [key]: [] } },
      { todoLists: { "研究": [{ text: "Invalid target", listId: key }] } },
      { repeating_events: { [key]: { id: key, repeating_rule: rule, data: targetTask } } },
      { repeating_events_by_date: { [key]: {} } },
      { repeating_events_by_date: { "20261216": { [key]: true } } },
    ]) assert.throws(() => parseBackup(JSON.stringify({ ...modern, ...part })), /Invalid WeekToDo backup/);
  }
  assert.deepEqual(parseBackup('{"config":"{}","todoLists":{"legacy":[{"text":"Old task"}]}}').stores.todoLists, { legacy: [{ text: "Old task" }] });
});
