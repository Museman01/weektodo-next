import test from "node:test";
import assert from "node:assert/strict";
import { cancelCompletionCue, completionCue } from "../src/helpers/uiMotion.mjs";

test("undo removes only the completion cue belonging to its task", () => {
  const oldWindow = globalThis.window, oldDocument = globalThis.document;
  const active = new Set(), timers = new Map();
  let next = 0;
  globalThis.window = { matchMedia: () => ({ matches: false }),
    setTimeout: fn => { const id = ++next; timers.set(id, fn); return id; },
    clearTimeout: id => timers.delete(id) };
  function node() { return { style: { setProperty() {} }, setAttribute() {}, append() {}, remove() { active.delete(this); } }; }
  globalThis.document = { createElement: node, getElementById: () => null, body: { append: cue => active.add(cue) } };
  try {
    const anchor = { isConnected: true, getBoundingClientRect: () => ({ width: 20, height: 20, left: 0, top: 0 }) };
    const a = {}, b = {};
    completionCue(anchor, false, a); const first = [...active][0];
    completionCue(anchor, false, b); const second = [...active][1];
    assert.equal(active.size, 2);
    cancelCompletionCue(b);
    assert.ok(active.has(first)); assert.ok(!active.has(second));
    assert.equal(timers.size, 1);
    // The still-valid cue is allowed to expire normally.
    [...timers.values()][0]();
    assert.equal(active.size, 0);
    cancelCompletionCue(a);
    completionCue(anchor, true, a);
    cancelCompletionCue(a);
    assert.equal(active.size, 0);
  } finally { globalThis.window = oldWindow; globalThis.document = oldDocument; }
});
