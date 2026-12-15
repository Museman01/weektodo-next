import test from "node:test";
import assert from "node:assert/strict";
import { loadingOutlines } from "../src/helpers/loadingShapes.mjs";

test("seven distinct loading paths can interpolate and stay inside the canvas", () => {
  assert.equal(new Set(loadingOutlines).size, 7);
  for (const shape of loadingOutlines) {
    assert.equal(shape.replace(/[^MCZ]/g, ""), "M" + "C".repeat(48) + "Z");
    const coords = shape.match(/-?\d+(?:\.\d+)?/g).map(Number);
    assert.equal(coords.length, 2 + 48 * 6);
    for (let i = 0; i < coords.length; i += 2) {
      assert.ok(Math.hypot(coords[i] - 16, coords[i + 1] - 16) < 16);
    }
  }
});
