import test from "node:test";
import assert from "node:assert/strict";
import { inboxId, quickCaptureTask, withInbox, captureDestination, mobileCaptureContext } from "../src/helpers/quickCapture.mjs";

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


test("mobile quick capture uses the visible day's date or current custom list", () => {
  const today = mobileCaptureContext("today", "20261227");
  const week = mobileCaptureContext("week", "20261230");
  const list = mobileCaptureContext("lists", "personal");
  assert.equal(quickCaptureTask({ title: "task", ...captureDestination(today) }).listId, "20261227");
  assert.equal(quickCaptureTask({ title: "task", ...captureDestination(week) }).listId, "20261230");
  assert.equal(quickCaptureTask({ title: "task", ...captureDestination(list) }).listId, "personal");
  assert.equal(quickCaptureTask({ title: "task", ...captureDestination(mobileCaptureContext("lists", null)) }).listId, inboxId);
});

test("parsed date overrides page context; explicit choices override either, including Inbox", () => {
  const date = "2026-12-30";
  const context = { listId: "personal" };
  assert.deepEqual(captureDestination(context, date), { date, listId: null });
  assert.deepEqual(captureDestination({ date }, "2026-12-29"), { date: "2026-12-29", listId: null });
  assert.deepEqual(captureDestination({ date }, date, { listId: inboxId }), { date: null, listId: inboxId });
  assert.deepEqual(captureDestination({ date }, date, { listId: "work" }), { date: null, listId: "work" });
  assert.deepEqual(captureDestination(context, date, { date: "2027-01-01" }), { date: "2027-01-01", listId: null });
  assert.deepEqual(captureDestination(), { date: null, listId: inboxId });
});
