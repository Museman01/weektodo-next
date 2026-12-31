import { shallowRef } from "vue";
import notifications from "./notifications";
import { cancelCompletionCue } from "./uiMotion.mjs";
import { cancelDailyConfetti } from "./dailyConfetti.mjs";
import { waitForTaskMutations } from "./taskMutationQueue.mjs";
import toDoListRepository from "../repositories/toDoListRepository";
import { taskUndoProof, recordTaskChange, taskPosition, reuseUnchangedTaskRows, reuseChildCompletionRow } from "./taskUndoPlan.mjs";

export { taskPosition };
export const taskUndo = shallowRef(null);
export const taskUndoInProgress = shallowRef(false);

// Detail editors can supply an exact unsaved draft for an undo that may
// replace or remove their row. The transaction proves the row before saving.
export function requestUndoEditorDraft(listId) {
  const request = { listId, editor: null };
  return document.dispatchEvent(new CustomEvent("task-undo-draft", { cancelable: true, detail: request })) ? request : null;
}

// A committed draft has a proven destination row. Exclude its old object
// from value matching so an identical twin cannot inherit its live editor.
function undoLiveRows(live, request, result) {
  return result.editorResult && request?.editorTask && Array.isArray(live)
    ? live.filter(task => task !== request.editorTask) : live;
}

function settleUndoEditorDraft(vm, request, result) {
  const editor = result.editorResult;
  if (!editor || !request?.editorTask) return false;
  const restored = vm.$store.getters.todoLists[editor.listId]?.[editor.index];
  if (!restored) return false;
  document.dispatchEvent(new CustomEvent("task-undo-draft-restored", { detail: {
    previous: request.editorTask, restored, index: editor.index,
  } }));
  return true;
}

function listExists(vm, id) {
  return /^\d{8}$/.test(id) || vm.$store.getters.cTodoListIds.some((list) => list.listId === id);
}

export function offerTaskUndo(vm, kind, position, source, target = source, task, rebind, options = {}) {
  const record = recordTaskChange(kind, position, source, target, task, options);
  if (!record) return;
  const label = kind === "checked" ? (record.checked ? "completed" : "reopened")
    : kind === "subtask-checked" ? (record.childChange?.checked ? "subtaskCompleted" : "subtaskReopened")
    : kind === "moved" && source === target ? "reordered" : kind;
  taskUndo.value = {
    label: label === "moved" && options.label ? options.label : "undo." + label,
    reveal: label === "moved" && typeof options.reveal === "function" ? options.reveal : null,
    restore: async () => {
      if (taskUndoInProgress.value || (record.childChange && (vm.actionPending || vm.movingTask))) return false;
      taskUndoInProgress.value = true;
      try {
        const ids = [...new Set([record.source, record.target])];
        await waitForTaskMutations(vm.$store, ids);
        if (vm.editFailure || ids.some((id) => !listExists(vm, id))) return false;
        for (const id of ids) {
          if (!vm.$store.getters.todoLists[id]) await vm.$store.dispatch("loadTodoLists", id);
        }
        await waitForTaskMutations(vm.$store, ids);
        const lists = vm.$store.getters.todoLists;
        const proof = taskUndoProof(record, lists);
        if (!proof) return false;
        let plan, request;
        try {
          request = record.kind === "deleted" || record.kind === "moved" || (record.kind === "checked" && record.childCompletionSignature === undefined && !record.childChange)
            ? requestUndoEditorDraft(record.target) : { editor: null };
          if (!request) return false;
          plan = await toDoListRepository.undoTask(record, proof, request.editor);
        } catch {
          return false;
        }
        // Publish only after the database transaction commits. The returned
        // lists contain unrelated additions/edits from other tabs.
        for (const [id, list] of Object.entries(plan.changes)) {
          const live = lists[id], merged = reuseUnchangedTaskRows(undoLiveRows(live, request, plan), list);
          if (id === plan.listId && record.childChange && live?.includes(record.task)) {
            merged[plan.index] = reuseChildCompletionRow(record, record.task, list[plan.index], proof);
          }
          vm.$store.commit("loadTodoLists", { todoListId: id, todoList: merged });
        }
        const restored = lists[plan.listId]?.[plan.index];
        if (record.kind === "checked" || record.kind === "subtask-checked") {
          cancelCompletionCue(record.position.task);
          if (record.task !== record.position.task) cancelCompletionCue(record.task);
          if (restored?.checked === false) cancelDailyConfetti(plan.listId);
        }
        for (const id of ids) notifications.refreshDayNotifications(vm, id);
        const index = lists[plan.listId]?.indexOf(restored) ?? -1;
        const editorSettled = settleUndoEditorDraft(vm, request, plan);
        if (!editorSettled && restored?.listId === plan.listId && index >= 0 && !(record.childChange && restored === record.task))
          rebind?.(record.task, restored, index);
        return true;
      } finally { taskUndoInProgress.value = false; }
    },
  };
}

// Undo only the child order, preserving later edits to the same parent's
// title, notes or other fields. Fail closed if the children themselves have
// changed or the parent cannot be identified exactly.
export function offerSubtaskOrderUndo(vm, id, parent, fromIndex, toIndex) {
  const original = vm.$store.getters.todoLists[id];
  const index = original?.indexOf(parent) ?? -1;
  const position = taskPosition(original, index);
  if (!position || fromIndex === toIndex || !Array.isArray(parent.subTaskList)) return;
  const childrenSignature = JSON.stringify(position.before.subTaskList);
  const listSignature = JSON.stringify(original);
  taskUndo.value = {
    label: "undo.subtasksReordered",
    reveal: null,
    restore: async () => {
      if (taskUndoInProgress.value || vm.actionPending || vm.movingTask) return false;
      taskUndoInProgress.value = true;
      try {
        await waitForTaskMutations(vm.$store, [id]);
        if (vm.editFailure || !listExists(vm, id)) return false;
        if (!vm.$store.getters.todoLists[id]) await vm.$store.dispatch("loadTodoLists", id);
        await waitForTaskMutations(vm.$store, [id]);
        const lists = vm.$store.getters.todoLists;
        const current = lists[id];
        if (!Array.isArray(current)) return false;
        let index = current.indexOf(parent);
        // A cloned parent is safe by position only if the complete saved
        // list is unchanged. Otherwise fail closed rather than guessing.
        if (index < 0 && JSON.stringify(current) === listSignature) index = position.index;
        const before = taskPosition(current, index);
        if (!before || JSON.stringify(before.before.subTaskList) !== childrenSignature) return false;
        const parentSignature = JSON.stringify(before.before);
        let restored;
        try {
          restored = await toDoListRepository.applyRowAction(id, before, "reorder-subtasks", {
            sourceSignature: JSON.stringify(current), fromIndex: toIndex, toIndex: fromIndex,
          });
        } catch { return false; }
        const live = lists[id], merged = reuseUnchangedTaskRows(live, restored.list);
        let motion = null;
        if (live?.includes(before.task) && JSON.stringify(before.task) === parentSignature) {
          if (vm.todo === before.task) motion = vm.captureSubtaskMotion?.();
          const children = before.task.subTaskList;
          children.splice(fromIndex, 0, children.splice(toIndex, 1)[0]);
          merged[restored.index] = before.task;
        }
        vm.$store.commit("loadTodoLists", { todoListId: id, todoList: merged });
        if (motion) vm.$nextTick(() => vm.playSubtaskMotion?.(before.task, motion));
        notifications.refreshDayNotifications(vm, id);
        return true;
      } finally { taskUndoInProgress.value = false; }
    },
  };
}
