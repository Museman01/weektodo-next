import { profileStorage } from "../platform/workspaceProfile.js";
import { withDb } from "./withDb.js";
import { createCustomList } from "./createCustomList.mjs";
import storageRepository from "./storageRepository";
import { planPersistedListRename, planPersistedListOrder } from "../helpers/customListName.mjs";

export default {
    load() {
        let customToDoList = storageRepository.get('customTodoListIds');
        if (customToDoList) {
            return customToDoList;
        } else {
            storageRepository.set('customTodoListIds', []);
            return [];
        }
    },
    create(store, seed, name) {
        return withDb(db => createCustomList(db, profileStorage, seed, name, store.getters.cTodoListIds, store.getters.todoLists));
    },
    rename(store, id, draft) {
        const plan = planPersistedListRename(store.getters.cTodoListIds, storageRepository.get('customTodoListIds'), id, draft);
        if (!plan) return false;
        // Persist the latest descriptor array first; update only the live row.
        if (plan.saved.changed) this.update(plan.saved.lists);
        if (plan.ui.changed) store.commit("updateCustomTodoList", { index: plan.ui.index, name: plan.ui.name });
        return true;
    },
    reorder(store, reordered) {
        const plan = planPersistedListOrder(store.getters.cTodoListIds, storageRepository.get('customTodoListIds'), reordered);
        if (!plan) return false;
        if (plan.changed) this.update(plan.lists);
        store.commit("reorderCustomTodoLists", reordered);
        return true;
    },
    update(customToDoList) {
        storageRepository.set('customTodoListIds', customToDoList);
    }
};