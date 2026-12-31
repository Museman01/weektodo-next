import { allowsMotion } from "./uiMotion.mjs";

let version = 0;
let active = null;
let canvasPaint = null;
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
  canvasPaint?.cancel();
  canvasPaint = null;
  document.documentElement.classList.remove(fadeClass, revealClass);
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

// In settings, old/new planner snapshots are not coherent with the live
// dialog and its translucent backdrop. Commit every control color and
// family geometry once, then blend only the decorative canvas paint.
async function switchLiveSettings(update, request, effectClass, anchor, previous) {
  const canvas = document.getElementById("app-container");
  const scroller = anchor?.closest(".settings-content");
  const top = anchor?.isConnected && scroller ? anchor.getBoundingClientRect().top : null;
  const wasDark = canvas?.classList.contains("dark-theme");
  await applyColors(update, request);
  if (request !== version) return;
  if (top !== null && anchor?.isConnected && scroller?.getClientRects().length && document.querySelector("#configModal.show")) {
    // Preserve the selected tile's reading position when a theme changes
    // settings typography/spacing, without animating the scroll itself.
    const delta = anchor.getBoundingClientRect().top - top;
    if (Math.abs(delta) > 1) scroller.scrollTop += delta;
  }
  if (effectClass !== revealClass || !canvas?.animate || !allowsMotion() || document.visibilityState !== "visible" ||
      wasDark !== canvas.classList.contains("dark-theme") || !document.querySelector("#configModal.show")) return;
  const next = getComputedStyle(canvas).backgroundColor;
  if (!previous || previous === next) return;
  const animation = canvas.animate([{ backgroundColor: previous }, { backgroundColor: next }],
    { duration: 180, easing: "ease-out", id: "week-theme-canvas-paint" });
  canvasPaint = animation;
  const finish = () => { if (canvasPaint === animation) canvasPaint = null; };
  animation.finished.then(finish, finish);
}

function switchColors(update, effectClass, geometry, anchor) {
  const request = ++version;
  const root = document.documentElement;
  const settingsOpen = !!anchor?.closest("#configModal") || !!document.querySelector('#configModal.show,#configModal[aria-modal="true"]');
  const canvas = settingsOpen && document.getElementById("app-container");
  // For a rapid second click, sample the paint actually on screen before
  // cancelling the previous blend, not its already committed end color.
  const previous = canvas && getComputedStyle(canvas).backgroundColor;
  cancelThemeTransition();

  const apply = () => applyColors(update, request);
  if (settingsOpen) return switchLiveSettings(update, request, effectClass, anchor, previous);
  if (!effectClass || !allowsMotion() || document.visibilityState !== "visible" ||
      typeof document.startViewTransition !== "function") return apply();

  if (geometry) {
    root.style.setProperty("--week-reveal-x", geometry.x + "px");
    root.style.setProperty("--week-reveal-y", geometry.y + "px");
    root.style.setProperty("--week-reveal-radius", geometry.radius + "px");
  }
  root.classList.add(effectClass);
  let transition;
  try {
    // Capture the current frame before applying the new palette once.
    transition = document.startViewTransition(apply);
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
  return switchColors(update, revealClass, geometry, anchor);
}
