import {test} from "node:test";
import assert from "node:assert/strict";
import {normalizedListName, planCustomListRename} from "../src/helpers/customListName.mjs";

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
