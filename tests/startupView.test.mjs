import assert from "node:assert/strict";
import { test } from "node:test";
import { desktopStartup, mobileStartup, visibleViews } from "../src/helpers/startupView.mjs";

const validDate = (date) => date === "20270102";
const today = "20261215";
test("opening defaults to today, and desktop restores only valid dates when requested", () => {
  assert.equal(desktopStartup({}, "20270102", today, validDate), today);
  assert.equal(desktopStartup({ desktopStartupView: "last" }, "20270102", today, validDate), "20270102");
  assert.equal(desktopStartup({ desktopStartupView: "last" }, "bad", today, validDate), today);
});
test("mobile restores date and list only when still available", () => {
  const saved = { view: "lists", pickedDay: "20270102", pickedList: "work" };
  assert.deepEqual(mobileStartup({ mobileStartupView: "last" }, saved, ["work"], today, validDate),
    { view: "lists", pickedDay: "20270102", pickedList: "work" });
  assert.equal(mobileStartup({ mobileStartupView: "last" }, saved, [], today, validDate).pickedList, "");
  assert.equal(mobileStartup({ customList: false, mobileStartupView: "lists" }, saved, [], today, validDate).view, "today");
  assert.equal(mobileStartup({ calendar: false }, saved, [], today, validDate).view, "lists");
  assert.deepEqual(visibleViews({calendar:false,customList:false}), {calendar:true,customList:false});
});
