import test from "node:test";
import assert from "node:assert/strict";
import { reorderDestination } from "../src/helpers/pointerReorder.mjs";

test("displayed before/after insertion resolves final index without intermediate changes", () => {
  assert.equal(reorderDestination(0, 3, true), 3);
  assert.equal(reorderDestination(0, 3, false), 2);
  assert.equal(reorderDestination(3, 0, false), 0);
  assert.equal(reorderDestination(3, 0, true), 1);
  assert.equal(reorderDestination(2, 3, false), 2);
  assert.equal(reorderDestination(2, 1, true), 2);
  assert.equal(reorderDestination(2, 2, true), -1);
  assert.equal(reorderDestination(-1, 2, false), -1);
});
