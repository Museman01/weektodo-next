import repeatingEventRepository from "../repositories/repeatingEventRepository";
import { waitForTaskMutations, enqueueTaskMutation } from "./taskMutationQueue.mjs";
import { isSearchDay } from "./globalSearch.mjs";
import notifications from "./notifications";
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
      store.commit("loadTodoLists", { todoListId: listId, todoList: list });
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
      store.commit("loadTodoLists", { todoListId: listId, todoList: saved.list });
      store.commit("loadRepeatingEventGeneratedByDate", { key: listId, val: saved.markers });
    });
  },
};
