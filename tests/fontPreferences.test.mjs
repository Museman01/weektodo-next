import test from "node:test";
import assert from "node:assert/strict";
import { normalizeUiFont, normalizeTaskFont } from "../src/helpers/fontPreferences.mjs";

test("existing UI preferences and missing task preferences preserve their appearance", () => {
  assert.equal(normalizeUiFont("googleSans"), "googleSans");
  assert.equal(normalizeUiFont("system"), "system");
  assert.equal(normalizeUiFont(undefined), "system");
  assert.equal(normalizeTaskFont(undefined), "interface");
});
test("font choices are independent and ignore unknown imported settings", () => {
  assert.equal(normalizeUiFont("plannerSans"), "plannerSans");
  assert.equal(normalizeTaskFont("plannerSerif"), "plannerSerif");
  assert.equal(normalizeUiFont("plannerSerif"), "system");
  assert.equal(normalizeTaskFont("googleSans"), "interface");
});
