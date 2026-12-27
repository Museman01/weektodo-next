export function postponeTasks(db, from, to, reorder) {
  if (!from || !to || from === to) return Promise.reject(new Error("Invalid destination"));
  return new Promise((resolve, reject) => {
    const tx = db.transaction("todo_lists", "readwrite");
    const store = tx.objectStore("todo_lists");
    let result, failure;
    tx.onabort = () => reject(failure || tx.error || new Error("Moving tasks aborted"));
    tx.oncomplete = () => resolve(result);
    const source = store.get(from);
    const destination = store.get(to);
    destination.onsuccess = () => {
      try {
        const original = source.result ?? [];
        const target = destination.result ?? [];
        if (![original, target].every(Array.isArray)) throw new Error("Invalid task list");
        const moved = original.filter(task => !task.checked).map(task => ({
          ...task, listId: to, repeatingEvent: null,
        }));
        const kept = original.filter(task => task.checked);
        const combined = [...moved, ...target];
        if (moved.length) {
          if (reorder) reorder(combined);
          store.put(kept, from);
          store.put(combined, to);
        }
        result = { changed: moved.length, source: kept, destination: combined };
      } catch (error) {
        failure = error;
        tx.abort();
      }
    };
  });
}
