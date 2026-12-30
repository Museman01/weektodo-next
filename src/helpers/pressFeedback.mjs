const controlSelector = [
  "#configModal .settings-nav-row", "#configModal .settings-action-row",
  "#configModal .theme-categories button", "#configModal .settings-row:not(.settings-row--range)",
  "#configModal .background-choice", ".phone-list-card", ".phone-task-detail",
].join(",");

function surfaceFor(target) {
  const control = target?.closest?.(controlSelector);
  if (!control || target.closest(":disabled, [aria-disabled=true], a, textarea, select, [contenteditable]")) return;
  if (target.matches("input:not([type=checkbox]):not([type=radio])")) return;
  return control.matches(".background-choice") ? control.querySelector(".choice-card") : control;
}

export function pressGeometry(rect, width, height, point) {
  const bound = (v, max) => Math.max(0, Math.min(max, v));
  const x = point ? bound((point.x - rect.left) * width / rect.width, width) : width / 2;
  const y = point ? bound((point.y - rect.top) * height / rect.height, height) : height / 2;
  return { x, y, radius: Math.hypot(Math.max(x, width - x), Math.max(y, height - y)) };
}

export function installPressFeedback(root) {
  if (!root || typeof Element.prototype.animate !== "function") return () => {};
  const motions = window.matchMedia("(prefers-reduced-motion: reduce)");
  const active = new Map();
  const latest = new WeakMap();
  const live = new Set();
  function dispose(state) {
    state.expansion?.cancel();
    state.fade?.cancel();
    state.layer.remove();
    live.delete(state);
    if (latest.get(state.surface) === state) latest.delete(state.surface);
  }
  function start(key, surface, point, touch) {
    if (!surface || active.has(key)) return;
    const rect = surface.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const previous = latest.get(surface);
    if (previous) {
      active.delete(previous.key);
      dispose(previous);
    }
    const { x, y, radius } = pressGeometry(rect, surface.clientWidth, surface.clientHeight, point);
    const layer = document.createElement("span");
    layer.className = "week-press-layer";
    layer.setAttribute("aria-hidden", "true");
    const disc = document.createElement("span");
    disc.className = "week-press-fill";
    const reduced = motions.matches;
    if (reduced) disc.style.inset = "0";
    else Object.assign(disc.style, {
      left: x - radius + "px", top: y - radius + "px",
      width: radius * 2 + "px", height: radius * 2 + "px", borderRadius: "50%",
    });
    layer.append(disc);
    surface.append(layer);
    const state = { key, layer, surface, point, touch, reduced, since: performance.now() };
    if (!reduced) state.expansion = disc.animate(
      [{ transform: "scale(.2)" }, { transform: "scale(1)" }],
      { duration: 660, easing: "cubic-bezier(.19,.65,.3,1)", fill: "both" },
    );
    active.set(key, state);
    latest.set(surface, state);
    live.add(state);
  }
  function end(key, cancelled = false) {
    const state = active.get(key);
    if (!state) return;
    active.delete(key);
    if (state.reduced) { dispose(state); return; }
    state.fade = state.layer.animate([{ opacity: 1 }, { opacity: 0 }], {
      delay: cancelled ? 0 : Math.max(0, 75 - (performance.now() - state.since)),
      duration: cancelled ? 100 : 215, easing: "cubic-bezier(.25,.56,.45,1)", fill: "both",
    });
    state.fade.onfinish = () => dispose(state);
  }
  const pointerKey = (e) => "pointer:" + e.pointerId;
  const keyboardKey = (e) => "key:" + e.key;
  const pointerDown = (e) => {
    if (e.button !== 0 || !e.isPrimary) return;
    const surface = surfaceFor(e.target);
    // A finger down on a scrollable mobile row is more often the start of a
    // scroll than a tap. Native :active styling gives feedback without
    // allocating a ripple layer or running layout reads before scrolling.
    if (e.pointerType === "touch" && surface?.matches(".phone-task-detail, .phone-list-card")) return;
    start(pointerKey(e), surface, { x: e.clientX, y: e.clientY }, e.pointerType !== "mouse");
  };
  const pointerEnd = (e) => end(pointerKey(e), e.type === "pointercancel");
  const pointerMove = (e) => {
    const state = active.get(pointerKey(e));
    if (state?.touch && Math.hypot(e.clientX - state.point.x, e.clientY - state.point.y) > 10) end(state.key, true);
  };
  const keyDown = (e) => {
    if (e.repeat || e.isComposing || (e.key !== " " && e.key !== "Enter")) return;
    if (!e.target.matches?.("button, input[type=checkbox], input[type=radio]")) return;
    start(keyboardKey(e), surfaceFor(e.target));
  };
  const keyUp = (e) => end(keyboardKey(e));
  const cancelAll = () => { for (const key of active.keys()) end(key, true); };
  const windowBlur = (e) => { if (e.target === window) cancelAll(); };
  const listeners = [
    [root, "pointerdown", pointerDown], [root, "keydown", keyDown],
    [window, "pointerup", pointerEnd], [window, "pointercancel", pointerEnd],
    [window, "pointermove", pointerMove], [window, "keyup", keyUp],
    [window, "blur", windowBlur], [root, "hide.bs.modal", cancelAll],
  ];
  for (const [node, type, fn] of listeners) node.addEventListener(type, fn, { capture: true, passive: true });
  return () => {
    for (const [node, type, fn] of listeners) node.removeEventListener(type, fn, true);
    for (const state of live) dispose(state);
    active.clear();
  };
}
