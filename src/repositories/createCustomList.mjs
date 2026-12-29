import { availableCustomListId } from "../helpers/customListName.mjs";

// Serialize list creation with task-store writes, and reserve the key using
// add (not put). Metadata is read from storage, never from a stale UI array.
export function createCustomList(db, storage, seed, name, localLists = [], localTasks = {}) {
  const key = "customTodoListIds";
  const cachedIds = Object.keys(localTasks);
  const cachedLists = localLists.map(list => ({ listId: list.listId }));
  const descriptors = raw => {
    const lists = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(lists)) throw new Error("Invalid custom list metadata");
    return lists;
  };
  return new Promise((resolve, reject) => {
    const tx = db.transaction("todo_lists", "readwrite");
    const store = tx.objectStore("todo_lists");
    let result, failure, previous, written;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => {
      try {
        if (written !== undefined && storage.getItem(key) === written) {
          if (previous === null) storage.removeItem(key);
          else storage.setItem(key, previous);
        }
      } catch (error) { failure = error; }
      reject(failure || tx.error || new Error("List creation aborted"));
    };
    const abort = error => { failure = error; tx.abort(); };
    // Request all occupied task keys inside the write transaction so an
    // orphan record (including one not present in the UI) is never overwritten.
    const keys = store.getAllKeys();
    keys.onsuccess = () => {
      try {
        const occupied = Object.fromEntries([...cachedIds, ...keys.result].map(id => [id, true]));
        const saved = descriptors(storage.getItem(key));
        const listId = availableCustomListId(seed, [...cachedLists, ...saved], occupied);
        result = { listId, listName: name };
        const request = store.add([], listId);
        request.onsuccess = () => {
          try {
            previous = storage.getItem(key);
            const latest = descriptors(previous);
            if (latest.some(list => list.listId === listId)) throw new Error("List key already exists");
            const next = JSON.stringify([...latest, result]);
            storage.setItem(key, next);
            written = next;
          } catch (error) { abort(error); }
        };
      } catch (error) { abort(error); }
    };
  });
}
