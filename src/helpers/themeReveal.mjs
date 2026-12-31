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

// A scoped snapshot uses the planner's own coordinate system (including
// the desktop zoom setting), not the window coordinate system.
export function localRevealGeometry(geometry, rect, width = rect.width, height = rect.height) {
  if (!rect.width || !rect.height || !width || !height) return geometry;
  return revealGeometry(rect, width, height, {
    x: (geometry.x - rect.left) * width / rect.width,
    y: (geometry.y - rect.top) * height / rect.height,
  });
}

// Skipping a view transition does not discard its update callback. A close
// or resize only stops the visual snapshot; the selected palette is retained.
export function cancelThemeTransition() {
  const transition = active;
  active = null;
  transition?.skipTransition();
  document.documentElement.classList.remove(fadeClass, revealClass);
}

function activePlanner() {
  return [...document.querySelectorAll(".desktop-planner,.phone-planner")]
    .find(el => el.getClientRects().length);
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
  cancelThemeTransition();

  const apply = () => applyColors(update, request);
  const settingsOpen = !!document.querySelector("#configModal.show");
  const scope = settingsOpen ? activePlanner() : null;
  const scoped = typeof scope?.startViewTransition === "function";
  // Document-wide snapshots disable hit testing while animating. Keep
  // the settings window live by scoping the effect to the planner. On
  // browsers without scoped transitions, apply the palette directly.
  if (!effectClass || !allowsMotion() || document.visibilityState !== "visible" ||
      (settingsOpen ? !scoped : typeof document.startViewTransition !== "function")) return apply();

  if (geometry && scoped) {
    geometry = localRevealGeometry(geometry, scope.getBoundingClientRect(), scope.offsetWidth, scope.offsetHeight);
  }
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
