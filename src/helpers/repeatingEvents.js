import repeatingEventRepository from "../repositories/repeatingEventRepository";
import { waitForTaskMutations, enqueueTaskMutation } from "./taskMutationQueue.mjs";
import { isSearchDay } from "./globalSearch.mjs";
import notifications from "./notifications";
import { reuseUnchangedTaskRows } from "./taskUndoPlan.mjs";

function commitRecurringRows(store, listId, fresh, retained = null) {
  const current = store.getters.todoLists[listId] || [];
  if (retained && current.includes(retained.task) && retained.index >= 0) {
    const detached = {...retained.task, repeatingEvent: null};
    if (JSON.stringify(detached) === JSON.stringify(fresh[retained.index])) {
      retained.task.repeatingEvent = null;
      const rows = reuseUnchangedTaskRows(current, fresh);
      rows[retained.index] = retained.task;
      if (JSON.stringify(current) !== JSON.stringify(fresh))
        store.commit("loadTodoLists", {todoListId:listId, todoList:rows});
      return;
    }
  }
  if (JSON.stringify(current) === JSON.stringify(fresh)) return;
  store.commit("loadTodoLists", { todoListId: listId, todoList: reuseUnchangedTaskRows(current, fresh) });
}
import moment from "moment";
import tasksHelper from "./tasksHelper";

export default {
  async deleteRecurringSeries(id, vue, retain = null) {
    const store = vue.$store;
    await waitForTaskMutations(store, Object.keys(store.getters.todoLists));
    const affected = Object.entries(store.getters.todoLists)
      .filter(([, rows]) => rows.some(task => task.repeatingEvent != null && String(task.repeatingEvent) === String(id)))
      .map(([listId]) => listId);
    const changed = await repeatingEventRepository.removeSeries(id, moment().format("YYYYMMDD"), affected, retain);
    store.commit("removeRepeatingEvent", id);
    for (const { id: listId, list, retainedIndex } of changed) {
      if (!Object.prototype.hasOwnProperty.call(store.getters.todoLists, listId)) continue;
      commitRecurringRows(store, listId, list, retain && listId === retain.listId ? {task:retain.expected.task,index:retainedIndex} : null);
      notifications.refreshDayNotifications(vue, listId);
    }
    store.commit("resetRepeatingEventDateCache");
    store.commit("loadRepeatingEventDateCache", store.getters.repeatingEventList);
  },
  syncRecurringDate(listId, vue) {
    if (!isSearchDay(listId)) return Promise.resolve();
    const store = vue.$store;
    return enqueueTaskMutation(store, listId, async () => {
      const ids = [...(store.getters.repeatingEventDateCache[listId] || [])];
      const saved = await repeatingEventRepository.syncDate(
        listId, ids, moment().format("YYYYMMDD"),
        store.getters.config.autoReorderTasks ? tasksHelper.reorderTasksList : undefined,
      );
      commitRecurringRows(store, listId, saved.list);
      store.commit("loadRepeatingEventGeneratedByDate", { key: listId, val: saved.markers });
    });
  },
};
