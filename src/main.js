/* global __WEEKTODO_DIAGNOSTICS__ */
import { bindMenuMotion } from "./helpers/menuMotion.js";
import { demoMode } from "./platform/workspaceProfile.js";
import { seedDemo } from "./platform/demoData.js";
import { beginPwa, registerOfflineShell } from "./platform/webInstall.js";
import isElectron from "is-electron";
import { createApp, watch } from "vue";
import App from "./App.vue";
import { store } from "./store/store";

import { createI18n } from "vue-i18n";
import { languages } from "./assets/languages/languages.js";
const messages = Object.assign(languages);
const i18n = createI18n({
  locale: "en",
  fallbackLocale: "en",
  messages,
});

import "bootstrap";
import "bootstrap/dist/css/bootstrap.min.css";

import "bootstrap-icons/font/bootstrap-icons.css";
import "./assets/style/coreIcons.css";

import "./assets/style/globalVars.scss";
import "./assets/style/main.scss";
import "./assets/style/uiComponents.scss";

watch(
  () => store.getters.config.language,
  (locale) => { document.documentElement.lang = (locale || "en").replace("_", "-"); },
  { immediate: true }
);

if (!isElectron()) beginPwa();

const app = createApp(App);

app.use(store);
app.use(i18n);
const mount = () => {
  app.mount("#app");
  bindMenuMotion(document.getElementById("app-container"));
  if (!isElectron()) registerOfflineShell();
};
// A standard self-hosted build has no diagnostics DSN. The compile-time
// flag removes the unused tracing SDK from its web bundle entirely, while
// configured builds initialize reporting before mounting as before.
if (__WEEKTODO_DIAGNOSTICS__) {
  require("./platform/diagnostics.js").initializeDiagnostics();
}
if (demoMode && !isElectron()) seedDemo().then(mount, mount);
else mount();
