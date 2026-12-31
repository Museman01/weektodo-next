import { resolveStoredTaskIndex } from "../helpers/storedTaskIdentity.mjs";
const changedElsewhere = message => Object.assign(new Error(message), { code: "listChangedElsewhere" });

// Bulk actions must read latest persisted rows, never overwrite from an
// older tab. Complete only the unchecked rows the user actually saw; reject
// ambiguous or changed targets before making any write.
export function bulkListAction(db, id, action, sourceSignature, reorder, validateDestination) {
  if (!id || !["complete", "reorder"].includes(action)) return Promise.reject(new Error("Invalid list action"));
  return new Promise((resolve, reject) => {
    const tx = db.transaction("todo_lists", "readwrite");
    const store = tx.objectStore("todo_lists");
    let result, failure;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure || tx.error || new Error("List action aborted"));
    const request = store.get(id);
    request.onsuccess = () => {
      try {
        const list = request.result;
        if (!Array.isArray(list) || (validateDestination && !validateDestination())) throw changedElsewhere("Task list no longer exists");
        if (action === "complete") {
          const displayed = JSON.parse(sourceSignature);
          if (!Array.isArray(displayed)) throw new Error("Invalid displayed tasks");
          const indexes = displayed.flatMap((row, index) => row.checked ? [] :
            [resolveStoredTaskIndex(list, row, index, sourceSignature)]);
          if (indexes.some(index => index < 0) || new Set(indexes).size !== indexes.length) throw changedElsewhere("Task list changed elsewhere");
          for (const index of indexes) list[index].checked = true;
        } else {
          if (typeof reorder !== "function") throw new Error("Invalid list ordering");
          reorder(list);
        }
        store.put(list, id);
        result = list;
      } catch (error) { failure = error; tx.abort(); }
    };
  });
}
