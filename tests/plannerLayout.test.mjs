import assert from "node:assert/strict";
import { test } from "node:test";
import { fittedColumns } from "../src/helpers/plannerLayout.mjs";
test("the preferred column count is a maximum, not a squeezed minimum", () => {
  assert.equal(fittedColumns(1430, 5), 5);
  assert.equal(fittedColumns(670, 5), 3);
  assert.equal(fittedColumns(290, 5), 1);
  assert.equal(fittedColumns(1200, 2), 2);
  assert.equal(fittedColumns(0, 5), 5);
});
