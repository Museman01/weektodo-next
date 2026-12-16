import assert from "node:assert/strict";
import test from "node:test";
import { loadingOutlines } from "../src/helpers/loadingShapes.mjs";

test("every point and curve handle stays inside the loading icon's padded circle", () => {
  for (const outline of loadingOutlines) {
    const coordinates = outline.match(/-?\d+(?:\.\d+)?/g).map(Number);
    for (let i = 0; i < coordinates.length; i += 2) {
      // A cubic curve stays in its control-point hull, as does interpolation between outlines.
      const radius = Math.hypot(coordinates[i] - 16, coordinates[i+1] - 16);
      assert.ok(radius <= 14, `point radius ${radius} would leave less than 2 units of margin`);
    }
  }
});
