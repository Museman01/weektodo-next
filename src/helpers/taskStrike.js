import { reactive } from "vue";
import { allowsMotion } from "./uiMotion.mjs";

const active = reactive(new WeakMap());

export function isTaskStriking(task) {
  return !!task && active.has(task);
}

export function markTaskStrike(task) {
  if (!task || !allowsMotion()) return;
  const action = Symbol();
  active.set(task, action);
  window.setTimeout(() => {
    if (active.get(task) === action) active.delete(task);
  }, 275);
}
