import { planPersistedTaskUndo } from "../helpers/taskUndoPlan.mjs";

// Read all affected lists and write the inverse operation in one transaction.
// Changes made in another tab before this transaction remain intact.
export function undoTaskTransaction(db, record, proof, editor = null) {
  if (!proof || !record?.source || !record?.target) return Promise.reject(new Error("Invalid undo"));
  const ids = [...new Set([record.source, record.target])];
  return new Promise((resolve, reject) => {
    const tx = db.transaction("todo_lists", "readwrite");
    const store = tx.objectStore("todo_lists");
    let result, failure;
    tx.onabort = () => reject(failure || tx.error || new Error("Undo transaction aborted"));
    tx.oncomplete = () => resolve(result);
    const lists = Object.create(null);
    let remaining = ids.length;
    for (const id of ids) {
      const request = store.get(id);
      request.onsuccess = () => {
        lists[id] = request.result;
        if (--remaining) return;
        try {
          const plan = planPersistedTaskUndo(record, lists, proof, editor);
          if (!plan) throw new Error("Task changed; leave persisted lists unchanged");
          for (const [key, rows] of Object.entries(plan.changes)) store.put(rows, key);
          result = plan;
        } catch (error) {
          failure = error;
          tx.abort();
        }
      };
    }
  });
}
