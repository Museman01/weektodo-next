import { taskPosition } from "../helpers/taskUndoPlan.mjs";

const serial = (value) => JSON.stringify(value);
const matches = (list, item) => list.flatMap((value, i) => serial(value) === serial(item) ? [i] : []);

export function moveTaskBetweenLists(db, from, to, expected, options = {}) {
  if (!from || !to || from === to || !expected?.before) return Promise.reject(new Error("Invalid move"));
  return new Promise((resolve, reject) => {
    const tx = db.transaction("todo_lists", "readwrite");
    const store = tx.objectStore("todo_lists");
    let result, failure;
    tx.onabort = () => reject(failure || tx.error || new Error("Moving task aborted"));
    tx.oncomplete = () => resolve(result);
    const sourceRequest = store.get(from);
    const targetRequest = store.get(to);
    targetRequest.onsuccess = () => {
      try {
        const source = sourceRequest.result ?? [], target = targetRequest.result ?? [];
        if (![source, target].every(Array.isArray)) throw new Error("Invalid task list");
        const found = matches(source, expected.before);
        const sameSource = found.length > 1 && serial(source) === options.sourceSignature;
        const index = found.length === 1 ? found[0] : sameSource && found.includes(expected.index) ? expected.index : -1;
        if (index < 0) throw new Error("Task changed; leave both lists unchanged");
        let insert = target.length;
        if (options.anchor) {
          const anchors = matches(target, options.anchor);
          if (anchors.length !== 1) throw new Error("Target changed; leave both lists unchanged");
          insert = anchors[0];
        }
        const before = taskPosition(source, index);
        const [row] = source.splice(index, 1);
        const moved = { ...row, ...options.draft, listId: to, repeatingEvent: null };
        target.splice(insert, 0, moved);
        options.reorder?.(target);
        store.put(source, from);
        store.put(target, to);
        result = { source, target, index: target.indexOf(moved), before };
      } catch (error) {
        failure = error;
        tx.abort();
      }
    };
  });
}
