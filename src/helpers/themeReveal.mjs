import { allowsMotion } from "./uiMotion.mjs";

let version = 0;
let active = null;
let modeTransition = null;
const atomicClass = "week-colors-switching";
export const revealDuration = 1000;

export function revealGeometry(rect, width, height) {
  const x = Math.max(0, Math.min(width, rect.left + rect.width / 2));
  const y = Math.max(0, Math.min(height, rect.top + rect.height / 2));
  const radius = Math.ceil(Math.hypot(Math.max(x, width - x), Math.max(y, height - y))) + 2;
  return { x, y, radius };
}


// Dark/light changes need a continuous hand-off from the actual old pixels.
export async function fadeColorMode(update) {
  if (modeTransition) modeTransition.skipTransition();
  active?.cancel();
  active = null;
  const root = document.documentElement;
  if (!allowsMotion() || document.visibilityState !== "visible" ||
      typeof document.startViewTransition !== "function") {
    return revealTheme(null, update);
  }
  root.classList.add("week-color-mode-fading");
  // Keep the declarative theme mutation inside the callback, after the old frame is captured.
  let transition;
  try {
    transition = document.startViewTransition(() => revealTheme(null, update, true));
  } catch {
    root.classList.remove("week-color-mode-fading");
    return revealTheme(null, update);
  }
  modeTransition = transition;
  transition.ready.catch(() => {});
  const finish = () => {
    if (modeTransition !== transition) return;
    modeTransition = null;
    root.classList.remove("week-color-mode-fading");
  };
  transition.finished.then(finish, finish);
  return transition.updateCallbackDone;
}

// Commit colors before the next paint, without starting per-element transitions.
export async function revealTheme(anchor, update, inModeTransition = false) {
  if (!inModeTransition && modeTransition) modeTransition.skipTransition();
  const request = ++version;
  const root = document.documentElement;
  active?.cancel();
  active = null;
  const rect = anchor?.isConnected && allowsMotion() && document.visibilityState === "visible"
    ? anchor.getBoundingClientRect() : null;
  root.classList.add(atomicClass);
  try {
    await update();
    if (request !== version || !rect?.width || !rect.height ||
        !allowsMotion() || typeof Element.prototype.animate !== "function") return;
    const app = document.getElementById("app-container");
    if (!app) return;
    const color = app.style.getPropertyValue("--week-primary").trim() ||
      (app.classList.contains("dark-theme") ? "#b9c7d5" : "#315a76");
    const { x, y, radius } = revealGeometry(rect, window.innerWidth, window.innerHeight);
    const cue = document.createElement("span");
    cue.className = "week-theme-expansion";
    cue.setAttribute("aria-hidden", "true");
    Object.assign(cue.style, { left: x + "px", top: y + "px", backgroundColor: color });
    document.body.append(cue);
    // Animate just the tint layer. The text, filters and controls are never captured.
    const motion = cue.animate([
      { transform: "scale(0.08)", opacity: 0, offset: 0, easing: "ease-out" },
      { transform: "scale(" + (radius / 32 * .34) + ")", opacity: 0.13, offset: .25, easing: "ease-out" },
      { transform: "scale(" + (radius / 32) + ")", opacity: 0, offset: 1 },
    ], { duration: revealDuration, fill: "both" });
    active = motion;
    const clean = () => {
      cue.remove();
      if (active === motion) active = null;
    };
    motion.finished.then(clean, clean);
  } finally {
    // One painted frame with the new tokens avoids starting an inherited-color tween.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (request === version) root.classList.remove(atomicClass);
    }));
  }
}
