import test from "node:test";
import assert from "node:assert/strict";
import { taskPosition, recordTaskChange, planTaskUndo } from "../src/helpers/taskUndoPlan.mjs";
const task = (text, listId = "20261215") => ({ text, listId, checked: false, repeatingEvent: null });

test("undo completion restores the previous position but preserves later text and other tasks", () => {
  const left = task("Left"), right = task("Right"), early = task("New"), item = task("Task");
  const position = taskPosition([left, item, right], 1);
  item.checked = true;
  const event = recordTaskChange("checked", position, item.listId);
  item.text = "Edited title";
  const result = planTaskUndo(event, { [item.listId]: [early, left, right, item] });
  assert.deepEqual(result.changes[item.listId].map(x => [x.text, x.checked]), [
    ["New",false], ["Left",false], ["Edited title",false], ["Right",false],
  ]);
  assert.equal(item.checked, true);
});

test("undo moving a task leaves unrelated additions and restores the original list and recurrence", () => {
  const item = task("Daily"), old = item.listId, dest = "20261216", sibling = task("Original"), extra = task("New", dest);
  item.repeatingEvent = 42;
  const position = taskPosition([item, sibling], 0);
  item.listId = dest; item.repeatingEvent = null;
  const event = recordTaskChange("moved", position, old, dest, item);
  const result = planTaskUndo(event, { [old]: [sibling], [dest]: [item, extra] });
  assert.equal(result.changes[old][0].listId, old);
  assert.equal(result.changes[old][0].repeatingEvent, 42);
  assert.deepEqual(result.changes[dest], [extra]);
});

test("undo deleting restores exactly one row even when another has the same title", () => {
  const first = task("Same"), other = task("Same");
  const position = taskPosition([first, other], 0);
  const record = recordTaskChange("deleted", position, first.listId);
  assert.deepEqual(planTaskUndo(record, { [first.listId]: [other] }).changes[first.listId], [first, other]);
  assert.equal(planTaskUndo(record, { [first.listId]: [first, other] }), null);
});

test("after a reload of the list, ambiguous duplicate matches and changed state are rejected", () => {
  const item = task("Task");
  const position = taskPosition([item], 0);
  item.checked = true;
  const record = recordTaskChange("checked", position, item.listId);
  const copy = { ...item };
  assert.equal(planTaskUndo(record, { [item.listId]: [copy, {...copy}] }), null);
  assert.equal(planTaskUndo(record, { [item.listId]: [copy] }).changes[item.listId][0].checked, false);
  item.checked = false;
  assert.equal(planTaskUndo(record, { [item.listId]: [item] }), null);
});
