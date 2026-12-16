import test from "node:test";
import assert from "node:assert/strict";
import { normalizeTaskDensity } from "../src/helpers/taskDensity.mjs";

test("task spacing preserves explicit settings and defaults legacy or invalid values", () => {
  for (const value of ["comfortable", "default", "compact"]) assert.equal(normalizeTaskDensity(value), value);
  for (const unknown of [undefined, null, "", "unknown", false]) assert.equal(normalizeTaskDensity(unknown), "default");
});
