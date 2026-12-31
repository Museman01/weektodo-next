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

test("the compact visual preview cannot access the beta or regular storage profile", async () => {
  const values = {
    config: "regular config",
    "weektodo-webdav-preview:config": "beta config",
    "weektodo-demo:compact-preview:config": "compact config",
    "weektodo-demo:task-preview:config": "other preview",
  };
  globalThis.window = { location: { pathname: "/mobile-compact-preview/", href: "https://test.example/mobile-compact-preview/" } };
  globalThis.localStorage = Object.assign(values, {
    getItem: key => values[key] ?? null, setItem: (key,value) => {values[key]=value;},
    removeItem: key => {delete values[key];},
  });
  for(const key of ["getItem","setItem","removeItem"]) Object.defineProperty(values,key,{enumerable:false});
  delete process.env.VUE_APP_WEBDAV_PREVIEW;
  process.env.VUE_APP_COMPACT_PREVIEW = "1";
  process.env.BASE_URL = "/mobile-compact-preview/";
  const compact = await import("../src/platform/workspaceProfile.js?compact-profile");
  assert.equal(compact.compactPreview,true);
  assert.equal(compact.demoMode,true);
  assert.equal(compact.syncPreview,false);
  assert.equal(compact.profileStorage.getItem("config"),"compact config");
  compact.profileStorage.clear();
  assert.equal(values.config,"regular config");
  assert.equal(values["weektodo-webdav-preview:config"],"beta config");
  assert.equal(values["weektodo-demo:task-preview:config"],"other preview");
  delete process.env.VUE_APP_COMPACT_PREVIEW;
});

test("next review preserves separate beta, compact, and user data", async () => {
  const values = {
    config: "regular", "weektodo-webdav-preview:config": "beta",
    "weektodo-demo:compact-preview:config": "compact",
    "weektodo-demo:next-preview-20270101-glass:config": "integrated",
    "weektodo-demo:next-preview-20270101-bugfix:config": "previous bugfix review",
    "weektodo-demo:next-preview-20270101-theme:config": "previous theme review",
    "weektodo-demo:next-preview-20261230-classic:config": "classic review",
    "weektodo-demo:next-preview-20261230-motion:config": "motion review",
    "weektodo-demo:next-preview-20261230-perf:config": "performance review",
    "weektodo-demo:integrated-preview:config": "older integrated review",
    "weektodo-demo:next-preview-20261229:config": "previous frozen review",
    "weektodo-demo:next-preview-20261230:config": "first mobile review",
  };
  globalThis.window = { location: { pathname: "/next-preview-20270101-glass/review", href: "https://test.example/next-preview-20270101-glass/review" } };
  globalThis.localStorage = Object.assign(values, {
    getItem: key => values[key] ?? null, setItem: (key,value) => {values[key]=value;},
    removeItem: key => {delete values[key];},
  });
  for(const key of ["getItem","setItem","removeItem"]) Object.defineProperty(values,key,{enumerable:false});
  process.env.BASE_URL = "/next-preview-20270101-glass/";
  process.env.VUE_APP_NEXT_REVIEW_PREVIEW = "1";
  const integrated = await import("../src/platform/workspaceProfile.js?integrated-profile");
  assert.equal(integrated.nextReviewPreview,true);
  assert.equal(integrated.compactPreview,true);
  assert.equal(integrated.demoMode,true);
  assert.equal(integrated.syncPreview,false);
  assert.equal(integrated.profileStorage.getItem("config"),"integrated");
  integrated.profileStorage.setItem("sample","true");
  assert.deepEqual(integrated.profileStorage.keys().sort(),["config","sample"]);
  integrated.profileStorage.clear();
  assert.equal(values.config,"regular");
  assert.equal(values["weektodo-webdav-preview:config"],"beta");
  assert.equal(values["weektodo-demo:compact-preview:config"],"compact");
  assert.equal(values["weektodo-demo:next-preview-20270101-glass:config"],undefined);
  assert.equal(values["weektodo-demo:next-preview-20270101-bugfix:config"],"previous bugfix review");
  assert.equal(values["weektodo-demo:next-preview-20270101-theme:config"],"previous theme review");
  assert.equal(values["weektodo-demo:next-preview-20261230-classic:config"],"classic review");
  assert.equal(values["weektodo-demo:next-preview-20261230-motion:config"],"motion review");
  assert.equal(values["weektodo-demo:next-preview-20261230-perf:config"],"performance review");
  assert.equal(values["weektodo-demo:integrated-preview:config"],"older integrated review");
  assert.equal(values["weektodo-demo:next-preview-20261229:config"],"previous frozen review");
  assert.equal(values["weektodo-demo:next-preview-20261230:config"],"first mobile review");
  delete process.env.VUE_APP_NEXT_REVIEW_PREVIEW;
});
