// Commit the list record removal and its descriptor together as far as
// IndexedDB and synchronous profile storage allow. An abort restores the
// descriptor without overwriting independent changes in another tab.
export function removeCustomList(db, storage, id) {
  const key = "customTodoListIds";
  const descriptors = raw => {
    const lists = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(lists)) throw new Error("Invalid custom list metadata");
    return lists;
  };
  return new Promise((resolve, reject) => {
    const tx = db.transaction("todo_lists", "readwrite");
    const store = tx.objectStore("todo_lists");
    let failure, previous, written, removed = false;
    tx.oncomplete = () => resolve(removed);
    tx.onabort = () => {
      try {
        if (written !== undefined) {
          const raw = storage.getItem(key);
          if (raw === written) {
            if (previous === null) storage.removeItem(key);
            else storage.setItem(key, previous);
          } else {
            // A rename/reorder in another tab may have happened after the
            // write. Restore just the removed descriptor, not the old array.
            const before = descriptors(previous), latest = descriptors(raw);
            const index = before.findIndex(list => list.listId === id);
            if (index >= 0 && !latest.some(list => list.listId === id)) {
              const following = before.slice(index + 1).find(list => latest.some(item => item.listId === list.listId));
              const position = following ? latest.findIndex(list => list.listId === following.listId) : latest.length;
              latest.splice(position, 0, before[index]);
              storage.setItem(key, JSON.stringify(latest));
            }
          }
        }
      } catch (error) { failure = error; }
      reject(failure || tx.error || new Error("List deletion aborted"));
    };
    const abort = error => { failure = error; tx.abort(); };
    try {
      if (!id || !descriptors(storage.getItem(key)).some(list => list.listId === id)) return;
      const request = store.delete(id);
      request.onsuccess = () => {
        try {
          previous = storage.getItem(key);
          const latest = descriptors(previous);
          if (latest.some(list => list.listId === id)) {
            const next = JSON.stringify(latest.filter(list => list.listId !== id));
            storage.setItem(key, next);
            written = next;
          }
          removed = true;
        } catch (error) { abort(error); }
      };
    } catch (error) { abort(error); }
  });
}
