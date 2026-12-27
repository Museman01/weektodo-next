import test from "node:test";
import assert from "node:assert/strict";
import { pointMinute, validQuickTime } from "../src/helpers/quickTime.mjs";

test("manual capture accepts valid 24-hour time and rejects partial or out-of-range values", () => {
  for (const time of ["00:00", "09:07", "23:59", " 12:30 "]) assert.equal(validQuickTime(time), true);
  for (const time of ["", "7:05", "07:5", "24:00", "23:60", "07:00pm"]) assert.equal(validQuickTime(time), false);
});

test("minute dial measures clockwise from noon and supports individual minutes", () => {
  assert.deepEqual([[0,-1], [1,0], [0,1], [-1,0]].map(([x,y]) => pointMinute(x,y)), [0,15,30,45]);
  const angle=7*Math.PI/30;
  assert.equal(pointMinute(Math.sin(angle), -Math.cos(angle)), 7);
});
