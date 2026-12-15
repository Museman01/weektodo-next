import test from "node:test";
import assert from "node:assert/strict";
import { listProgress } from "../src/helpers/listProgress.mjs";

test("empty lists and lists still loading display 0/0", () => {
  assert.deepEqual(listProgress(), { completed: 0, total: 0 });
  assert.deepEqual(listProgress([]), { completed: 0, total: 0 });
});

test("counts completed top-level tasks without counting subtasks", () => {
  assert.deepEqual(listProgress([
    { checked: true, subTaskList: [{ checked: false }] },
    { checked: false, subTaskList: [{ checked: true }] },
    { checked: true },
  ]), { completed: 2, total: 3 });
});

test("recounts after adding, checking, moving and replacing tasks", () => {
  const day = [];
  const custom = [];
  day.push({ checked: false });
  assert.deepEqual(listProgress(day), { completed: 0, total: 1 });
  day[0].checked = true;
  assert.deepEqual(listProgress(day), { completed: 1, total: 1 });
  custom.push(day.pop());
  assert.deepEqual(listProgress(day), { completed: 0, total: 0 });
  assert.deepEqual(listProgress(custom), { completed: 1, total: 1 });
  assert.deepEqual(listProgress([{ checked: false }, { checked: true }]), { completed: 1, total: 2 });
});
