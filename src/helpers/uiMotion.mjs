export function allowsMotion() {
  return typeof window !== "undefined" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// The cue belongs to the old position, so it remains visible when a checked
// task moves. Associate it with the task so reversing that exact action
// cannot leave a checked decoration over a now-unchecked row.
const completionCues = new WeakMap();

export function cancelCompletionCue(task) {
  if (!task || typeof task !== "object") return;
  const active = completionCues.get(task);
  if (!active) return;
  for (const { cue, timer } of active) {
    window.clearTimeout(timer);
    cue.remove();
  }
  completionCues.delete(task);
}

export function completionCue(anchor, total = false, task = null) {
  if (!allowsMotion() || !anchor || !anchor.isConnected) return;
  const box = anchor.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const cue = document.createElement("span");
  cue.className = "week-completion-fx" + (total ? " week-completion-fx--all" : "");
  cue.setAttribute("aria-hidden", "true");
  cue.style.left = box.left + box.width / 2 + "px";
  cue.style.top = box.top + box.height / 2 + "px";
  const root = document.getElementById("app-container");
  if (root) {
    const colors = getComputedStyle(root);
    cue.style.setProperty("--cue-color", colors.getPropertyValue("--week-primary").trim() ||
      (root.classList.contains("dark-theme") ? "#abd5ea" : "#245b75"));
    cue.style.setProperty("--cue-ink", colors.getPropertyValue("--week-onPrimary").trim() ||
      (root.classList.contains("dark-theme") ? "#132b38" : "#ffffff"));
  }
  const ring = document.createElement("i"); ring.className = "week-cue-ring";
  const check = document.createElement("b"); check.textContent = "✓";
  cue.append(ring, check);
  for (const [x, y] of [[-14,-12],[15,-11],[17,7],[-16,8]]) {
    const point = document.createElement("i");
    point.className = "week-cue-point";
    point.style.setProperty("--cue-x", x + "px");
    point.style.setProperty("--cue-y", y + "px");
    cue.append(point);
  }
  document.body.append(cue);
  const owner = task && typeof task === "object" ? task : null;
  const active = owner ? completionCues.get(owner) || new Set() : null;
  const record = { cue, timer: 0 };
  if (active) { active.add(record); completionCues.set(owner, active); }
  record.timer = window.setTimeout(() => {
    cue.remove();
    active?.delete(record);
    if (active && !active.size && completionCues.get(owner) === active) completionCues.delete(owner);
  }, total ? 535 : 420);
}

export function microFeedback(target, kind = "save") {
  if (!allowsMotion() || !target?.animate) return;
  const keyframes = kind === "select"
    ? [{ transform: "scale(.975)" }, { transform: "scale(1)" }]
    : [{ boxShadow: "inset 0 0 0 2px var(--week-primary, #397691)" }, { boxShadow: "inset 0 0 0 0 transparent" }];
  target.animate(keyframes, { duration: 230, easing: "cubic-bezier(.15,.65,.2,1)" });
}
