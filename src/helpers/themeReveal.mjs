import { allowsMotion } from "./uiMotion.mjs";

let version = 0;
let visualVersion = 0;
let active = null;
let revealPaints = [];
let modePaints = [];
let motionPreference = null;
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
  ++visualVersion;
  const transition = active;
  active = null;
  transition?.skipTransition();
  revealPaints.slice().forEach(record => finishLiveFill(record));
  modePaints.forEach(animation => animation.cancel());
  modePaints = [];
  document.documentElement.classList.remove(fadeClass, revealClass);
}

// System motion preferences can change while a live paint or native view
// transition is already running. Cancel only the visual effect, not the
// pending update that chooses the palette. One listener per document.
function watchMotionPreference() {
  if (motionPreference || typeof window === "undefined") return;
  motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
  const changed = event => { if (event.matches) cancelThemeTransition(); };
  if (typeof motionPreference.addEventListener === "function") motionPreference.addEventListener("change", changed);
  else motionPreference.addListener(changed);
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

// The live settings and workspace must change mode together. Capture
// decorative paint only: never animate geometry, transforms or opacity of
// the controls, and never use a bitmap snapshot that can cover the dialog.
const modePaintSelectors = [
  "#app-container", ".side-bar", ".side-bar .sidebar-icon", ".weekly-to-do-header", ".list-progress",
  ".task-pill", ".inline-task-check", ".inline-task-details", ".new-todo-input", ".phone-planner",
  ".phone-top", ".phone-summary", ".phone-task", ".phone-check", ".phone-navigation", ".phone-icon", ".phone-add",
  "#configModal .week-settings-surface", "#configModal .week-settings-header", "#configModal .settings-navigation",
  "#configModal .settings-content", "#configModal .settings-nav-row", "#configModal .settings-nav-icon",
  "#configModal .settings-options", "#configModal .settings-card", "#configModal .settings-row", "#configModal .settings-row-label",
  "#configModal .settings-switch-track", "#configModal .settings-action-row", "#configModal .settings-icon-button",
  "#configModal .choice-card", "#configModal .theme-art", "#configModal label", "#configModal select",
];

function modePaint(el) {
  const css = getComputedStyle(el);
  const values = {backgroundColor:css.backgroundColor, color:css.color, borderTopColor:css.borderTopColor,
    borderRightColor:css.borderRightColor, borderBottomColor:css.borderBottomColor, borderLeftColor:css.borderLeftColor};
  // These two color roles are already registered as interpolable CSS
  // properties and paint the canvas gradient, not the layout.
  if (el.id === "app-container" || el.classList.contains("theme-art")) {
    for (const role of ["--week-bloom","--week-petal"]) {
      const value = css.getPropertyValue(role).trim();
      if (value) values[role] = value;
    }
  }
  return values;
}

function modePaintVisible(el) {
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0 && rect.right > 0 && rect.bottom > 0 &&
    rect.left < innerWidth && rect.top < innerHeight;
}

function captureModePaints() {
  if (!allowsMotion() || document.visibilityState !== "visible") return [];
  return [...document.querySelectorAll(modePaintSelectors.join(","))]
    .filter(el => modePaintVisible(el) && typeof el.animate === "function")
    .map(el => ({el, before:modePaint(el)}));
}

function playModePaints(snapshot) {
  // Read every final color before installing any animation (otherwise an
  // inherited old color could contaminate the next element's end frame).
  const changes = snapshot.filter(({el}) => el.isConnected && modePaintVisible(el))
    .map(({el,before}) => ({el,before,after:modePaint(el)}));
  for (const {el,before,after} of changes) {
    const from = {}, to = {};
    for (const key of Object.keys(before)) {
      if (after[key] && before[key] !== after[key]) { from[key] = before[key]; to[key] = after[key]; }
    }
    if (!Object.keys(from).length) continue;
    const animation = el.animate([from,to], {duration:280,easing:"cubic-bezier(.2,0,.2,1)",id:"week-color-mode-paint"});
    modePaints.push(animation);
    const finish = () => { modePaints = modePaints.filter(item => item !== animation); };
    animation.finished.then(finish,finish);
  }
}

// Preserve the original click-origin circular fill as live background
// paint. No duplicated or captured settings/planner DOM; text, hit targets,
// scroll, layout and backdrop filters remain in their current live state.
const fillSelectors = [
  "#app-container", ".side-bar", ".weekly-to-do-header",
  ".phone-top", ".phone-summary", ".phone-navigation",
  "#configModal .week-settings-surface", "#configModal .week-settings-header",
  "#configModal .settings-navigation", "#configModal .settings-card",
  "#configModal .settings-options"
];
const fillProperties = ["background-color", "background-image", "background-size", "background-position",
  "background-repeat", "background-origin", "background-clip", "background-attachment",
  "backdrop-filter", "-webkit-backdrop-filter"];

function captureLiveFill(geometry) {
  if (!geometry || !allowsMotion() || document.visibilityState !== "visible") return [];
  return [...document.querySelectorAll(fillSelectors.join(","))]
    .filter(el => modePaintVisible(el) && typeof el.animate === "function")
    .map(el => {
      const running = revealPaints.find(record => record.el === el);
      // A second click samples the previous fill at its actual origin,
      // rather than treating the temporary transparent base as the palette.
      const radius = running && parseFloat(getComputedStyle(el).getPropertyValue("--week-live-fill-radius"));
      const before = running && Number.isFinite(radius)
        ? (Math.hypot(geometry.x - running.geometry.x, geometry.y - running.geometry.y) <= radius / running.scale
          ? running.after : running.before)
        : getComputedStyle(el).backgroundColor;
      const style = getComputedStyle(el);
      return {el,before,backdrop:style.backdropFilter || style.webkitBackdropFilter || "none"};
    });
}

function finishLiveFill(record) {
  if (!revealPaints.includes(record)) return;
  revealPaints = revealPaints.filter(item => item !== record);
  record.animation.cancel();
  for (const [name,value,priority] of record.saved) {
    if (value) record.el.style.setProperty(name,value,priority);
    else record.el.style.removeProperty(name);
  }
  // Do not let a normal background transition fade through transparency
  // when the final radial frame is handed back to the actual theme paint.
  const clearMarker = () => {
    if (!revealPaints.some(item => item.el === record.el)) record.el.removeAttribute("data-week-live-fill");
  };
  // With reduced motion enabled the normal transition is already disabled.
  // Remove the noninteractive paint marker immediately, even if the next
  // rendering frame is delayed by a busy browser.
  if (!allowsMotion()) clearMarker();
  else requestAnimationFrame(() => requestAnimationFrame(clearMarker));
}

function playLiveFill(snapshot, geometry) {
  // Every surface uses a common viewport origin and circle radius, adjusted
  // for its own CSS zoom. Even off-origin cards fill only as the wave arrives.
  const changes = snapshot.filter(({el}) => el.isConnected && modePaintVisible(el))
    .map(({el,before,backdrop}) => {
      const css = getComputedStyle(el);
      return {el,before,backdrop,after:css.backgroundColor,afterBackdrop:css.backdropFilter || css.webkitBackdropFilter || "none",
        image:css.backgroundImage,size:css.backgroundSize,position:css.backgroundPosition,
        repeat:css.backgroundRepeat,origin:css.backgroundOrigin,clip:css.backgroundClip,attachment:css.backgroundAttachment};
    });
  for (const paint of changes) {
    const {el,before,after} = paint;
    if (before === after) continue;
    const rect = el.getBoundingClientRect(), scale = el.offsetWidth / rect.width;
    if (!(scale > 0) || !Number.isFinite(scale)) continue;
    const x = (geometry.x - rect.left) * scale, y = (geometry.y - rect.top) * scale;
    const fill = `radial-gradient(circle at ${x}px ${y}px, ${after} 0px, ${after} var(--week-live-fill-radius), ${before} calc(var(--week-live-fill-radius) + 1px))`;
    const saved = fillProperties.map(name => [name,el.style.getPropertyValue(name),el.style.getPropertyPriority(name)]);
    const existing = paint.image !== "none";
    const layer = (value,next) => existing ? value + ", " + next : next;
    // Replace the base color, not the glass material or its opacity. The
    // existing paint layers remain above the moving old/new color boundary.
    const style = el.style;
    el.setAttribute("data-week-live-fill", "");
    // When leaving a translucent glass family, retain its old blur until
    // the remaining old translucent paint is fully covered. The new opaque
    // part is unaffected, and underlying text never ghosts through it.
    if (paint.backdrop !== "none" && paint.afterBackdrop === "none") {
      style.setProperty("backdrop-filter",paint.backdrop,"important");
      style.setProperty("-webkit-backdrop-filter",paint.backdrop,"important");
    }
    style.setProperty("background-color","transparent","important");
    style.setProperty("background-image",layer(paint.image,fill),"important");
    style.setProperty("background-size",layer(paint.size,"100% 100%"),"important");
    style.setProperty("background-position",layer(paint.position,"0% 0%"),"important");
    style.setProperty("background-repeat",layer(paint.repeat,"no-repeat"),"important");
    style.setProperty("background-origin",layer(paint.origin,"border-box"),"important");
    style.setProperty("background-clip",layer(paint.clip,"border-box"),"important");
    style.setProperty("background-attachment",layer(paint.attachment,"scroll"),"important");
    const animation = el.animate([{"--week-live-fill-radius":"0px"},{"--week-live-fill-radius":geometry.radius*scale+"px"}],
      {duration:600,easing:"cubic-bezier(.25,.1,.25,1)",id:"week-theme-live-fill",fill:"both"});
    const record = {el,before,after,geometry,scale,saved,animation};
    revealPaints.push(record);
    animation.finished.then(() => finishLiveFill(record), () => finishLiveFill(record));
  }
}

async function switchLiveSettings(update, request, visualRequest, effectClass, anchor, geometry, fillSnapshot, modeSnapshot) {
  const canvas = document.getElementById("app-container");
  const scroller = anchor?.closest(".settings-content");
  const top = anchor?.isConnected && scroller ? anchor.getBoundingClientRect().top : null;
  const wasDark = canvas?.classList.contains("dark-theme");
  await applyColors(update, request);
  if (request !== version || visualRequest !== visualVersion) return;
  if (top !== null && anchor?.isConnected && scroller?.getClientRects().length && document.querySelector("#configModal.show")) {
    const delta = anchor.getBoundingClientRect().top - top;
    if (Math.abs(delta) > 1) scroller.scrollTop += delta;
  }
  if (effectClass === fadeClass) {
    if (document.querySelector("#configModal.show") && allowsMotion() && document.visibilityState === "visible")
      playModePaints(modeSnapshot);
    return;
  }
  if (effectClass !== revealClass || !geometry || !allowsMotion() || document.visibilityState !== "visible" ||
      wasDark !== canvas?.classList.contains("dark-theme") || !document.querySelector("#configModal.show")) return;
  playLiveFill(fillSnapshot, geometry);
}

function switchColors(update, effectClass, geometry, anchor) {
  watchMotionPreference();
  const request = ++version;
  const root = document.documentElement;
  const settingsOpen = !!anchor?.closest("#configModal") || !!document.querySelector('#configModal.show,#configModal[aria-modal="true"]');
  const fillSnapshot = settingsOpen && effectClass === revealClass ? captureLiveFill(geometry) : [];
  const modeSnapshot = settingsOpen && effectClass === fadeClass ? captureModePaints() : [];
  cancelThemeTransition();
  const visualRequest = visualVersion;

  const apply = () => applyColors(update, request);
  if (settingsOpen) return switchLiveSettings(update, request, visualRequest, effectClass, anchor, geometry, fillSnapshot, modeSnapshot);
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
