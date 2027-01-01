import { isSearchDay } from "../helpers/globalSearch.mjs";
import { resolveStoredTaskIndex } from "../helpers/storedTaskIdentity.mjs";

// A series deletion owns only occurrences of the chosen rule. Persisted
// rows are read inside the same transaction as the rule removal, so an
// older planner tab can never replace newer independent tasks.
export function removeRecurringSeries(db, id, today, affectedListIds = [], retain = null) {
  if (id == null || String(id) === "" || !isSearchDay(today)) return Promise.reject(new Error("Invalid recurring series"));
  const series = String(id), refresh = new Set(affectedListIds.map(String));
  if (retain && (!isSearchDay(retain.listId) || String(retain.expected?.before?.repeatingEvent) !== series))
    return Promise.reject(new Error("Invalid retained task"));
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["repeating_events", "todo_lists"], "readwrite");
    const rules = tx.objectStore("repeating_events"), lists = tx.objectStore("todo_lists");
    const changed = [];
    let failure, retained = false;
    tx.oncomplete = () => resolve(changed);
    tx.onabort = () => reject(failure || tx.error || new Error("Recurring series removal aborted"));
    try {
      rules.delete(series);
      if (typeof id !== "string") rules.delete(id);
      const request = lists.openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          if (retain && !retained) { failure = new Error("Retained task no longer exists"); tx.abort(); }
          return;
        }
        try {
          const key = cursor.key, rows = cursor.value;
          if (!Array.isArray(rows)) throw new Error("Invalid task list");
          const matches = task => task.repeatingEvent != null && String(task.repeatingEvent) === series;
          const keeping = retain && String(key) === retain.listId;
          let retainedIndex = -1;
          if (keeping) {
            retainedIndex = resolveStoredTaskIndex(rows, retain.expected.before, retain.expected.index, retain.sourceSignature);
            if (retainedIndex < 0 || !matches(rows[retainedIndex])) throw new Error("Retained task changed");
            retained = true;
          }
          if (rows.some(matches)) {
            // Historical occurrences become ordinary tasks. Stop-repeating
            // also retains only the selected current/future occurrence.
            const preserve = !isSearchDay(String(key)) || String(key) < today;
            let savedIndex = -1;
            const next = [];
            rows.forEach((task, index) => {
              if (!matches(task)) next.push(task);
              else if (preserve || index === retainedIndex) {
                if (index === retainedIndex) savedIndex = next.length;
                next.push({...task, repeatingEvent: null});
              }
            });
            cursor.update(next);
            changed.push({ id: key, list: next, ...(keeping ? {retainedIndex: savedIndex} : {}) });
          } else if (refresh.has(String(key))) {
            // An older tab may still show an occurrence already removed
            // by another tab. Return the latest list without rewriting it.
            changed.push({ id: key, list: rows });
          }
          refresh.delete(String(key));
          cursor.continue();
        } catch (error) { failure = error; tx.abort(); }
      };
    } catch (error) { failure = error; tx.abort(); }
  });
}
