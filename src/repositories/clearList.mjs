// Clear the latest persisted list in a transaction. Do not recreate a
// custom list that another tab has already removed.
export function clearList(db, id, validateDestination) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("todo_lists", "readwrite");
    const store = tx.objectStore("todo_lists");
    let result = "cleared", failure;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure || tx.error || new Error("List clear aborted"));
    const request = store.get(id);
    request.onsuccess = () => {
      try {
        if (validateDestination && !validateDestination()) {
          result = "missing";
          return;
        }
        if (request.result !== undefined) store.put([], id);
      } catch (error) {
        failure = error;
        tx.abort();
      }
    };
  });
}
