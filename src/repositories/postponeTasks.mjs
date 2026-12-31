import { isSearchDay } from "../helpers/globalSearch.mjs";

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

// Opening the planner can move unfinished tasks from several dates. Keep
// every removal and the destination append in one durable transaction.
export function postponeOldTasks(db, oldest, today, reorder) {
  if (!isSearchDay(oldest) || !isSearchDay(today) || oldest >= today)
    return Promise.reject(new Error("Invalid automatic transfer range"));
  return new Promise((resolve, reject) => {
    const tx = db.transaction("todo_lists", "readwrite"), store = tx.objectStore("todo_lists");
    let result, failure;
    tx.onabort = () => reject(failure || tx.error || new Error("Automatic transfer aborted"));
    tx.oncomplete = () => resolve(result);
    const destination = store.get(today), cursor = store.openCursor();
    const moved = [], sources = [];
    cursor.onsuccess = () => {
      try {
        const item = cursor.result;
        if (item) {
          if (isSearchDay(item.key) && item.key >= oldest && item.key < today) {
            const rows = item.value;
            if (!Array.isArray(rows)) throw new Error("Invalid automatic transfer list");
            const pending = rows.filter(task => !task.checked);
            if (pending.length) {
              const kept = rows.filter(task => task.checked);
              moved.push(...pending.map(task => ({...task, listId: today, repeatingEvent: null})));
              sources.push({id: item.key, list: kept});
              item.update(kept);
            }
          }
          item.continue();
          return;
        }
        const target = destination.result ?? [];
        if (!Array.isArray(target)) throw new Error("Invalid automatic transfer destination");
        const list = [...moved, ...target];
        if (moved.length) {
          if (reorder) reorder(list);
          store.put(list, today);
        }
        result = {sources, destination: list, changed: moved.length};
      } catch (error) { failure = error; tx.abort(); }
    };
  });
}
