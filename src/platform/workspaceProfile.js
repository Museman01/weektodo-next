const currentPath = window.location.pathname;
const appPath = (suffix) => new URL(process.env.BASE_URL + suffix, window.location.href).pathname;
export const syncPreview = process.env.VUE_APP_WEBDAV_PREVIEW === "1";
export const nextReviewPreview = process.env.VUE_APP_NEXT_REVIEW_PREVIEW === "1";
export const compactPreview = process.env.VUE_APP_COMPACT_PREVIEW === "1" || nextReviewPreview;
export const isolatedPreview = process.env.VUE_APP_ISOLATED_PREVIEW === "1" || compactPreview;
export const controlsDemo = !syncPreview && (isolatedPreview || ["controls-demo", "tasks-demo", "planner-demo", "press-demo", "workspace-demo", "settings-layout-demo", "sidebar-demo", "font-demo", "appearance-demo", "color-mode-demo", "planner-help-demo", "type-demo"].some((path) => currentPath === appPath(path)));
export const demoMode = !syncPreview && (controlsDemo || currentPath === appPath("demo"));
const originalDemoPrefix = "weektodo-demo:";
const controlsDemoPrefix = "weektodo-demo-controls:";
const syncPreviewPrefix = "weektodo-webdav-preview:";
const prefix = syncPreview ? syncPreviewPrefix : nextReviewPreview ? originalDemoPrefix + "next-preview-20261230-classic:" : compactPreview ? originalDemoPrefix + "compact-preview:" : isolatedPreview ? originalDemoPrefix + "task-preview:" : controlsDemo ? controlsDemoPrefix : originalDemoPrefix;
const physical = (name) => demoMode || syncPreview ? prefix + name : name;

export const profileStorage = {
  getItem(name) { return localStorage.getItem(physical(name)); },
  setItem(name, value) { localStorage.setItem(physical(name), value); },
  removeItem(name) { localStorage.removeItem(physical(name)); },
  keys() {
    return Object.keys(localStorage)
      .filter((key) => demoMode || syncPreview ? key.startsWith(prefix) : ![originalDemoPrefix, controlsDemoPrefix, syncPreviewPrefix].some((item) => key.startsWith(item)))
      .map((key) => demoMode || syncPreview ? key.slice(prefix.length) : key);
  },
  clear() { for (const key of this.keys()) this.removeItem(key); },
};
