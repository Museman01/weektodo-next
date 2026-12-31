import test from "node:test";
import assert from "node:assert/strict";
import { createTaskRowHandoff } from "../src/helpers/taskRowHandoff.mjs";

function mockRow(identity, position, opacity = ".6", translate = "0px -2px") {
  const props = new Map(), attrs = new Set();
  const style = {
    setProperty(key, value) { props.set(key, value); },
    removeProperty(key) { props.delete(key); if (key === "visibility") delete this.visibility; },
    getPropertyValue(key) { return props.get(key) || ""; },
  };
  return { identity, position, opacity, translate, style, isConnected: true,
    hasAttribute: key => attrs.has(key), setAttribute: key => attrs.add(key), removeAttribute: key => attrs.delete(key) };
}

test("visual handoff restores the same position and hides only the obsolete row", () => {
  const saved = globalThis.getComputedStyle;
  globalThis.getComputedStyle = row => ({ opacity: row.style.getPropertyValue("opacity") || row.opacity,
    translate: row.translate, visibility: row.style.visibility || "visible" });
  try {
    const handoff = createTaskRowHandoff(row => ({ identity: row.identity, position: row.position }));
    const old = mockRow("list-a/title", "0"), restored = mockRow("list-a/title", "0");
    handoff.retire(old); handoff.prepare(restored);
    assert.equal(restored.style.getPropertyValue("--week-row-restore-opacity"), ".6");
    assert.equal(restored.style.getPropertyValue("--week-row-restore-offset"), "-2px");
    assert.equal(old.style.getPropertyValue("opacity"), "0");
    assert.equal(old.style.visibility, "hidden");
    assert.equal(restored.style.getPropertyValue("opacity"), "");
    // A canceled leave can return the same node without retaining the old opacity.
    handoff.prepare(old);
    assert.equal(old.style.getPropertyValue("opacity"), "");
    assert.equal(old.style.visibility, undefined);
    assert.equal(old.hasAttribute("data-row-handoff-replaced"), false);
  } finally { globalThis.getComputedStyle = saved; }
});

test("unique shifted neighbor loses its obsolete copy without jumping from an old position", () => {
  const saved = globalThis.getComputedStyle;
  globalThis.getComputedStyle = row => ({ opacity: row.opacity, translate: row.translate, visibility: row.style.visibility || "visible" });
  try {
    const handoff = createTaskRowHandoff(row => ({ identity: row.identity, position: row.position }));
    const old = mockRow("list-a/neighbor", "0"), moved = mockRow("list-a/neighbor", "1");
    handoff.retire(old); handoff.prepare(moved);
    assert.equal(old.style.visibility, "hidden");
    assert.equal(moved.style.getPropertyValue("--week-row-restore-opacity"), "");
    const other = mockRow("list-b/neighbor", "0");
    handoff.prepare(other);
    assert.equal(other.style.getPropertyValue("--week-row-restore-opacity"), "");
  } finally { globalThis.getComputedStyle = saved; }
});

test("ambiguous shifted duplicate titles and unrelated lists are not matched", () => {
  const saved = globalThis.getComputedStyle;
  globalThis.getComputedStyle = row => ({ opacity: row.opacity, translate: row.translate, visibility: row.style.visibility || "visible" });
  try {
    const handoff = createTaskRowHandoff(row => ({ identity: row.identity, position: row.position }));
    const first = mockRow("a/title", "0"), second = mockRow("a/title", "1"), newRow = mockRow("a/title", "2");
    handoff.retire(first); handoff.retire(second); handoff.prepare(newRow);
    assert.equal(first.style.visibility, undefined);
    assert.equal(second.style.visibility, undefined);
    assert.equal(newRow.style.getPropertyValue("--week-row-restore-opacity"), "");
    handoff.prepare(mockRow("b/title", "0"));
    assert.equal(first.style.visibility, undefined);
    // Exact position is still safe for the visual copy, not data identity.
    handoff.prepare(mockRow("a/title", "1"));
    assert.equal(first.style.visibility, undefined);
    assert.equal(second.style.visibility, "hidden");
  } finally { globalThis.getComputedStyle = saved; }
});

test("incoming-first completion group reversal hides the old checked copy", () => {
  const saved = globalThis.getComputedStyle;
  globalThis.getComputedStyle = row => ({ opacity: row.opacity, translate: row.translate, visibility: row.style.visibility || "visible" });
  try {
    const handoff = createTaskRowHandoff(row => ({ identity: row.identity, position: row.position, group: row.group }));
    const restored = { ...mockRow("list-a/title", "0"), group: false };
    const completed = { ...mockRow("list-a/title", "1"), group: true };
    handoff.prepare(restored); handoff.retire(completed);
    assert.equal(completed.style.getPropertyValue("opacity"), "0");
    assert.equal(completed.style.visibility, "hidden");
    assert.equal(restored.style.getPropertyValue("--week-row-restore-opacity"), "");
    handoff.finishEnter(restored);
    const later = { ...mockRow("list-a/title", "0"), group: false };
    handoff.retire(later);
    assert.equal(later.style.visibility, undefined);
  } finally { globalThis.getComputedStyle = saved; }
});
