import dbRepository from "./dbRepository";
import { withDb } from "./withDb.js";
import { appendTask } from "./appendTask.mjs";
import { postponeTasks } from "./postponeTasks.mjs";
import { moveTaskBetweenLists } from "./moveTask.mjs";
import { applyTaskRowAction } from "./taskRowAction.mjs";

import { moveBatch, undoBatch } from "./batchReschedule.mjs";

export default {
  moveBatch(from, to, indexes, sourceSignature) {
    return withDb(db => moveBatch(db, from, to, indexes, sourceSignature));
  },
  undoBatch(record) {
    return withDb(db => undoBatch(db, record));
  },
  append(toDoListId, task, reorder) {
    return withDb((db) => appendTask(db, toDoListId, task, reorder));
  },
  postpone(from, to, reorder) {
    return withDb((db) => postponeTasks(db, from, to, reorder));
  },
  move(from, to, expected, options) {
    return withDb((db) => moveTaskBetweenLists(db, from, to, expected, options));
  },
  applyRowAction(id, expected, action, options) {
    return withDb(db => applyTaskRowAction(db, id, expected, action, options));
  },
  update(toDoListId, toDoList) {
    let db_req = dbRepository.open();
    db_req.onsuccess = function (event) {
      let db = event.target.result;
      dbRepository.update(db, "todo_lists", toDoListId, toDoList);
    };
  },
  updateMany(entries) {
    const data = entries.map(([id, tasks]) => [id, JSON.parse(JSON.stringify(tasks))]);
    return new Promise((resolve, reject) => {
      const request = dbRepository.open();
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        try {
          const tx = db.transaction("todo_lists", "readwrite");
          tx.oncomplete = () => { db.close(); resolve(); };
          tx.onabort = () => { db.close(); reject(tx.error); };
          const table = tx.objectStore("todo_lists");
          for (const [id, tasks] of data) table.put(tasks, id);
        } catch (error) { db.close(); reject(error); }
      };
    });
  },
  remove(toDoListId) {
    let db_req = dbRepository.open();
    db_req.onsuccess = function (event) {
      let db = event.target.result;
      dbRepository.delete(db, "todo_lists", toDoListId);
    };
  },
};
