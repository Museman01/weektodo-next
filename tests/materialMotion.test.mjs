import test from "node:test";
import assert from "node:assert/strict";
import { fastSpring, sampleSpring } from "../tools/material-motion/springs.mjs";
test("Material fast effects settle monotonically; expressive spatial springs can overshoot", () => {
  const effect = sampleSpring(fastSpring.effects);
  const expressive = sampleSpring(fastSpring.expressive);
  assert.ok(effect.every((n, i) => n >= 0 && n <= 1 && (i === 0 || n >= effect[i - 1])));
  assert.ok(Math.max(...expressive) > 1.06);
  for (const spring of Object.values(fastSpring)) {
    const samples = sampleSpring(spring);
    assert.ok(Math.abs(samples[0]) < 0.0001);
    assert.equal(samples.at(-1), 1);
  }
});
