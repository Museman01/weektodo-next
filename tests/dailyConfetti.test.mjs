import test from "node:test";
import assert from "node:assert/strict";
import { localDayId, finishedToday, celebrateToday, cancelDailyConfetti } from "../src/helpers/dailyConfetti.mjs";

const now = new Date(2026, 11, 15, 23, 59);
const task = { checked: true };
const complete = { enabled: true, listId: "20261215", tasks: [task], task, wasChecked: false, now };

test("uses the user's local day; a task from yesterday or a custom list cannot qualify", () => {
  assert.equal(localDayId(now), "20261215");
  assert.equal(localDayId(new Date(2026, 11, 16, 0, 0)), "20261216");
  for (const listId of ["20261214", "20261216", "20261215T00000000"]) {
    assert.equal(finishedToday({ ...complete, listId }), false);
  }
});

test("only the last manual top-level completion qualifies and the setting is opt-in", () => {
  assert.equal(finishedToday(complete), true);
  assert.equal(finishedToday({ ...complete, tasks: [task, { checked: true }] }), true);
  for (const override of [
    { enabled: false }, { enabled: undefined }, { enabled: "true" }, { wasChecked: true },
    { wasChecked: undefined }, { tasks: [] }, { tasks: [{ checked: true }] },
    { tasks: [task, { checked: false }] }, { task: { checked: false } },
  ]) assert.equal(finishedToday({ ...complete, ...override }), false);
});

test("undo stops only the correct date celebration without resetting replay guard", () => {
  const saved = { window: globalThis.window, document: globalThis.document,
    raf: globalThis.requestAnimationFrame, caf: globalThis.cancelAnimationFrame,
    clear: globalThis.clearTimeout };
  const active = new Set(), listeners = new Set(), cancelled = [];
  const canvas = { clientWidth: 390, clientHeight: 840, setAttribute() {},
    getContext: () => ({ setTransform() {} }), remove() { active.delete(this); } };
  globalThis.window = { devicePixelRatio: 1, matchMedia: () => ({ matches: false }),
    addEventListener: name => listeners.add("window:" + name), removeEventListener: name => listeners.delete("window:" + name),
    setTimeout: () => 20 };
  globalThis.document = { hidden: false, createElement: () => canvas,
    body: { append: el => active.add(el) },
    addEventListener: name => listeners.add("document:" + name), removeEventListener: name => listeners.delete("document:" + name) };
  globalThis.requestAnimationFrame = () => 12;
  globalThis.cancelAnimationFrame = id => cancelled.push(id);
  globalThis.clearTimeout = id => cancelled.push(id);
  try {
    const now = new Date(), listId = localDayId(now), task = { checked: true };
    const event = { enabled: true, listId, tasks: [task], task, wasChecked: false, now };
    assert.equal(celebrateToday(event), true);
    assert.equal(active.size, 1);
    assert.equal(cancelDailyConfetti("20000101"), false);
    assert.equal(active.size, 1);
    assert.equal(cancelDailyConfetti(listId), true);
    assert.equal(active.size, 0);
    assert.deepEqual(cancelled, [12, 20]);
    assert.equal(listeners.size, 0);
    assert.equal(cancelDailyConfetti(listId), false);
    assert.equal(celebrateToday(event), false, "immediate replay guard remains intact");
  } finally {
    globalThis.window = saved.window; globalThis.document = saved.document;
    globalThis.requestAnimationFrame = saved.raf; globalThis.cancelAnimationFrame = saved.caf;
    globalThis.clearTimeout = saved.clear;
  }
});
