import { shallowRef } from "vue";
import notifications from "./notifications";
import toDoListRepository from "../repositories/toDoListRepository";
import { taskUndoProof, recordTaskChange, taskPosition, reuseUnchangedTaskRows } from "./taskUndoPlan.mjs";

export { taskPosition };
export const taskUndo = shallowRef(null);
export const taskUndoInProgress = shallowRef(false);

function listExists(vm, id) {
  return /^\d{8}$/.test(id) || vm.$store.getters.cTodoListIds.some((list) => list.listId === id);
}

export function offerTaskUndo(vm, kind, position, source, target = source, task, rebind, options = {}) {
  const record = recordTaskChange(kind, position, source, target, task);
  if (!record) return;
  const label = kind === "checked" ? (record.checked ? "completed" : "reopened")
    : kind === "moved" && source === target ? "reordered" : kind;
  taskUndo.value = {
    label: label === "moved" && options.label ? options.label : "undo." + label,
    reveal: label === "moved" && typeof options.reveal === "function" ? options.reveal : null,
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
        const proof = taskUndoProof(record, lists);
        if (!proof) return false;
        let plan;
        try {
          plan = await toDoListRepository.undoTask(record, proof);
        } catch {
          return false;
        }
        // Publish only after the database transaction commits. The returned
        // lists contain unrelated additions/edits from other tabs.
        for (const [id, list] of Object.entries(plan.changes)) {
          vm.$store.commit("loadTodoLists", { todoListId: id, todoList: reuseUnchangedTaskRows(lists[id], list) });
        }
        const restored = lists[plan.listId]?.[plan.index];
        for (const id of ids) notifications.refreshDayNotifications(vm, id);
        const index = lists[plan.listId]?.indexOf(restored) ?? -1;
        if (restored?.listId === plan.listId && index >= 0) rebind?.(record.task, restored, index);
        return true;
      } finally { taskUndoInProgress.value = false; }
    },
  };
}
