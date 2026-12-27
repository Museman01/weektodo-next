import { shallowRef } from "vue";
import notifications from "./notifications";
import toDoListRepository from "../repositories/toDoListRepository";
import { planTaskUndo, recordTaskChange, taskPosition } from "./taskUndoPlan.mjs";

export { taskPosition };
export const taskUndo = shallowRef(null);
export const taskUndoInProgress = shallowRef(false);

function listExists(vm, id) {
  return /^\d{8}$/.test(id) || vm.$store.getters.cTodoListIds.some((list) => list.listId === id);
}

export function offerTaskUndo(vm, kind, position, source, target = source, task, rebind) {
  const record = recordTaskChange(kind, position, source, target, task);
  if (!record) return;
  const label = kind === "checked" ? (record.checked ? "completed" : "reopened")
    : kind === "moved" && source === target ? "reordered" : kind;
  taskUndo.value = {
    label: "undo." + label,
    restore: async () => {
      if (taskUndoInProgress.value) return false;
      taskUndoInProgress.value = true;
      try {
        const ids = [...new Set([record.source, record.target])];
        if (ids.some((id) => !listExists(vm, id))) return false;
        for (const id of ids) {
          if (!vm.$store.getters.todoLists[id]) await vm.$store.dispatch("loadTodoLists", id);
        }
        const lists = vm.$store.getters.todoLists;
        const plan = planTaskUndo(record, lists);
        if (!plan) return false;
        const originals = ids.map((id) => [id, lists[id]]);
        const changes = Object.entries(plan.changes);
        for (const [id, list] of changes) vm.$store.commit("loadTodoLists", { todoListId: id, todoList: list });
        const restored = lists[plan.listId]?.[plan.index];
        const written = ids.map((id) => [id, lists[id], JSON.stringify(lists[id])]);
        try {
          await toDoListRepository.updateMany(changes);
        } catch {
          for (const [id, list] of originals) {
            const [, writtenList, signature] = written.find((entry) => entry[0] === id);
            if (lists[id] === writtenList && JSON.stringify(lists[id]) === signature) {
              vm.$store.commit("loadTodoLists", { todoListId: id, todoList: list });
            }
          }
          return false;
        }
        for (const id of ids) notifications.refreshDayNotifications(vm, id);
        const index = lists[plan.listId]?.indexOf(restored) ?? -1;
        if (restored?.listId === plan.listId && index >= 0) rebind?.(record.task, restored, index);
        return true;
      } finally { taskUndoInProgress.value = false; }
    },
  };
}
