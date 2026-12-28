export const backupStores = {
  todoLists: "todo_lists",
  repeating_events: "repeating_events",
  repeating_events_by_date: "repeating_events_by_date",
};

const record = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
// These IDs are used as keys in ordinary object-backed planner stores.
const id = (value) => typeof value === "string" && value.length > 0 &&
  value !== "prototype" && !Object.prototype.hasOwnProperty.call(Object.prototype, value);
const invalid = () => { throw new Error("Invalid WeekToDo backup"); };

export function parseBackup(text, validateRule) {
  const raw = JSON.parse(text);
  if (!record(raw) || typeof raw.config !== "string" || !record(raw.todoLists)) invalid();
  const config = JSON.parse(raw.config);
  const lists = raw.customTodoListIds == null ? [] : JSON.parse(raw.customTodoListIds);
  if (!record(config) || !Array.isArray(lists) ||
      !lists.every((list) => record(list) && id(list.listId) && typeof list.listName === "string") ||
      new Set(lists.map(list => list.listId)).size !== lists.length) invalid();

  const stores = { todoLists: raw.todoLists };
  for (const [listId, tasks] of Object.entries(stores.todoLists)) {
    if (!id(listId) || !Array.isArray(tasks) || !tasks.every(validTask)) invalid();
  }

  const hasRules = Object.prototype.hasOwnProperty.call(raw, "repeating_events");
  const hasDates = Object.prototype.hasOwnProperty.call(raw, "repeating_events_by_date");
  const [, major, minor] = /^(\d+)\.(\d+)\./.exec(config.version) || [];
  const expectsRepeatingStores = Number(major) > 2 || (Number(major) === 2 && Number(minor) >= 2);
  if (hasRules !== hasDates || (expectsRepeatingStores && !hasRules)) invalid();
  for (const name of ["repeating_events", "repeating_events_by_date"]) {
    const entries = hasRules ? raw[name] : {};
    if (!record(entries)) invalid();
    stores[name] = entries;
  }

  for (const [key, entry] of Object.entries(stores.repeating_events)) {
    if (!id(key) || !record(entry) || String(entry.id) !== key ||
        typeof entry.repeating_rule !== "string" || !validTask(entry.data)) invalid();
    if (validateRule) validateRule(entry.repeating_rule);
  }

  for (const [key, day] of Object.entries(stores.repeating_events_by_date)) {
    if (!id(key) || !record(day) ||
        !Object.entries(day).every(([rule, value]) => id(rule) && typeof value === "boolean")) invalid();
  }

  return { config, lists, stores };
}

function validTask(task) {
  return record(task) && typeof task.text === "string" &&
    // Old exports may omit these fields; reject unsafe explicit identifiers.
    (task.listId == null || id(task.listId)) &&
    (task.repeatingEvent == null || id(String(task.repeatingEvent))) &&
    (task.subTaskList == null || (Array.isArray(task.subTaskList) &&
      task.subTaskList.every((subtask) => record(subtask) && typeof subtask.text === "string")));
}

export function readBackup(db, storage) {
  const snapshot = {};
  return new Promise((resolve, reject) => {
    const tx = db.transaction(Object.values(backupStores), "readonly");
    let failure;
    let pending = Object.keys(backupStores).length;
    tx.onabort = () => reject(failure || tx.error || new Error("Backup read aborted"));
    tx.oncomplete = () => resolve(snapshot);
    for (const [key, storeName] of Object.entries(backupStores)) {
      snapshot[key] = Object.create(null);
      const request = tx.objectStore(storeName).openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (cursor) {
          snapshot[key][cursor.key] = cursor.value;
          cursor.continue();
        } else if (--pending === 0) {
          // Read settings within the active database snapshot, rather than
          // before a potentially queued transaction starts.
          try {
            for (const key of ["config", "customTodoListIds"]) snapshot[key] = storage.getItem(key);
          } catch (error) { failure = error; tx.abort(); }
        }
      };
    }
  });
}

export function restoreBackup(db, storage, backup, canReplace, { preserveConfig = false } = {}) {
  const settings = [
    ...(preserveConfig ? [] : [["config", JSON.stringify({ ...backup.config, importing: true })]]),
    ["customTodoListIds", JSON.stringify(backup.lists)],
  ];
  const before = [];

  return new Promise((resolve, reject) => {
    const tx = db.transaction(Object.values(backupStores), "readwrite");
    let written = 0;
    let failure;
    tx.oncomplete = () => resolve();
    tx.onabort = () => {
      try {
        for (let i = written - 1; i >= 0; i--) {
          const key = settings[i][0];
          if (before[i] === null) storage.removeItem(key);
          else storage.setItem(key, before[i]);
        }
      } catch (error) {
        reject(error);
        return;
      }
      reject(failure || tx.error || new Error("Backup restore aborted"));
    };

    function abort(error) {
      failure = error;
      tx.abort();
    }
    function write() {
      for (const [name, storeName] of Object.entries(backupStores)) {
        const store = tx.objectStore(storeName);
        store.clear();
        for (const [key, value] of Object.entries(backup.stores[name])) store.put(value, key);
      }
      // Runs after every write succeeds, while the transaction can still be aborted.
      tx.objectStore(backupStores.todoLists).count().onsuccess = () => {
        try {
          for (const [key, value] of settings) {
            // Capture the rollback value at the actual write, not before the
            // transaction is scheduled. Another tab may have updated it.
            before.push(storage.getItem(key));
            storage.setItem(key, value);
            written++;
          }
        } catch (error) { abort(error); }
      };
    }

    try {
      if (!canReplace) { write(); return; }
      const current = Object.create(null);
      let pending = Object.keys(backupStores).length;
      for (const [name, storeName] of Object.entries(backupStores)) {
        current[name] = Object.create(null);
        const request = tx.objectStore(storeName).openCursor();
        request.onsuccess = () => {
          const cursor = request.result;
          if (cursor) {
            current[name][cursor.key] = cursor.value;
            cursor.continue();
            return;
          }
          if (--pending !== 0) return;
          try {
            current.config = storage.getItem("config");
            current.customTodoListIds = storage.getItem("customTodoListIds");
            canReplace(current);
            write();
          } catch (error) { abort(error); }
        };
      }
    } catch (error) { abort(error); }
  });
}


// Keep the profile settings intact until all three database clears have
// succeeded. A settings error must still be able to abort the transaction.
export function clearProfileData(db, storage) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(Object.values(backupStores), "readwrite");
    const removed = [];
    let failure;
    tx.oncomplete = () => resolve();
    tx.onabort = () => {
      try {
        for (const [key, value] of removed.reverse()) storage.setItem(key, value);
      } catch (error) { reject(error); return; }
      reject(failure || tx.error || new Error("Profile clear aborted"));
    };
    const abort = error => { failure = error; tx.abort(); };
    try {
      for (const name of Object.values(backupStores)) tx.objectStore(name).clear();
      tx.objectStore(backupStores.todoLists).count().onsuccess = () => {
        try {
          // keys() is already scoped to the selected workspace profile.
          const values = storage.keys().map(key => [key, storage.getItem(key)]);
          for (const [key, value] of values) {
            if (value === null) continue;
            storage.removeItem(key);
            removed.push([key, value]);
          }
        } catch (error) { abort(error); }
      };
    } catch (error) { abort(error); }
  });
}
