import { isSearchDay } from "../helpers/globalSearch.mjs";
import { resolveStoredTaskIndex } from "../helpers/storedTaskIdentity.mjs";

const validId = id => typeof id === "string" && id.length && id !== "prototype" &&
  !Object.prototype.hasOwnProperty.call(Object.prototype, id);
const record = value => value !== null && typeof value === "object" && !Array.isArray(value);

// Occurrence rows and their generated flags belong to the same transaction.
// Reading the latest task list and definition prevents duplicate or ghost
// occurrences and keeps independent changes made in other browser tabs.
export function syncRecurringDate(db, date, requestedIds, today, reorder) {
  if (!isSearchDay(date) || !isSearchDay(today)) return Promise.reject(new Error("Invalid recurring date"));
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["todo_lists","repeating_events","repeating_events_by_date"], "readwrite");
    const tasks = tx.objectStore("todo_lists"), rules = tx.objectStore("repeating_events"), dates = tx.objectStore("repeating_events_by_date");
    let result, failure, pending = 2;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure || tx.error || new Error("Recurring date synchronization aborted"));
    const abort = error => { failure = error; tx.abort(); };
    const listRequest = tasks.get(date), dateRequest = dates.get(date);
    const loaded = () => {
      if (--pending) return;
      try {
        const original = listRequest.result ?? [], savedMarkers = dateRequest.result ?? {};
        if (!Array.isArray(original) || !record(savedMarkers)) throw new Error("Invalid recurring date records");
        const markers = { ...savedMarkers };
        const requested = [...new Set((requestedIds || []).map(String).filter(validId))];
        const ids = [...new Set([...requested, ...original.filter(task => task.repeatingEvent != null).map(task => String(task.repeatingEvent)).filter(validId)])];
        const definitions = new Map();
        let remaining = ids.length;
        const finish = () => {
          try {
            let changed = false, markerChanged = false, generated = false;
            const list = original.flatMap(task => {
              if (task.repeatingEvent == null || definitions.has(String(task.repeatingEvent))) return [task];
              changed = true;
              // A rule that was explicitly removed has marked occurrences.
              // Preserve past history or an unmarked task from an interrupted
              // rule creation rather than silently deleting ordinary work.
              return date < today || markers[String(task.repeatingEvent)] !== true
                ? [{ ...task, repeatingEvent: null }] : [];
            });
            for (const id of requested) {
              const definition = definitions.get(id);
              if (!definition || markers[id] === true) continue;
              if (!record(definition.data) || typeof definition.data.text !== "string") throw new Error("Invalid recurrence definition");
              if (!list.some(task => task.repeatingEvent != null && String(task.repeatingEvent) === id)) {
                list.push({ ...structuredClone(definition.data), listId: date, repeatingEvent: id });
                changed = generated = true;
              }
              markers[id] = true;
              markerChanged = true;
            }
            if (generated && reorder) reorder(list);
            if (changed) tasks.put(list, date);
            if (markerChanged) dates.put(markers, date);
            result = { list, markers };
          } catch (error) { abort(error); }
        };
        if (!remaining) { finish(); return; }
        for (const id of ids) {
          const request = rules.get(id);
          request.onsuccess = () => {
            if (request.result) definitions.set(id, request.result);
            if (!--remaining) finish();
          };
        }
      } catch (error) { abort(error); }
    };
    listRequest.onsuccess = loaded;
    dateRequest.onsuccess = loaded;
  });
}

// Store the definition, first occurrence marker and source task together.
// The source form can be retried after failure without leaving a ghost rule.
export function saveRecurringDefinition(db, definition, date, source = null) {
  const id = String(definition?.id ?? "");
  if (!validId(id) || !isSearchDay(date) || (source && !source.expected?.before))
    return Promise.reject(new Error("Invalid recurrence definition"));
  return new Promise((resolve, reject) => {
    const stores = ["repeating_events","repeating_events_by_date"];
    if (source) stores.push("todo_lists");
    const tx = db.transaction(stores, "readwrite");
    const rules = tx.objectStore("repeating_events"), dates = tx.objectStore("repeating_events_by_date");
    let result, failure, pending = source ? 2 : 1;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure || tx.error || new Error("Recurrence definition aborted"));
    const request = dates.get(date);
    const tasks = source ? tx.objectStore("todo_lists") : null;
    const sourceRequest = tasks?.get(date);
    const loaded = () => {
      if (--pending) return;
      try {
        const prior = request.result ?? {};
        if (!record(prior)) throw new Error("Invalid recurrence markers");
        const markers = { ...prior, [id]: true };
        // Keep the legacy serializable format, including Moment end dates.
        const savedDefinition = JSON.parse(JSON.stringify(definition));
        if (source) {
          const list = sourceRequest.result;
          const index = resolveStoredTaskIndex(list, source.expected.before, source.expected.index, source.sourceSignature);
          if (index < 0 || list[index].repeatingEvent != null) throw new Error("Source task changed");
          const saved = {...list[index], repeatingEvent: id};
          list[index] = saved;
          savedDefinition.data = saved;
          tasks.put(list, date);
          result = {markers, list, index};
        } else result = markers;
        rules.add(savedDefinition, id);
        dates.put(markers, date);
      } catch (error) { failure = error; tx.abort(); }
    };
    request.onsuccess = loaded;
    if (sourceRequest) sourceRequest.onsuccess = loaded;
  });
}
