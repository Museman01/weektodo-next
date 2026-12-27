import test from "node:test";
import assert from "node:assert/strict";
import { autoCalendarColumns, calendarColumnLimit, fittedCalendarColumns } from "../src/helpers/plannerLayout.mjs";

test("adaptive calendar shows seven, six, or fewer columns for the usable rail width", () => {
  const config = { autoCalendarColumns: true, columns: 5 };
  for (const [width, columns] of [[1820, 7], [1650, 7], [1290, 6], [865, 4], [129, 1]]) {
    assert.equal(fittedCalendarColumns(width, config), columns);
  }
  assert.equal(calendarColumnLimit(config), 7);
});

test("manual legacy and explicit counts keep their preference while fitting the viewport", () => {
  assert.equal(autoCalendarColumns({ columns: 5 }), true);
  assert.equal(autoCalendarColumns({ columns: 3 }), false);
  assert.equal(fittedCalendarColumns(1700, { columns: 3 }), 3);
  assert.equal(fittedCalendarColumns(965, { autoCalendarColumns: false, columns: 12 }), 5);
  assert.equal(fittedCalendarColumns(2000, { autoCalendarColumns: false, columns: 5 }), 5);
});
