import repeatingEventRepository from "../repositories/repeatingEventRepository";
import { waitForTaskMutations, enqueueTaskMutation } from "./taskMutationQueue.mjs";
import { isSearchDay } from "./globalSearch.mjs";
import notifications from "./notifications";
import { reuseUnchangedTaskRows } from "./taskUndoPlan.mjs";

function commitRecurringRows(store, listId, fresh, rollbackRule = null) {
  const current = store.getters.todoLists[listId] || [];
  if (rollbackRule !== null) {
    // If an interrupted creation has just been detached durably, retain
    // the original editor row only when the exact corrected record is
    // unambiguous. Avoid discarding the user's title or subtask draft.
    const linked = current.filter(task => String(task.repeatingEvent) === String(rollbackRule));
    if (linked.length === 1) {
      const detached = { ...linked[0], repeatingEvent: null };
      const signature = JSON.stringify(detached);
      if (fresh.filter(task => JSON.stringify(task) === signature).length === 1) linked[0].repeatingEvent = null;
    }
  }
  if (JSON.stringify(current) === JSON.stringify(fresh)) return;
  store.commit("loadTodoLists", { todoListId: listId, todoList: reuseUnchangedTaskRows(current, fresh) });
}
import moment from "moment";
import tasksHelper from "./tasksHelper";

export default {
  async deleteRecurringSeries(id, vue) {
    const store = vue.$store;
    await waitForTaskMutations(store, Object.keys(store.getters.todoLists));
    const affected = Object.entries(store.getters.todoLists)
      .filter(([, rows]) => rows.some(task => task.repeatingEvent != null && String(task.repeatingEvent) === String(id)))
      .map(([listId]) => listId);
    const changed = await repeatingEventRepository.removeSeries(id, moment().format("YYYYMMDD"), affected);
    store.commit("removeRepeatingEvent", id);
    for (const { id: listId, list } of changed) {
      if (!Object.prototype.hasOwnProperty.call(store.getters.todoLists, listId)) continue;
      commitRecurringRows(store, listId, list);
      notifications.refreshDayNotifications(vue, listId);
    }
    store.commit("resetRepeatingEventDateCache");
    store.commit("loadRepeatingEventDateCache", store.getters.repeatingEventList);
  },
  syncRecurringDate(listId, vue, rollbackRule = null) {
    if (!isSearchDay(listId)) return Promise.resolve();
    const store = vue.$store;
    return enqueueTaskMutation(store, listId, async () => {
      const ids = [...(store.getters.repeatingEventDateCache[listId] || [])];
      const saved = await repeatingEventRepository.syncDate(
        listId, ids, moment().format("YYYYMMDD"),
        store.getters.config.autoReorderTasks ? tasksHelper.reorderTasksList : undefined,
      );
      commitRecurringRows(store, listId, saved.list, rollbackRule);
      store.commit("loadRepeatingEventGeneratedByDate", { key: listId, val: saved.markers });
    });
  },
};
