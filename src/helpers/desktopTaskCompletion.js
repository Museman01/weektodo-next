import { markTaskStrike } from "./taskStrike.js";
import { completionCue } from "./uiMotion.mjs";
import { celebrateToday } from "./dailyConfetti.mjs";
import { taskPosition } from "./taskUndo.js";
import tasksHelper from "./tasksHelper";
import { persistQuickCompletion } from "./quickTaskCompletion.js";

let lastPointer;
export function toggleDesktopTask(vm, id, task, origin, event, onReorder, childAction) {
  const tasks = vm.$store.getters.todoLists[id];
  const index = tasks?.indexOf(task) ?? -1;
  const before = childAction?.before || taskPosition(tasks, index);
  if (!before || index < 0 || before.task !== task) return false;
  if (event?.detail > 0) {
    const now = performance.now(), { clientX: x, clientY: y } = event;
    // A second press at the same screen point must not affect a different row
    // that just moved under the pointer. Keyboard actions don't use this guard.
    if (lastPointer && now - lastPointer.now < 300 &&
        Math.hypot(x - lastPointer.x, y - lastPointer.y) < 7) return false;
    lastPointer = { x, y, now };
  }
  const config = vm.$store.getters.config;
  const sourceSignature = childAction?.sourceSignature || JSON.stringify(tasks);
  if (!task.checked) markTaskStrike(task);
  vm.$store.commit("checkTodo", { toDoListId: id, index });
  if (task.checked) completionCue(origin, tasks.every(item => item.checked), task);
  const move = task.checked && config.moveCompletedTaskToBottom;
  if (move || config.autoReorderTasks) onReorder?.();
  if (move) vm.$store.commit("moveTodoToEnd", { toDoListId: id, index });
  if (config.autoReorderTasks) tasksHelper.reorderTasksList(tasks);
  persistQuickCompletion(vm,id,before,sourceSignature,config,undefined,childAction?.childChange,childAction?.restoreChildren);
  celebrateToday({ enabled: config.dailyConfetti, listId: id, tasks, task, wasChecked: before.before.checked });
  return true;
}
