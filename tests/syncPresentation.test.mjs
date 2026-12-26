import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { syncPresentation, formatSyncTime } from "../src/helpers/syncPresentation.mjs";

const session = { address: "https://example.test/dav/", account: "test", token: "secret" };
const state = extra => syncPresentation({ ...session, ...extra });

test("homepage indicator reports actual session state and preserves pending review", () => {
  assert.equal(state({ address: "" }).label, "off");
  assert.equal(state({ token: "", status: "" }).label, "reconnect");
  assert.equal(state({}).label, "ready");
  assert.equal(state({ status: "connectionReady" }).label, "connected");
  assert.equal(state({ busy: true }).label, "syncing");
  for (const status of ["uploaded", "current", "downloaded"]) {
    assert.equal(state({ status }).label, "synced");
  }
  assert.equal(state({ status: "current", autoEnabled: true }).label, "automatic");
  assert.equal(state({ status: "remoteAvailable", autoEnabled: false }).label, "pending");
  assert.equal(state({ status: "syncBusy" }).label, "pending");
  for (const status of ["conflict", "denied", "remoteMissing", "failed", "changed"]) {
    assert.equal(state({ status }).tone, "warning");
  }
  assert.equal(state({ online: false, autoEnabled: true }).label, "offline");
});

test("last successful sync time is locale-aware and rejects absent or invalid metadata", () => {
  const timestamp = Date.UTC(2026, 11, 27, 4, 42);
  for (const value of [null, undefined, NaN, 0, -1, Infinity, 1e99]) assert.equal(formatSyncTime(value, "en"), "");
  assert.notEqual(formatSyncTime(timestamp, "en"), formatSyncTime(timestamp, "zh-CN"));
  assert.match(formatSyncTime(timestamp, "zh-CN"), /月/);
});

test("status chip uses translated labels, keyboard-accessible button and a polite live region", () => {
  const statuses = ["off", "reconnect", "ready", "connected", "automatic", "synced", "syncing",
    "pending", "warning", "offline", "last", "open"];
  for (const locale of ["en", "zh-CN"]) {
    const messages = JSON.parse(readFileSync(new URL(`../src/assets/languages/${locale}.json`, import.meta.url)));
    for (const label of statuses) assert.ok(messages.sync.indicator[label].trim());
    assert.match(messages.sync.indicator.last, /\{time\}/);
  }
  const source = readFileSync(new URL("../src/components/syncIndicator.vue", import.meta.url), "utf8");
  assert.match(source, /<button type="button"/);
  assert.match(source, /:aria-label="description"/);
  assert.match(source, /aria-live="polite"/);
  assert.match(source, /:datetime=/);
  assert.match(source, /@click="\$emit\('open'\)"/);
  assert.match(source, /:focus-visible/);
});
