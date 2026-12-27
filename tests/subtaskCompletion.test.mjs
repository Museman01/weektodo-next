import test from "node:test";
import assert from "node:assert/strict";
import { shouldCompleteParent } from "../src/helpers/subtaskCompletion.mjs";
test("only checking the final remaining subtask completes an open parent", () => {
  const one = { checked: true }, two = { checked: false };
  const task = { checked: false, subTaskList: [one, two] };
  assert.equal(shouldCompleteParent(task, one), false);
  two.checked = true;
  assert.equal(shouldCompleteParent(task, two), true);
  assert.equal(shouldCompleteParent(task, { checked: true }), false);
  task.checked = true;
  assert.equal(shouldCompleteParent(task, two), false);
  task.subTaskList = [];
  task.checked = false;
  assert.equal(shouldCompleteParent(task, two), false);
});
