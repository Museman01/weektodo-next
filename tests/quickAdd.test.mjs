import assert from "node:assert/strict";
import test from "node:test";
import { parseQuickAdd, stripQuickAddTokens } from "../src/helpers/quickAdd.mjs";

const now = new Date(2026, 11, 16, 12);
const fields = text => {
  const { title, date, time } = parseQuickAdd(text, now);
  return { title, date, time };
};

test("quick add reads explicit dates and times in Chinese and English", () => {
  assert.deepEqual(fields("明天下午三点半交申请"), { title: "交申请", date: "2026-12-17", time: "15:30" });
  assert.deepEqual(fields("Submit expense report tomorrow at 6 pm"), { title: "Submit expense report", date: "2026-12-17", time: "18:00" });
  assert.deepEqual(fields("修投影仪 周五 14:00"), { title: "修投影仪", date: "2026-12-18", time: "14:00" });
  assert.deepEqual(fields("明天凌晨零点写信"), { title: "写信", date: "2026-12-17", time: "00:00" });
  assert.deepEqual(fields("周五下午3:30 提醒喝水"), { title: "提醒喝水", date: "2026-12-18", time: "15:30" });
  assert.deepEqual(fields("Call on next Friday at noon"), { title: "Call", date: "2026-12-25", time: "12:00" });
  assert.deepEqual(fields("Put out bins the day after tomorrow at midnight"), { title: "Put out bins", date: "2026-12-18", time: "00:00" });
  assert.deepEqual(fields("Ship this Monday 12:00 AM"), { title: "Ship", date: "2026-12-14", time: "00:00" });
  assert.deepEqual(fields("交稿 1月1号二十三点十五分"), { title: "交稿", date: "2027-01-01", time: "23:15" });
  assert.deepEqual(fields("Release on 2028-02-29"), { title: "Release", date: "2028-02-29", time: null });
});

test("unqualified titles go to Inbox and a chosen time does not silently invent a date", () => {
  assert.deepEqual(fields("修投影仪"), { title: "修投影仪", date: null, time: null });
  assert.deepEqual(fields("Call at 10:30 am"), { title: "Call", date: null, time: "10:30" });
  assert.deepEqual(fields("Call at 8"), { title: "Call at 8", date: null, time: null });
  assert.deepEqual(fields("三点半开会"), { title: "三点半开会", date: null, time: null });
});

test("multiple schedules, invalid dates, ordinary words and quoted titles are preserved", () => {
  const ambiguous = parseQuickAdd("Call today or tomorrow at 09:00 or 10:00", now);
  assert.equal(ambiguous.ambiguousDate, true);
  assert.equal(ambiguous.ambiguousTime, true);
  assert.equal(ambiguous.title, "Call today or tomorrow at 09:00 or 10:00");
  for (const title of [
    "Release on 2026-02-29", "交稿 2月30日", "写三点建议", "方案来自今天的会议",
    "Read Tomorrow’s report", 'Find "Friday at 6 pm"', "检查「明天下午六点」这个功能",
    "Read https://example.com/tomorrow/18:00", "Finish at 24:00", "Call at 9:60 am",
  ]) assert.deepEqual(fields(title), { title, date: null, time: null });
});

test("schedule chip tokens can be removed independently without changing the task", () => {
  const input = "明天下午三点半，交申请";
  const { dateToken, timeToken } = parseQuickAdd(input, now);
  const withoutDate = stripQuickAddTokens(input, [dateToken]);
  assert.deepEqual(fields(withoutDate), { title: "交申请", date: null, time: "15:30" });
  assert.deepEqual(fields(stripQuickAddTokens(input, [dateToken, timeToken])), { title: "交申请", date: null, time: null });
});
