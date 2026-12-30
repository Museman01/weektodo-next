import test from "node:test";
import assert from "node:assert/strict";
import { taskCardPresentation, listMenuAvailability } from "../src/helpers/taskCardPresentation.mjs";

test("task metadata uses the same 24-hour time and actual subtask progress for any card", () => {
  const task = Object.freeze({
    time: "9:05", checked: true, color: "#ff8800", alarm: true, desc: "  note  ", repeatingEvent: "rule-1",
    subTaskList: Object.freeze([Object.freeze({ checked: true }), Object.freeze({ checked: false })]),
  });
  assert.deepEqual(taskCardPresentation(task), {
    time: "09:05", color: "#ff8800", completed: 1, total: 2, alarm: true, hasNote: true, recurring: true,
  });
  assert.equal(task.time, "9:05");
});

test("untimed and uncolored tasks omit empty metadata; invalid time never appears", () => {
  for (const time of [null, "", "25:10", "9:60", undefined]) {
    assert.deepEqual(taskCardPresentation({ time, color: "none", desc: "   ", repeatingEvent: null }), {
      time: "", color: null, completed: 0, total: 0, alarm: false, hasNote: false, recurring: false,
    });
  }
  assert.equal(taskCardPresentation({ time: "00:00" }).time, "00:00");
  assert.equal(taskCardPresentation({ time: "23:59" }).time, "23:59");
});

test("empty lists never offer reorder, copy or clear, but custom lists retain removal", () => {
  assert.deepEqual(listMenuAvailability([]), {
    completeAll: false, reorder: false, postpone: false, copy: false, clear: false, remove: false,
  });
  assert.equal(listMenuAvailability([], true).remove, true);
});

test("one task cannot be reordered and completed tasks remain copyable and clearable", () => {
  assert.deepEqual(listMenuAvailability([{ checked: true }]), {
    completeAll: false, reorder: false, postpone: false, copy: true, clear: true, remove: false,
  });
  assert.deepEqual(listMenuAvailability([{ checked: true }, { checked: false }], true), {
    completeAll: true, reorder: true, postpone: false, copy: true, clear: true, remove: true,
  });
});
