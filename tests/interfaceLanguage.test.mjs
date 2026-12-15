import test from "node:test";
import assert from "node:assert/strict";
import { interfaceLanguages, normalizeInterfaceLanguage, preferredInterfaceLanguage } from "../src/helpers/interfaceLanguage.mjs";

test("the app offers only Simplified Chinese and English", () => {
  assert.deepEqual(interfaceLanguages.map((language) => language.id), ["zh_cn", "en"]);
  assert.equal(preferredInterfaceLanguage(["zh-Hans-CN"]), "zh_cn");
  assert.equal(preferredInterfaceLanguage(["zh-Hant-HK"]), "zh_cn");
  assert.equal(preferredInterfaceLanguage(["zh-TW"]), "zh_cn");
  assert.equal(preferredInterfaceLanguage(["sv-SE", "en-GB", "zh-CN"]), "en");
  assert.equal(preferredInterfaceLanguage(["fr-CA", "zh-CN"]), "zh_cn");
  assert.equal(preferredInterfaceLanguage(["sv-SE"]), "en");
});

test("legacy settings and restored backups map to the closest retained language", () => {
  assert.equal(normalizeInterfaceLanguage("zh_tw"), "zh_cn");
  assert.equal(normalizeInterfaceLanguage("zh_CN"), "zh_cn");
  assert.equal(normalizeInterfaceLanguage("en"), "en");
  assert.equal(normalizeInterfaceLanguage("ja"), "en");
  assert.equal(normalizeInterfaceLanguage(null), "en");
});
