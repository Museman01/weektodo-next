import { allowsMotion } from "./uiMotion.mjs";

const COLORS = ["#5b9fff", "#ff787c", "#ffd15c", "#ad83f7", "#52cfac", "#ff9f63"];
const PARTICLE_COUNT = 216;
const TIMELINE_SCALE = 1.16;
const BURST_MS = 2000 * TIMELINE_SCALE;
const REPLAY_GUARD_MS = 8000;

export function localDayId(now = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return String(now.getFullYear()).padStart(4, "0") + pad(now.getMonth() + 1) + pad(now.getDate());
}

// Called only from manual completion handlers, with the original checked state.
export function finishedToday({ enabled, listId, tasks, task, wasChecked, now = new Date() }) {
  return enabled === true && listId === localDayId(now) && wasChecked === false &&
    task?.checked === true && Array.isArray(tasks) && tasks.includes(task) &&
    tasks.every((item) => item?.checked === true);
}

let lastBurst = -Infinity;
let activeBurst = null;

// An explicit reversal invalidates the last-task celebration for that
// date. Keep the anti-replay interval, but stop painting immediately.
export function cancelDailyConfetti(listId) {
  if (!activeBurst || activeBurst.listId !== listId) return false;
  activeBurst.stop();
  return true;
}
export function celebrateToday(completion) {
  if (!finishedToday(completion) || !allowsMotion() || document.hidden) return false;
  const now = performance.now();
  if (now - lastBurst < REPLAY_GUARD_MS) return false;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return false;
  lastBurst = now;
  canvas.className = "daily-confetti";
  canvas.setAttribute("aria-hidden", "true");
  const random = (min, max) => min + Math.random() * (max - min);
  const particles = Array.from({ length: PARTICLE_COUNT }, (_, i) => ({
    side: i < PARTICLE_COUNT / 2 ? 1 : -1, speed: random(0.23, 0.88), lift: random(0.53, 1.21),
    delay: random(0, 0.19), life: random(1.25, 1.82),
    width: random(5, 10), height: random(3, 6), angle: random(0, 2 * Math.PI),
    spin: random(-9, 9), flutter: random(9, 19), color: COLORS[i % COLORS.length],
  }));

  let width, height, frame, cutoff, stopped = false;
  const resize = () => {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
  };
  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (activeBurst?.stop === stop) activeBurst = null;
    cancelAnimationFrame(frame);
    clearTimeout(cutoff);
    window.removeEventListener("resize", resize);
    document.removeEventListener("visibilitychange", onVisibility);
    canvas.remove();
  };
  const onVisibility = () => { if (document.hidden) stop(); };
  const draw = (time) => {
    if (stopped) return;
    const elapsedMs = time - now;
    if (elapsedMs >= BURST_MS || !allowsMotion()) return stop();
    const elapsed = elapsedMs / TIMELINE_SCALE / 1000;
    context.clearRect(0, 0, width, height);
    const spread = Math.min(width, 1300);
    for (const p of particles) {
      const age = elapsed - p.delay;
      if (age < 0 || age > p.life) continue;
      const travel = 1 - Math.exp(-1.55 * age);
      const x = (p.side > 0 ? 0 : width) + p.side * (13 + p.speed * spread * travel);
      const y = height * (0.82 - p.lift * travel + 0.34 * age * age);
      context.save();
      context.translate(x, y);
      context.rotate(p.angle + p.spin * age);
      context.scale(Math.cos(p.flutter * age), 1);
      context.globalAlpha = Math.min(1, (p.life - age) * 5);
      context.fillStyle = p.color;
      context.fillRect(-p.width / 2, -p.height / 2, p.width, p.height);
      context.restore();
    }
    frame = requestAnimationFrame(draw);
  };

  activeBurst?.stop();
  activeBurst = { listId: completion.listId, stop };
  document.body.append(canvas);
  resize();
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", onVisibility);
  cutoff = window.setTimeout(stop, BURST_MS + 80);
  frame = requestAnimationFrame(draw);
  return true;
}
