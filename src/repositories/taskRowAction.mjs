import { taskPosition } from "../helpers/taskUndoPlan.mjs";

const serial = value => JSON.stringify(value);
const clone = value => JSON.parse(serial(value));

// Resolve a single affected record in the latest persisted list. Never
// replace the complete list using a stale UI snapshot; other tabs may
// already have added or edited unrelated rows.
export function applyTaskRowAction(db, id, expected, action, options = {}) {
  if (!id || !expected?.before || !["duplicate", "delete", "reorder-subtasks"].includes(action)) {
    return Promise.reject(new Error("Invalid task action"));
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction("todo_lists", "readwrite");
    const store = tx.objectStore("todo_lists");
    let result, failure;
    tx.onabort = () => reject(failure || tx.error || new Error("Task action aborted"));
    tx.oncomplete = () => resolve(result);
    const request = store.get(id);
    request.onsuccess = () => {
      try {
        const list = request.result;
        if (!Array.isArray(list)) throw new Error("Task list no longer exists");
        const signature = serial(expected.before);
        const found = list.flatMap((row, i) => serial(row) === signature ? [i] : []);
        const sameSource = found.length > 1 && serial(list) === options.sourceSignature;
        const index = found.length === 1 ? found[0] : sameSource && found.includes(expected.index) ? expected.index : -1;
        if (index < 0) throw new Error("Task changed; leave the list unchanged");
        if (action === "reorder-subtasks") {
          const children = list[index].subTaskList;
          const { fromIndex, toIndex } = options;
          if (!Array.isArray(children) || !Number.isInteger(fromIndex) || !Number.isInteger(toIndex) ||
              fromIndex < 0 || toIndex < 0 || fromIndex >= children.length || toIndex >= children.length || fromIndex === toIndex) {
            throw new Error("Invalid subtask reorder");
          }
          children.splice(toIndex, 0, children.splice(fromIndex, 1)[0]);
          store.put(list, id);
          result = { list, index };
          return;
        }
        const saved = { ...list[index], ...clone(options.draft || {}) };
        list[index] = saved;
        const before = taskPosition(list, index);
        if (action === "delete") {
          list.splice(index, 1);
          result = { list, before };
        } else {
          const duplicate = {
            text: saved.text, checked: saved.checked, listId: id, desc: saved.desc,
            subTaskList: clone(saved.subTaskList || []).map(child => ({ ...child, editing: false })),
            color: saved.color, priority: 0, tags: [], time: saved.time,
            alarm: saved.alarm, repeatingEvent: null,
          };
          list.push(duplicate);
          options.reorder?.(list);
          result = { list, before, index: list.indexOf(duplicate) };
        }
        store.put(list, id);
      } catch (error) {
        failure = error;
        tx.abort();
      }
    };
  });
}
