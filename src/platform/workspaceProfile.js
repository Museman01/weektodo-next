const currentPath = window.location.pathname;
const appPath = (suffix) => new URL(process.env.BASE_URL + suffix, window.location.href).pathname;
export const isolatedPreview = process.env.VUE_APP_ISOLATED_PREVIEW === "1";
export const controlsDemo = isolatedPreview || ["controls-demo", "tasks-demo", "planner-demo", "press-demo", "workspace-demo", "settings-layout-demo", "sidebar-demo", "font-demo", "appearance-demo", "color-mode-demo", "planner-help-demo", "type-demo"].some((path) => currentPath === appPath(path));
export const demoMode = controlsDemo || currentPath === appPath("demo");
const originalDemoPrefix = "weektodo-demo:";
const controlsDemoPrefix = "weektodo-demo-controls:";
const prefix = isolatedPreview ? originalDemoPrefix + "task-preview:" : controlsDemo ? controlsDemoPrefix : originalDemoPrefix;
const physical = (name) => demoMode ? prefix + name : name;

export const profileStorage = {
  getItem(name) { return localStorage.getItem(physical(name)); },
  setItem(name, value) { localStorage.setItem(physical(name), value); },
  removeItem(name) { localStorage.removeItem(physical(name)); },
  keys() {
    return Object.keys(localStorage)
      .filter((key) => demoMode ? key.startsWith(prefix) : ![originalDemoPrefix, controlsDemoPrefix].some((item) => key.startsWith(item)))
      .map((key) => demoMode ? key.slice(prefix.length) : key);
  },
  clear() { for (const key of this.keys()) this.removeItem(key); },
};
