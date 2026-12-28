import { Toast } from "bootstrap";
import toDoListRepository from "../repositories/toDoListRepository";
import notifications from "./notifications";
import tasksHelper from "./tasksHelper";
import { offerTaskUndo, taskUndo } from "./taskUndo.js";
import { recordTaskChange, planTaskUndo, reuseUnchangedTaskRows } from "./taskUndoPlan.mjs";

const queues = new WeakMap();
const latestByRow = new WeakMap();
let latestAction = 0;

// Optimistic checkmarks and focus remain immediate. Store this one row in
// order; publish the latest persisted list only if no newer UI changes are
// pending, keeping unchanged objects and their keyboard focus in place.
export function persistQuickCompletion(vm, id, before, sourceSignature, config, rebind) {
  const store = vm.$store, task = before.task;
  const list = store.getters.todoLists[id];
  const expectedAfter = JSON.stringify(list), rowAfter = JSON.stringify(task);
  const action = ++latestAction, existingUndo = taskUndo.value;
  latestByRow.set(task,action);
  if (!queues.has(store)) queues.set(store,new Map());
  const queue = queues.get(store);
  const options = { checked: !!task.checked, sourceSignature,
    moveToBottom: config.moveCompletedTaskToBottom,
    reorder: config.autoReorderTasks ? tasksHelper.reorderTasksList : undefined };
  const record = recordTaskChange("checked",before,id,id,task);
  const work = async () => {
    try {
      const saved = await toDoListRepository.completeTask(id,before,options);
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
      if (action === latestAction && taskUndo.value === existingUndo &&
          current?.includes(target) && target.checked === options.checked) {
        offerTaskUndo(vm,"checked",before,id,id,target,rebind);
      }
    } catch {
      const current = store.getters.todoLists[id];
      if (latestByRow.get(task) === action && current?.includes(task) && JSON.stringify(task) === rowAfter) {
        const rollback = planTaskUndo(record,store.getters.todoLists);
        if (rollback) {
          task.checked=before.before.checked;
          rollback.changes[id][rollback.index]=task;
          store.commit("loadTodoLists",{todoListId:id,todoList:rollback.changes[id]});
          notifications.refreshDayNotifications(vm,id);
        }
      }
      const error = document.getElementById("taskCompletionSaveError");
      if (error) Toast.getOrCreateInstance(error).show();
    }
  };
  const pending=(queue.get(id)||Promise.resolve()).then(work);
  queue.set(id,pending);
  pending.finally(()=>{ if(queue.get(id)===pending) queue.delete(id); });
}
