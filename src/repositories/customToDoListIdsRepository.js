import storageRepository from "./storageRepository";
import { planPersistedListRename } from "../helpers/customListName.mjs";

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
    rename(store, id, draft) {
        const plan = planPersistedListRename(store.getters.cTodoListIds, storageRepository.get('customTodoListIds'), id, draft);
        if (!plan) return false;
        // Persist the latest descriptor array first; update only the live row.
        if (plan.saved.changed) this.update(plan.saved.lists);
        if (plan.ui.changed) store.commit("updateCustomTodoList", { index: plan.ui.index, name: plan.ui.name });
        return true;
    },
    update(customToDoList) {
        storageRepository.set('customTodoListIds', customToDoList);
    }
};