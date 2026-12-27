import test from "node:test";
import assert from "node:assert/strict";
import { localDayId, finishedToday } from "../src/helpers/dailyConfetti.mjs";

const now = new Date(2026, 11, 15, 23, 59);
const task = { checked: true };
const complete = { enabled: true, listId: "20261215", tasks: [task], task, wasChecked: false, now };

test("uses the user's local day; a task from yesterday or a custom list cannot qualify", () => {
  assert.equal(localDayId(now), "20261215");
  assert.equal(localDayId(new Date(2026, 11, 16, 0, 0)), "20261216");
  for (const listId of ["20261214", "20261216", "20261215T00000000"]) {
    assert.equal(finishedToday({ ...complete, listId }), false);
  }
});

test("only the last manual top-level completion qualifies and the setting is opt-in", () => {
  assert.equal(finishedToday(complete), true);
  assert.equal(finishedToday({ ...complete, tasks: [task, { checked: true }] }), true);
  for (const override of [
    { enabled: false }, { enabled: undefined }, { enabled: "true" }, { wasChecked: true },
    { wasChecked: undefined }, { tasks: [] }, { tasks: [{ checked: true }] },
    { tasks: [task, { checked: false }] }, { task: { checked: false } },
  ]) assert.equal(finishedToday({ ...complete, ...override }), false);
});
