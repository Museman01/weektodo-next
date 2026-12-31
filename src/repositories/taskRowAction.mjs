import { taskPosition } from "../helpers/taskUndoPlan.mjs";
import { resolveStoredTaskIndex } from "../helpers/storedTaskIdentity.mjs";

const serial = value => JSON.stringify(value);
const clone = value => JSON.parse(serial(value));

// Resolve a single affected record in the latest persisted list. Never
// replace the complete list using a stale UI snapshot; other tabs may
// already have added or edited unrelated rows.
export function applyTaskRowAction(db, id, expected, action, options = {}) {
  if (!id || !expected?.before || !["duplicate", "delete", "reorder-subtasks", "edit"].includes(action)) {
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
        const index = resolveStoredTaskIndex(list, expected.before, expected.index, options.sourceSignature);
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
        if (action === "edit") {
          const allowed = new Set(["text", "desc", "subTaskList", "color", "time", "alarm", "repeatingEvent"]);
          const patch = clone(options.draft || {});
          if (!Object.keys(patch).length || Object.keys(patch).some(key => !allowed.has(key)))
            throw new Error("Invalid task edit");
          const saved = { ...list[index], ...patch };
          list[index] = saved;
          options.reorder?.(list);
          store.put(list, id);
          result = { list, index: list.indexOf(saved) };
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
