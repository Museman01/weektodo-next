// Read and append in the same write transaction so another tab cannot be
// overwritten simply because this tab still shows the previous list.
export function appendTask(db, id, task, reorder) {
  const entry = JSON.parse(JSON.stringify(task));
  return new Promise((resolve, reject) => {
    const tx = db.transaction("todo_lists", "readwrite");
    tx.onabort = () => reject(failure || tx.error || new Error("Task save aborted"));
    let result, failure;
    tx.oncomplete = () => resolve(result);
    const store = tx.objectStore("todo_lists");
    const request = store.get(id);
    request.onsuccess = () => {
      try {
        const list = request.result ?? [];
        if (!Array.isArray(list)) throw new Error("Invalid task list");
        list.push(entry);
        if (reorder) reorder(list);
        result = { list, index: list.indexOf(entry) };
        store.put(list, id);
      } catch (error) {
        failure = error;
        tx.abort();
      }
    };
  });
}
