import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { jsCalendarGrid, dayAt, calendarGrid, wasmCalendarKernel } from "../src/helpers/calendarGrid.mjs";

const binary = await readFile(new URL("../public/wasm/planner-calendar.wasm", import.meta.url));
const { instance } = await WebAssembly.instantiate(binary);
const kernel = wasmCalendarKernel(instance.exports);
const signature = (days) => days.map(({key, date, outside}) => key + ":" + date.getTime() + ":" + outside).join("|");

test("Rust grid matches v2.3.1 for 199 years of months, for Sunday and Monday starts", () => {
  let count = 0;
  for (let y = 1901; y <= 2099; y++) for (let m = 0; m < 12; m++) for (const weekStart of [0,1]) {
    const original = jsCalendarGrid(y, m, weekStart);
    const computed = kernel(y, m, weekStart);
    if (!computed) {
      // The only permitted fallback inside this range is a skipped local date.
      const offset = (original[0].date.getDay() - weekStart + 7) % 7;
      const unique = new Set(original.map(d => d.key));
      assert.ok(offset || unique.size < 42, `unexpected fallback for ${y}/${m}/${weekStart}`);
    }
    assert.equal(signature(computed ?? calendarGrid(y, m, weekStart, kernel)), signature(original));
    count++;
  }
  assert.equal(count, 4776);
});

test("unsupported years, failed engine and unavailable engine preserve original dates", () => {
  for (const y of [25, 1899, 1900, 2100, 3000]) {
    assert.equal(kernel(y, 1, 1), null);
    assert.deepEqual(calendarGrid(y, 1, 1, kernel), jsCalendarGrid(y, 1, 1));
  }
  assert.deepEqual(calendarGrid(2024, 1, 1, () => { throw new Error("missing wasm"); }), jsCalendarGrid(2024, 1, 1));
  assert.equal(dayAt(2024, 1, 29).getDate(), 29);
});
