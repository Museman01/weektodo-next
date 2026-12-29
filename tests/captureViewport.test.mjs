import test from "node:test";
import assert from "node:assert/strict";
import { captureViewport } from "../src/helpers/captureViewport.mjs";

test("mobile capture follows keyboard-reduced visual viewport and scroll offsets", () => {
  assert.deepEqual(captureViewport(820, 820, 0), { height: 820, bottom: 0 });
  assert.deepEqual(captureViewport(820, 350, 0), { height: 350, bottom: 470 });
  assert.deepEqual(captureViewport(820, 350, 40), { height: 350, bottom: 430 });
  assert.deepEqual(captureViewport(350, 350, 0), { height: 350, bottom: 0 });
  assert.deepEqual(captureViewport(820, 500, 500), { height: 320, bottom: 0 });
  assert.deepEqual(captureViewport(820, undefined, -10), { height: 820, bottom: 0 });
  assert.deepEqual(captureViewport(820, 0, 0), { height: 820, bottom: 0 });
});
