import { isSearchDay } from "../helpers/globalSearch.mjs";

// A series deletion owns only occurrences of the chosen rule. Persisted
// rows are read inside the same transaction as the rule removal, so an
// older planner tab can never replace newer independent tasks.
export function removeRecurringSeries(db, id, today, affectedListIds = []) {
  if (id == null || String(id) === "" || !isSearchDay(today)) return Promise.reject(new Error("Invalid recurring series"));
  const series = String(id), refresh = new Set(affectedListIds.map(String));
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["repeating_events", "todo_lists"], "readwrite");
    const rules = tx.objectStore("repeating_events"), lists = tx.objectStore("todo_lists");
    const changed = [];
    let failure;
    tx.oncomplete = () => resolve(changed);
    tx.onabort = () => reject(failure || tx.error || new Error("Recurring series removal aborted"));
    try {
      rules.delete(series);
      if (typeof id !== "string") rules.delete(id);
      const request = lists.openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        try {
          const key = cursor.key, rows = cursor.value;
          if (!Array.isArray(rows)) throw new Error("Invalid task list");
          const matches = task => task.repeatingEvent != null && String(task.repeatingEvent) === series;
          if (rows.some(matches)) {
            // Preserve completed or pending historical records as ordinary
            // tasks, but remove this rule's current/future occurrences.
            const preserve = !isSearchDay(String(key)) || String(key) < today;
            const next = preserve ? rows.map(task => matches(task) ? { ...task, repeatingEvent: null } : task) :
              rows.filter(task => !matches(task));
            cursor.update(next);
            changed.push({ id: key, list: next });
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
