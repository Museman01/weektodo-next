import {test} from "node:test";
import assert from "node:assert/strict";
import {normalizedListName, planCustomListRename, availableCustomListId, planPersistedListRename} from "../src/helpers/customListName.mjs";

test("custom list rename validates trimmed names and targets stable ID without mutating list order", () => {
  const lists = [{listId:"b",listName:"Other"},{listId:"a",listName:"Original",color:"blue"}];
  const original = JSON.stringify(lists);
  const plan = planCustomListRename(lists,"a","  New name  ");
  assert.equal(plan.index,1);
  assert.equal(plan.name,"New name");
  assert.equal(plan.changed,true);
  assert.deepEqual(plan.lists,[lists[0],{listId:"a",listName:"New name",color:"blue"}]);
  assert.equal(JSON.stringify(lists),original);
  assert.equal(planCustomListRename(lists,"a"," Original ").changed,false);
  assert.equal(planCustomListRename(lists,"missing","Rename"),null);
  assert.equal(planCustomListRename(lists,"a","  "),null);
  assert.equal(normalizedListName("x".repeat(120)),"x".repeat(120));
  assert.equal(normalizedListName("x".repeat(121)),null);
});

test("repeated list creation at the same timestamp never reuses another list or cached task key", () => {
  const seed = "20261229T090000000";
  const lists = [{ listId: seed, listName: "Original" }];
  const tasks = { [seed + "-1"]: [{ text: "Keep me" }] };
  assert.equal(availableCustomListId(seed, [], {}), seed);
  assert.equal(availableCustomListId(seed, lists, tasks), seed + "-2");
  lists.push({ listId: seed + "-2", listName: "Second" });
  assert.equal(availableCustomListId(seed, lists, tasks), seed + "-3");
  assert.deepEqual(tasks[seed + "-1"], [{ text: "Keep me" }]);
});

test("stale list rename changes only the intended saved descriptor, and rejects a concurrent rename or deletion", () => {
  const local = [{ listId: "a", listName: "A" }, { listId: "b", listName: "B" }];
  const persisted = [{ listId: "c", listName: "New elsewhere" }, { listId: "b", listName: "B elsewhere" }, local[0]];
  const plan = planPersistedListRename(local, persisted, "a", "A renamed");
  assert.equal(plan.ui.index, 0);
  assert.equal(plan.saved.index, 2);
  assert.deepEqual(plan.saved.lists, [persisted[0], persisted[1], { listId: "a", listName: "A renamed" }]);
  assert.equal(planPersistedListRename(local, persisted, "b", "Stale overwrite"), null);
  assert.equal(planPersistedListRename(local, persisted.slice(0, 2), "a", "Missing"), null);
  assert.equal(planPersistedListRename(local, [...persisted, local[0]], "a", "Ambiguous"), null);
  const already = planPersistedListRename(local, persisted, "b", "B elsewhere");
  assert.equal(already.saved.changed, false);
  assert.equal(already.ui.changed, true);
  assert.equal(local[0].listName, "A");
  assert.equal(persisted[2].listName, "A");
});
