import test from "node:test";
import assert from "node:assert/strict";
import rrule from "rrule";
import { recurrenceWindow, recurrenceDayKey, replaceRuleDates, recurrenceHasEnded } from "../src/helpers/recurrenceWindow.mjs";

test("daily recurrence includes today even when opening the app after noon", () => {
  const now = new Date(2026, 11, 15, 12, 5);
  const [start, end] = recurrenceWindow(now);
  const rule = rrule.rrulestr("DTSTART:20261214T000000Z\nRRULE:FREQ=DAILY;COUNT=4");
  assert.deepEqual(rule.between(start, end, true).map(recurrenceDayKey),
    ["20261215", "20261216", "20261217"]);
});

test("replacing a rule drops old dates and retains other rules on shared days", () => {
  const cache = { "20261216": [1, "other"], "20261217": ["1"] };
  const date = new Date("2026-12-21T00:00:00Z");
  replaceRuleDates(cache, "1", [date, date]);
  assert.deepEqual(cache, { "20261216": ["other"], "20261221": ["1"] });
});

test("a last occurrence remains available during its entire date", () => {
  const end = "2026-12-15T00:00:00.000Z";
  assert.equal(recurrenceHasEnded(end, new Date(2026, 11, 15, 23, 45)), false);
  assert.equal(recurrenceHasEnded(end, new Date(2026, 11, 17, 0, 5)), true);
  assert.equal(recurrenceHasEnded(undefined), false);
});
