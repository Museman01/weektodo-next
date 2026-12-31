import { allowsMotion } from "./uiMotion.mjs";

let version = 0;
let active = null;
const atomicClass = "week-colors-switching";
const fadeClass = "week-color-mode-fading";
const revealClass = "week-theme-revealing";

export function revealGeometry(rect, width, height, point) {
  const hasPoint = Number.isFinite(point?.x) && Number.isFinite(point?.y);
  const x = Math.max(0, Math.min(width, hasPoint ? point.x : rect.left + rect.width / 2));
  const y = Math.max(0, Math.min(height, hasPoint ? point.y : rect.top + rect.height / 2));
  const radius = Math.ceil(Math.hypot(Math.max(x, width - x), Math.max(y, height - y))) + 2;
  return { x, y, radius };
}

async function applyColors(update, request) {
  if (request !== version) return;
  const root = document.documentElement;
  root.classList.add(atomicClass);
  try {
    await update();
  } finally {
    // Wait until the new colors are painted before re-enabling control transitions.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (request === version) root.classList.remove(atomicClass);
    }));
  }
}

function switchColors(update, effectClass, geometry) {
  const request = ++version;
  const root = document.documentElement;
  active?.skipTransition();
  active = null;
  root.classList.remove(fadeClass, revealClass);

  const apply = () => applyColors(update, request);
  const settingsOpen = !!document.querySelector("#configModal.show");
  const scope = [...document.querySelectorAll(".desktop-planner,.phone-planner")].find(el => el.getClientRects().length);
  const scoped = settingsOpen && typeof scope?.startViewTransition === "function";
  console.log("UX_THEME_SCOPE", JSON.stringify({settingsOpen,scoped,elementApi:typeof Element.prototype.startViewTransition}));
  if (settingsOpen && !scoped) return apply();
  if (!effectClass || !allowsMotion() || document.visibilityState !== "visible" ||
      !scoped && typeof document.startViewTransition !== "function") return apply();

  if (geometry) {
    root.style.setProperty("--week-reveal-x", geometry.x + "px");
    root.style.setProperty("--week-reveal-y", geometry.y + "px");
    root.style.setProperty("--week-reveal-radius", geometry.radius + "px");
  }
  root.classList.add(effectClass);
  let transition;
  try {
    // Capture the current frame before applying the new palette once.
    transition = scoped ? scope.startViewTransition(apply) : document.startViewTransition(apply);
  } catch {
    root.classList.remove(effectClass);
    return apply();
  }
  active = transition;
  transition.ready.catch(() => {});
  const finish = () => {
    if (active !== transition) return;
    active = null;
    root.classList.remove(effectClass);
  };
  transition.finished.then(finish, finish);
  return transition.updateCallbackDone;
}

export function fadeColorMode(update) {
  return switchColors(update, fadeClass);
}

export function revealTheme(anchor, update, point) {
  const rect = anchor?.isConnected ? anchor.getBoundingClientRect() : null;
  if (!rect?.width || !rect.height) return switchColors(update);
  const geometry = revealGeometry(rect, window.innerWidth, window.innerHeight, point);
  return switchColors(update, revealClass, geometry);
}
