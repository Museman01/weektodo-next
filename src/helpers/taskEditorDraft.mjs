// Snapshot unsaved editor values into the atomic move transaction without
// touching the source row. Only include subtask changes when the editor has
// them; a failed move leaves the source and its local draft intact.
export function taskEditorMoveDraft(task, draft) {
  const text = draft.title.replace(/[\r\n]+/g, " ").trim() || task.text || "";
  const result = { text, desc: draft.notes };
  const children = task.subTaskList || [];
  const edit = Number.isInteger(draft.editingIndex) && children[draft.editingIndex];
  const editedText = draft.subtaskText.trim();
  const newText = draft.newSubtaskText.trim();
  if (!edit && !newText) return result;
  result.subTaskList = children.map((child, index) => ({
    ...child,
    text: index === draft.editingIndex && editedText ? editedText : child.text,
    editing: false,
  }));
  if (newText) result.subTaskList.push({ text: newText, checked: false, editing: false });
  return result;
}

// Link markup depends on the displayed text, not the completion state or
// another editor's draft. A computed caller can reuse this map until the
// displayed subtask texts change. Keep duplicate labels on the same markup.
export function subtaskMarkupMap(subtasks, render) {
  const markup = new Map();
  for (const task of subtasks || []) {
    if (!markup.has(task.text)) markup.set(task.text, render(task.text));
  }
  return markup;
}
