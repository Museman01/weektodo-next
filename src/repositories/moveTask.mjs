import { taskPosition } from "../helpers/taskUndoPlan.mjs";
import { resolveStoredTaskIndex } from "../helpers/storedTaskIdentity.mjs";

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
        // A custom list might be removed while the move waits for its
        // write transaction. Do not consume the source into an orphan.
        if (options.validateLists && !options.validateLists()) throw new Error("Selected list no longer exists");
        const source = sourceRequest.result ?? [], target = targetRequest.result ?? [];
        if (![source, target].every(Array.isArray)) throw new Error("Invalid task list");
        const index = resolveStoredTaskIndex(source, expected.before, expected.index, options.sourceSignature);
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

// Same-list moves preserve the row itself (including recurring metadata),
// and resolve the destination by identity rather than a stale array index.
export function reorderTaskInList(db, id, expected, options = {}) {
  if (!id || !expected?.before) return Promise.reject(new Error("Invalid reorder"));
  return new Promise((resolve, reject) => {
    const tx = db.transaction("todo_lists", "readwrite");
    const store = tx.objectStore("todo_lists");
    let result, failure;
    tx.onabort = () => reject(failure || tx.error || new Error("Reordering task aborted"));
    tx.oncomplete = () => resolve(result);
    const request = store.get(id);
    request.onsuccess = () => {
      try {
        const list = request.result;
        if (!Array.isArray(list)) throw new Error("Invalid task list");
        const locate = (row, hint) => resolveStoredTaskIndex(list, row, hint, options.sourceSignature);
        const index = locate(expected.before, expected.index);
        const anchor = options.anchor == null ? null : locate(options.anchor, options.anchorIndex);
        if (index < 0 || anchor === -1 || anchor === index) throw new Error("Task or destination changed");
        const before = taskPosition(list, index);
        const target = anchor == null ? undefined : list[anchor];
        const [row] = list.splice(index, 1);
        const insert = target == null ? list.length : list.indexOf(target) + (options.afterAnchor ? 1 : 0);
        list.splice(insert, 0, row);
        options.reorder?.(list);
        store.put(list, id);
        result = { list, index: list.indexOf(row), before,
          previousIndex: list.indexOf(before.previous), nextIndex: list.indexOf(before.next) };
      } catch (error) { failure = error; tx.abort(); }
    };
  });
}
