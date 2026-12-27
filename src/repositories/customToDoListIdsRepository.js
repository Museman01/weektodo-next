import storageRepository from "./storageRepository";
import { planCustomListRename } from "../helpers/customListName.mjs";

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
        const plan = planCustomListRename(store.getters.cTodoListIds, id, draft);
        if (!plan) return false;
        if (plan.changed) {
            // Persist first so a failed storage write cannot change the live name.
            this.update(plan.lists);
            store.commit("updateCustomTodoList", { index: plan.index, name: plan.name });
        }
        return true;
    },
    update(customToDoList) {
        storageRepository.set('customTodoListIds', customToDoList);
    }
};