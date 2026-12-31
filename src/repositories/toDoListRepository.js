import dbRepository from "./dbRepository";
import customToDoListIdsRepository from "./customToDoListIdsRepository";
import { isSearchDay } from "../helpers/globalSearch.mjs";
import { withDb } from "./withDb.js";
import { appendTask } from "./appendTask.mjs";
import { clearList } from "./clearList.mjs";
import { bulkListAction } from "./bulkListAction.mjs";
import { postponeTasks, postponeOldTasks } from "./postponeTasks.mjs";
import { moveTaskBetweenLists, reorderTaskInList } from "./moveTask.mjs";
import { applyTaskRowAction } from "./taskRowAction.mjs";
import { undoTaskTransaction } from "./taskUndoTransaction.mjs";
import { completeTaskTransaction } from "./taskCompletionTransaction.mjs";

import { moveBatch, undoBatch } from "./batchReschedule.mjs";

export default {
  moveBatch(from, to, indexes, sourceSignature, reorder) {
    return withDb(db => moveBatch(db, from, to, indexes, sourceSignature, reorder));
  },
  undoBatch(record, reorder, editor) {
    return withDb(db => undoBatch(db, record, reorder, editor));
  },
  append(toDoListId, task, reorder, validateDestination) {
    const validate = validateDestination || (!isSearchDay(toDoListId) ? () =>
      customToDoListIdsRepository.load().some(list => list.listId === toDoListId) : undefined);
    return withDb(db => appendTask(db, toDoListId, task, reorder, validate));
  },
  bulkListAction(id, action, sourceSignature, reorder) {
    const validate = !isSearchDay(id) ? () => customToDoListIdsRepository.load().some(list => list.listId === id) : undefined;
    return withDb(db => bulkListAction(db, id, action, sourceSignature, reorder, validate));
  },
  clearList(id) {
    const validate = !isSearchDay(id) ? () => customToDoListIdsRepository.load().some(list => list.listId === id) : undefined;
    return withDb(db => clearList(db, id, validate));
  },
  postponeOld(oldest, today, reorder) {
    return withDb(db => postponeOldTasks(db, oldest, today, reorder));
  },
  postpone(from, to, reorder) {
    return withDb((db) => postponeTasks(db, from, to, reorder));
  },
  move(from, to, expected, options) {
    const customIds = [from, to].filter(id => !isSearchDay(id));
    const validateLists = customIds.length ? () => {
      const lists = customToDoListIdsRepository.load();
      return customIds.every(id => lists.some(list => list.listId === id));
    } : undefined;
    return withDb(db => moveTaskBetweenLists(db, from, to, expected, { ...options, validateLists }));
  },
  reorderTask(id, expected, options) {
    return withDb(db => reorderTaskInList(db, id, expected, options));
  },
  applyRowAction(id, expected, action, options) {
    return withDb(db => applyTaskRowAction(db, id, expected, action, options));
  },
  update(toDoListId, toDoList) {
    // Capture the state at the time the write was requested, not after the
    // connection opens: a following optimistic completion can otherwise
    // mutate the earlier full-list write before its transaction starts.
    const snapshot = JSON.parse(JSON.stringify(toDoList));
    let db_req = dbRepository.open();
    db_req.onsuccess = function (event) {
      let db = event.target.result;
      dbRepository.update(db, "todo_lists", toDoListId, snapshot);
    };
  },
  completeTask(id, expected, options) {
    return withDb(db => completeTaskTransaction(db, id, expected, options));
  },
  undoTask(record, proof, editor) {
    return withDb(db => undoTaskTransaction(db, record, proof, editor));
  },
  remove(toDoListId) {
    let db_req = dbRepository.open();
    db_req.onsuccess = function (event) {
      let db = event.target.result;
      dbRepository.delete(db, "todo_lists", toDoListId);
    };
  },
};
