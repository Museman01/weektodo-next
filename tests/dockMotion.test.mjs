import test from "node:test";
import assert from "node:assert/strict";
import { nextDockScroll, dockSwipe } from "../src/helpers/dockMotion.mjs";

test("scroll down tucks the dock away; a deliberate direction reversal reveals it", () => {
  const first = nextDockScroll(18, 0, 0, 35, false);
  assert.equal(first.collapsed, false);
  const lower = nextDockScroll(35, first.direction, first.distance, 59, first.collapsed);
  assert.equal(lower.collapsed, true);
  const jitter = nextDockScroll(59, lower.direction, lower.distance, 58, lower.collapsed);
  assert.equal(jitter.collapsed, true);
  assert.equal(nextDockScroll(58, jitter.direction, jitter.distance, 32, jitter.collapsed).collapsed, false);
  assert.equal(nextDockScroll(18, 1, 6, 3, true).collapsed, false);
});

test("only intentional vertical gestures change the dock", () => {
  assert.equal(dockSwipe({x: 48, y: 70}, {x: 53, y: 105}), true);
  assert.equal(dockSwipe({x: 48, y: 70}, {x: 44, y: 41}), false);
  assert.equal(dockSwipe({x: 48, y: 70}, {x: 100, y: 103}), null);
  assert.equal(dockSwipe({x: 48, y: 70}, {x: 48, y: 70}), null);
});
