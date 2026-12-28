// Apply a single checked-state change against current persisted rows.
// The exact displayed row must still exist, unless an identical duplicate
// can be identified by the entire unchanged list and selected index.
export function completeTaskTransaction(db, id, expected, options) {
  if (!id || !expected?.before || typeof options?.checked !== "boolean") return Promise.reject(new Error("Invalid completion"));
  const signature = JSON.stringify(expected.before);
  return new Promise((resolve, reject) => {
    const tx = db.transaction("todo_lists", "readwrite");
    const store = tx.objectStore("todo_lists");
    let result, failure;
    tx.onabort = () => reject(failure || tx.error || new Error("Completion aborted"));
    tx.oncomplete = () => resolve(result);
    const request = store.get(id);
    request.onsuccess = () => {
      try {
        const list = request.result;
        if (!Array.isArray(list)) throw new Error("Task list no longer exists");
        const matches = list.flatMap((row,i) => JSON.stringify(row) === signature ? [i] : []);
        const index = matches.length === 1 ? matches[0] :
          matches.length > 1 && JSON.stringify(list) === options.sourceSignature && matches.includes(expected.index) ? expected.index : -1;
        if (index < 0) throw new Error("Task changed; leave stored list unchanged");
        const task = list[index];
        if (options.childChange) {
          const { index: childIndex, checked, moveToBottom } = options.childChange;
          const children = task.subTaskList;
          if (!Number.isInteger(childIndex) || childIndex < 0 || childIndex >= (children?.length ?? 0) ||
              typeof checked !== "boolean") throw new Error("Invalid subtask completion");
          children[childIndex].checked = checked;
          if (checked && moveToBottom) children.push(children.splice(childIndex, 1)[0]);
        }
        task.checked = options.checked;
        if (task.checked && options.moveToBottom) list.push(list.splice(index,1)[0]);
        options.reorder?.(list);
        store.put(list,id);
        result = { list,index:list.indexOf(task) };
      } catch (error) { failure=error;tx.abort(); }
    };
  });
}
