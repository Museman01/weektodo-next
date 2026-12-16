import test from "node:test";
import assert from "node:assert/strict";
import { inboxId, quickCaptureTask, withInbox } from "../src/helpers/quickCapture.mjs";

test("capture without a date uses Inbox without scheduling a reminder", () => {
  const task = quickCaptureTask({ title: " 想想下周计划 ", date: null, time: null });
  assert.equal(task.listId, inboxId);
  assert.equal(task.text, "想想下周计划");
  assert.equal(task.time, null);
  assert.equal(task.alarm, false);
});

test("capture with a valid date and time selects that day without an alarm", () => {
  const task = quickCaptureTask({ title: "交报告", date: "2028-02-29", time: "19:00" });
  assert.equal(task.listId, "20280229");
  assert.equal(task.time, "19:00");
  assert.equal(task.alarm, false);
  assert.throws(() => quickCaptureTask({ title: "交报告", date: "2026-02-29" }));
  assert.throws(() => quickCaptureTask({ title: "交报告", time: "24:10" }));
  assert.throws(() => quickCaptureTask({ title: " " }));
});

test("Inbox is added once and any existing list name and ordering are preserved", () => {
  const other = { listId: "personal", listName: "Personal" };
  assert.deepEqual(withInbox([other], "收件箱"), [{ listId: inboxId, listName: "收件箱" }, other]);
  const lists = [other, { listId: inboxId, listName: "Later" }];
  assert.equal(withInbox(lists, "Inbox"), lists);
});
