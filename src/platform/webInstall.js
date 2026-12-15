import { reactive } from "vue";

export const pwa = reactive({ offer: false, standalone: false, offlineReady: false, installed: false, secure: false });
let installEvent = null;

export function beginPwa() {
  const display = window.matchMedia("(display-mode: standalone)");
  const syncDisplay = () => {
    pwa.standalone = display.matches || navigator.standalone === true;
  };
  pwa.secure = window.isSecureContext;
  syncDisplay();
  if (display.addEventListener) display.addEventListener("change", syncDisplay);
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installEvent = event;
    pwa.offer = true;
  });
  window.addEventListener("appinstalled", () => {
    pwa.installed = true;
    installEvent = null;
    pwa.offer = false;
  });
}

export async function installPwa() {
  const event = installEvent;
  installEvent = null;
  pwa.offer = false;
  if (!event) return;
  try {
    await event.prompt();
  } catch {
    // The install menu instructions remain available if the prompt is unavailable.
  }
}

export function registerOfflineShell() {
  if (process.env.NODE_ENV !== "production" || !window.isSecureContext || !("serviceWorker" in navigator)) return;
  const workers = navigator.serviceWorker;
  let probeVersion = 0;
  const verifyOffline = () => {
    const request = ++probeVersion;
    pwa.offlineReady = false;
    if (!workers.controller) return;
    const channel = new MessageChannel();
    const timeout = window.setTimeout(() => channel.port1.close(), 2000);
    channel.port1.onmessage = ({ data }) => {
      window.clearTimeout(timeout);
      channel.port1.close();
      if (request === probeVersion) pwa.offlineReady = data?.ready === true;
    };
    workers.controller.postMessage({ type: "verify-offline", path: location.pathname }, [channel.port2]);
  };
  const register = () => {
    const remote = new URL(process.env.BASE_URL + "sw.js", window.location.href);
    workers.addEventListener("controllerchange", verifyOffline);
    workers.register(remote, { updateViaCache: "none" }).then(verifyOffline).catch(() => {});
  };
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}
