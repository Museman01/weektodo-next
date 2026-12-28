import test from "node:test";
import assert from "node:assert/strict";
import { canonicalSnapshot, decodeSnapshot, syncDecision, taskSnapshot } from "../src/helpers/syncSnapshot.mjs";

test("task snapshots omit settings and phantom empty days", () => {
  const a = taskSnapshot({ config: '{"accessToken":"private"}', customTodoListIds: "[]", todoLists: { empty: [], day: [{text: "one"}] }, repeating_events: {}, repeating_events_by_date: { empty: {} } });
  assert.deepEqual(Object.keys(a.tasks), ["day"]);
  assert.deepEqual(a.occurrences, {});
  assert.equal(JSON.stringify(a).includes("private"), false);
  assert.deepEqual(decodeSnapshot(a, { darkTheme: true }).config, { darkTheme: true });
  assert.equal(canonicalSnapshot({ b: 1, a: [2, 3] }), '{"a":[2,3],"b":1}');
});

test("sync never silently resolves concurrent or first-contact differences", () => {
  const baseline = { digest: "a", etag: "A" };
  assert.equal(syncDecision({localDigest:"a", baseline}), "review");
  assert.equal(syncDecision({localDigest:"a"}), "initialize");
  assert.equal(syncDecision({localDigest:"a", remoteDigest:"b", remoteEtag:"B"}), "review");
  assert.equal(syncDecision({localDigest:"a", remoteDigest:"b", remoteEtag:"B", baseline}), "download");
  assert.equal(syncDecision({localDigest:"b", remoteDigest:"a", remoteEtag:"A", baseline}), "upload");
  assert.equal(syncDecision({localDigest:"c", remoteDigest:"b", remoteEtag:"B", baseline}), "review");
  assert.equal(syncDecision({localDigest:"b", remoteDigest:"b", remoteEtag:"B", baseline}), "current");
});

test("uses content to detect changes and treats a broken strong validator as a conflict", () => {
  const baseline = { digest: "a", etag: '"A"' };
  // Some servers change ETags on a metadata-only update.
  assert.equal(syncDecision({localDigest:"b", remoteDigest:"a", remoteEtag:'"B"', baseline}), "upload");
  // A strong revision reused for changed contents is not safe for a conditional write.
  assert.equal(syncDecision({localDigest:"a", remoteDigest:"b", remoteEtag:'"A"', baseline}), "review");
  assert.equal(syncDecision({localDigest:"c", remoteDigest:"b", remoteEtag:'"A"', baseline}), "review");
});

test("invalid remote identifiers are rejected by the same rules as a local backup", () => {
  const base = { format: 1, lists: [{ listId: "work", listName: "Work" }], tasks: {}, rules: {}, occurrences: {} };
  for (const malformed of [
    { ...base, lists: [...base.lists, { listId: "work", listName: "Duplicate" }] },
    { ...base, tasks: { toString: [] } },
    { ...base, occurrences: { "20261227": { ["__proto__"]: true } } },
  ]) assert.throws(() => decodeSnapshot(malformed), /Invalid WeekToDo backup/);
  assert.deepEqual(decodeSnapshot({ ...base, lists: [...base.lists, { listId: "other", listName: "Work" }] }).lists.length, 2);
});
