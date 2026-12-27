import test from "node:test";
import assert from "node:assert/strict";

test("the WebDAV preview uses isolated storage without disabling WebDAV features", async () => {
  const values = {
    config: "regular config",
    "weektodo-demo:config": "demo config",
    "weektodo-webdav-preview:config": "preview config",
  };
  globalThis.window = { location: { pathname: "/webdav-auto-preview/", href: "https://test.example/webdav-auto-preview/" } };
  globalThis.localStorage = Object.assign(values, {
    getItem: key => values[key] ?? null,
    setItem: (key, value) => { values[key] = value; },
    removeItem: key => { delete values[key]; },
  });
  // Browser storage methods are prototype properties, not enumerable keys.
  for (const key of ["getItem", "setItem", "removeItem"]) Object.defineProperty(values, key, { enumerable: false });
  process.env.BASE_URL = "/webdav-auto-preview/";
  process.env.VUE_APP_WEBDAV_PREVIEW = "1";
  const preview = await import("../src/platform/workspaceProfile.js?sync-preview");
  assert.equal(preview.syncPreview, true);
  assert.equal(preview.demoMode, false);
  assert.equal(preview.profileStorage.getItem("config"), "preview config");
  preview.profileStorage.setItem("customTodoListIds", "[]");
  assert.deepEqual(preview.profileStorage.keys().sort(), ["config", "customTodoListIds"]);
  preview.profileStorage.clear();
  assert.equal(values.config, "regular config");
  assert.equal(values["weektodo-demo:config"], "demo config");

  delete process.env.VUE_APP_WEBDAV_PREVIEW;
  process.env.BASE_URL = "/";
  window.location = { pathname: "/", href: "https://test.example/" };
  values["weektodo-webdav-preview:config"] = "new preview";
  const regular = await import("../src/platform/workspaceProfile.js?regular");
  assert.deepEqual(regular.profileStorage.keys(), ["config"]);
  regular.profileStorage.clear();
  assert.equal(values["weektodo-webdav-preview:config"], "new preview");
});
