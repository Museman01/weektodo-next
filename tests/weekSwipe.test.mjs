import test from "node:test";
import assert from "node:assert/strict";
import { weekSwipe, weekSwipeCancelled } from "../src/helpers/weekSwipe.mjs";

test("week swipe is deliberate, horizontal and directional", () => {
  const start = { x: 120, y: 70 };
  assert.equal(weekSwipe(start, { x: 50, y: 75 }), 1);
  assert.equal(weekSwipe(start, { x: 190, y: 65 }), -1);
  assert.equal(weekSwipe(start, { x: 90, y: 70 }), 0);
  assert.equal(weekSwipe(start, { x: 65, y: 115 }), 0);
  assert.equal(weekSwipe(start, { x: 122, y: 140 }), 0);
  assert.equal(weekSwipeCancelled(start, { x: 119, y: 85 }), true);
  assert.equal(weekSwipeCancelled(start, { x: 104, y: 76 }), false);
});
