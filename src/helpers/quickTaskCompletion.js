import { Toast } from "bootstrap";
import toDoListRepository from "../repositories/toDoListRepository";
import notifications from "./notifications";
import tasksHelper from "./tasksHelper";
import { offerTaskUndo, taskUndo } from "./taskUndo.js";
import { recordTaskChange, planTaskUndo, reuseUnchangedTaskRows } from "./taskUndoPlan.mjs";

const queues = new WeakMap();
const latestByRow = new WeakMap();
const failedByRow = new WeakMap();
let latestAction = 0;
// Searches and receipt navigation jump to storage only after this tab's
// queued row writes for the list have finished.
export function pendingTaskCompletion(store, id) {
  return queues.get(store)?.get(id);
}

// Keep local row edits and optimistic completions in their original order.
function enqueueTaskMutation(store, id, work) {
  if (!queues.has(store)) queues.set(store, new Map());
  const queue = queues.get(store);
  const pending = (queue.get(id) || Promise.resolve()).then(work);
  queue.set(id, pending);
  pending.finally(() => { if (queue.get(id) === pending) queue.delete(id); });
  return pending;
}

export function persistQuickEdit(vm, id, before, sourceSignature, draft, reorder) {
  const store = vm.$store, task = before.task;
  const expectedAfter = JSON.stringify(store.getters.todoLists[id]);
  const patch = JSON.parse(JSON.stringify(draft));
  return enqueueTaskMutation(store, id, async () => {
    try {
      const saved = await toDoListRepository.applyRowAction(id, before, "edit", { sourceSignature, draft: patch, reorder });
      const current = store.getters.todoLists[id];
      if (Array.isArray(current) && JSON.stringify(current) === expectedAfter) {
        const merged = reuseUnchangedTaskRows(current, saved.list);
        if (current.includes(task) && JSON.stringify(task) === JSON.stringify(saved.list[saved.index]))
          merged[saved.index] = task;
        store.commit("loadTodoLists", { todoListId: id, todoList: merged });
      }
      notifications.refreshDayNotifications(vm, id);
      return true;
    } catch {
      if (vm.todo === task) vm.onEditFailure?.(task, before, sourceSignature, reorder);
      const error = document.getElementById("taskCompletionSaveError");
      if (error) Toast.getOrCreateInstance(error).show();
      return false;
    }
  });
}

// Optimistic checkmarks and focus remain immediate. Store this one row in
// order; publish the latest persisted list only if no newer UI changes are
// pending, keeping unchanged objects and their keyboard focus in place.
export function persistQuickCompletion(vm, id, before, sourceSignature, config, rebind, childChange = null, restoreChildren) {
  const store = vm.$store, task = before.task;
  const list = store.getters.todoLists[id];
  const expectedAfter = JSON.stringify(list), rowAfter = JSON.stringify(task);
  const childrenAfter = childChange ? JSON.stringify(task.subTaskList) : undefined;
  const action = ++latestAction, existingUndo = taskUndo.value;
  latestByRow.set(task,action);
  const parentChanged = !!task.checked !== !!before.before.checked;
  const options = { checked: !!task.checked, sourceSignature, childChange,
    moveToBottom: parentChanged && config.moveCompletedTaskToBottom,
    reorder: parentChanged && config.autoReorderTasks ? tasksHelper.reorderTasksList : undefined };
  const record = recordTaskChange("checked",before,id,id,task);
  const work = async () => {
    try {
      const saved = await toDoListRepository.completeTask(id,before,options);
      failedByRow.delete(task);
      let current = store.getters.todoLists[id];
      let target = task;
      if (Array.isArray(current) && JSON.stringify(current) === expectedAfter) {
        const merged = reuseUnchangedTaskRows(current,saved.list);
        // Even if the resulting row equals a legitimate duplicate, the
        // successful transaction has identified its exact position.
        if (current.includes(task) && JSON.stringify(task) === JSON.stringify(saved.list[saved.index])) merged[saved.index]=task;
        store.commit("loadTodoLists",{todoListId:id,todoList:merged});
        current = store.getters.todoLists[id];
        target = current[saved.index];
      }
      notifications.refreshDayNotifications(vm,id);
      if ((parentChanged || childChange) && action === latestAction && taskUndo.value === existingUndo &&
          current?.includes(target) && target.checked === options.checked &&
          (!childChange || JSON.stringify(target.subTaskList) === childrenAfter)) {
        offerTaskUndo(vm,parentChanged ? "checked" : "subtask-checked",before,id,id,target,rebind,
          {childCompletion:childChange,childCompletionSignature:childrenAfter});
      }
    } catch {
      const current = store.getters.todoLists[id];
      // Keep the earliest failed snapshot if successive actions on this
      // same row were optimistic. Later actions cannot assume it was saved.
      if (!failedByRow.has(task)) failedByRow.set(task,{before,restoreChildren});
      if (latestByRow.get(task) === action && current?.includes(task) && JSON.stringify(task) === rowAfter) {
        const failed = failedByRow.get(task);
        const rollback = planTaskUndo({...record,position:failed.before},store.getters.todoLists);
        if (rollback) {
          task.checked=failed.before.before.checked;
          failed.restoreChildren?.();
          rollback.changes[id][rollback.index]=task;
          store.commit("loadTodoLists",{todoListId:id,todoList:rollback.changes[id]});
          notifications.refreshDayNotifications(vm,id);
        }
      }
      if (latestByRow.get(task) === action) failedByRow.delete(task);
      const error = document.getElementById("taskCompletionSaveError");
      if (error) Toast.getOrCreateInstance(error).show();
    }
  };
  return enqueueTaskMutation(store, id, work);
}
